import { mediaApi } from "../../../services/mediaApi";
import { exportApi } from "../../../services/exportApi";
import { inlineDocumentExportAssets } from "../export/assetManifest";
import type { DesignExportOptions, ExportFormat } from "../export/types";

const XHTML_NS = "http://www.w3.org/1999/xhtml";
const SVG_NS = "http://www.w3.org/2000/svg";

const REMOVE_FROM_EXPORT = [
  ".dse-element-quick-actions",
  ".dse-layer-quick-actions",
  ".dse-text-selection-tag",
  ".dse-selection-marquee",
  ".dse-resize-handle",
  ".dse-element-resize",
  ".dse-rotation-handle",
  ".dse-element-rotation-handle",
  ".dse-text-rotation-handle",
  ".dse-line-endpoint-handle",
  ".dse-canvas-error",
  ".dse-smart-guide",
  ".dse-multi-selection-toolbar",
].join(",");

const DATA_OR_FRAGMENT = /^(?:data:|#)/i;
const CSS_URL_PATTERN = /url\(\s*(?:(['"])(.*?)\1|([^)]*?))\s*\)/gi;
const CSS_IMPORT_PATTERN = /@import\s+(?:url\(\s*(?:(['"])(.*?)\1|([^)]*?))\s*\)|(['"])(.*?)\4)\s*([^;]*);/gi;

function safeFilename(value: string): string {
  const cleaned = value
    .normalize("NFKD")
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 80);
  return cleaned || "apni-studio-design";
}

function safeResourceLabel(value: string): string {
  try {
    const url = new URL(value, document.baseURI);
    return `${url.origin}${url.pathname}`;
  } catch {
    return "an external resource";
  }
}

type StylesheetChunk = { cssText: string; baseUrl: string };
type MediaUrlLookup = Map<string, string>;
type MediaDataCache = Map<string, Promise<string>>;
type MediaUrlResolver = (url: string) => Promise<string | null>;

function normalizeMediaUrl(value: string): string | null {
  try {
    const url = new URL(value, document.baseURI);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    // Cloudinary signed delivery signatures are part of the path. Ignore query
    // strings (which can be transient) but preserve host + path.
    return `${url.hostname.toLowerCase()}${url.pathname}`;
  } catch {
    return null;
  }
}

async function buildMediaUrlLookup(): Promise<MediaUrlLookup> {
  const lookup: MediaUrlLookup = new Map();
  try {
    // This is also a compatibility path for saved layers created before the
    // data-media-id marker was added. Match a saved Library URL back to the
    // current user's owner-scoped media record, then download it via the API.
    const assets = await mediaApi.list();
    for (const asset of assets) {
      const key = normalizeMediaUrl(asset.url);
      if (key) lookup.set(key, asset.id);
    }
  } catch (error) {
    // Explicit data-media-id markers still work if the list endpoint is
    // temporarily unavailable. Other resources are handled by CORS preflight.
    console.warn("[ApniStudio PNG] Media Library URL lookup unavailable:", error);
  }
  return lookup;
}

async function createMediaUrlResolver(lookup: MediaUrlLookup): Promise<MediaUrlResolver> {
  const cache: MediaDataCache = new Map();
  return async (url: string) => {
    const key = normalizeMediaUrl(url);
    const mediaId = key ? lookup.get(key) : undefined;
    if (!mediaId) return null;

    if (!cache.has(mediaId)) {
      cache.set(mediaId, (async () => {
        const blob = await mediaApi.exportImageBlob(mediaId);
        return readBlobAsDataUrl(blob);
      })());
    }
    return cache.get(mediaId)!;
  };
}

async function stylesheetText(): Promise<StylesheetChunk[]> {
  const chunks: StylesheetChunk[] = [];

  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const cssText = Array.from(sheet.cssRules).map((rule) => rule.cssText).join("\n");
      if (cssText) chunks.push({ cssText, baseUrl: sheet.href || document.baseURI });
    } catch {
      // Cross-origin font stylesheets can deny CSSOM access even though the
      // provider permits a normal CORS fetch. Fetch them as text so @font-face
      // URLs can be embedded before sending the snapshot to Backend Chromium.
      if (sheet.href) {
        try {
          const response = await fetchResource(sheet.href);
          const cssText = await response.text();
          if (cssText) chunks.push({ cssText, baseUrl: sheet.href });
        } catch (error) {
          console.warn("[ApniStudio Export] A stylesheet could not be embedded; the Backend renderer may use a fallback font.", safeResourceLabel(sheet.href), error);
        }
      }
    }
  }

  return chunks;
}

function copyComputedStyles(source: Element, target: Element): void {
  const computed = window.getComputedStyle(source);
  const targetStyle = (target as HTMLElement | SVGElement).style;

  for (let index = 0; index < computed.length; index += 1) {
    const property = computed.item(index);
    const value = computed.getPropertyValue(property);
    if (value) targetStyle.setProperty(property, value, computed.getPropertyPriority(property));
  }

  targetStyle.setProperty("animation", "none", "important");
  targetStyle.setProperty("transition", "none", "important");
  targetStyle.setProperty("caret-color", "transparent", "important");

  const sourceChildren = Array.from(source.children);
  const targetChildren = Array.from(target.children);
  sourceChildren.forEach((child, index) => {
    const matchingChild = targetChildren[index];
    if (matchingChild) copyComputedStyles(child, matchingChild);
  });
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The browser could not read an image resource for PNG export."));
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("The browser could not convert an image resource for PNG export."));
        return;
      }
      resolve(reader.result);
    };
    reader.readAsDataURL(blob);
  });
}

function splitUrlFragment(value: string): { resourceUrl: string; fragment: string } {
  const hashIndex = value.indexOf("#");
  if (hashIndex < 0) return { resourceUrl: value, fragment: "" };
  return { resourceUrl: value.slice(0, hashIndex), fragment: value.slice(hashIndex) };
}

async function fetchResource(url: string): Promise<Response> {
  const absoluteUrl = new URL(url, document.baseURI).toString();
  let response: Response;
  try {
    response = await fetch(absoluteUrl, {
      mode: "cors",
      credentials: "omit",
      cache: "force-cache",
    });
  } catch {
    throw new Error(
      `PNG export could not read ${safeResourceLabel(absoluteUrl)}. That file host must allow CORS, or the image must be uploaded to your Studio Media Library.`,
    );
  }
  if (!response.ok) {
    throw new Error(`PNG export could not read ${safeResourceLabel(absoluteUrl)} (HTTP ${response.status}).`);
  }
  return response;
}

function decodeSvgDataUrl(dataUrl: string): string {
  const commaIndex = dataUrl.indexOf(",");
  if (commaIndex < 0) throw new Error("PNG export found an invalid embedded SVG data URL.");
  const metadata = dataUrl.slice(5, commaIndex);
  const payload = dataUrl.slice(commaIndex + 1);
  if (/;base64(?:;|$)/i.test(metadata)) {
    const binary = atob(payload);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }
  try {
    return decodeURIComponent(payload);
  } catch {
    return payload;
  }
}

async function fetchAsDataUrl(
  url: string,
  resolveMediaUrl?: MediaUrlResolver,
  baseUrl = document.baseURI,
  svgDepth = 0,
): Promise<string> {
  const trimmed = url.trim();
  if (!trimmed) return trimmed;

  const { resourceUrl, fragment } = splitUrlFragment(trimmed);
  if (!resourceUrl || resourceUrl.startsWith("#")) return trimmed;

  // A data: SVG can still reference remote paint resources. Sanitize its own
  // root attributes and descendants before embedding it in the final raster.
  if (/^data:image\/svg\+xml(?:[;,]|$)/i.test(resourceUrl)) {
    if (svgDepth >= 3) throw new Error("Export stopped because nested SVG image references are too deep.");
    const svgText = decodeSvgDataUrl(resourceUrl);
    const rewrittenSvg = await inlineSvgPayload(svgText, baseUrl, resolveMediaUrl, svgDepth + 1);
    const svgBlob = new Blob([rewrittenSvg], { type: "image/svg+xml;charset=utf-8" });
    return `${await readBlobAsDataUrl(svgBlob)}${fragment}`;
  }

  if (DATA_OR_FRAGMENT.test(resourceUrl)) return trimmed;

  // Prefer the authenticated, owner-scoped Studio Media endpoint whenever this
  // URL belongs to the current user's Library. Only non-Library URLs use CORS.
  const libraryDataUrl = await resolveMediaUrl?.(new URL(resourceUrl, baseUrl).toString());
  if (libraryDataUrl) return `${libraryDataUrl}${fragment}`;

  const absoluteUrl = new URL(resourceUrl, baseUrl).toString();
  const response = await fetchResource(absoluteUrl);
  const blob = await response.blob();
  const contentType = (response.headers.get("content-type") || blob.type || "").split(";")[0].trim().toLowerCase();
  const looksLikeSvg = contentType === "image/svg+xml" || /\.svg$/i.test(new URL(absoluteUrl).pathname);

  if (looksLikeSvg) {
    if (svgDepth >= 3) throw new Error("Export stopped because nested SVG image references are too deep.");
    const svgText = await blob.text();
    const rewrittenSvg = await inlineSvgPayload(svgText, absoluteUrl, resolveMediaUrl, svgDepth + 1);
    const svgBlob = new Blob([rewrittenSvg], { type: "image/svg+xml;charset=utf-8" });
    return `${await readBlobAsDataUrl(svgBlob)}${fragment}`;
  }

  const dataUrl = await readBlobAsDataUrl(blob);
  return `${dataUrl}${fragment}`;
}

async function inlineSvgPayload(
  svgText: string,
  baseUrl: string,
  resolveMediaUrl?: MediaUrlResolver,
  depth = 0,
): Promise<string> {
  const parsed = new DOMParser().parseFromString(svgText, "image/svg+xml");
  if (parsed.querySelector("parsererror")) throw new Error(`PNG export could not parse SVG resource (${safeResourceLabel(baseUrl)}).`);

  const root = parsed.documentElement;
  // querySelectorAll() excludes the document element. External SVG paint
  // resources are often declared directly on <svg> (style, filter, mask,
  // fill or clip-path), so process the root as well as every descendant.
  const svgNodes = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const node of svgNodes) {
    const localName = node.localName.toLowerCase();
    if (localName === "script") {
      node.remove();
      continue;
    }

    for (const attribute of Array.from(node.attributes)) {
      const name = attribute.name.toLowerCase();
      let value = attribute.value;
      if (/url\(/i.test(value)) {
        value = await inlineCssResources(value, baseUrl, resolveMediaUrl);
      }
      if (["image", "feimage", "use"].includes(localName) && (name === "href" || name === "xlink:href") &&
          value.trim() && !DATA_OR_FRAGMENT.test(value.trim())) {
        value = await fetchAsDataUrl(value, resolveMediaUrl, baseUrl, depth);
      }
      node.setAttribute(attribute.name, value);
    }

    if (localName === "style") {
      node.textContent = await inlineCssResources(node.textContent || "", baseUrl, resolveMediaUrl);
    }
  }

  return new XMLSerializer().serializeToString(root);
}

async function fetchCssText(url: string, baseUrl = document.baseURI): Promise<{ text: string; url: string }> {
  const absoluteUrl = new URL(url, baseUrl).toString();
  const response = await fetchResource(absoluteUrl);
  return { text: await response.text(), url: absoluteUrl };
}

async function inlineCssResources(
  cssText: string,
  baseUrl = document.baseURI,
  resolveMediaUrl?: MediaUrlResolver,
  depth = 0,
): Promise<string> {
  if (depth > 4) throw new Error("PNG export stopped because CSS imports are nested too deeply.");

  let nextCss = cssText;
  const importMatches = Array.from(cssText.matchAll(CSS_IMPORT_PATTERN));
  for (const match of importMatches) {
    const fullMatch = match[0];
    const importedUrl = (match[2] ?? match[3] ?? match[5] ?? "").trim();
    const mediaQuery = (match[6] ?? "").trim();
    if (!importedUrl || DATA_OR_FRAGMENT.test(importedUrl)) continue;

    const importedCss = await fetchCssText(importedUrl, baseUrl);
    const inlinedCss = await inlineCssResources(importedCss.text, importedCss.url, resolveMediaUrl, depth + 1);
    const replacement = mediaQuery ? `@media ${mediaQuery}{${inlinedCss}}` : inlinedCss;
    nextCss = nextCss.replace(fullMatch, replacement);
  }

  const urlMatches = Array.from(nextCss.matchAll(CSS_URL_PATTERN));
  for (const match of urlMatches) {
    const fullMatch = match[0];
    const resourceUrl = (match[2] ?? match[3] ?? "").trim().replace(/^['"]|['"]$/g, "");
    if (!resourceUrl || resourceUrl.startsWith("#") || /^var\(/i.test(resourceUrl)) continue;
    if (DATA_OR_FRAGMENT.test(resourceUrl) && !/^data:image\/svg\+xml(?:[;,]|$)/i.test(resourceUrl)) continue;

    const dataUrl = await fetchAsDataUrl(resourceUrl, resolveMediaUrl, baseUrl);
    nextCss = nextCss.replace(fullMatch, `url("${dataUrl}")`);
  }
  return nextCss;
}

function replaceCanvasWithSnapshot(sourceCanvas: HTMLCanvasElement, targetCanvas: HTMLCanvasElement): void {
  let snapshotUrl: string;
  try {
    // Calling toDataURL on the source is the correct origin-clean check. Never
    // draw a potentially tainted source canvas into the final export canvas.
    snapshotUrl = sourceCanvas.toDataURL("image/png");
  } catch {
    throw new Error(
      "This design contains a canvas with cross-origin content. Re-upload the image through Studio Media Library, then try Download PNG again.",
    );
  }

  const snapshot = document.createElement("img");
  snapshot.src = snapshotUrl;
  snapshot.alt = "Canvas artwork";
  snapshot.width = sourceCanvas.width;
  snapshot.height = sourceCanvas.height;
  copyComputedStyles(targetCanvas, snapshot);
  targetCanvas.replaceWith(snapshot);
}

function flattenSandboxedHtmlIframes(source: HTMLElement, clone: HTMLElement): void {
  const sourceFrames = Array.from(source.querySelectorAll<HTMLIFrameElement>("iframe.ams-platform-html"));
  const clonedFrames = Array.from(clone.querySelectorAll<HTMLIFrameElement>("iframe.ams-platform-html"));

  sourceFrames.forEach((sourceFrame, index) => {
    const clonedFrame = clonedFrames[index];
    if (!clonedFrame) return;

    const html = sourceFrame.srcdoc || sourceFrame.getAttribute("srcdoc") || "";
    if (!html.trim()) {
      const placeholder = document.createElement("div");
      placeholder.className = "ams-platform-html-export";
      placeholder.textContent = "HTML element is empty";
      copyComputedStyles(sourceFrame, placeholder);
      clonedFrame.replaceWith(placeholder);
      return;
    }

    const parsed = new DOMParser().parseFromString(html, "text/html");
    const replacement = document.createElement("div");
    replacement.className = "ams-platform-html-export";
    copyComputedStyles(sourceFrame, replacement);
    replacement.style.setProperty("display", "grid", "important");
    replacement.style.setProperty("place-items", "center", "important");
    replacement.style.setProperty("width", "100%", "important");
    replacement.style.setProperty("height", "100%", "important");
    replacement.style.setProperty("overflow", "hidden", "important");
    replacement.style.setProperty("padding", "4px", "important");
    replacement.style.setProperty("box-sizing", "border-box", "important");

    parsed.head.querySelectorAll("style").forEach((styleNode) => {
      const copiedStyle = styleNode.cloneNode(true) as HTMLStyleElement;
      copiedStyle.textContent = (copiedStyle.textContent || "")
        .replace(/:root\b/gi, ".ams-platform-html-export")
        .replace(/\bhtml\s+body\b/gi, ".ams-platform-html-export")
        .replace(/(^|[,{]\s*)(html|body)(?=[\s.#:[>+~{,])/gim, "$1.ams-platform-html-export");
      replacement.appendChild(copiedStyle);
    });

    Array.from(parsed.body.childNodes).forEach((node) => {
      if (node instanceof HTMLScriptElement) return;
      replacement.appendChild(document.importNode(node, true));
    });

    clonedFrame.replaceWith(replacement);
  });

  if (clone.querySelector("iframe.ams-platform-embed")) {
    throw new Error("This design contains an external website/video embed. Replace it with an image or poster before downloading PNG.");
  }
}

function prepareCloneForExport(source: HTMLElement): HTMLElement {
  const clone = source.cloneNode(true) as HTMLElement;
  copyComputedStyles(source, clone);

  // Copy the selected responsive source before flattening HTML iframes, because
  // imported HTML can add images to the cloned DOM.
  const sourceImages = Array.from(source.querySelectorAll<HTMLImageElement>("img"));
  const clonedImages = Array.from(clone.querySelectorAll<HTMLImageElement>("img"));
  sourceImages.forEach((image, index) => {
    const target = clonedImages[index];
    if (!target) return;
    if (image.currentSrc || image.src) target.src = image.currentSrc || image.src;
    target.removeAttribute("srcset");
    target.removeAttribute("sizes");
    target.loading = "eager";
  });
  clone.querySelectorAll("picture source[srcset]").forEach((node) => node.removeAttribute("srcset"));

  flattenSandboxedHtmlIframes(source, clone);
  clone.querySelectorAll(REMOVE_FROM_EXPORT).forEach((node) => node.remove());
  clone.querySelectorAll(".is-selected, .is-locked, .is-hovered").forEach((node) => {
    node.classList.remove("is-selected", "is-locked", "is-hovered");
  });

  const originalTextareas = Array.from(source.querySelectorAll<HTMLTextAreaElement>("textarea.dse-inline-text-editor"));
  const clonedTextareas = Array.from(clone.querySelectorAll<HTMLTextAreaElement>("textarea.dse-inline-text-editor"));
  originalTextareas.forEach((textarea, index) => {
    const clonedTextarea = clonedTextareas[index];
    if (!clonedTextarea) return;
    const span = document.createElement("span");
    span.className = "dse-canvas-text-value";
    span.textContent = textarea.value;
    copyComputedStyles(textarea, span);
    clonedTextarea.replaceWith(span);
  });

  clone.style.setProperty("position", "relative", "important");
  clone.style.setProperty("left", "0", "important");
  clone.style.setProperty("top", "0", "important");
  clone.style.setProperty("transform", "none", "important");
  clone.style.setProperty("transform-origin", "top left", "important");
  clone.style.setProperty("box-shadow", "none", "important");
  clone.style.setProperty("margin", "0", "important");
  clone.style.setProperty("overflow", "hidden", "important");
  clone.style.setProperty("pointer-events", "none", "important");

  const sourceCanvases = Array.from(source.querySelectorAll<HTMLCanvasElement>("canvas"));
  const clonedCanvases = Array.from(clone.querySelectorAll<HTMLCanvasElement>("canvas"));
  sourceCanvases.forEach((canvas, index) => {
    const target = clonedCanvases[index];
    if (!target) return;
    // The DesignCanvas Pixi renderer is currently only an empty interaction host;
    // all actual design layers are DOM/SVG overlays. Snapshotting this empty
    // canvas is unnecessary and can trigger browser origin-clean failures.
    if (canvas.classList.contains("dse-pixi-renderer")) {
      target.remove();
      return;
    }
    replaceCanvasWithSnapshot(canvas, target);
  });

  // Dynamic external content cannot be represented reliably in a static PNG.
  clone.querySelectorAll("audio").forEach((audio) => audio.remove());
  clone.querySelectorAll("video").forEach((video) => {
    const poster = video.getAttribute("poster");
    if (!poster) {
      throw new Error("This design contains a video without a poster image. Add a poster image before downloading PNG.");
    }
    const posterImage = document.createElement("img");
    posterImage.alt = "Video poster";
    posterImage.src = poster;
    copyComputedStyles(video, posterImage);
    video.replaceWith(posterImage);
  });

  if (clone.querySelector("iframe, object, embed")) {
    throw new Error("This design contains external embedded content that cannot be exported as a PNG. Replace it with an image.");
  }

  return clone;
}

async function inlineStudioMediaAssets(cloneRoot: HTMLElement): Promise<void> {
  const mediaLayers = Array.from(cloneRoot.querySelectorAll<HTMLElement>("[data-media-id]"));
  const uniqueIds = Array.from(new Set(mediaLayers
    .map((layer) => layer.dataset.mediaId?.trim() || "")
    .filter(Boolean)));
  const dataUrls = new Map<string, string>();

  await Promise.all(uniqueIds.map(async (mediaId) => {
    try {
      const blob = await mediaApi.exportImageBlob(mediaId);
      dataUrls.set(mediaId, await readBlobAsDataUrl(blob));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Studio Media could not load this image.";
      throw new Error(`PNG export could not load a private Studio Media image: ${message}`);
    }
  }));

  mediaLayers.forEach((layer) => {
    const mediaId = layer.dataset.mediaId?.trim();
    if (!mediaId) return;
    const dataUrl = dataUrls.get(mediaId);
    if (!dataUrl) throw new Error("PNG export could not resolve a Studio Media image. Refresh Media Library and retry.");

    layer.querySelectorAll<HTMLImageElement>("img").forEach((image) => {
      image.src = dataUrl;
      image.removeAttribute("srcset");
      image.removeAttribute("sizes");
      image.loading = "eager";
    });
    layer.querySelectorAll<SVGImageElement>("image").forEach((image) => {
      image.setAttribute("href", dataUrl);
      image.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", dataUrl);
    });
  });
}

async function inlineImageResources(
  cloneRoot: HTMLElement,
  resolveMediaUrl?: MediaUrlResolver,
): Promise<void> {
  const nodes = [cloneRoot, ...Array.from(cloneRoot.querySelectorAll<HTMLElement | SVGElement>("*"))];
  const cache = new Map<string, Promise<string>>();
  const inlineUrl = (url: string) => {
    const trimmed = url.trim();
    if (!trimmed || trimmed.startsWith("#")) return Promise.resolve(trimmed);
    if (DATA_OR_FRAGMENT.test(trimmed) && !/^data:image\/svg\+xml(?:[;,]|$)/i.test(trimmed)) return Promise.resolve(trimmed);
    if (!cache.has(trimmed)) cache.set(trimmed, fetchAsDataUrl(trimmed, resolveMediaUrl));
    return cache.get(trimmed) as Promise<string>;
  };

  await Promise.all(nodes.map(async (node) => {
    // Inline CSS url(...) not only in style="...", but also in SVG paint
    // attributes such as fill, filter, mask, clip-path and marker-start.
    for (const attribute of Array.from(node.attributes)) {
      if (/url\(/i.test(attribute.value)) {
        const inlined = await inlineCssResources(attribute.value, document.baseURI, resolveMediaUrl);
        node.setAttribute(attribute.name, inlined);
      }
    }

    if (node instanceof HTMLStyleElement) {
      node.textContent = await inlineCssResources(node.textContent || "", document.baseURI, resolveMediaUrl);
    }

    if (node instanceof HTMLImageElement) {
      const imageUrl = node.currentSrc || node.src || node.getAttribute("src") || "";
      if (imageUrl) node.src = await inlineUrl(imageUrl);
      node.removeAttribute("srcset");
      node.removeAttribute("sizes");
      node.loading = "eager";
    }

    if (node instanceof HTMLVideoElement) {
      const poster = node.getAttribute("poster");
      if (poster) node.setAttribute("poster", await inlineUrl(poster));
    }

    // SVG image, feImage and use may all load paint resources. Process their
    // hrefs generically; external links on ordinary <a> elements are ignored.
    if (node.namespaceURI === SVG_NS && ["image", "feimage", "use"].includes(node.localName.toLowerCase())) {
      const href = node.getAttribute("href") || node.getAttribute("xlink:href") || "";
      if (href && !DATA_OR_FRAGMENT.test(href)) {
        const dataUrl = await inlineUrl(href);
        node.setAttribute("href", dataUrl);
        node.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", dataUrl);
      }
    }

    // An iframe or active embed left after the Admin HTML preview has been
    // flattened would introduce a browser-controlled external paint source.
    if (node instanceof HTMLIFrameElement || node instanceof HTMLEmbedElement || node instanceof HTMLObjectElement) {
      throw new Error("An external embedded element is still present in this design. Replace it with an image before exporting.");
    }
  }));

  // Setting src/href is asynchronous. Wait for HTML images to decode before
  // serializing the SVG, otherwise Chrome can rasterize the old remote source.
  const images = Array.from(cloneRoot.querySelectorAll<HTMLImageElement>("img"));
  await Promise.all(images.map(async (image) => {
    if (!image.src) return;
    try {
      if (typeof image.decode === "function") await image.decode();
      else if (!image.complete) await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("An image could not be decoded for PNG export."));
      });
    } catch {
      throw new Error(`Export could not decode an image (${safeResourceLabel(image.src)}).`);
    }
  }));
}

function findUnresolvedPaintResources(root: HTMLElement): string[] {
  const unresolved = new Set<string>();
  const resourceAttributes = new Set(["src", "poster", "background", "data"]);
  const elements = [root, ...Array.from(root.querySelectorAll<HTMLElement | SVGElement>("*"))];

  for (const element of elements) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value;
      if (resourceAttributes.has(name) || (element.namespaceURI === SVG_NS &&
          ["image", "feimage", "use"].includes(element.localName.toLowerCase()) &&
          (name === "href" || name === "xlink:href"))) {
        const candidate = value.trim();
        if (candidate && !DATA_OR_FRAGMENT.test(candidate) && /^(?:https?:)?\/\//i.test(candidate)) {
          unresolved.add(safeResourceLabel(candidate));
        }
      }

      for (const match of value.matchAll(CSS_URL_PATTERN)) {
        const candidate = (match[2] ?? match[3] ?? "").trim().replace(/^['"]|['"]$/g, "");
        if (candidate && !DATA_OR_FRAGMENT.test(candidate) && /^(?:https?:)?\/\//i.test(candidate)) {
          unresolved.add(safeResourceLabel(candidate));
        }
      }
    }

    if (element instanceof HTMLStyleElement) {
      for (const match of (element.textContent || "").matchAll(CSS_URL_PATTERN)) {
        const candidate = (match[2] ?? match[3] ?? "").trim().replace(/^['"]|['"]$/g, "");
        if (candidate && !DATA_OR_FRAGMENT.test(candidate) && /^(?:https?:)?\/\//i.test(candidate)) {
          unresolved.add(safeResourceLabel(candidate));
        }
      }
    }
  }

  return Array.from(unresolved).slice(0, 8);
}

function downloadBlob(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
}

async function exportViaBackend(
  wrapper: HTMLElement,
  projectId: string,
  projectName: string,
  options: DesignExportOptions,
): Promise<void> {
  const markup = new XMLSerializer().serializeToString(wrapper);
  const blob = await exportApi.renderMarkup(projectId, markup, {
    format: options.format,
    scale: options.scale,
    ...(options.quality !== undefined ? { quality: options.quality } : {}),
  });
  const extension = options.format === "jpg" ? "jpg" : options.format;
  downloadBlob(blob, `${safeFilename(projectName)}.${extension}`);
  console.info("[ApniStudio Export] Backend Chromium screenshot completed.", {
    format: options.format,
    scale: options.scale,
    provider: "backend-playwright",
  });
}

function shouldUseBackend(options: DesignExportOptions): options is DesignExportOptions & { projectId: string } {
  return Boolean(options.projectId?.trim()) && options.provider !== "browser";
}

export async function exportDesignArtboard(
  artboard: HTMLElement,
  projectName: string,
  width: number,
  height: number,
  layers: readonly Record<string, unknown>[] = [],
  options: DesignExportOptions = { format: "png", scale: 1 },
): Promise<void> {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error("The design canvas has invalid dimensions.");
  }

  if ("fonts" in document && document.fonts?.ready) await document.fonts.ready;

  const scale = options.scale;
  const format: ExportFormat = options.format;
  const outputWidth = Math.round(width * scale);
  const outputHeight = Math.round(height * scale);
  if (outputWidth > 16_384 || outputHeight > 16_384 || outputWidth * outputHeight > 100_000_000) {
    throw new Error("This browser export is too large for a safe canvas allocation. Reduce the export scale or use the Backend renderer when it is enabled.");
  }
  const quality = Math.max(0.5, Math.min(1, options.quality ?? 0.92));
  const mimeType = format === "jpg" ? "image/jpeg" : format === "webp" ? "image/webp" : "image/png";
  const extension = format === "jpg" ? "jpg" : format;

  const clone = prepareCloneForExport(artboard);
  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;

  // Resolve assets from the saved Design Document first. DOM-only markers are
  // not authoritative: old designs and nested platform elements may not carry them.
  const assetManifest = await inlineDocumentExportAssets(clone, layers);

  // Keep the owner-scoped URL lookup as a compatibility path for CSS/SVG refs
  // that exist in markup but are not represented as direct layer properties.
  const mediaUrlLookup = await buildMediaUrlLookup();
  const resolveMediaUrl = await createMediaUrlResolver(mediaUrlLookup);
  if (layers.length === 0) await inlineStudioMediaAssets(clone);
  await inlineImageResources(clone, resolveMediaUrl);

  const unresolved = findUnresolvedPaintResources(clone);
  console.info("[ApniStudio Export] Export preflight complete.", {
    format, scale, privateAssetsResolved: assetManifest.resolvedMedia,
    privateAssetsMissing: assetManifest.unresolvedMedia, unresolvedPaintResources: unresolved.length,
  });
  if (unresolved.length) {
    throw new Error(`Export found paint resources that were not inlined: ${unresolved.join(", ")}. Add private files to Studio Media Library or ensure external hosts allow CORS.`);
  }

  const wrapper = document.createElementNS(XHTML_NS, "div");
  wrapper.setAttribute("xmlns", XHTML_NS);
  wrapper.setAttribute("class", "dse-editor-page");
  wrapper.setAttribute("style", `position:relative;width:${width}px;height:${height}px;margin:0;padding:0;overflow:hidden;background:transparent;`);
  const editorRoot = artboard.closest<HTMLElement>(".dse-editor-page");
  const editorTheme = editorRoot?.getAttribute("data-theme");
  if (editorTheme) wrapper.setAttribute("data-theme", editorTheme);
  if (editorRoot) {
    const rootStyle = window.getComputedStyle(editorRoot);
    for (let index = 0; index < rootStyle.length; index += 1) {
      const property = rootStyle.item(index);
      if (property.startsWith("--dse-")) wrapper.style.setProperty(property, rootStyle.getPropertyValue(property));
    }
  }

  const style = document.createElementNS(XHTML_NS, "style");
  const styleChunks = await stylesheetText();
  const inlinedStyles = await Promise.all(styleChunks.map((chunk) =>
    inlineCssResources(chunk.cssText, chunk.baseUrl, resolveMediaUrl),
  ));
  style.textContent = inlinedStyles.join("\n");
  wrapper.appendChild(style);
  wrapper.appendChild(clone);

  // Explicit backend mode skips the fragile SVG foreignObject -> Image -> Canvas
  // path entirely. Auto mode still tries the browser renderer first.
  if (options.provider === "backend" && shouldUseBackend(options)) {
    await exportViaBackend(wrapper, options.projectId, projectName, options);
    return;
  }

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("xmlns", SVG_NS);
  svg.setAttribute("width", String(outputWidth));
  svg.setAttribute("height", String(outputHeight));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const foreignObject = document.createElementNS(SVG_NS, "foreignObject");
  foreignObject.setAttribute("x", "0");
  foreignObject.setAttribute("y", "0");
  foreignObject.setAttribute("width", String(width));
  foreignObject.setAttribute("height", String(height));
  foreignObject.appendChild(wrapper);
  svg.appendChild(foreignObject);

  const svgBlob = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);
  try {
    const image = new Image();
    image.decoding = "async";
    try {
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error("Image rendering timed out. Try again after the canvas finishes loading.")), 20_000);
        image.onload = () => { window.clearTimeout(timeout); resolve(); };
        image.onerror = () => { window.clearTimeout(timeout); reject(new Error("The browser SVG renderer could not load this artboard.")); };
        image.src = svgUrl;
      });
    } catch (browserRenderError) {
      if (shouldUseBackend(options)) {
        console.warn("[ApniStudio Export] Browser SVG renderer failed; falling back to Backend Chromium.", browserRenderError);
        await exportViaBackend(wrapper, options.projectId, projectName, options);
        return;
      }
      throw browserRenderError;
    }

    const canvas = document.createElement("canvas");
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const context = canvas.getContext("2d", { alpha: format !== "jpg" });
    if (!context) throw new Error("Your browser could not create an export canvas.");
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (format === "jpg") {
      context.fillStyle = options.backgroundColor || "#FFFFFF";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    // Fail here with a useful resource message instead of exposing the raw
    // HTMLCanvasElement.toBlob SecurityError to the user.
    try {
      context.getImageData(0, 0, 1, 1);
    } catch {
      const remaining = findUnresolvedPaintResources(clone);
      const mediaMarkers = clone.querySelectorAll("[data-media-id]").length;
      const imageCount = clone.querySelectorAll("img, image, feImage").length;
      console.error("[ApniStudio Export] Browser canvas is not origin-clean after asset inlining.", {
        unresolvedPaintResources: remaining,
        studioMediaMarkers: mediaMarkers,
        imageNodes: imageCount,
        hint: "Use the Backend Chromium screenshot provider; it captures the rendered DOM compositor output and does not read pixels back through HTMLCanvasElement.",
      });

      if (shouldUseBackend(options)) {
        console.info("[ApniStudio Export] Sending the self-contained artboard to Backend Chromium fallback.");
        await exportViaBackend(wrapper, options.projectId, projectName, options);
        return;
      }

      const detail = remaining.length
        ? ` Remaining external references: ${remaining.join(", ")}.`
        : " The browser marked an embedded resource as cross-origin even though no remote paint URL remains in the cloned DOM.";
      throw new Error(`Browser export was blocked by a cross-origin resource.${detail} Enable Backend Chromium export to finish this download.`);
    }

    let png: Blob;
    try {
      png = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error(`The browser could not create the ${format.toUpperCase()} file.`));
              return;
            }
            if (blob.type !== mimeType) {
              reject(new Error(`${format.toUpperCase()} export is not supported by this browser. Try PNG instead.`));
              return;
            }
            resolve(blob);
          },
          mimeType,
          format === "png" ? undefined : quality,
        );
      });
    } catch (blobError) {
      if (shouldUseBackend(options)) {
        console.warn("[ApniStudio Export] Browser encoder failed; falling back to Backend Chromium.", blobError);
        await exportViaBackend(wrapper, options.projectId, projectName, options);
        return;
      }
      throw new Error(`The browser blocked ${format.toUpperCase()} creation. Enable Backend Chromium export or retry with a clean asset.`);
    }
    downloadBlob(png, `${safeFilename(projectName)}.${extension}`);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

/** Backward-compatible PNG entry point for older Editor integrations. */
export async function exportDesignArtboardToPng(
  artboard: HTMLElement,
  projectName: string,
  width: number,
  height: number,
): Promise<void> {
  return exportDesignArtboard(artboard, projectName, width, height, [], { format: "png", scale: 1 });
}

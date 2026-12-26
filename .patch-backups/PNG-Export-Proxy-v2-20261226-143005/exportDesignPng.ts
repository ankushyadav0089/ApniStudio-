import { mediaApi } from "../../../services/mediaApi";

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

function stylesheetText(): string {
  const chunks: string[] = [];

  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) chunks.push(rule.cssText);
    } catch {
      // Some cross-origin stylesheets deny CSSOM access. Computed styles are
      // copied inline on the artwork nodes below.
    }
  }

  return chunks.join("\n");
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

async function fetchAsDataUrl(url: string): Promise<string> {
  const trimmed = url.trim();
  if (!trimmed || DATA_OR_FRAGMENT.test(trimmed)) return trimmed;

  const { resourceUrl, fragment } = splitUrlFragment(trimmed);
  if (!resourceUrl) return trimmed;

  const response = await fetchResource(resourceUrl);
  const dataUrl = await readBlobAsDataUrl(await response.blob());
  return `${dataUrl}${fragment}`;
}

async function fetchCssText(url: string): Promise<string> {
  const response = await fetchResource(url);
  return response.text();
}

async function inlineCssResources(cssText: string, depth = 0): Promise<string> {
  if (depth > 4) throw new Error("PNG export stopped because CSS imports are nested too deeply.");

  let nextCss = cssText;
  const importMatches = Array.from(cssText.matchAll(CSS_IMPORT_PATTERN));
  for (const match of importMatches) {
    const fullMatch = match[0];
    const importedUrl = (match[2] ?? match[3] ?? match[5] ?? "").trim();
    const mediaQuery = (match[6] ?? "").trim();
    if (!importedUrl || DATA_OR_FRAGMENT.test(importedUrl)) continue;

    const importedCss = await fetchCssText(importedUrl);
    const inlinedCss = await inlineCssResources(importedCss, depth + 1);
    const replacement = mediaQuery ? `@media ${mediaQuery}{${inlinedCss}}` : inlinedCss;
    nextCss = nextCss.replace(fullMatch, replacement);
  }

  const urlMatches = Array.from(nextCss.matchAll(CSS_URL_PATTERN));
  for (const match of urlMatches) {
    const fullMatch = match[0];
    const resourceUrl = (match[2] ?? match[3] ?? "").trim().replace(/^['"]|['"]$/g, "");
    if (!resourceUrl || DATA_OR_FRAGMENT.test(resourceUrl) || /^var\(/i.test(resourceUrl)) continue;

    const dataUrl = await fetchAsDataUrl(resourceUrl);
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
    if (target) replaceCanvasWithSnapshot(canvas, target);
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

async function inlineImageResources(cloneRoot: HTMLElement): Promise<void> {
  const nodes = [cloneRoot, ...Array.from(cloneRoot.querySelectorAll<HTMLElement | SVGElement>("*"))];
  const cache = new Map<string, Promise<string>>();
  const inlineUrl = (url: string) => {
    const trimmed = url.trim();
    if (!trimmed || DATA_OR_FRAGMENT.test(trimmed)) return Promise.resolve(trimmed);
    if (!cache.has(trimmed)) cache.set(trimmed, fetchAsDataUrl(trimmed));
    return cache.get(trimmed) as Promise<string>;
  };

  await Promise.all(nodes.map(async (node) => {
    const styleAttribute = node.getAttribute("style");
    if (styleAttribute && /url\(/i.test(styleAttribute)) {
      node.setAttribute("style", await inlineCssResources(styleAttribute));
    }

    if (node instanceof HTMLStyleElement) {
      node.textContent = await inlineCssResources(node.textContent || "");
    }

    if (node instanceof HTMLImageElement) {
      const imageUrl = node.currentSrc || node.src || node.getAttribute("src") || "";
      if (imageUrl) node.src = await inlineUrl(imageUrl);
      node.removeAttribute("srcset");
      node.removeAttribute("sizes");
      node.loading = "eager";
    }

    if (node instanceof SVGImageElement || (node.namespaceURI === SVG_NS && node.localName.toLowerCase() === "use")) {
      const href = node.getAttribute("href") || node.getAttribute("xlink:href") ||
        (node instanceof SVGImageElement ? node.href.baseVal : "");
      if (href) {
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

export async function exportDesignArtboardToPng(
  artboard: HTMLElement,
  projectName: string,
  width: number,
  height: number,
): Promise<void> {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error("The design canvas has invalid dimensions.");
  }

  if ("fonts" in document && document.fonts?.ready) await document.fonts.ready;

  const clone = prepareCloneForExport(artboard);
  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;

  // Private Cloudinary assets are fetched through our authenticated, owner-scoped
  // Backend endpoint first. This avoids browser CORS restrictions on authenticated
  // Cloudinary delivery URLs and never exposes the Cloudinary API secret.
  await inlineStudioMediaAssets(clone);
  await inlineImageResources(clone);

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
  style.textContent = await inlineCssResources(stylesheetText());
  wrapper.appendChild(style);
  wrapper.appendChild(clone);

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("xmlns", SVG_NS);
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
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
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error("PNG rendering timed out. Try again after the canvas finishes loading.")), 20_000);
      image.onload = () => { window.clearTimeout(timeout); resolve(); };
      image.onerror = () => { window.clearTimeout(timeout); reject(new Error("The design could not be rendered as an image. An element or browser feature may not support SVG image export.")); };
      image.src = svgUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not create an export canvas.");
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    // Fail here with a useful resource message instead of exposing the raw
    // HTMLCanvasElement.toBlob SecurityError to the user.
    try {
      context.getImageData(0, 0, 1, 1);
    } catch {
      throw new Error("PNG export is still blocked by a cross-origin asset. Re-upload the image to Studio Media Library and retry; external hosts must allow CORS for browser export.");
    }

    let png: Blob;
    try {
      png = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The browser could not create the PNG file.")), "image/png");
      });
    } catch {
      throw new Error("The browser blocked PNG creation because an external resource tainted the canvas. Re-upload the affected image to Studio Media Library and retry.");
    }
    downloadBlob(png, `${safeFilename(projectName)}.png`);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

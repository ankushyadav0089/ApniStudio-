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

function stylesheetText(): string {
  const chunks: string[] = [];

  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = sheet.cssRules;
      for (const rule of Array.from(rules)) chunks.push(rule.cssText);
    } catch {
      // Cross-origin stylesheets (for example Google Fonts) can deny CSSOM access.
      // Computed styles are also copied inline below, so one blocked sheet must
      // not prevent the rest of the design from exporting.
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

  // Export a still image, not the moving editor preview or an active text caret.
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
    reader.onerror = () => reject(new Error("Could not read an image asset for export."));
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Could not convert an image asset for export."));
        return;
      }
      resolve(reader.result);
    };
    reader.readAsDataURL(blob);
  });
}

async function fetchAsDataUrl(url: string): Promise<string> {
  const trimmed = url.trim();
  if (!trimmed || /^(data:|#)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("blob:")) {
    // Object URLs are same-origin resources; fetching them keeps the export self-contained.
  } else if (!/^https?:/i.test(trimmed) && !trimmed.startsWith("/")) {
    return trimmed;
  }

  let response: Response;
  try {
    response = await fetch(trimmed, { mode: "cors", credentials: "omit" });
  } catch {
    throw new Error(`An image could not be included in the PNG export. Check that its host allows CORS: ${trimmed}`);
  }
  if (!response.ok) {
    throw new Error(`An image returned HTTP ${response.status} during export: ${trimmed}`);
  }
  return readBlobAsDataUrl(await response.blob());
}

function extractCssUrls(value: string): string[] {
  const matches: string[] = [];
  const pattern = /url\((?:\s*["']?)(.*?)(?:["']?\s*)\)/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(value))) {
    const url = match[1]?.trim();
    if (url) matches.push(url);
  }
  return matches;
}

async function inlineImageResources(cloneRoot: HTMLElement): Promise<void> {
  const cloneNodes = [cloneRoot, ...Array.from(cloneRoot.querySelectorAll<HTMLElement | SVGElement>("*"))];
  const dataUrlCache = new Map<string, string>();

  const inlineUrl = async (url: string): Promise<string> => {
    if (!dataUrlCache.has(url)) dataUrlCache.set(url, await fetchAsDataUrl(url));
    return dataUrlCache.get(url) as string;
  };

  const operations: Promise<void>[] = [];
  cloneNodes.forEach((cloneNode) => {
    if (cloneNode instanceof HTMLImageElement) {
      const imageUrl = cloneNode.currentSrc || cloneNode.src;
      if (imageUrl) {
        operations.push(inlineUrl(imageUrl).then((dataUrl) => {
          cloneNode.src = dataUrl;
          cloneNode.removeAttribute("srcset");
          cloneNode.removeAttribute("sizes");
          cloneNode.loading = "eager";
        }));
      }
    }

    if (cloneNode instanceof SVGImageElement) {
      const imageUrl = cloneNode.href.baseVal || cloneNode.getAttribute("xlink:href") || "";
      if (imageUrl) {
        operations.push(inlineUrl(imageUrl).then((dataUrl) => {
          cloneNode.setAttribute("href", dataUrl);
          cloneNode.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", dataUrl);
        }));
      }
    }

    const cloneStyle = (cloneNode as HTMLElement | SVGElement).style;
    const imageProperties = ["background-image", "mask-image", "-webkit-mask-image", "border-image-source"];
    for (const property of imageProperties) {
      const cssValue = cloneStyle.getPropertyValue(property);
      const urls = extractCssUrls(cssValue);
      if (!urls.length) continue;
      operations.push(Promise.all(urls.map(async (url) => [url, await inlineUrl(url)] as const)).then((replacements) => {
        let nextValue = cssValue;
        for (const [url, dataUrl] of replacements) {
          nextValue = nextValue.split(url).join(dataUrl);
        }
        cloneStyle.setProperty(property, nextValue);
      }));
    }
  });

  await Promise.all(operations);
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
    throw new Error("This design contains an external video/website embed. Replace it with an image or poster before downloading PNG; external embeds cannot be captured reliably.");
  }
}

function prepareCloneForExport(source: HTMLElement): HTMLElement {
  const clone = source.cloneNode(true) as HTMLElement;
  copyComputedStyles(source, clone);
  flattenSandboxedHtmlIframes(source, clone);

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

  clone.querySelectorAll(REMOVE_FROM_EXPORT).forEach((node) => node.remove());

  // Selection/hover affordances are editor UI, not part of the artwork.
  clone.querySelectorAll(".is-selected, .is-locked, .is-hovered").forEach((node) => {
    node.classList.remove("is-selected", "is-locked", "is-hovered");
  });

  // If the user is editing text inline, export the text currently in the field.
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

  // The artboard is exported at document dimensions, independent of editor zoom.
  clone.style.setProperty("position", "relative", "important");
  clone.style.setProperty("left", "0", "important");
  clone.style.setProperty("top", "0", "important");
  clone.style.setProperty("transform", "none", "important");
  clone.style.setProperty("transform-origin", "top left", "important");
  clone.style.setProperty("box-shadow", "none", "important");
  clone.style.setProperty("margin", "0", "important");
  clone.style.setProperty("overflow", "hidden", "important");
  clone.style.setProperty("pointer-events", "none", "important");

  // Preserve the live Pixi canvas bitmap when the canvas has visual content.
  const sourceCanvases = Array.from(source.querySelectorAll("canvas"));
  const clonedCanvases = Array.from(clone.querySelectorAll("canvas"));
  sourceCanvases.forEach((canvas, index) => {
    const target = clonedCanvases[index];
    if (!target) return;
    target.width = canvas.width;
    target.height = canvas.height;
    try {
      const context = target.getContext("2d");
      if (context) context.drawImage(canvas, 0, 0);
    } catch {
      // A tainted third-party canvas is not allowed to break the full export.
    }
  });

  return clone;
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

  if ("fonts" in document && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const clone = prepareCloneForExport(artboard);
  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;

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
      if (property.startsWith("--dse-")) {
        wrapper.style.setProperty(property, rootStyle.getPropertyValue(property));
      }
    }
  }

  const style = document.createElementNS(XHTML_NS, "style");
  style.textContent = `${stylesheetText()}\n*,*::before,*::after{animation:none !important;transition:none !important;caret-color:transparent !important;}`;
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
    context.clearRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The browser could not create the PNG file.")), "image/png");
    });
    downloadBlob(png, `${safeFilename(projectName)}.png`);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

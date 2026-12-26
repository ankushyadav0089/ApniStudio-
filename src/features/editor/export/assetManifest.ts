import { mediaApi, type StudioMediaAsset } from "../../../services/mediaApi";
import type { ExportAssetAuditItem, ExportAssetManifest, ExportAssetReference } from "./types";

type DesignLayerRecord = Record<string, unknown>;

const URL_VALUE_PATTERN = /^(?:https?:\/\/|blob:|data:|\/)/i;
const CSS_URL_PATTERN = /url\(\s*(?:(['"])(.*?)\1|([^)]*?))\s*\)/gi;

type ResolvedAssets = {
  manifest: ExportAssetManifest;
  byLayerId: Map<string, string>;
  byNormalizedUrl: Map<string, string>;
};

function normalizeUrl(value: string): string | null {
  try {
    const parsed = new URL(value, document.baseURI);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return `${parsed.hostname.toLowerCase()}${parsed.pathname}`;
  } catch {
    return null;
  }
}

function addUrl(target: Set<string>, value: string): void {
  const trimmed = value.trim();
  if (URL_VALUE_PATTERN.test(trimmed)) target.add(trimmed);
  for (const match of trimmed.matchAll(CSS_URL_PATTERN)) {
    const candidate = (match[2] ?? match[3] ?? "").trim().replace(/^['"]|['"]$/g, "");
    if (URL_VALUE_PATTERN.test(candidate)) target.add(candidate);
  }
}

function collectSourceUrls(value: unknown, key = "", depth = 0, output = new Set<string>()): Set<string> {
  if (depth > 7 || value == null) return output;
  if (typeof value === "string") {
    if (/(url|src|href|image|poster|asset|background|markup|html|css|code)/i.test(key)) addUrl(output, value);
    return output;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectSourceUrls(item, key, depth + 1, output));
    return output;
  }
  if (typeof value === "object") {
    for (const [childKey, childValue] of Object.entries(value as Record<string, unknown>)) {
      collectSourceUrls(childValue, childKey, depth + 1, output);
    }
  }
  return output;
}

export function buildExportAssetReferences(layers: readonly DesignLayerRecord[]): ExportAssetReference[] {
  const references: ExportAssetReference[] = [];
  for (const layer of layers) {
    const layerId = typeof layer.id === "string" ? layer.id : "unknown-layer";
    const sourceUrls = Array.from(collectSourceUrls(layer));
    const mediaId = typeof layer.mediaId === "string" && layer.mediaId.trim() ? layer.mediaId.trim() : undefined;
    const primaryUrls = [layer.imageUrl, layer.imageFillUrl]
      .filter((value): value is string => typeof value === "string" && URL_VALUE_PATTERN.test(value.trim()))
      .map((value) => value.trim());
    const hasInline = sourceUrls.some((url) => /^(?:data:|blob:)/i.test(url));
    references.push({
      layerId,
      ...(mediaId ? { mediaId } : {}),
      sourceUrls,
      primaryUrls,
      isSingleImageLayer: layer.visual === "image",
      kind: mediaId ? "studio-media" : hasInline ? "data" : sourceUrls.some((url) => /^blob:/i.test(url)) ? "blob" : "external",
    });
  }
  return references;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The browser could not read a private Studio Media image."));
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("The browser could not convert a Studio Media image for export."));
        return;
      }
      resolve(reader.result);
    };
    reader.readAsDataURL(blob);
  });
}

async function resolveManifest(layers: readonly DesignLayerRecord[]): Promise<ResolvedAssets> {
  const references = buildExportAssetReferences(layers);
  const byLayerId = new Map<string, string>();
  const byNormalizedUrl = new Map<string, string>();
  const audit: ExportAssetAuditItem[] = [];

  const needsLegacyLookup = references.some((reference) =>
    reference.sourceUrls.some((url) => /^https?:/i.test(url)),
  );
  let libraryAssets: StudioMediaAsset[] = [];
  if (needsLegacyLookup) {
    try {
      libraryAssets = await mediaApi.list();
    } catch (error) {
      console.warn("[ApniStudio Export] Private Media lookup was unavailable; explicit media IDs will still be resolved.", error);
    }
  }

  const libraryByUrl = new Map<string, StudioMediaAsset>();
  libraryAssets.forEach((asset) => {
    const key = normalizeUrl(asset.url);
    if (key) libraryByUrl.set(key, asset);
  });

  const mediaIds = new Set<string>();
  const mediaIdByLayer = new Map<string, string>();
  const sourcesByMediaId = new Map<string, Set<string>>();
  const addMediaSource = (mediaId: string, source: string) => {
    mediaIds.add(mediaId);
    const sources = sourcesByMediaId.get(mediaId) ?? new Set<string>();
    sources.add(source);
    sourcesByMediaId.set(mediaId, sources);
  };

  for (const reference of references) {
    if (reference.mediaId) {
      // Only a native image layer may apply its explicit mediaId to every image
      // descendant. Platform/HTML elements can contain several unrelated images.
      if (reference.isSingleImageLayer) mediaIdByLayer.set(reference.layerId, reference.mediaId);
      const associatedUrls = reference.primaryUrls.length
        ? reference.primaryUrls
        : reference.sourceUrls.length === 1 ? reference.sourceUrls : [];
      associatedUrls.forEach((source) => addMediaSource(reference.mediaId!, source));
      // Resolve any additional URLs independently below only when the URL
      // actually matches a Media Library record.
      for (const source of reference.sourceUrls) {
        const key = normalizeUrl(source);
        const asset = key ? libraryByUrl.get(key) : undefined;
        if (asset && asset.id !== reference.mediaId) addMediaSource(asset.id, source);
      }
      continue;
    }

    // Legacy documents did not persist mediaId on every image. Match each URL
    // individually so multiple images in one HTML/platform layer never get
    // accidentally replaced with the same first Media Library asset.
    for (const source of reference.sourceUrls) {
      const key = normalizeUrl(source);
      const asset = key ? libraryByUrl.get(key) : undefined;
      if (asset) {
        addMediaSource(asset.id, source);
      } else {
        audit.push({
          layerId: reference.layerId,
          source,
          resolution: /^(?:data:|blob:)/i.test(source) ? "resolved" : "cors-required",
          method: /^(?:data:|blob:)/i.test(source) ? "inline" : "browser-cors",
        });
      }
    }
  }

  const resolvedById = new Map<string, string>();
  await Promise.all(Array.from(mediaIds).map(async (mediaId) => {
    try {
      const blob = await mediaApi.exportImageBlob(mediaId);
      const dataUrl = await readBlobAsDataUrl(blob);
      resolvedById.set(mediaId, dataUrl);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Private media could not be resolved.";
      throw new Error(`Export asset ${mediaId} could not be resolved: ${message}`);
    }
  }));

  for (const [mediaId, dataUrl] of resolvedById) {
    for (const source of sourcesByMediaId.get(mediaId) ?? []) {
      const key = normalizeUrl(source);
      if (key) byNormalizedUrl.set(key, dataUrl);
    }
    audit.push({ source: `media:${mediaId}`, layerId: "document", resolution: "resolved", method: "studio-media-proxy" });
  }
  for (const [layerId, mediaId] of mediaIdByLayer) {
    const dataUrl = resolvedById.get(mediaId);
    if (dataUrl) byLayerId.set(layerId, dataUrl);
    else audit.push({ layerId, source: `media:${mediaId}`, resolution: "missing", method: "unresolved" });
  }

  return {
    manifest: {
      references,
      resolvedMedia: resolvedById.size,
      unresolvedMedia: audit.filter((item) => item.resolution === "missing").length,
      audit,
    },
    byLayerId,
    byNormalizedUrl,
  };
}

function replaceCssUrls(value: string, replaceUrl: (candidate: string) => string): string {
  return value.replace(CSS_URL_PATTERN, (full, _quote: string | undefined, quoted: string | undefined, unquoted: string | undefined) => {
    const candidate = (quoted ?? unquoted ?? "").trim().replace(/^['"]|['"]$/g, "");
    if (!candidate) return full;
    const next = replaceUrl(candidate);
    return `url("${next.replace(/"/g, "%22")}")`;
  });
}

export async function inlineDocumentExportAssets(
  cloneRoot: HTMLElement,
  layers: readonly DesignLayerRecord[],
): Promise<ExportAssetManifest> {
  const resolved = await resolveManifest(layers);
  const replaceUrl = (value: string) => {
    const key = normalizeUrl(value);
    return key ? resolved.byNormalizedUrl.get(key) ?? value : value;
  };

  const nodes = [cloneRoot, ...Array.from(cloneRoot.querySelectorAll<HTMLElement | SVGElement>("*"))];
  for (const node of nodes) {
    const layerId = node.getAttribute("data-dse-layer-id") || undefined;
    if (layerId) {
      const dataUrl = resolved.byLayerId.get(layerId);
      if (dataUrl) {
        node.querySelectorAll<HTMLImageElement>("img").forEach((image) => {
          image.src = dataUrl;
          image.removeAttribute("srcset");
          image.removeAttribute("sizes");
          image.loading = "eager";
        });
        node.querySelectorAll<SVGImageElement>("image").forEach((image) => {
          if (image.getAttribute("href") || image.getAttribute("xlink:href")) {
            image.setAttribute("href", dataUrl);
            image.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", dataUrl);
          }
        });
      }
    }

    for (const attribute of Array.from(node.attributes)) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value;
      if (["src", "href", "xlink:href", "poster"].includes(name)) {
        const next = replaceUrl(value);
        if (next !== value) node.setAttribute(attribute.name, next);
      } else if (name === "style" && /url\(/i.test(value)) {
        node.setAttribute(attribute.name, replaceCssUrls(value, replaceUrl));
      }
    }

    if (node instanceof HTMLStyleElement && node.textContent && /url\(/i.test(node.textContent)) {
      node.textContent = replaceCssUrls(node.textContent, replaceUrl);
    }
  }

  console.info("[ApniStudio Export] Document asset manifest prepared.", {
    layerCount: layers.length,
    references: resolved.manifest.references.length,
    privateAssetsResolved: resolved.manifest.resolvedMedia,
    privateAssetsMissing: resolved.manifest.unresolvedMedia,
    unresolvedExternalReferences: resolved.manifest.audit.filter((item) => item.resolution === "cors-required").length,
  });

  return resolved.manifest;
}

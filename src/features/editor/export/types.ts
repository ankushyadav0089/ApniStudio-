export type ExportFormat = "png" | "jpg" | "webp";
export type ExportScale = 1 | 2 | 3;
export type ExportProvider = "browser" | "backend" | "auto";

export type DesignExportOptions = {
  format: ExportFormat;
  scale: ExportScale;
  quality?: number;
  backgroundColor?: string;
  provider?: ExportProvider;
  /** Required for the authenticated server screenshot fallback. */
  projectId?: string;
};

export type ExportAssetKind = "studio-media" | "external" | "data" | "blob";

export type ExportAssetReference = {
  layerId: string;
  mediaId?: string;
  sourceUrls: string[];
  /** Direct layer image fills that may be associated with layer.mediaId. */
  primaryUrls: string[];
  /** Whether this layer represents one image rather than a multi-asset embed. */
  isSingleImageLayer: boolean;
  kind: ExportAssetKind;
};

export type ExportAssetAuditItem = {
  layerId: string;
  source: string;
  resolution: "resolved" | "cors-required" | "missing";
  method: "studio-media-proxy" | "browser-cors" | "inline" | "unresolved";
};

export type ExportAssetManifest = {
  references: ExportAssetReference[];
  resolvedMedia: number;
  unresolvedMedia: number;
  audit: ExportAssetAuditItem[];
};

export type ExportRenderRequest = {
  projectId: string;
  format: ExportFormat;
  scale: ExportScale;
  quality?: number;
};

export type ExportRenderResult = {
  blob: Blob;
  filename: string;
  provider: Exclude<ExportProvider, "auto">;
};

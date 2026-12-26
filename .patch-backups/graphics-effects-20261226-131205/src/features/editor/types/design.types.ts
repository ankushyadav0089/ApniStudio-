export type TextAlign = "left" | "center" | "right";
export type DrawingTool = "select" | "pencil" | "pen" | "line" | "signature";
export type DrawingLayerInput = {
  tool: Exclude<DrawingTool, "select">;
  pathData: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  strokeWidth: number;
  lineStart?: { x: number; y: number };
  lineEnd?: { x: number; y: number };
};
export type TextFillMode = "solid" | "gradient" | "image";
export type GradientStop = { color: string; position: number };
export type CanvasBackgroundFill = {
  type: "solid" | "linear" | "radial";
  colors: GradientStop[];
  angle: number;
};
export type TextAnimation = "none" | "fade" | "rise" | "pop" | "bounce" | "typewriter" | "slide-left" | "slide-right" | "shift" | "block" | "burst" | "roll" | "blur" | "zoom" | "spread" | "clarify";
export type TextTransform = "none" | "uppercase" | "lowercase";
export type DynamicTextType = "page-number" | "current-date" | "project-name";

export type DesignTextLayer = Record<string, unknown> & {
  id: string;
  type: "text";
  name: string;
  text: string;
  x: number;
  y: number;
  width: number;
  fontFamily: string;
  fontSize: number;
  color: string;
  fontWeight: number;
  fontStyle: "normal" | "italic";
  textDecoration: "none" | "underline";
  textAlign: TextAlign;
  opacity: number;
  locked?: boolean;
  aspectLocked?: boolean;
  rotation?: number;
  flipX?: boolean;
  flipY?: boolean;
  dynamicType?: DynamicTextType;
  fillMode?: TextFillMode;
  gradientStart?: string;
  gradientEnd?: string;
  gradientType?: "linear" | "radial";
  gradientStops?: GradientStop[];
  gradientAngle?: number;
  imageFillUrl?: string;
  outlineEnabled?: boolean;
  outlineColor?: string;
  outlineWidth?: number;
  shadowEnabled?: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  shadowX?: number;
  shadowY?: number;
  glowEnabled?: boolean;
  glowColor?: string;
  glowBlur?: number;
  letterSpacing?: number;
  lineHeight?: number;
  textTransform?: TextTransform;
  animation?: TextAnimation;
  animationDuration?: number;
  animationDelay?: number;
};

export type TextPreset = {
  label: string;
  defaultText: string;
  sizeFactor: number;
  weight: number;
  dynamicType?: DynamicTextType;
};

export type CropInsets = { top: number; right: number; bottom: number; left: number };

export type EraserStroke = {
  /** Normalized image-local points (0..1) and brush width relative to the image's shorter side. */
  points: Array<{ x: number; y: number }>;
  size: number;
};

export type DesignElementLayer = Record<string, unknown> & {
  id: string;
  type: "element";
  name: string;
  category: string;
  visual: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  opacity: number;
  rotation: number;
  flipX?: boolean;
  flipY?: boolean;
  cornerRadius?: number;
  cropInsets?: CropInsets;
  locked: boolean;
  aspectLocked: boolean;
  fillMode?: TextFillMode;
  gradientType?: "linear" | "radial";
  gradientStart?: string;
  gradientEnd?: string;
  gradientStops?: GradientStop[];
  gradientAngle?: number;
  eraserStrokes?: EraserStroke[];
  /** SVG path data for user-created pencil, pen, line and signature strokes. */
  pathData?: string;
  drawingTool?: Exclude<DrawingTool, "select">;
  lineStart?: { x: number; y: number };
  lineEnd?: { x: number; y: number };
  animation?: "float" | "pulse" | "spin" | "shimmer" | "bounce";
  /** Cloudinary-backed image data for uploaded image layers. */
  imageUrl?: string;
  mediaId?: string;
  imageFit?: "contain" | "cover";
  /** Published platform element identity and renderer metadata. */
  platformElementId?: string;
  platformCategoryKey?: string;
  platformRenderType?: string;
  platformSourceUrl?: string;
  platformPosterUrl?: string;
  platformSourceFormat?: string;
  platformSourceMimeType?: string;
  platformSourceLanguage?: string;
  platformSourceCode?: string;
  platformSourceCss?: string;
  platformSourceData?: unknown;
  platformSourceConfig?: Record<string, unknown>;
  platformDefaultProps?: Record<string, unknown>;
  platformEditSchema?: { version?: number; properties?: Array<Record<string, unknown>> };
  platformVersionNumber?: number;
};

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type DragEvent as ReactDragEvent,
} from "react";
import { Application } from "pixi.js";
import { Copy, Layers3, Lock, MoreHorizontal, RotateCw, Trash2, Unlock } from "lucide-react";
import type { CanvasBackgroundFill, DesignTextLayer, DesignElementLayer, EraserStroke, TextPreset, DrawingLayerInput, DrawingTool } from "../../types/design.types";
import type { ElementAsset } from "../../elements/elementLibrary";
import ImageLayerVisual from "./ImageLayerVisual";
import PlatformElementVisual from "./PlatformElementVisual";
import "./DesignCanvas.css";

type DesignCanvasProps = {
  width: number;
  height: number;
  backgroundColor: string;
  backgroundFill?: CanvasBackgroundFill;
  projectName: string;
  zoom: number;
  /** Screen-space pan offset in pixels. Desktop keeps this at zero. */
  pan?: { x: number; y: number };
  onPanChange?: (pan: { x: number; y: number }) => void;
  onZoomChange?: (zoom: number) => void;
  textLayers: DesignTextLayer[];
  elementLayers: DesignElementLayer[];
  /** Layer ids in document order, from back to front. */
  layerOrder: string[];
  selectedLayerId: string | null;
  selectedLayerIds: string[];
  onSelectLayer: (id: string) => void;
  onSelectLayers: (ids: string[], primaryId?: string) => void;
  onToggleLayerSelection: (id: string) => void;
  onMoveLayers: (ids: string[], deltaX: number, deltaY: number) => void;
  onDeleteLayers: (ids: string[]) => void;
  onDuplicateLayers: (ids: string[]) => void;
  onToggleLockLayers: (ids: string[]) => void;
  onGroupLayers: (ids: string[]) => void;
  onUngroupLayers: (ids: string[]) => void;
  onHistoryTransactionStart: () => void;
  onHistoryTransactionEnd: () => void;
  onMoveLayer: (id: string, x: number, y: number) => void;
  onResizeLayer: (id: string, width: number, fontSize: number, x?: number, y?: number) => void;
  onRotateLayer: (id: string, rotation: number) => void;
  onUpdateText: (id: string, text: string) => void;
  onClearSelection: () => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onToggleLockLayer: (id: string) => void;
  onDropTextPreset: (preset: TextPreset, x: number, y: number) => void;
  onDropElement: (asset: ElementAsset, x: number, y: number) => void;
  onMoveElement: (id: string, x: number, y: number) => void;
  onResizeElement: (id: string, width: number, height: number, x?: number, y?: number) => void;
  onRotateElement: (id: string, rotation: number) => void;
  onDuplicateElement: (id: string) => void;
  onDeleteElement: (id: string) => void;
  onToggleLockElement: (id: string) => void;
  eraserMode: boolean;
  eraserBrushSize: number;
  drawingTool: DrawingTool;
  drawingColor: string;
  drawingSize: number;
  onAddDrawing: (drawing: DrawingLayerInput) => void;
  onUpdateElement: (id: string, patch: Partial<DesignElementLayer>) => void;
  onUpdateEraserStrokes: (id: string, strokes: EraserStroke[]) => void;
};

type PointerOperation = {
  pointerId: number;
  layerId: string;
  movingIds: string[];
  lastClientX: number;
  lastClientY: number;
  mode: "move" | "resize" | "rotate";
  handle: string | null;
  aspectLocked: boolean;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  startWidth: number;
  startHeight: number;
  startFontSize: number;
  startRotation: number;
  centerClientX: number;
  centerClientY: number;
  startAngle: number;
  scaleX: number;
  scaleY: number;
};

type LineEndpointOperation = {
  pointerId: number;
  layerId: string;
  endpoint: "start" | "end";
  startX: number;
  startY: number;
  width: number;
  height: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  lineStart: { x: number; y: number };
  lineEnd: { x: number; y: number };
  strokeWidth: number;
};

type ElementPointerOperation = {
  pointerId: number;
  layerId: string;
  movingIds: string[];
  lastClientX: number;
  lastClientY: number;
  mode: "move" | "resize" | "rotate";
  handle: string | null;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  startWidth: number;
  startHeight: number;
  startRotation: number;
  centerClientX: number;
  centerClientY: number;
  startAngle: number;
  scaleX: number;
  scaleY: number;
  aspectLocked: boolean;
};


type MarqueeOperation = {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  currentClientX: number;
  currentClientY: number;
  mode: "replace" | "add" | "toggle";
  baseIds: string[];
};

type CanvasBounds = { left: number; top: number; right: number; bottom: number };
type DrawPoint = { x: number; y: number };
type DrawOperation = { pointerId: number; tool: Exclude<DrawingTool, "select">; color: string; size: number; points: DrawPoint[] };

function formatPathNumber(value: number) { return Number(value.toFixed(2)); }

function createStrokePath(points: DrawPoint[], smooth: boolean) {
  if (!points.length) return "";
  const first = points[0];
  let path = `M ${formatPathNumber(first.x)} ${formatPathNumber(first.y)}`;
  if (points.length === 1) {
    path += ` L ${formatPathNumber(first.x + 0.1)} ${formatPathNumber(first.y + 0.1)}`;
    return path;
  }
  if (!smooth || points.length < 3) {
    return `${path} ${points.slice(1).map((point) => `L ${formatPathNumber(point.x)} ${formatPathNumber(point.y)}`).join(" ")}`;
  }
  const midpoint = (a: DrawPoint, b: DrawPoint) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const firstMid = midpoint(points[0], points[1]);
  path += ` Q ${formatPathNumber(points[0].x)} ${formatPathNumber(points[0].y)} ${formatPathNumber(firstMid.x)} ${formatPathNumber(firstMid.y)}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const mid = midpoint(points[index], points[index + 1]);
    path += ` Q ${formatPathNumber(points[index].x)} ${formatPathNumber(points[index].y)} ${formatPathNumber(mid.x)} ${formatPathNumber(mid.y)}`;
  }
  const last = points[points.length - 1];
  path += ` T ${formatPathNumber(last.x)} ${formatPathNumber(last.y)}`;
  return path;
}
type SmartGuide = {
  axis: "x" | "y";
  position: number;
  label: string;
  kind: "center" | "edge" | "object" | "spacing";
};
type SnapCandidate = { adjustment: number; position: number; label: string; kind: SmartGuide["kind"]; distance: number };
type SnapResult = { deltaX: number; deltaY: number; guides: SmartGuide[] };

function pointerAngle(clientX: number, clientY: number, centerX: number, centerY: number) {
  return Math.atan2(clientY - centerY, clientX - centerX) * (180 / Math.PI);
}

function normalizedAngle(degrees: number) {
  return ((degrees % 360) + 360) % 360;
}

function signedAngleDelta(current: number, start: number) {
  const delta = (current - start) % 360;
  if (delta > 180) return delta - 360;
  if (delta < -180) return delta + 360;
  return delta;
}

const ROTATION_SENSITIVITY = 0.35;
const RESIZE_SENSITIVITY = 0.4;

function rotateOffset(x: number, y: number, degrees: number) {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: x * cos - y * sin,
    y: x * sin + y * cos,
  };
}

function getAnchoredResizePosition(
  startX: number,
  startY: number,
  startWidth: number,
  startHeight: number,
  nextWidth: number,
  nextHeight: number,
  rotation: number,
  west: boolean,
  east: boolean,
  north: boolean,
  south: boolean,
) {
  // Preserve the opposite edge/corner in canvas coordinates, not just the
  // unrotated left/top. This prevents the object from appearing to jump while
  // resizing a rotated layer.
  const oldAnchorX = west ? startWidth : east ? 0 : startWidth / 2;
  const oldAnchorY = north ? startHeight : south ? 0 : startHeight / 2;
  const newAnchorX = west ? nextWidth : east ? 0 : nextWidth / 2;
  const newAnchorY = north ? nextHeight : south ? 0 : nextHeight / 2;

  const oldAnchorOffset = rotateOffset(
    oldAnchorX - startWidth / 2,
    oldAnchorY - startHeight / 2,
    rotation,
  );
  const anchorWorldX = startX + startWidth / 2 + oldAnchorOffset.x;
  const anchorWorldY = startY + startHeight / 2 + oldAnchorOffset.y;

  const newAnchorOffset = rotateOffset(
    newAnchorX - nextWidth / 2,
    newAnchorY - nextHeight / 2,
    rotation,
  );
  return {
    x: anchorWorldX - nextWidth / 2 - newAnchorOffset.x,
    y: anchorWorldY - nextHeight / 2 - newAnchorOffset.y,
  };
}

function getElementAppearanceStyle(layer: DesignElementLayer): CSSProperties {
  const filters: string[] = [];
  const blur = Math.max(0, Math.min(40, Number(layer.blurAmount ?? 0)));
  const brightness = Math.max(0.1, Math.min(3, Number(layer.brightness ?? 1)));
  const contrast = Math.max(0.1, Math.min(3, Number(layer.contrast ?? 1)));
  const saturation = Math.max(0, Math.min(3, Number(layer.saturation ?? 1)));
  if (blur > 0) filters.push(`blur(${blur}px)`);
  if (brightness !== 1) filters.push(`brightness(${brightness})`);
  if (contrast !== 1) filters.push(`contrast(${contrast})`);
  if (saturation !== 1) filters.push(`saturate(${saturation})`);
  if (layer.shadowEnabled) {
    const shadowColor = layer.shadowColor || "rgba(15,23,42,.28)";
    const shadowBlur = Math.max(0, Math.min(100, Number(layer.shadowBlur ?? 16)));
    const shadowX = Math.max(-100, Math.min(100, Number(layer.shadowX ?? 0)));
    const shadowY = Math.max(-100, Math.min(100, Number(layer.shadowY ?? 6)));
    filters.push(`drop-shadow(${shadowX}px ${shadowY}px ${shadowBlur}px ${shadowColor})`);
  }
  if (layer.glowEnabled) {
    const glowColor = layer.glowColor || "#8B5CF6";
    const glowBlur = Math.max(0, Math.min(100, Number(layer.glowBlur ?? 18)));
    filters.push(`drop-shadow(0 0 ${glowBlur}px ${glowColor})`);
  }
  const style: CSSProperties = {
    filter: filters.length ? filters.join(" ") : undefined,
    animationDuration: `${Math.max(100, Math.min(20000, Number(layer.animationDuration ?? 1600)))}ms`,
    animationDelay: `${Math.max(0, Math.min(20000, Number(layer.animationDelay ?? 0)))}ms`,
    animationIterationCount: layer.animationLoop === false ? 1 : "infinite",
  };
  return style;
}

function getElementFillCss(layer: DesignElementLayer) {
  if (layer.fillMode !== "gradient") return layer.fill;
  const stops = layer.gradientStops?.length ? layer.gradientStops : [
    { color: layer.fill, position: 0 },
    { color: "#27C2D1", position: 100 },
  ];
  const stopCss = stops.map((stop) => `${stop.color} ${Math.max(0, Math.min(100, stop.position))}%`).join(", ");
  return layer.gradientType === "radial"
    ? `radial-gradient(circle, ${stopCss})`
    : `linear-gradient(${layer.gradientAngle ?? 90}deg, ${stopCss})`;
}

function getLineEndpoints(layer: DesignElementLayer) {
  if (layer.lineStart && layer.lineEnd) return { start: layer.lineStart, end: layer.lineEnd };
  const matches = String(layer.pathData ?? "").match(/-?\d+(?:\.\d+)?/g);
  if (!matches || matches.length < 4) return null;
  const values = matches.slice(0, 4).map(Number);
  if (values.some((value) => !Number.isFinite(value))) return null;
  return { start: { x: values[0], y: values[1] }, end: { x: values[2], y: values[3] } };
}

function getNativeShapePath(visual: string): string | null {
  const paths: Record<string, string> = {
    triangle: "M 50 4 L 97 94 L 3 94 Z",
    star: "M 50 3 L 61 36 L 97 37 L 68 58 L 79 94 L 50 73 L 21 94 L 32 58 L 3 37 L 39 36 Z",
    heart: "M 50 91 C 42 82 7 60 7 34 C 7 12 34 4 50 25 C 66 4 93 12 93 34 C 93 60 58 82 50 91 Z",
    arrow: "M 5 34 H 62 V 10 L 97 50 L 62 90 V 66 H 5 Z",
    "speech-bubble": "M 9 7 H 91 Q 98 7 98 14 V 67 Q 98 74 91 74 H 48 L 24 94 V 74 H 9 Q 2 74 2 67 V 14 Q 2 7 9 7 Z",
    pentagon: "M 50 3 L 97 38 L 79 96 H 21 L 3 38 Z",
    hexagon: "M 25 3 H 75 L 98 50 L 75 97 H 25 L 2 50 Z",
    diamond: "M 50 2 L 98 50 L 50 98 L 2 50 Z",
    trapezoid: "M 19 4 H 81 L 99 96 H 1 Z",
    parallelogram: "M 23 4 H 99 L 77 96 H 1 Z",
    chevron: "M 2 3 H 66 L 99 50 L 66 97 H 2 L 34 50 Z",
    plus: "M 36 2 H 64 V 36 H 98 V 64 H 64 V 98 H 36 V 64 H 2 V 36 H 36 Z",
    cross: "M 31 2 H 69 V 31 H 98 V 69 H 69 V 98 H 31 V 69 H 2 V 31 H 31 Z",
    octagon: "M 30 2 H 70 L 98 30 V 70 L 70 98 H 30 L 2 70 V 30 Z",
    ring: "M 50 2 A 48 48 0 1 0 50 98 A 48 48 0 1 0 50 2 Z M 50 29 A 21 21 0 1 1 50 71 A 21 21 0 1 1 50 29 Z",
    crescent: "M 76 7 C 39 12 22 40 30 67 C 37 91 64 101 88 84 C 65 87 48 68 48 47 C 48 28 59 14 76 7 Z",
    cloud: "M 18 74 C 4 72 0 60 4 49 C 7 39 17 34 28 36 C 28 19 42 8 58 12 C 70 14 77 23 78 35 C 93 30 103 43 98 57 C 95 69 85 75 73 75 Z",
    burst: "M 50 2 L 60 23 L 80 8 L 78 31 L 99 29 L 84 48 L 99 63 L 76 68 L 84 96 L 60 82 L 49 99 L 39 81 L 14 96 L 22 69 L 1 62 L 17 46 L 2 27 L 27 29 L 22 4 L 43 21 Z",
    tag: "M 3 8 H 71 L 97 50 L 71 92 H 3 Z",
    ribbon: "M 4 16 L 17 3 H 83 L 96 16 L 85 50 L 96 84 L 83 97 H 17 L 4 84 L 15 50 Z",
    arch: "M 4 98 V 49 A 46 46 0 0 1 96 49 V 98 Z M 25 98 V 49 A 25 25 0 0 1 75 49 V 98 Z",
    wave: "M 2 24 C 14 7 25 7 37 24 C 49 41 61 41 73 24 C 85 7 93 9 98 17 V 76 C 85 91 75 91 63 76 C 51 61 39 61 27 76 C 15 91 7 89 2 83 Z",
    bracket: "M 25 6 H 5 V 94 H 25 M 75 6 H 95 V 94 H 75",
    ticket: "M 3 10 H 97 V 37 C 84 39 84 61 97 63 V 90 H 3 V 63 C 16 61 16 39 3 37 Z",
    seal: "M 50 2 L 59 10 L 72 5 L 78 18 L 92 20 L 91 34 L 99 44 L 90 55 L 96 68 L 82 76 L 80 91 L 65 89 L 50 99 L 38 89 L 23 94 L 18 80 L 4 74 L 10 59 L 1 48 L 10 36 L 6 22 L 21 18 L 28 5 L 41 10 Z",
  };
  return paths[visual] ?? null;
}

function renderNativeShape(layer: DesignElementLayer) {
  const path = getNativeShapePath(layer.visual);
  if (!path) return null;
  const gradientId = `dse-shape-fill-${String(layer.id).replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const gradientStops = layer.gradientStops?.length ? layer.gradientStops : [
    { color: layer.fill, position: 0 },
    { color: "#27C2D1", position: 100 },
  ];
  const angle = ((layer.gradientAngle ?? 90) - 90) * (Math.PI / 180);
  const dx = Math.cos(angle) * 50;
  const dy = Math.sin(angle) * 50;
  const fill = layer.fillMode === "gradient" ? `url(#${gradientId})` : layer.fill;
  const isOpenStrokeShape = layer.visual === "bracket";
  const strokeWidth = isOpenStrokeShape ? Math.max(5, layer.strokeWidth || 8) : Math.max(0, layer.strokeWidth || 0);

  return (
    <svg className="dse-element-native-shape" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {layer.fillMode === "gradient" && (
        <defs>
          {layer.gradientType === "radial" ? (
            <radialGradient id={gradientId} cx="50%" cy="50%" r="70%">
              {gradientStops.map((stop, index) => <stop key={`${index}-${stop.position}`} offset={`${stop.position}%`} stopColor={stop.color} />)}
            </radialGradient>
          ) : (
            <linearGradient id={gradientId} x1={`${50 - dx}%`} y1={`${50 - dy}%`} x2={`${50 + dx}%`} y2={`${50 + dy}%`}>
              {gradientStops.map((stop, index) => <stop key={`${index}-${stop.position}`} offset={`${stop.position}%`} stopColor={stop.color} />)}
            </linearGradient>
          )}
        </defs>
      )}
      <path
        d={path}
        fill={isOpenStrokeShape ? "none" : fill}
        fillRule="evenodd"
        stroke={isOpenStrokeShape ? layer.fill : layer.strokeWidth ? layer.stroke : "none"}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function renderElementVisual(layer: DesignElementLayer) {
  if (layer.platformElementId && layer.platformRenderType && layer.platformRenderType !== "native") {
    return <PlatformElementVisual layer={layer} />;
  }
  const fill = getElementFillCss(layer);
  const cornerRadius = `${Math.max(0, Number(layer.cornerRadius ?? 14))}px`;
  switch (layer.visual) {
    case "image":
      return <div className="dse-image-layer-clip" style={{ borderRadius: `${Math.max(0, Number(layer.cornerRadius ?? 0))}px` }}><img className="dse-element-image" src={layer.imageUrl ?? ""} alt={layer.label || layer.name} draggable={false} style={{ objectFit: layer.imageFit ?? "contain" }} /></div>;
    case "rectangle":
      return <div className="dse-element-shape dse-element-rectangle" style={{ background: fill, borderRadius: cornerRadius, border: layer.strokeWidth ? `${layer.strokeWidth}px solid ${layer.stroke}` : "none" }} />;
    case "circle":
      return <div className="dse-element-shape dse-element-circle" style={{ background: fill, border: layer.strokeWidth ? `${layer.strokeWidth}px solid ${layer.stroke}` : "none" }} />;
    case "line":
      return <div className="dse-element-line" style={{ background: fill, height: Math.max(3, layer.strokeWidth || 6) }} />;
    case "drawing":
      return <svg className="dse-element-drawing" viewBox={`0 0 ${Math.max(1, layer.width)} ${Math.max(1, layer.height)}`} preserveAspectRatio="none" aria-hidden="true"><path d={String(layer.pathData ?? "")} fill="none" stroke={layer.stroke || layer.fill} strokeWidth={Math.max(1, layer.strokeWidth || 3)} strokeLinecap="round" strokeLinejoin="round" /></svg>;
    case "sticky-note":
      return <div className="dse-element-sticky-note" style={{ background: fill, borderRadius: cornerRadius }}>{layer.label || "Add a note..."}</div>;
    case "triangle":
    case "star":
    case "heart":
    case "arrow":
    case "speech-bubble":
    case "pentagon":
    case "hexagon":
    case "diamond":
    case "trapezoid":
    case "parallelogram":
    case "chevron":
    case "plus":
    case "cross":
    case "octagon":
    case "ring":
    case "crescent":
    case "cloud":
    case "burst":
    case "tag":
    case "ribbon":
    case "arch":
    case "wave":
    case "bracket":
    case "ticket":
    case "seal":
      return renderNativeShape(layer) ?? <div className="dse-element-unknown-visual">Unsupported shape: {layer.visual}</div>;
    case "emoji":
      return <div className="dse-element-emoji" style={{ background: fill }}>{layer.label}</div>;
    case "frame":
      return <div className="dse-element-frame" style={{ background: fill, borderColor: layer.stroke }}><span>ï¼‹</span><small>Drop photo here</small></div>;
    case "polaroid":
      return <div className="dse-element-polaroid"><div>ï¼‹</div><small>your photo</small></div>;
    case "circle-frame":
      return <div className="dse-element-circle-frame" style={{ background: fill, borderColor: layer.stroke }}>ï¼‹</div>;
    case "grid-2":
      return <div className="dse-element-grid dse-grid-two" style={{ background: fill }}><span>ï¼‹</span><span>ï¼‹</span></div>;
    case "grid-3":
      return <div className="dse-element-grid dse-grid-three" style={{ background: fill }}><span>ï¼‹</span><span>ï¼‹</span><span>ï¼‹</span></div>;
    case "bento-grid":
      return <div className="dse-element-grid dse-grid-bento" style={{ background: fill }}><span>ï¼‹</span><span>ï¼‹</span><span>ï¼‹</span><span>ï¼‹</span></div>;
    case "chart-bars":
      return <div className="dse-element-chart-bars" style={{ "--element-fill": fill } as CSSProperties}><i /><i /><i /><i /><i /></div>;
    case "chart-pie":
      return <div className="dse-element-chart-pie" />;
    case "chart-line": {
      const gradientId = `dse-element-gradient-${layer.id}`;
      const chartStops = layer.gradientStops?.length ? layer.gradientStops : [
        { color: layer.fill, position: 0 }, { color: "#27C2D1", position: 100 },
      ];
      const chartStroke = layer.fillMode === "gradient" ? `url(#${gradientId})` : layer.fill;
      return <svg className="dse-element-chart-line" viewBox="0 0 240 140" preserveAspectRatio="none">
        {layer.fillMode === "gradient" && <defs>{layer.gradientType === "radial" ? (
          <radialGradient id={gradientId}>{chartStops.map((stop, index) => <stop key={index} offset={`${stop.position}%`} stopColor={stop.color} />)}</radialGradient>
        ) : (
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">{chartStops.map((stop, index) => <stop key={index} offset={`${stop.position}%`} stopColor={stop.color} />)}</linearGradient>
        )}</defs>}
        <polyline points="8,112 52,80 91,92 132,38 174,56 230,14" fill="none" stroke={chartStroke} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M8 112 L52 80 L91 92 L132 38 L174 56 L230 14" fill="none" stroke={chartStroke} strokeWidth="2" opacity=".15" />
      </svg>;
    }
    case "form-button":
      return <div className="dse-element-form-button" style={{ background: fill }}>Button label</div>;
    case "form-input":
      return <div className="dse-element-form-input" style={{ borderColor: layer.stroke }}><span>Enter your textâ€¦</span></div>;
    case "form-checkbox":
      return <div className="dse-element-form-checkbox"><i style={{ borderColor: layer.stroke }} /> <span>Checkbox option</span></div>;
    case "sheet":
      return <div className="dse-element-sheet" style={{ "--element-fill": fill } as CSSProperties}>{Array.from({ length: 15 }, (_, index) => <i key={index} />)}</div>;
    case "table":
      return <div className="dse-element-table" style={{ "--element-fill": fill } as CSSProperties}>{Array.from({ length: 12 }, (_, index) => <i key={index} className={index < 3 ? "is-header" : ""} />)}</div>;
    case "mockup-phone":
      return <div className="dse-element-phone"><div><span /> <small>Preview</small></div></div>;
    case "mockup-shirt":
      return <svg className="dse-element-shirt" viewBox="0 0 220 220" aria-hidden="true"><path d="M70 28 L92 16 Q110 38 128 16 L150 28 L194 55 L174 92 L151 79 L151 204 L69 204 L69 79 L46 92 L26 55 Z" fill={layer.fill} stroke={layer.stroke || "#536078"} strokeWidth="4" strokeLinejoin="round" /><path d="M92 16 Q110 57 128 16" fill="none" stroke={layer.stroke || "#536078"} strokeWidth="4" /></svg>;
    case "mockup-laptop":
      return <div className="dse-element-laptop"><div>Screen preview</div><i /></div>;
    case "sphere":
      return <div className="dse-element-sphere" style={{ background: layer.fillMode === "gradient" ? fill : `radial-gradient(circle at 30% 25%, #FFFFFF, ${fill} 38%, #25204C 100%)` }} />;
    case "cube":
      return <div className="dse-element-cube" style={{ background: layer.fillMode === "gradient" ? fill : `linear-gradient(135deg, #FFFFFF55, ${fill})` }} />;
    case "donut":
      return <div className="dse-element-donut" style={{ background: layer.fillMode === "gradient" ? fill : `radial-gradient(circle, transparent 0 28%, ${fill} 30% 58%, transparent 60%), conic-gradient(from 20deg, ${fill}, #FFFFFF, ${fill})` }} />;
    default:
      return <div className="dse-element-unknown-visual">Unsupported element: {layer.visual}</div>;
  }
}

function getRenderSize(width: number, height: number) {
  const scale = Math.min(1, 2048 / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function getCanvasBackgroundCss(fill: CanvasBackgroundFill | undefined, fallback: string) {
  if (!fill || fill.type === "solid") return fill?.colors[0]?.color ?? fallback;
  const sourceStops = fill.colors.length ? fill.colors : [{ color: fallback, position: 0 }, { color: "#7C5CFC", position: 100 }];
  const stops = sourceStops
    .map((stop) => `${stop.color} ${Math.max(0, Math.min(100, stop.position))}%`)
    .join(", ");
  return fill.type === "radial"
    ? `radial-gradient(circle, ${stops})`
    : `linear-gradient(${fill.angle ?? 90}deg, ${stops})`;
}

function clearPixiStage(app: Application) {
  app.stage.removeChildren().forEach((child) => child.destroy());
}

function safelyDestroyApplication(app: Application) {
  try {
    app.destroy({ removeView: true }, { children: true });
  } catch (error) {
    console.error("PixiJS cleanup failed:", error);
  }
}

function safeImageUrl(value?: string) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function getLayerStyle(layer: DesignTextLayer): CSSProperties {
  const fillMode = layer.fillMode ?? "solid";
  const gradientStops = layer.gradientStops?.length ? layer.gradientStops : [{ color: layer.gradientStart ?? "#7C5CFC", position: 0 }, { color: layer.gradientEnd ?? "#27C2D1", position: 100 }];
  const gradientStopsCss = gradientStops.map((stop) => `${stop.color} ${stop.position}%`).join(", ");
  const gradient = layer.gradientType === "radial"
    ? `radial-gradient(circle, ${gradientStopsCss})`
    : `linear-gradient(${layer.gradientAngle ?? 90}deg, ${gradientStopsCss})`;
  const imageUrl = safeImageUrl(layer.imageFillUrl);
  const useImage = fillMode === "image" && Boolean(imageUrl);
  const useGradient = fillMode === "gradient";
  const shadows: string[] = [];

  if (layer.shadowEnabled) {
    shadows.push(`${layer.shadowX ?? 3}px ${layer.shadowY ?? 4}px ${layer.shadowBlur ?? 12}px ${layer.shadowColor ?? "#000000"}`);
  }
  if (layer.glowEnabled) {
    const glow = layer.glowColor ?? "#8B5CF6";
    const blur = layer.glowBlur ?? 16;
    shadows.push(`0 0 ${blur}px ${glow}`, `0 0 ${Math.round(blur * 1.8)}px ${glow}`);
  }

  const backgroundImage = useGradient ? gradient : useImage ? `url("${imageUrl}")` : undefined;
  const clipped = Boolean(backgroundImage);

  return {
    color: clipped ? "transparent" : layer.color,
    fontFamily: layer.fontFamily,
    fontSize: `${layer.fontSize}px`,
    fontWeight: layer.fontWeight,
    fontStyle: layer.fontStyle,
    textDecoration: layer.textDecoration,
    textAlign: layer.textAlign,
    letterSpacing: `${layer.letterSpacing ?? 0}px`,
    lineHeight: layer.lineHeight ?? 1.16,
    textTransform: layer.textTransform ?? "none",
    textShadow: shadows.length ? shadows.join(", ") : "none",
    WebkitTextStroke: layer.outlineEnabled
      ? `${layer.outlineWidth ?? 2}px ${layer.outlineColor ?? "#000000"}`
      : "0 transparent",
    backgroundImage,
    backgroundSize: useImage ? "cover" : undefined,
    backgroundPosition: useImage ? "center" : undefined,
    backgroundRepeat: useImage ? "no-repeat" : undefined,
    backgroundClip: clipped ? "text" : undefined,
    WebkitBackgroundClip: clipped ? "text" : undefined,
    WebkitTextFillColor: clipped ? "transparent" : undefined,
    animation:
      layer.animation && layer.animation !== "none"
        ? `dse-text-${layer.animation} ${layer.animationDuration ?? 700}ms ease ${layer.animationDelay ?? 0}ms both`
        : undefined,
  };
}

function getDisplayText(layer: DesignTextLayer, projectName: string) {
  if (layer.dynamicType === "page-number") return "1";
  if (layer.dynamicType === "current-date") return new Date().toLocaleDateString();
  if (layer.dynamicType === "project-name") return projectName;
  return layer.text || "Text";
}

export default function DesignCanvas({
  width,
  height,
  backgroundColor,
  backgroundFill,
  projectName,
  zoom,
  pan = { x: 0, y: 0 },
  onPanChange,
  onZoomChange,
  textLayers,
  elementLayers,
  layerOrder,
  selectedLayerId,
  selectedLayerIds,
  onSelectLayer,
  onSelectLayers,
  onToggleLayerSelection,
  onMoveLayers,
  onDeleteLayers,
  onDuplicateLayers,
  onToggleLockLayers,
  onGroupLayers,
  onUngroupLayers,
  onHistoryTransactionStart,
  onHistoryTransactionEnd,
  onResizeLayer,
  onRotateLayer,
  onUpdateText,
  onClearSelection,
  onDuplicateLayer,
  onDeleteLayer,
  onToggleLockLayer,
  onDropTextPreset,
  onDropElement,
  onResizeElement,
  onRotateElement,
  onDuplicateElement,
  onDeleteElement,
  onToggleLockElement,
  eraserMode,
  eraserBrushSize,
  drawingTool,
  drawingColor,
  drawingSize,
  onAddDrawing,
  onUpdateElement,
  onUpdateEraserStrokes,
}: DesignCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<Application | null>(null);
  const pointerRef = useRef<PointerOperation | null>(null);
  const elementPointerRef = useRef<ElementPointerOperation | null>(null);
  const lineEndpointRef = useRef<LineEndpointOperation | null>(null);
  const marqueePointerRef = useRef<MarqueeOperation | null>(null);
  const drawPointerRef = useRef<DrawOperation | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    startDistance: number;
    startZoom: number;
    worldPoint: { x: number; y: number };
    viewportCenter: { x: number; y: number };
  } | null>(null);
  const [drawingPreviewPath, setDrawingPreviewPath] = useState("");
  const lastClickRef = useRef<{ id: string; time: number; x: number; y: number } | null>(null);
  const [canvasError, setCanvasError] = useState("");
  const [hoveredLayerId, setHoveredLayerId] = useState<string | null>(null);
  const [hoveredElementId, setHoveredElementId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ layerId: string; x: number; y: number } | null>(null);
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [marquee, setMarquee] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [smartGuides, setSmartGuides] = useState<SmartGuide[]>([]);
  const renderSize = getRenderSize(width, height);
  const canvasBackgroundCss = getCanvasBackgroundCss(backgroundFill, backgroundColor);

  const drawingPointFromEvent = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const scaleX = width / Math.max(1, rect.width);
    const scaleY = height / Math.max(1, rect.height);
    return {
      x: Math.max(0, Math.min(width, (event.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(height, (event.clientY - rect.top) * scaleY)),
    };
  };

  const startDrawing = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drawingTool === "select" || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const first = drawingPointFromEvent(event);
    drawPointerRef.current = { pointerId: event.pointerId, tool: drawingTool, color: drawingColor, size: drawingSize, points: [first] };
    setDrawingPreviewPath(createStrokePath([first], drawingTool === "pen" || drawingTool === "signature"));
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer capture may be unavailable */ }
  };

  const moveDrawing = (event: ReactPointerEvent<HTMLDivElement>) => {
    const operation = drawPointerRef.current;
    if (!operation || operation.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const next = drawingPointFromEvent(event);
    const last = operation.points[operation.points.length - 1];
    if (Math.hypot(next.x - last.x, next.y - last.y) < 1.2) return;
    operation.points.push(next);
    const pathPoints = operation.tool === "line" ? [operation.points[0], next] : operation.points;
    setDrawingPreviewPath(createStrokePath(pathPoints, operation.tool === "pen" || operation.tool === "signature"));
  };

  const finishDrawing = (event: ReactPointerEvent<HTMLDivElement>) => {
    const operation = drawPointerRef.current;
    if (!operation || operation.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const end = drawingPointFromEvent(event);
    const points = operation.tool === "line" ? [operation.points[0], end] : [...operation.points, end];
    const pad = Math.max(3, operation.size * 1.5);
    const minX = Math.max(0, Math.floor(Math.min(...points.map((point) => point.x)) - pad));
    const minY = Math.max(0, Math.floor(Math.min(...points.map((point) => point.y)) - pad));
    const maxX = Math.min(width, Math.ceil(Math.max(...points.map((point) => point.x)) + pad));
    const maxY = Math.min(height, Math.ceil(Math.max(...points.map((point) => point.y)) + pad));
    const localPoints = points.map((point) => ({ x: point.x - minX, y: point.y - minY }));
    const pathData = createStrokePath(localPoints, operation.tool === "pen" || operation.tool === "signature");
    const lineStart = operation.tool === "line" ? { x: localPoints[0]?.x ?? 0, y: localPoints[0]?.y ?? 0 } : undefined;
    const lineEnd = operation.tool === "line" ? { x: localPoints[1]?.x ?? 0, y: localPoints[1]?.y ?? 0 } : undefined;
    const lineLength = operation.tool === "line" && lineStart && lineEnd ? Math.hypot(lineEnd.x - lineStart.x, lineEnd.y - lineStart.y) : 0;
    if (pathData && maxX - minX >= 1 && maxY - minY >= 1 && (operation.tool !== "line" || lineLength >= 2)) {
      const effectiveSize = operation.tool === "signature" ? Math.min(operation.size, 3) : operation.size;
      onAddDrawing({
        tool: operation.tool, pathData, x: minX, y: minY,
        width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY),
        color: operation.color, strokeWidth: effectiveSize,
        ...(lineStart && lineEnd ? { lineStart, lineEnd } : {}),
      });
    }
    drawPointerRef.current = null;
    setDrawingPreviewPath("");
  };

  const cancelDrawing = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drawPointerRef.current?.pointerId !== event.pointerId) return;
    drawPointerRef.current = null;
    setDrawingPreviewPath("");
  };

  // Resolve real rendered bounds so rotated text/elements snap by their visible edges.
  // Coordinates returned by this helper are in the artboard's unscaled document space.
  const getRenderedBounds = (ids: string[], artboard: HTMLElement): CanvasBounds | null => {
    const artRect = artboard.getBoundingClientRect();
    const scaleX = artRect.width / Math.max(1, width);
    const scaleY = artRect.height / Math.max(1, height);
    if (!scaleX || !scaleY) return null;

    const wanted = new Set(ids);
    const nodes = Array.from(artboard.querySelectorAll<HTMLElement>("[data-dse-layer-id]"))
      .filter((node) => wanted.has(node.dataset.dseLayerId ?? "") && !node.classList.contains("is-locked"));
    if (!nodes.length) return null;

    const boxes = nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        left: (rect.left - artRect.left) / scaleX,
        top: (rect.top - artRect.top) / scaleY,
        right: (rect.right - artRect.left) / scaleX,
        bottom: (rect.bottom - artRect.top) / scaleY,
      };
    });

    return {
      left: Math.min(...boxes.map((box) => box.left)),
      top: Math.min(...boxes.map((box) => box.top)),
      right: Math.max(...boxes.map((box) => box.right)),
      bottom: Math.max(...boxes.map((box) => box.bottom)),
    };
  };

  const calculateSmartSnap = (movingIds: string[], rawDeltaX: number, rawDeltaY: number): SnapResult => {
    const artboard = hostRef.current?.closest(".dse-artboard") as HTMLElement | null;
    if (!artboard || !movingIds.length) return { deltaX: rawDeltaX, deltaY: rawDeltaY, guides: [] };

    const artRect = artboard.getBoundingClientRect();
    const scaleX = artRect.width / Math.max(1, width);
    const scaleY = artRect.height / Math.max(1, height);
    const thresholdX = 7 / Math.max(0.001, scaleX);
    const thresholdY = 7 / Math.max(0.001, scaleY);
    const movingBounds = getRenderedBounds(movingIds, artboard);
    if (!movingBounds) return { deltaX: rawDeltaX, deltaY: rawDeltaY, guides: [] };

    const moving = {
      left: movingBounds.left + rawDeltaX,
      top: movingBounds.top + rawDeltaY,
      right: movingBounds.right + rawDeltaX,
      bottom: movingBounds.bottom + rawDeltaY,
    };
    const movingWidth = moving.right - moving.left;
    const movingHeight = moving.bottom - moving.top;
    const movingXAnchors = [moving.left, moving.left + movingWidth / 2, moving.right];
    const movingYAnchors = [moving.top, moving.top + movingHeight / 2, moving.bottom];

    const movingSet = new Set(movingIds);
    const otherNodes = Array.from(artboard.querySelectorAll<HTMLElement>("[data-dse-layer-id]"))
      .filter((node) => {
        const id = node.dataset.dseLayerId ?? "";
        return id && !movingSet.has(id);
      });
    const others = otherNodes.map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        left: (rect.left - artRect.left) / Math.max(0.001, scaleX),
        top: (rect.top - artRect.top) / Math.max(0.001, scaleY),
        right: (rect.right - artRect.left) / Math.max(0.001, scaleX),
        bottom: (rect.bottom - artRect.top) / Math.max(0.001, scaleY),
      };
    });

    const xTargets: Array<{ position: number; label: string; kind: SmartGuide["kind"] }> = [
      { position: 0, label: "Page edge", kind: "edge" },
      { position: width / 2, label: "Page center", kind: "center" },
      { position: width, label: "Page edge", kind: "edge" },
    ];
    const yTargets: Array<{ position: number; label: string; kind: SmartGuide["kind"] }> = [
      { position: 0, label: "Page edge", kind: "edge" },
      { position: height / 2, label: "Page center", kind: "center" },
      { position: height, label: "Page edge", kind: "edge" },
    ];

    others.forEach((box) => {
      xTargets.push(
        { position: box.left, label: "Align", kind: "object" },
        { position: (box.left + box.right) / 2, label: "Align center", kind: "object" },
        { position: box.right, label: "Align", kind: "object" },
      );
      yTargets.push(
        { position: box.top, label: "Align", kind: "object" },
        { position: (box.top + box.bottom) / 2, label: "Align center", kind: "object" },
        { position: box.bottom, label: "Align", kind: "object" },
      );
    });

    let bestX: SnapCandidate | null = null;
    let bestY: SnapCandidate | null = null;

    // Use indexed loops: TypeScript's strict control-flow analysis does not
    // reliably narrow variables assigned inside nested forEach callbacks.
    for (let anchorIndex = 0; anchorIndex < movingXAnchors.length; anchorIndex += 1) {
      const anchor = movingXAnchors[anchorIndex];
      if (anchor === undefined) continue;
      for (let targetIndex = 0; targetIndex < xTargets.length; targetIndex += 1) {
        const target = xTargets[targetIndex];
        if (!target) continue;
        const adjustment = target.position - anchor;
        const distance = Math.abs(adjustment);
        if (distance <= thresholdX && (bestX === null || distance < bestX.distance)) {
          bestX = { adjustment, position: target.position, label: target.label, kind: target.kind, distance };
        }
      }
    }
    for (let anchorIndex = 0; anchorIndex < movingYAnchors.length; anchorIndex += 1) {
      const anchor = movingYAnchors[anchorIndex];
      if (anchor === undefined) continue;
      for (let targetIndex = 0; targetIndex < yTargets.length; targetIndex += 1) {
        const target = yTargets[targetIndex];
        if (!target) continue;
        const adjustment = target.position - anchor;
        const distance = Math.abs(adjustment);
        if (distance <= thresholdY && (bestY === null || distance < bestY.distance)) {
          bestY = { adjustment, position: target.position, label: target.label, kind: target.kind, distance };
        }
      }
    }

    let deltaX = rawDeltaX + (bestX?.adjustment ?? 0);
    let deltaY = rawDeltaY + (bestY?.adjustment ?? 0);
    const guides: SmartGuide[] = [];
    if (bestX) guides.push({ axis: "x", position: bestX.position, label: bestX.label, kind: bestX.kind });
    if (bestY) guides.push({ axis: "y", position: bestY.position, label: bestY.label, kind: bestY.kind });

    // Equal-gap snapping: when a moving object sits between two similarly aligned objects,
    // center it in the available gap and show the three spacing guides.
    const predictedLeft = moving.left + (bestX?.adjustment ?? 0);
    const predictedTop = moving.top + (bestY?.adjustment ?? 0);
    let spacingX: { adjustment: number; lines: number[] } | null = null;
    let spacingY: { adjustment: number; lines: number[] } | null = null;

    for (let i = 0; i < others.length; i += 1) {
      const a = others[i];
      if (!a) continue;
      for (let j = i + 1; j < others.length; j += 1) {
        const b = others[j];
        if (!b) continue;
        if (Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) <= thresholdY * 2) {
          const leftBox = a.right <= b.left ? a : b.right <= a.left ? b : null;
          const rightBox = leftBox === a ? b : leftBox === b ? a : null;
          if (leftBox && rightBox && Math.abs((predictedTop + movingHeight / 2) - (leftBox.top + leftBox.bottom) / 2) <= thresholdY * 3) {
            const availableGap = rightBox.left - leftBox.right;
            if (availableGap >= movingWidth) {
              const desiredLeft = leftBox.right + (availableGap - movingWidth) / 2;
              const adjustment = desiredLeft - predictedLeft;
              if (Math.abs(adjustment) <= thresholdX && (!spacingX || Math.abs(adjustment) < Math.abs(spacingX.adjustment))) {
                spacingX = { adjustment, lines: [leftBox.right, desiredLeft, desiredLeft + movingWidth, rightBox.left] };
              }
            }
          }
        }
        if (Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2) <= thresholdX * 2) {
          const topBox = a.bottom <= b.top ? a : b.bottom <= a.top ? b : null;
          const bottomBox = topBox === a ? b : topBox === b ? a : null;
          if (topBox && bottomBox && Math.abs((predictedLeft + movingWidth / 2) - (topBox.left + topBox.right) / 2) <= thresholdX * 3) {
            const availableGap = bottomBox.top - topBox.bottom;
            if (availableGap >= movingHeight) {
              const desiredTop = topBox.bottom + (availableGap - movingHeight) / 2;
              const adjustment = desiredTop - predictedTop;
              if (Math.abs(adjustment) <= thresholdY && (!spacingY || Math.abs(adjustment) < Math.abs(spacingY.adjustment))) {
                spacingY = { adjustment, lines: [topBox.bottom, desiredTop, desiredTop + movingHeight, bottomBox.top] };
              }
            }
          }
        }
      }
    }

    if (spacingX && (!bestX || Math.abs(spacingX.adjustment) < Math.abs(bestX.adjustment))) {
      deltaX += spacingX.adjustment - (bestX?.adjustment ?? 0);
      spacingX.lines.forEach((position) => guides.push({ axis: "x", position, label: "Equal spacing", kind: "spacing" }));
    }
    if (spacingY && (!bestY || Math.abs(spacingY.adjustment) < Math.abs(bestY.adjustment))) {
      deltaY += spacingY.adjustment - (bestY?.adjustment ?? 0);
      spacingY.lines.forEach((position) => guides.push({ axis: "y", position, label: "Equal spacing", kind: "spacing" }));
    }

    // Deduplicate overlapping guides so the overlay remains clean.
    const uniqueGuides = guides.filter((guide, index, all) =>
      all.findIndex((item) => item.axis === guide.axis && Math.abs(item.position - guide.position) < 0.5) === index,
    );
    return { deltaX, deltaY, guides: uniqueGuides };
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let initialized = false;
    let instance: Application | null = null;
    const canvas = document.createElement("canvas");
    canvas.className = "dse-pixi-renderer";
    setCanvasError("");

    const initialize = async () => {
      const app = new Application();
      instance = app;
      try {
        await app.init({
          canvas,
          width: renderSize.width,
          height: renderSize.height,
          backgroundAlpha: 0,
          antialias: true,
          autoDensity: false,
          resolution: 1,
        });
        initialized = true;
        if (disposed) {
          safelyDestroyApplication(app);
          initialized = false;
          return;
        }
        host.replaceChildren(canvas);
        appRef.current = app;
        clearPixiStage(app);
      } catch (error) {
        console.error("Design canvas initialization failed:", error);
        if (appRef.current === app) appRef.current = null;
        if (initialized) {
          safelyDestroyApplication(app);
          initialized = false;
        }
        canvas.remove();
        if (!disposed) {
          setCanvasError(error instanceof Error ? error.message : "Could not initialize the design canvas.");
        }
      }
    };

    void initialize();

    return () => {
      disposed = true;
      if (appRef.current === instance) appRef.current = null;
      if (instance && initialized) {
        safelyDestroyApplication(instance);
        initialized = false;
      } else if (!instance) {
        canvas.remove();
      }
    };
  }, [width, height, renderSize.width, renderSize.height]);

  const startPointerOperation = (
    event: ReactPointerEvent<HTMLDivElement>,
    layer: DesignTextLayer,
  ) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    if (event.shiftKey || event.ctrlKey || event.metaKey) {
      event.preventDefault();
      return;
    }
    const groupIds = layer.groupId
      ? [...textLayers, ...elementLayers].filter((item) => item.groupId === layer.groupId).map((item) => item.id)
      : [layer.id];
    const movingIds = selectedLayerIds.includes(layer.id)
      ? [...new Set([...selectedLayerIds, ...groupIds])]
      : groupIds;
    if (!selectedLayerIds.includes(layer.id) || movingIds.length !== selectedLayerIds.length) onSelectLayers(movingIds, layer.id);
    else onSelectLayer(layer.id);
    if (editingLayerId === layer.id || layer.locked) return;

    const viewport = event.currentTarget.closest(".dse-canvas-viewport") as HTMLElement | null;
    viewport?.focus();
    const target = event.target as HTMLElement;
    const rotateHandle = Boolean(target.closest("[data-rotate-handle]"));
    const handle = target.closest<HTMLElement>("[data-resize-handle]")?.dataset.resizeHandle ?? null;

    // Two quick clicks edit text directly on the artboard.
    if (!handle && !rotateHandle) {
      const previous = lastClickRef.current;
      const now = Date.now();
      const distance = previous
        ? Math.hypot(event.clientX - previous.x, event.clientY - previous.y)
        : Number.POSITIVE_INFINITY;

      if (previous?.id === layer.id && now - previous.time <= 600 && distance <= 18) {
        lastClickRef.current = null;
        event.preventDefault();
        setEditingLayerId(layer.id);
        setEditingText(getDisplayText(layer, projectName));
        pointerRef.current = null;
        return;
      }

      lastClickRef.current = { id: layer.id, time: now, x: event.clientX, y: event.clientY };
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);

    const artboard = event.currentTarget.closest(".dse-artboard") as HTMLElement | null;
    const artboardRect = artboard?.getBoundingClientRect();
    const scaleX = artboardRect && width ? artboardRect.width / width : zoom;
    const scaleY = artboardRect && height ? artboardRect.height / height : zoom;
    // With transform-origin:center, the center of the transformed DOM rect is
    // still the exact rotation pivot, including stage offsets and browser zoom.
    const layerRect = event.currentTarget.getBoundingClientRect();
    const centerClientX = layerRect.left + layerRect.width / 2;
    const centerClientY = layerRect.top + layerRect.height / 2;

    onHistoryTransactionStart();
    pointerRef.current = {
      pointerId: event.pointerId,
      layerId: layer.id,
      movingIds,
      lastClientX: event.clientX,
      lastClientY: event.clientY,
      mode: rotateHandle ? "rotate" : handle ? "resize" : "move",
      handle,
      aspectLocked: layer.aspectLocked ?? true,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: layer.x,
      startY: layer.y,
      startWidth: layer.width,
      startHeight: Math.max(1, event.currentTarget.offsetHeight),
      startFontSize: layer.fontSize,
      startRotation: layer.rotation ?? 0,
      centerClientX,
      centerClientY,
      startAngle: pointerAngle(event.clientX, event.clientY, centerClientX, centerClientY),
      scaleX: scaleX || zoom,
      scaleY: scaleY || zoom,
    };
  };

  const movePointerOperation = (event: ReactPointerEvent<HTMLDivElement>) => {
    const operation = pointerRef.current;
    if (!operation || operation.pointerId !== event.pointerId) return;

    if (operation.mode === "rotate") {
      const currentAngle = pointerAngle(
        event.clientX,
        event.clientY,
        operation.centerClientX,
        operation.centerClientY,
      );
      let rotation = normalizedAngle(operation.startRotation + signedAngleDelta(currentAngle, operation.startAngle) * ROTATION_SENSITIVITY);
      if (event.shiftKey) rotation = normalizedAngle(Math.round(rotation / 15) * 15);
      onRotateLayer(operation.layerId, rotation);
      return;
    }

    const worldDeltaX = (event.clientX - operation.startClientX) / Math.max(0.001, operation.scaleX);
    const worldDeltaY = (event.clientY - operation.startClientY) / Math.max(0.001, operation.scaleY);

    if (operation.mode === "move") {
      const deltaX = (event.clientX - operation.lastClientX) / Math.max(0.001, operation.scaleX);
      const deltaY = (event.clientY - operation.lastClientY) / Math.max(0.001, operation.scaleY);
      operation.lastClientX = event.clientX;
      operation.lastClientY = event.clientY;
      const snapped = event.shiftKey
        ? { deltaX, deltaY, guides: [] as SmartGuide[] }
        : calculateSmartSnap(operation.movingIds, deltaX, deltaY);
      setSmartGuides(snapped.guides);
      onMoveLayers(operation.movingIds, snapped.deltaX, snapped.deltaY);
      return;
    }

    // Convert pointer movement into the layer's local, unrotated coordinate axes.
    const radians = (operation.startRotation * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    const deltaX = (worldDeltaX * cos + worldDeltaY * sin) * RESIZE_SENSITIVITY;
    const deltaY = (-worldDeltaX * sin + worldDeltaY * cos) * RESIZE_SENSITIVITY;

    const handle = operation.handle ?? "se";
    const west = handle.includes("w");
    const east = handle.includes("e");
    const north = handle.includes("n");
    const south = handle.includes("s");
    const corner = (west || east) && (north || south);

    let nextWidth = operation.startWidth;
    let nextFontSize = operation.startFontSize;

    if (!corner && (west || east)) {
      nextWidth = Math.max(40, operation.startWidth + deltaX * (west ? -1 : 1));
    } else if (!corner && (north || south)) {
      nextFontSize = Math.max(8, operation.startFontSize + deltaY * (north ? -1 : 1) * 0.75);
    }

    if (corner) {
      const horizontalChange = (deltaX * (west ? -1 : 1)) / Math.max(40, operation.startWidth);
      const verticalChange = (deltaY * (north ? -1 : 1)) / Math.max(8, operation.startFontSize * 1.35);

      if (operation.aspectLocked) {
        const scale = Math.max(
          0.12,
          1 + (Math.abs(horizontalChange) >= Math.abs(verticalChange) ? horizontalChange : verticalChange),
        );
        nextWidth = Math.max(40, operation.startWidth * scale);
        nextFontSize = Math.max(8, operation.startFontSize * scale);
      } else {
        nextWidth = Math.max(40, operation.startWidth + deltaX * (west ? -1 : 1));
        nextFontSize = Math.max(8, operation.startFontSize + deltaY * (north ? -1 : 1) * 0.75);
      }
    }

    // Keep the opposite edge/corner fixed around the actual rotation pivot.
    const startHeight = operation.startHeight;
    const nextHeight = startHeight * (nextFontSize / Math.max(1, operation.startFontSize));
    const anchored = getAnchoredResizePosition(
      operation.startX,
      operation.startY,
      operation.startWidth,
      startHeight,
      nextWidth,
      nextHeight,
      operation.startRotation,
      west,
      east,
      north,
      south,
    );

    onResizeLayer(operation.layerId, nextWidth, nextFontSize, anchored.x, anchored.y);
  };

  const endPointerOperation = (event: ReactPointerEvent<HTMLDivElement>) => {
    const endedOperation = pointerRef.current?.pointerId === event.pointerId;
    if (endedOperation) {
      pointerRef.current = null;
      onHistoryTransactionEnd();
    }
    setSmartGuides([]);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const startElementPointerOperation = (event: ReactPointerEvent<HTMLDivElement>, layer: DesignElementLayer) => {
    const endpointTarget = (event.target as HTMLElement).closest<HTMLElement>("[data-line-endpoint]");
    const endpoint = endpointTarget?.dataset.lineEndpoint;
    const linePoints = layer.visual === "drawing" && layer.drawingTool === "line" ? getLineEndpoints(layer) : null;
    if (endpoint && (endpoint === "start" || endpoint === "end") && linePoints && event.button === 0) {
      event.preventDefault();
      event.stopPropagation();
      onSelectLayer(layer.id);
      if (layer.locked) return;
      const artboard = event.currentTarget.closest(".dse-artboard") as HTMLElement | null;
      const rect = artboard?.getBoundingClientRect();
      if (!rect) return;
      onHistoryTransactionStart();
      lineEndpointRef.current = {
        pointerId: event.pointerId,
        layerId: layer.id,
        endpoint,
        startX: layer.x,
        startY: layer.y,
        width: layer.width,
        height: layer.height,
        rotation: layer.rotation ?? 0,
        scaleX: rect.width / Math.max(1, width),
        scaleY: rect.height / Math.max(1, height),
        lineStart: linePoints.start,
        lineEnd: linePoints.end,
        strokeWidth: Math.max(1, layer.strokeWidth || 1),
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button !== 0) return;
    event.stopPropagation();
    if (event.shiftKey || event.ctrlKey || event.metaKey) {
      event.preventDefault();
      return;
    }
    const groupIds = layer.groupId
      ? [...textLayers, ...elementLayers].filter((item) => item.groupId === layer.groupId).map((item) => item.id)
      : [layer.id];
    const movingIds = selectedLayerIds.includes(layer.id)
      ? [...new Set([...selectedLayerIds, ...groupIds])]
      : groupIds;
    if (!selectedLayerIds.includes(layer.id) || movingIds.length !== selectedLayerIds.length) onSelectLayers(movingIds, layer.id);
    else onSelectLayer(layer.id);
    if (layer.locked) return;

    const viewport = event.currentTarget.closest(".dse-canvas-viewport") as HTMLElement | null;
    viewport?.focus();
    const target = event.target as HTMLElement;
    const rotateHandle = Boolean(target.closest("[data-element-rotate]"));
    const handle = target.closest<HTMLElement>("[data-element-resize]")?.dataset.elementResize ?? null;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);

    const artboard = event.currentTarget.closest(".dse-artboard") as HTMLElement | null;
    const rect = artboard?.getBoundingClientRect();
    const scaleX = rect && width ? rect.width / width : zoom;
    const scaleY = rect && height ? rect.height / height : zoom;
    // The transformed element rect remains centered on CSS transform-origin:center.
    // Reading it directly avoids any drift from artboard offsets or border rounding.
    const layerRect = event.currentTarget.getBoundingClientRect();
    const centerClientX = layerRect.left + layerRect.width / 2;
    const centerClientY = layerRect.top + layerRect.height / 2;

    onHistoryTransactionStart();
    elementPointerRef.current = {
      pointerId: event.pointerId,
      layerId: layer.id,
      movingIds,
      lastClientX: event.clientX,
      lastClientY: event.clientY,
      mode: rotateHandle ? "rotate" : handle ? "resize" : "move",
      handle,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: layer.x,
      startY: layer.y,
      startWidth: layer.width,
      startHeight: layer.height,
      startRotation: layer.rotation ?? 0,
      centerClientX,
      centerClientY,
      startAngle: pointerAngle(event.clientX, event.clientY, centerClientX, centerClientY),
      scaleX,
      scaleY,
      aspectLocked: layer.aspectLocked,
    };
  };

  const moveElementPointerOperation = (event: ReactPointerEvent<HTMLDivElement>) => {
    const endpointOperation = lineEndpointRef.current;
    if (endpointOperation && endpointOperation.pointerId === event.pointerId) {
      const artboard = event.currentTarget.closest(".dse-artboard") as HTMLElement | null;
      const rect = artboard?.getBoundingClientRect();
      if (!rect) return;
      const canvasX = (event.clientX - rect.left) / Math.max(0.001, endpointOperation.scaleX);
      const canvasY = (event.clientY - rect.top) / Math.max(0.001, endpointOperation.scaleY);
      const centerX = endpointOperation.startX + endpointOperation.width / 2;
      const centerY = endpointOperation.startY + endpointOperation.height / 2;
      const localOffset = rotateOffset(canvasX - centerX, canvasY - centerY, -endpointOperation.rotation);
      const currentPoint = {
        x: localOffset.x + endpointOperation.width / 2,
        y: localOffset.y + endpointOperation.height / 2,
      };
      const baseStart = endpointOperation.endpoint === "start" ? currentPoint : endpointOperation.lineStart;
      const baseEnd = endpointOperation.endpoint === "end" ? currentPoint : endpointOperation.lineEnd;
      const pad = Math.max(12, endpointOperation.strokeWidth * 2);
      const minX = Math.min(baseStart.x, baseEnd.x) - pad;
      const minY = Math.min(baseStart.y, baseEnd.y) - pad;
      const maxX = Math.max(baseStart.x, baseEnd.x) + pad;
      const maxY = Math.max(baseStart.y, baseEnd.y) + pad;
      const nextWidth = Math.max(24, maxX - minX);
      const nextHeight = Math.max(24, maxY - minY);
      const localCenterShift = rotateOffset(
        (minX + maxX) / 2 - endpointOperation.width / 2,
        (minY + maxY) / 2 - endpointOperation.height / 2,
        endpointOperation.rotation,
      );
      const nextX = endpointOperation.startX + endpointOperation.width / 2 + localCenterShift.x - nextWidth / 2;
      const nextY = endpointOperation.startY + endpointOperation.height / 2 + localCenterShift.y - nextHeight / 2;
      const nextStart = { x: baseStart.x - minX, y: baseStart.y - minY };
      const nextEnd = { x: baseEnd.x - minX, y: baseEnd.y - minY };
      const pathData = `M ${formatPathNumber(nextStart.x)} ${formatPathNumber(nextStart.y)} L ${formatPathNumber(nextEnd.x)} ${formatPathNumber(nextEnd.y)}`;
      onUpdateElement(endpointOperation.layerId, {
        x: nextX,
        y: nextY,
        width: nextWidth,
        height: nextHeight,
        lineStart: nextStart,
        lineEnd: nextEnd,
        pathData,
      });
      return;
    }
    const operation = elementPointerRef.current;
    if (!operation || operation.pointerId !== event.pointerId) return;

    if (operation.mode === "rotate") {
      const currentAngle = pointerAngle(
        event.clientX,
        event.clientY,
        operation.centerClientX,
        operation.centerClientY,
      );
      let rotation = normalizedAngle(operation.startRotation + signedAngleDelta(currentAngle, operation.startAngle) * ROTATION_SENSITIVITY);
      if (event.shiftKey) rotation = normalizedAngle(Math.round(rotation / 15) * 15);
      onRotateElement(operation.layerId, rotation);
      return;
    }

    const worldDx = (event.clientX - operation.startClientX) / Math.max(0.001, operation.scaleX);
    const worldDy = (event.clientY - operation.startClientY) / Math.max(0.001, operation.scaleY);

    if (operation.mode === "move") {
      const deltaX = (event.clientX - operation.lastClientX) / Math.max(0.001, operation.scaleX);
      const deltaY = (event.clientY - operation.lastClientY) / Math.max(0.001, operation.scaleY);
      operation.lastClientX = event.clientX;
      operation.lastClientY = event.clientY;
      const snapped = event.shiftKey
        ? { deltaX, deltaY, guides: [] as SmartGuide[] }
        : calculateSmartSnap(operation.movingIds, deltaX, deltaY);
      setSmartGuides(snapped.guides);
      onMoveLayers(operation.movingIds, snapped.deltaX, snapped.deltaY);
      return;
    }

    const radians = (operation.startRotation * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    const dx = (worldDx * cos + worldDy * sin) * RESIZE_SENSITIVITY;
    const dy = (-worldDx * sin + worldDy * cos) * RESIZE_SENSITIVITY;

    const handle = operation.handle ?? "se";
    const west = handle.includes("w");
    const east = handle.includes("e");
    const north = handle.includes("n");
    const south = handle.includes("s");
    const corner = (west || east) && (north || south);

    let nextWidth = operation.startWidth;
    let nextHeight = operation.startHeight;

    if (corner && operation.aspectLocked) {
      const horizontalScale = 1 + (dx * (west ? -1 : 1)) / Math.max(24, operation.startWidth);
      const verticalScale = 1 + (dy * (north ? -1 : 1)) / Math.max(24, operation.startHeight);
      const scale = Math.max(0.12, Math.abs(horizontalScale - 1) >= Math.abs(verticalScale - 1) ? horizontalScale : verticalScale);
      nextWidth = Math.max(24, operation.startWidth * scale);
      nextHeight = Math.max(24, operation.startHeight * scale);
    } else {
      if (west || east) nextWidth = Math.max(24, operation.startWidth + dx * (west ? -1 : 1));
      if (north || south) nextHeight = Math.max(24, operation.startHeight + dy * (north ? -1 : 1));
    }

    const anchored = getAnchoredResizePosition(
      operation.startX,
      operation.startY,
      operation.startWidth,
      operation.startHeight,
      nextWidth,
      nextHeight,
      operation.startRotation,
      west,
      east,
      north,
      south,
    );

    onResizeElement(operation.layerId, nextWidth, nextHeight, anchored.x, anchored.y);
  };

  const endElementPointerOperation = (event: ReactPointerEvent<HTMLDivElement>) => {
    const endedLineEndpoint = lineEndpointRef.current?.pointerId === event.pointerId;
    if (endedLineEndpoint) {
      lineEndpointRef.current = null;
      onHistoryTransactionEnd();
    }
    const endedOperation = elementPointerRef.current?.pointerId === event.pointerId;
    if (endedOperation) {
      elementPointerRef.current = null;
      onHistoryTransactionEnd();
    }
    setSmartGuides([]);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const startMarqueeSelection = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest(".dse-canvas-text-layer, .dse-canvas-element-layer, .dse-canvas-context-menu, .dse-multi-selection-toolbar")) return;
    const artboard = target.closest(".dse-artboard") as HTMLElement | null;
    if (!artboard) {
      if (!event.shiftKey && !event.ctrlKey && !event.metaKey) onClearSelection();
      setContextMenu(null);
      return;
    }
    const rect = artboard.getBoundingClientRect();
    const inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
    if (!inside) {
      if (!event.shiftKey && !event.ctrlKey && !event.metaKey) onClearSelection();
      setContextMenu(null);
      return;
    }
    event.preventDefault();
    setSmartGuides([]);
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    const mode: MarqueeOperation["mode"] = event.ctrlKey || event.metaKey ? "toggle" : event.shiftKey ? "add" : "replace";
    marqueePointerRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      currentClientX: event.clientX,
      currentClientY: event.clientY,
      mode,
      baseIds: selectedLayerIds,
    };
    setContextMenu(null);
    setMarquee({ left: (event.clientX - rect.left) / (rect.width / width), top: (event.clientY - rect.top) / (rect.height / height), width: 0, height: 0 });
    if (mode === "replace") onClearSelection();
  };

  const updateMarqueeSelection = (event: ReactPointerEvent<HTMLDivElement>) => {
    const operation = marqueePointerRef.current;
    if (!operation || operation.pointerId !== event.pointerId) return;
    operation.currentClientX = event.clientX;
    operation.currentClientY = event.clientY;
    const artboard = event.currentTarget.querySelector(".dse-artboard") as HTMLElement | null;
    if (!artboard) return;
    const rect = artboard.getBoundingClientRect();
    const scaleX = rect.width / width;
    const scaleY = rect.height / height;
    const x1 = (operation.startClientX - rect.left) / scaleX;
    const y1 = (operation.startClientY - rect.top) / scaleY;
    const x2 = (event.clientX - rect.left) / scaleX;
    const y2 = (event.clientY - rect.top) / scaleY;
    setMarquee({ left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) });
  };

  const finishMarqueeSelection = (event: ReactPointerEvent<HTMLDivElement>) => {
    const operation = marqueePointerRef.current;
    if (!operation || operation.pointerId !== event.pointerId) return;
    marqueePointerRef.current = null;
    setMarquee(null);
    setSmartGuides([]);
    const artboard = event.currentTarget.querySelector(".dse-artboard") as HTMLElement | null;
    const artboardRect = artboard?.getBoundingClientRect();
    const clientLeft = Math.max(artboardRect?.left ?? Number.NEGATIVE_INFINITY, Math.min(operation.startClientX, event.clientX));
    const clientTop = Math.max(artboardRect?.top ?? Number.NEGATIVE_INFINITY, Math.min(operation.startClientY, event.clientY));
    const clientRight = Math.min(artboardRect?.right ?? Number.POSITIVE_INFINITY, Math.max(operation.startClientX, event.clientX));
    const clientBottom = Math.min(artboardRect?.bottom ?? Number.POSITIVE_INFINITY, Math.max(operation.startClientY, event.clientY));
    if (clientRight - clientLeft < 4 || clientBottom - clientTop < 4) {
      if (operation.mode === "replace") onClearSelection();
      return;
    }
    const nodes = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-dse-layer-id]"));
    const hitIds = nodes.filter((node) => {
      const rect = node.getBoundingClientRect();
      return rect.right >= clientLeft && rect.left <= clientRight && rect.bottom >= clientTop && rect.top <= clientBottom;
    }).map((node) => node.dataset.dseLayerId).filter((id): id is string => Boolean(id));
    let nextIds: string[];
    if (operation.mode === "add") nextIds = [...new Set([...operation.baseIds, ...hitIds])];
    else if (operation.mode === "toggle") {
      const next = new Set(operation.baseIds);
      hitIds.forEach((id) => next.has(id) ? next.delete(id) : next.add(id));
      nextIds = [...next];
    } else nextIds = hitIds;
    onSelectLayers(nextIds, nextIds[nextIds.length - 1]);
  };

  const handleCanvasKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.matches("input, textarea, select") || target.isContentEditable) return;
    const modifier = event.ctrlKey || event.metaKey;
    if (modifier && event.key.toLowerCase() === "a") {
      event.preventDefault();
      onSelectLayers([...textLayers, ...elementLayers].map((layer) => layer.id));
    } else if (modifier && event.key.toLowerCase() === "d") {
      event.preventDefault();
      onDuplicateLayers(selectedLayerIds.length ? selectedLayerIds : selectedLayerId ? [selectedLayerId] : []);
    } else if (modifier && event.key.toLowerCase() === "g") {
      event.preventDefault();
      const selected = [...textLayers, ...elementLayers].filter((layer) => selectedLayerIds.includes(layer.id));
      const sameGroup = selected.length > 1 && selected.every((layer) => Boolean(layer.groupId) && layer.groupId === selected[0]?.groupId);
      if (event.shiftKey) onUngroupLayers(selectedLayerIds);
      else if (!sameGroup) onGroupLayers(selectedLayerIds);
    } else if ((event.key === "Delete" || event.key === "Backspace") && selectedLayerIds.length) {
      event.preventDefault();
      onDeleteLayers(selectedLayerIds);
    } else if (event.key === "Escape") {
      onClearSelection();
      setContextMenu(null);
    }
  };

  const handleArtboardDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
    if (
      event.dataTransfer.types.includes("application/x-apni-text-preset") ||
      event.dataTransfer.types.includes("application/x-apni-element")
    ) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    }
  };

  const handleArtboardDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    const textRaw = event.dataTransfer.getData("application/x-apni-text-preset");
    const elementRaw = event.dataTransfer.getData("application/x-apni-element");
    if (!textRaw && !elementRaw) return;

    event.preventDefault();
    const artboard = event.currentTarget.querySelector(".dse-artboard") as HTMLElement | null;
    if (!artboard) return;

    try {
      const rect = artboard.getBoundingClientRect();
      const artboardX = (event.clientX - rect.left) / Math.max(0.001, rect.width / width);
      const artboardY = (event.clientY - rect.top) / Math.max(0.001, rect.height / height);

      if (textRaw) {
        const preset = JSON.parse(textRaw) as TextPreset;
        if (preset && typeof preset.label === "string" && typeof preset.defaultText === "string") {
          onDropTextPreset(preset, artboardX, artboardY);
        }
      } else if (elementRaw) {
        const asset = JSON.parse(elementRaw) as ElementAsset;
        if (asset && typeof asset.id === "string" && typeof asset.visual === "string") {
          onDropElement(asset, artboardX, artboardY);
        }
      }
    } catch (error) {
      console.warn("Could not read dropped canvas asset:", error);
    }
  };

  const commitInlineEdit = (layerId: string) => {
    onUpdateText(layerId, editingText);
    setEditingLayerId(null);
  };

  const handleInlineEditKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>, layerId: string) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      commitInlineEdit(layerId);
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setEditingLayerId(null);
    }
  };

  // Two-finger pinch zoom and pan. Capture-phase handlers run before layer
  // handlers so a second finger can cancel an element drag and become a gesture.
  const handleCanvasPointerDownCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointersRef.current.size < 2 || !onPanChange || !onZoomChange) return;
    const points = [...activePointersRef.current.values()];
    const first = points[0];
    const second = points[1];
    if (!first || !second) return;
    const center = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
    const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
    const rect = event.currentTarget.getBoundingClientRect();
    const viewportCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const currentPan = pan ?? { x: 0, y: 0 };
    const startZoom = Math.max(0.01, zoom);
    const hadActiveOperation = Boolean(pointerRef.current || elementPointerRef.current);
    pointerRef.current = null;
    elementPointerRef.current = null;
    lineEndpointRef.current = null;
    marqueePointerRef.current = null;
    drawPointerRef.current = null;
    setMarquee(null);
    setDrawingPreviewPath("");
    setSmartGuides([]);
    if (hadActiveOperation) onHistoryTransactionEnd();
    gestureRef.current = {
      startDistance: distance,
      startZoom,
      worldPoint: {
        x: (center.x - viewportCenter.x - currentPan.x) / startZoom,
        y: (center.y - viewportCenter.y - currentPan.y) / startZoom,
      },
      viewportCenter,
    };
    event.preventDefault();
    event.stopPropagation();
  };

  const handleCanvasPointerMoveCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(event.pointerId)) return;
    activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const gesture = gestureRef.current;
    if (!gesture || !onPanChange || !onZoomChange) return;
    const points = [...activePointersRef.current.values()];
    const first = points[0];
    const second = points[1];
    if (!first || !second) return;
    const center = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
    const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
    const nextZoom = Math.min(2.5, Math.max(0.1, Number((gesture.startZoom * (distance / gesture.startDistance)).toFixed(2))));
    onZoomChange(nextZoom);
    onPanChange({
      x: center.x - gesture.viewportCenter.x - gesture.worldPoint.x * nextZoom,
      y: center.y - gesture.viewportCenter.y - gesture.worldPoint.y * nextZoom,
    });
    event.preventDefault();
    event.stopPropagation();
  };

  const handleCanvasPointerEndCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(event.pointerId);
    if (gestureRef.current) {
      event.preventDefault();
      event.stopPropagation();
      if (activePointersRef.current.size < 2) gestureRef.current = null;
    }
  };

  return (
    <div
      className="dse-canvas-viewport"
      tabIndex={0}
      onPointerDownCapture={handleCanvasPointerDownCapture}
      onPointerMoveCapture={handleCanvasPointerMoveCapture}
      onPointerUpCapture={handleCanvasPointerEndCapture}
      onPointerCancelCapture={handleCanvasPointerEndCapture}
      onPointerDown={startMarqueeSelection}
      onPointerMove={updateMarqueeSelection}
      onPointerUp={finishMarqueeSelection}
      onPointerCancel={finishMarqueeSelection}
      onKeyDown={handleCanvasKeyDown}
      onDragOver={handleArtboardDragOver}
      onDrop={handleArtboardDrop}
    >
      <div
        className="dse-artboard"
        style={{
          width: `${width}px`,
          height: `${height}px`,
          background: canvasBackgroundCss,
          transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
        }}
        aria-label={`Design artboard ${width} by ${height} pixels`}
      >
        <div ref={hostRef} className="dse-pixi-host" />
        <div className="dse-element-overlay">
          {elementLayers.map((layer) => {
            const selected = selectedLayerIds.includes(layer.id) || layer.id === selectedLayerId;
            return (
              <div
                key={layer.id}
                data-dse-layer-id={layer.id}
                className={`dse-canvas-element-layer${selected ? " is-selected" : ""}${layer.locked ? " is-locked" : ""}`}
                data-media-id={layer.mediaId ?? undefined}
                style={{ left: `${layer.x}px`, top: `${layer.y}px`, width: `${layer.width}px`, height: `${layer.height}px`, opacity: layer.opacity, zIndex: Math.max(2, layerOrder.indexOf(layer.id) + 2), transform: `rotate(${layer.rotation}deg) scale(${layer.flipX ? -1 : 1}, ${layer.flipY ? -1 : 1})`, transformOrigin: "center center" }}
                onPointerDown={(event) => startElementPointerOperation(event, layer)}
                onPointerMove={moveElementPointerOperation}
                onPointerUp={endElementPointerOperation}
                onPointerCancel={endElementPointerOperation}
                onMouseEnter={() => setHoveredElementId(layer.id)}
                onMouseLeave={() => setHoveredElementId((current) => current === layer.id ? null : current)}
                onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); onSelectLayer(layer.id); }}
                onClick={(event) => { event.stopPropagation(); if (event.shiftKey || event.ctrlKey || event.metaKey) onToggleLayerSelection(layer.id); }}
                role="button"
                tabIndex={0}
                aria-label={`Select ${layer.name}`}
              >
                <div
                  className={`dse-element-appearance${layer.animation ? ` is-animated is-${layer.animation}` : ""}`}
                  style={getElementAppearanceStyle(layer)}
                >
                  {layer.visual === "image" && !layer.platformElementId ? (
                    <ImageLayerVisual
                      layer={layer}
                      eraserActive={eraserMode && selectedLayerId === layer.id && !layer.locked}
                      brushSize={eraserBrushSize}
                      onHistoryTransactionStart={onHistoryTransactionStart}
                      onHistoryTransactionEnd={onHistoryTransactionEnd}
                      onUpdateEraserStrokes={onUpdateEraserStrokes}
                    />
                  ) : renderElementVisual(layer)}
                </div>
                {selectedLayerIds.length <= 1 && (selected || hoveredElementId === layer.id) && (
                  <div className="dse-element-quick-actions" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
                    <span>{layer.name}</span>
                    <button type="button" onClick={() => onDuplicateElement(layer.id)} title="Duplicate"><Copy size={13} /></button>
                    <button type="button" onClick={() => onToggleLockElement(layer.id)} title={layer.locked ? "Unlock" : "Lock"}>{layer.locked ? <Unlock size={13} /> : <Lock size={13} />}</button>
                    <button type="button" className="is-danger" onClick={() => onDeleteElement(layer.id)} title="Delete"><Trash2 size={13} /></button>
                  </div>
                )}
                {selected && selectedLayerIds.length <= 1 && !layer.locked && (["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const).map((handle) => (
                  <span key={handle} className={`dse-element-resize dse-element-resize-${handle}`} data-element-resize={handle} aria-label={`Resize element ${handle}`} />
                ))}
                {selected && selectedLayerIds.length <= 1 && !layer.locked && layer.visual === "drawing" && layer.drawingTool === "line" && (() => {
                  const points = getLineEndpoints(layer);
                  if (!points) return null;
                  return <>
                    <span className="dse-line-endpoint-handle" data-line-endpoint="start" style={{ left: `${points.start.x}px`, top: `${points.start.y}px` }} title="Drag line start" aria-label="Move line start" />
                    <span className="dse-line-endpoint-handle is-end" data-line-endpoint="end" style={{ left: `${points.end.x}px`, top: `${points.end.y}px` }} title="Drag line end" aria-label="Move line end" />
                  </>;
                })()}
                {selected && selectedLayerIds.length <= 1 && !layer.locked && (
                  <button
                    type="button"
                    className="dse-rotation-handle dse-element-rotation-handle"
                    data-element-rotate="true"
                    title="Drag to rotate Â· Shift to snap 15Â°"
                    aria-label="Rotate element"
                  >
                    <RotateCw size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <div className="dse-text-overlay">
          {textLayers.map((layer) => {
            const selected = selectedLayerIds.includes(layer.id) || layer.id === selectedLayerId;
            const editing = editingLayerId === layer.id;
            return (
              <div
                key={layer.id}
                data-dse-layer-id={layer.id}
                className={`dse-canvas-text-layer${selected ? " is-selected" : ""}${layer.locked ? " is-locked" : ""}`}
                style={{
                  left: `${layer.x}px`,
                  top: `${layer.y}px`,
                  width: `${layer.width}px`,
                  opacity: layer.opacity,
                  zIndex: Math.max(2, layerOrder.indexOf(layer.id) + 2),
                  transform: `rotate(${layer.rotation ?? 0}deg) scale(${layer.flipX ? -1 : 1}, ${layer.flipY ? -1 : 1})`,
                  transformOrigin: "center center",
                }}
                onPointerDown={(event) => startPointerOperation(event, layer)}
                onPointerMove={movePointerOperation}
                onPointerUp={endPointerOperation}
                onPointerCancel={endPointerOperation}
                onMouseEnter={() => setHoveredLayerId(layer.id)}
                onMouseLeave={() => setHoveredLayerId((current) => current === layer.id ? null : current)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onSelectLayer(layer.id);
                  const viewport = event.currentTarget.closest(".dse-canvas-viewport") as HTMLElement | null;
                  const viewportRect = viewport?.getBoundingClientRect();
                  setContextMenu({
                    layerId: layer.id,
                    x: Math.max(8, event.clientX - (viewportRect?.left ?? 0)),
                    y: Math.max(8, event.clientY - (viewportRect?.top ?? 0)),
                  });
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  if (event.shiftKey || event.ctrlKey || event.metaKey) onToggleLayerSelection(layer.id);
                }}
                role="button"
                tabIndex={0}
                aria-label={`Select ${layer.name}`}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectLayer(layer.id);
                  }
                }}
              >
                {editing ? (
                  <textarea
                    className="dse-inline-text-editor"
                    autoFocus
                    style={getLayerStyle(layer)}
                    value={editingText}
                    onChange={(event) => setEditingText(event.target.value)}
                    onBlur={() => commitInlineEdit(layer.id)}
                    onKeyDown={(event) => handleInlineEditKeyDown(event, layer.id)}
                    aria-label="Edit text directly on canvas"
                  />
                ) : (
                  <span className="dse-canvas-text-value" style={getLayerStyle(layer)}>{getDisplayText(layer, projectName)}</span>
                )}
                {selectedLayerIds.length <= 1 && (selected || hoveredLayerId === layer.id) && !editing && (
                  <div className="dse-layer-quick-actions" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
                    <span className="dse-layer-quick-title">{layer.locked ? "Locked" : layer.name}</span>
                    <button type="button" onClick={() => onDuplicateLayer(layer.id)} title="Duplicate text"><Copy size={13} /></button>
                    <button type="button" onClick={() => onToggleLockLayer(layer.id)} title={layer.locked ? "Unlock text" : "Lock text"}>{layer.locked ? <Unlock size={13} /> : <Lock size={13} />}</button>
                    <button type="button" className="is-danger" onClick={() => onDeleteLayer(layer.id)} title="Delete text"><Trash2 size={13} /></button>
                    <button type="button" onClick={() => setContextMenu({ layerId: layer.id, x: Math.max(8, layer.x + 12), y: Math.max(8, layer.y + 12) })} title="More actions"><MoreHorizontal size={14} /></button>
                  </div>
                )}
                {selected && selectedLayerIds.length <= 1 && !editing && !layer.locked && (["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const).map((handle) => (
                  <span key={handle} className={`dse-resize-handle dse-resize-handle-${handle}`} data-resize-handle={handle} aria-label={`Resize text ${handle}`} />
                ))}
                {selected && selectedLayerIds.length <= 1 && !editing && !layer.locked && (
                  <button
                    type="button"
                    className="dse-rotation-handle dse-text-rotation-handle"
                    data-rotate-handle="true"
                    title="Drag to rotate Â· Shift to snap 15Â°"
                    aria-label="Rotate text"
                  >
                    <RotateCw size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {marquee && <div className="dse-selection-marquee" style={{ left: marquee.left, top: marquee.top, width: marquee.width, height: marquee.height }} />}
        {selectedLayerIds.length > 1 && (
          <div className="dse-multi-selection-toolbar" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
            <span>{selectedLayerIds.length} selected</span>
            <button type="button" title="Duplicate selection" onClick={() => onDuplicateLayers(selectedLayerIds)}><Copy size={14} /></button>
            {(() => {
              const selected = [...textLayers, ...elementLayers].filter((layer) => selectedLayerIds.includes(layer.id));
              const allGrouped = selected.length > 1 && selected.every((layer) => Boolean(layer.groupId) && layer.groupId === selected[0]?.groupId);
              const allLocked = selected.length > 0 && selected.every((layer) => layer.locked === true);
              return <>
                <button type="button" title={allGrouped ? "Ungroup" : "Group"} onClick={() => allGrouped ? onUngroupLayers(selectedLayerIds) : onGroupLayers(selectedLayerIds)}><Layers3 size={14} />{allGrouped ? "Ungroup" : "Group"}</button>
                <button type="button" title={allLocked ? "Unlock selection" : "Lock selection"} onClick={() => onToggleLockLayers(selectedLayerIds)}>{allLocked ? <Unlock size={14} /> : <Lock size={14} />}</button>
              </>;
            })()}
            <button type="button" className="is-danger" title="Delete selection" onClick={() => onDeleteLayers(selectedLayerIds)}><Trash2 size={14} /></button>
          </div>
        )}
        {smartGuides.map((guide, index) => (
          <div
            key={`${guide.axis}-${guide.position}-${index}`}
            className={`dse-smart-guide is-${guide.axis} is-${guide.kind}`}
            style={guide.axis === "x" ? { left: `${guide.position}px` } : { top: `${guide.position}px` }}
            aria-hidden="true"
            title={guide.label}
          >
            <span>{guide.label}</span>
          </div>
        ))}
        {drawingTool !== "select" && (
          <div
            className="dse-drawing-overlay"
            style={{ cursor: drawingTool === "line" ? "crosshair" : "crosshair" }}
            onPointerDown={startDrawing}
            onPointerMove={moveDrawing}
            onPointerUp={finishDrawing}
            onPointerCancel={cancelDrawing}
            onContextMenu={(event) => event.preventDefault()}
            aria-label={`${drawingTool} drawing surface`}
          >
            {drawingPreviewPath && (
              <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
                <path d={drawingPreviewPath} fill="none" stroke={drawingColor} strokeWidth={drawingTool === "signature" ? Math.min(drawingSize, 3) : drawingSize} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>
        )}
      </div>
      {contextMenu && (() => {
        const targetLayer = textLayers.find((layer) => layer.id === contextMenu.layerId);
        if (!targetLayer) return null;
        return (
          <div
            className="dse-canvas-context-menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            role="menu"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="dse-context-menu-heading">{targetLayer.name}</div>
            <button type="button" role="menuitem" onClick={() => { onDuplicateLayer(targetLayer.id); setContextMenu(null); }}><Copy size={14} /> Duplicate</button>
            <button type="button" role="menuitem" onClick={() => { onToggleLockLayer(targetLayer.id); setContextMenu(null); }}>{targetLayer.locked ? <Unlock size={14} /> : <Lock size={14} />}{targetLayer.locked ? "Unlock" : "Lock"}</button>
            <div className="dse-context-menu-divider" />
            <button type="button" role="menuitem" className="is-danger" onClick={() => { onDeleteLayer(targetLayer.id); setContextMenu(null); }}><Trash2 size={14} /> Delete</button>
          </div>
        );
      })()}
      {canvasError && (
        <div className="dse-canvas-error">
          <strong>Canvas unavailable</strong>
          <span>{canvasError}</span>
        </div>
      )}
    </div>
  );
}


import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type CSSProperties } from "react";
import type { CropInsets, DesignElementLayer, EraserStroke } from "../../types/design.types";

type LocalPoint = { x: number; y: number };
type ActiveStroke = { pointerId: number; stroke: EraserStroke };

type ImageLayerVisualProps = {
  layer: DesignElementLayer;
  eraserActive: boolean;
  brushSize: number;
  onHistoryTransactionStart: () => void;
  onHistoryTransactionEnd: () => void;
  onUpdateEraserStrokes: (id: string, strokes: EraserStroke[]) => void;
};

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function normalizeCropInsets(value?: CropInsets): CropInsets {
  const crop = {
    top: clamp(Number(value?.top ?? 0), 0, 0.45),
    right: clamp(Number(value?.right ?? 0), 0, 0.45),
    bottom: clamp(Number(value?.bottom ?? 0), 0, 0.45),
    left: clamp(Number(value?.left ?? 0), 0, 0.45),
  };
  const horizontal = crop.left + crop.right;
  if (horizontal > 0.85) {
    const scale = 0.85 / horizontal;
    crop.left *= scale;
    crop.right *= scale;
  }
  const vertical = crop.top + crop.bottom;
  if (vertical > 0.85) {
    const scale = 0.85 / vertical;
    crop.top *= scale;
    crop.bottom *= scale;
  }
  return crop;
}

function getLocalPoint(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
  width: number,
  height: number,
  crop: CropInsets,
): LocalPoint | null {
  const matrix = svg.getScreenCTM();
  if (!matrix) return null;

  const point = svg.createSVGPoint();
  point.x = clientX;
  point.y = clientY;
  const local = point.matrixTransform(matrix.inverse());
  const cropWidth = Math.max(0.05, 1 - crop.left - crop.right);
  const cropHeight = Math.max(0.05, 1 - crop.top - crop.bottom);

  // Pointer coordinates are converted back to the original image coordinate
  // space so existing eraser masks remain attached when the crop changes.
  return {
    x: clamp(local.x * cropWidth + crop.left * width, 0, width),
    y: clamp(local.y * cropHeight + crop.top * height, 0, height),
  };
}

function getStrokePath(stroke: EraserStroke, width: number, height: number) {
  return stroke.points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x * width} ${point.y * height}`)
    .join(" ");
}

export default function ImageLayerVisual({
  layer,
  eraserActive,
  brushSize,
  onHistoryTransactionStart,
  onHistoryTransactionEnd,
  onUpdateEraserStrokes,
}: ImageLayerVisualProps) {
  const [draftStroke, setDraftStroke] = useState<EraserStroke | null>(null);
  const [cursorPoint, setCursorPoint] = useState<LocalPoint | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const activeStrokeRef = useRef<ActiveStroke | null>(null);
  const width = Math.max(1, layer.width);
  const height = Math.max(1, layer.height);
  const imageUrl = layer.imageUrl ?? "";
  useEffect(() => { setImageFailed(false); }, [imageUrl]);
  const shortSide = Math.max(1, Math.min(width, height));
  const crop = normalizeCropInsets(layer.cropInsets);
  const cropWidth = Math.max(0.05, 1 - crop.left - crop.right);
  const cropHeight = Math.max(0.05, 1 - crop.top - crop.bottom);
  const transform = `matrix(${1 / cropWidth} 0 0 ${1 / cropHeight} ${(-crop.left * width) / cropWidth} ${(-crop.top * height) / cropHeight})`;
  const savedStrokes: EraserStroke[] = layer.eraserStrokes ?? [];
  const allStrokes = draftStroke ? [...savedStrokes, draftStroke] : savedStrokes;
  const hasMask = allStrokes.length > 0;
  const maskId = `ams-eraser-mask-${layer.id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const imagePreserveAspectRatio = layer.imageFit === "cover" ? "xMidYMid slice" : "xMidYMid meet";
  const imageStyle: CSSProperties = {
    borderRadius: `${Math.max(0, Number(layer.cornerRadius ?? 0))}px`,
    overflow: "hidden",
  };

  const readPoint = (svg: SVGSVGElement, clientX: number, clientY: number) =>
    getLocalPoint(svg, clientX, clientY, width, height, crop);

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!eraserActive || event.button !== 0 || layer.locked || activeStrokeRef.current) return;
    const point = readPoint(event.currentTarget, event.clientX, event.clientY);
    if (!point) return;

    event.preventDefault();
    event.stopPropagation();
    const stroke: EraserStroke = {
      points: [{ x: point.x / width, y: point.y / height }],
      size: clamp(brushSize, 4, 180) / shortSide,
    };
    activeStrokeRef.current = { pointerId: event.pointerId, stroke };
    setDraftStroke(stroke);
    setCursorPoint(point);
    onHistoryTransactionStart();
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!eraserActive) return;
    event.stopPropagation();
    const point = readPoint(event.currentTarget, event.clientX, event.clientY);
    if (!point) return;
    setCursorPoint(point);

    const active = activeStrokeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;

    const previous = active.stroke.points[active.stroke.points.length - 1];
    const previousX = previous.x * width;
    const previousY = previous.y * height;
    if (Math.hypot(point.x - previousX, point.y - previousY) < 1.25) return;

    const nextStroke: EraserStroke = {
      ...active.stroke,
      points: [...active.stroke.points, { x: point.x / width, y: point.y / height }],
    };
    activeStrokeRef.current = { ...active, stroke: nextStroke };
    setDraftStroke(nextStroke);
  };

  const finishStroke = (event: ReactPointerEvent<SVGSVGElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const active = activeStrokeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;

    activeStrokeRef.current = null;
    setDraftStroke(null);
    setCursorPoint(null);
    onUpdateEraserStrokes(layer.id, [...savedStrokes, active.stroke]);
    onHistoryTransactionEnd();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handlePointerLeave = () => {
    if (!activeStrokeRef.current) setCursorPoint(null);
  };

  return (
    <svg
      className={`dse-image-layer-svg${eraserActive ? " is-eraser-active" : ""}`}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={layer.label || layer.name}
      style={imageStyle}
      onPointerDown={eraserActive ? handlePointerDown : undefined}
      onPointerMove={eraserActive ? handlePointerMove : undefined}
      onPointerUp={eraserActive ? finishStroke : undefined}
      onPointerCancel={eraserActive ? finishStroke : undefined}
      onPointerLeave={eraserActive ? handlePointerLeave : undefined}
    >
      {hasMask && (
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
            <rect x="0" y="0" width={width} height={height} fill="white" />
            {allStrokes.map((stroke, index) => {
              const strokeWidth = Math.max(1, stroke.size * shortSide);
              if (stroke.points.length === 1) {
                const point = stroke.points[0];
                return <circle key={`eraser-dot-${index}`} cx={point.x * width} cy={point.y * height} r={strokeWidth / 2} fill="black" />;
              }
              return (
                <path
                  key={`eraser-path-${index}`}
                  d={getStrokePath(stroke, width, height)}
                  fill="none"
                  stroke="black"
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}
          </mask>
        </defs>
      )}

      <g transform={transform}>
        {imageUrl && !imageFailed ? (
          <image
            href={imageUrl}
            x="0"
            y="0"
            width={width}
            height={height}
            preserveAspectRatio={imagePreserveAspectRatio}
            mask={hasMask ? `url(#${maskId})` : undefined}
            pointerEvents="none"
            onLoad={() => setImageFailed(false)}
            onError={() => setImageFailed(true)}
          />
        ) : (
          <g pointerEvents="none">
            <rect x="0" y="0" width={width} height={height} rx="8" fill="#eef2f7" stroke="#94a3b8" strokeDasharray="8 6" />
            <text x={width / 2} y={height / 2 - 7} textAnchor="middle" fontSize={Math.max(12, Math.min(28, width / 12))} fill="#475569">{imageUrl ? "Asset could not load" : "Missing asset URL"}</text>
            <text x={width / 2} y={height / 2 + 17} textAnchor="middle" fontSize={Math.max(9, Math.min(16, width / 20))} fill="#64748b">{layer.name}</text>
          </g>
        )}

        {eraserActive && (
          <>
            <rect className="dse-image-eraser-hit-area" x="0" y="0" width={width} height={height} fill="transparent" pointerEvents="all" />
            {cursorPoint && (
              <g className="dse-image-eraser-preview" pointerEvents="none">
                <circle cx={cursorPoint.x} cy={cursorPoint.y} r={clamp(brushSize, 4, 180) / 2} fill="rgba(255,255,255,.12)" stroke="#111827" strokeWidth="2" />
                <circle cx={cursorPoint.x} cy={cursorPoint.y} r={clamp(brushSize, 4, 180) / 2} fill="none" stroke="#FFFFFF" strokeWidth="1" strokeDasharray="3 3" />
              </g>
            )}
          </>
        )}
      </g>
    </svg>
  );
}

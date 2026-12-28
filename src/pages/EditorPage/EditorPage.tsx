import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent, type CSSProperties, type ChangeEvent } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeftRight,
  ArrowLeft,
  Bold,
  ChevronDown,
  Copy,
  Grid2X2,
  Image as ImageIcon,
  Italic,
  Layers3,
  Palette,
  RotateCw,
  Save,
  Sparkles,
  Trash2,
  Type,
  Underline,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Moon,
  Sun,
  Lock,
  Unlock,
  Star,
  Upload,
  ExternalLink,
  Eraser,
  X,
  Undo2,
  Redo2,
  Eye,
  EyeOff,
  GripVertical,
  Search,
  Group,
  Ungroup,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  WandSparkles,
  MousePointer2,
  Pencil,
  PenLine,
  Minus,
  StickyNote,
  Table2,
  BarChart3,
  PieChart,
  LineChart,
  Shapes,
  Crop,
  Download,
  FlipHorizontal,
  FlipVertical,
  Move,
  MoreHorizontal,
} from "lucide-react";
import { projectsApi, type StudioProject } from "../../services/projectsApi";
import { mediaApi, type MediaUploadStage, type StudioMediaAsset } from "../../services/mediaApi";
import BackgroundRemoverPanel from "../../features/editor/components/BackgroundRemover/BackgroundRemoverPanel";
import DesignCanvas from "../../features/editor/components/DesignCanvas/DesignCanvas";
import type { CanvasBackgroundFill, DesignTextLayer, DesignElementLayer, TextPreset, TextFillMode, GradientStop, DrawingTool, DrawingLayerInput, CropInsets } from "../../features/editor/types/design.types";
import { FONT_LIBRARY, FONT_CATEGORIES, FONT_COMBINATIONS, FONT_PROVIDERS, TEXT_STYLE_PRESETS, GOOGLE_FONTS_STYLESHEET_URL, type FontFilter, type TextStylePreset } from "../../features/editor/fonts/fontLibrary";
import { activateStoredFont, createFontFamilyName, deleteStoredFont, isSupportedFontFile, listStoredFonts, saveStoredFont, type StoredUserFont } from "../../features/editor/storage/fontStorage";
import { ELEMENT_LIBRARY, ELEMENT_VISUALS, type ElementAsset} from "../../features/editor/elements/elementLibrary";
import ElementsLibraryPanel from "../../features/editor/components/ElementsLibraryPanel/ElementsLibraryPanel";
import { platformElementsApi, type PlatformLibraryElement } from "../../services/platformElementsApi";
import { exportDesignArtboard } from "../../features/editor/utils/exportDesignPng";
import type { ExportFormat, ExportScale } from "../../features/editor/export/types";
import "./EditorPage.css";
import "./ExportEngine.css";
import VideoEditorWorkspace from "../../features/video/VideoEditorWorkspace";

type EditorPageProps = {
  projectId: string;
  onBack: () => void;
};

type DesignDocument = Record<string, unknown> & {
  schemaVersion: 1;
  kind: "design";
  canvas: {
    width: number;
    height: number;
    aspectRatio: string;
    background: string;
    backgroundFill?: CanvasBackgroundFill;
  };
  typography?: { heading: string; body: string; accent: string; combination: string };
  layers: Array<Record<string, unknown>>;
};

type SaveStatus = "loading" | "saved" | "saving" | "unsaved" | "error";
type EditorPanel = "text" | "elements" | "uploads" | "remove-bg" | "brand" | "layers" | "fill" | "effects" | "animate" | "position" | "canvas" | "tools" | null;

type MediaUploadDetails = {
  fileName: string;
  currentFile: number;
  totalFiles: number;
  stage: MediaUploadStage;
  progress: number;
  elapsedMs: number;
  remainingMs: number | null;
  speedBytesPerSecond: number;
  processedBytes: number;
  totalBytes: number;
};

function formatTransferSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTransferDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function createDocument(project: StudioProject): DesignDocument {
  return {
    schemaVersion: 1,
    kind: "design",
    canvas: {
      width: project.width,
      height: project.height,
      aspectRatio: project.aspectRatio,
      background: "#FFFFFF",
      backgroundFill: { type: "solid", colors: [{ color: "#FFFFFF", position: 0 }], angle: 90 },
    },
    typography: { heading: "Poppins", body: "Inter", accent: "DM Sans", combination: "Modern Creator" },
    layers: [],
  };
}

function readDocument(project: StudioProject): DesignDocument | null {
  const candidate = project.editorState as Partial<DesignDocument> | undefined;
  if (
    candidate?.schemaVersion === 1 &&
    candidate.kind === "design" &&
    candidate.canvas &&
    typeof candidate.canvas.background === "string" &&
    Array.isArray(candidate.layers)
  ) {
    return candidate as DesignDocument;
  }
  return null;
}

function isElementLayer(layer: Record<string, unknown>): layer is DesignElementLayer {
  return layer.type === "element" && typeof layer.id === "string" && typeof layer.visual === "string" && typeof layer.x === "number" && typeof layer.y === "number" && typeof layer.width === "number" && typeof layer.height === "number";
}

function isTextLayer(layer: Record<string, unknown>): layer is DesignTextLayer {
  return (
    layer.type === "text" &&
    typeof layer.id === "string" &&
    typeof layer.text === "string" &&
    typeof layer.x === "number" &&
    typeof layer.y === "number" &&
    typeof layer.width === "number" &&
    typeof layer.fontSize === "number" &&
    typeof layer.fontFamily === "string" &&
    typeof layer.color === "string"
  );
}


function clampZoom(value: number) {
  return Math.min(2.5, Math.max(0.1, Number(value.toFixed(2))));
}

function gradientToCss(type: "linear" | "radial", angle: number, stops: GradientStop[]) {
  const stopCss = stops
    .map((stop) => `${stop.color} ${Math.max(0, Math.min(100, stop.position))}%`)
    .join(", ");
  return type === "radial"
    ? `radial-gradient(circle, ${stopCss})`
    : `linear-gradient(${angle}deg, ${stopCss})`;
}

function createLayerId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `text-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function cloneDesignDocument(document: DesignDocument): DesignDocument {
  // Editor documents contain JSON-safe data only; a deep clone prevents later
  // edits from mutating a stored history snapshot.
  return JSON.parse(JSON.stringify(document)) as DesignDocument;
}

function useIsMobileEditor() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 1024px)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1024px)");
    const update = () => setIsMobile(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  return isMobile;
}

export default function EditorPage({ projectId, onBack }: EditorPageProps) {
  const isMobileEditor = useIsMobileEditor();
  const [project, setProject] = useState<StudioProject | null>(null);
  const [documentState, setDocumentState] = useState<DesignDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exportingPng, setExportingPng] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("png");
  const [exportScale, setExportScale] = useState<ExportScale>(1);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("loading");
  const [zoom, setZoom] = useState(0.5);
  const [canvasPan, setCanvasPan] = useState({ x: 0, y: 0 });
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [savedRevision, setSavedRevision] = useState(0);
  const [showCanvasInfo, setShowCanvasInfo] = useState(true);
  const [activePanel, setActivePanel] = useState<EditorPanel>(() => (isMobileEditor ? null : "text"));
  const [spacingOpen, setSpacingOpen] = useState(false);
  const [fontSearch, setFontSearch] = useState("");
  const [fontCategory, setFontCategory] = useState<FontFilter>("All");
  const [textStyleCategory, setTextStyleCategory] = useState("All");
  const [fontLibraryTab, setFontLibraryTab] = useState<"fonts" | "combinations" | "styles" | "my-fonts" | "providers">("fonts");
  const [uploadedFonts, setUploadedFonts] = useState<StoredUserFont[]>([]);
  const [fontStorageMessage, setFontStorageMessage] = useState("");
  const [fontLicenseConfirmed, setFontLicenseConfirmed] = useState(false);
  const [fontUploadBusy, setFontUploadBusy] = useState(false);
  const fontUploadInputRef = useRef<HTMLInputElement>(null);
  const [mediaAssets, setMediaAssets] = useState<StudioMediaAsset[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaUploading, setMediaUploading] = useState(false);
  const [mediaUploadProgress, setMediaUploadProgress] = useState(0);
  const [mediaUploadDetails, setMediaUploadDetails] = useState<MediaUploadDetails | null>(null);
  const [mediaMessage, setMediaMessage] = useState("");
  const [mediaSearch, setMediaSearch] = useState("");
  const mediaUploadInputRef = useRef<HTMLInputElement>(null);
  const replaceImageTargetRef = useRef<string | null>(null);
  const [activeFontFamily, setActiveFontFamily] = useState("Poppins");
  const [favoriteFonts, setFavoriteFonts] = useState<string[]>(() => {
    try { return JSON.parse(window.localStorage.getItem("ams-font-favorites") || "[]") as string[]; }
    catch { return []; }
  });
  const [recentFonts, setRecentFonts] = useState<string[]>(() => {
    try { return JSON.parse(window.localStorage.getItem("ams-font-recents") || "[]") as string[]; }
    catch { return []; }
  });
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>([]);
  // APNISTUDIO_NORMAL_ERASER_STEP1: mask edits stay on the selected image layer.
  const [eraserMode, setEraserMode] = useState(false);
  const [eraserBrushSize, setEraserBrushSize] = useState(36);
  const [drawingTool, setDrawingTool] = useState<DrawingTool>("select");
  const [drawingColor, setDrawingColor] = useState("#172033");
  const [drawingSize, setDrawingSize] = useState(5);
  const [cropMode, setCropMode] = useState(false);
  const [clipboardHasLayers, setClipboardHasLayers] = useState(false);
  const [cropDraft, setCropDraft] = useState<CropInsets>({ top: 0, right: 0, bottom: 0, left: 0 });
  const layerClipboardRef = useRef<Array<Record<string, unknown>>>([]);
  useEffect(() => { setEraserMode(false); setCropMode(false); }, [selectedLayerId]);
  const [layerSearch, setLayerSearch] = useState("");
  const [renamingLayerId, setRenamingLayerId] = useState<string | null>(null);
  const [renamingLayerName, setRenamingLayerName] = useState("");
  const [layerDraggingId, setLayerDraggingId] = useState<string | null>(null);
  const [layerDragOverId, setLayerDragOverId] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      return window.localStorage.getItem("ams-editor-theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
  const stageRef = useRef<HTMLDivElement>(null);
  const saveInFlightRef = useRef(false);
  const refreshedPlatformUrlsRef = useRef<Set<string>>(new Set());
  const documentStateRef = useRef<DesignDocument | null>(null);
  const historyPastRef = useRef<DesignDocument[]>([]);
  const historyFutureRef = useRef<DesignDocument[]>([]);
  const pendingHistoryBeforeRef = useRef<DesignDocument | null>(null);
  const historyBatchActiveRef = useRef(false);
  const historyTimerRef = useRef<number | null>(null);
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });

  const refreshHistoryAvailability = useCallback(() => {
    setHistoryState({
      canUndo: historyPastRef.current.length > 0 || pendingHistoryBeforeRef.current !== null,
      canRedo: historyFutureRef.current.length > 0,
    });
  }, []);

  const flushPendingHistory = useCallback(() => {
    if (historyTimerRef.current !== null) {
      window.clearTimeout(historyTimerRef.current);
      historyTimerRef.current = null;
    }

    const before = pendingHistoryBeforeRef.current;
    pendingHistoryBeforeRef.current = null;
    const current = documentStateRef.current;

    if (before && current && JSON.stringify(before) !== JSON.stringify(current)) {
      historyPastRef.current.push(before);
      if (historyPastRef.current.length > 100) historyPastRef.current.shift();
      historyFutureRef.current = [];
    }
    refreshHistoryAvailability();
  }, [refreshHistoryAvailability]);

  const resetDocumentHistory = useCallback(() => {
    if (historyTimerRef.current !== null) {
      window.clearTimeout(historyTimerRef.current);
      historyTimerRef.current = null;
    }
    historyPastRef.current = [];
    historyFutureRef.current = [];
    pendingHistoryBeforeRef.current = null;
    historyBatchActiveRef.current = false;
    setHistoryState({ canUndo: false, canRedo: false });
  }, []);

  const beginHistoryTransaction = useCallback(() => {
    flushPendingHistory();
    historyBatchActiveRef.current = true;
    pendingHistoryBeforeRef.current = documentStateRef.current
      ? cloneDesignDocument(documentStateRef.current)
      : null;
  }, [flushPendingHistory]);

  const endHistoryTransaction = useCallback(() => {
    historyBatchActiveRef.current = false;
    flushPendingHistory();
  }, [flushPendingHistory]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setSelectedLayerId(null);
    setSelectedLayerIds([]);
    documentStateRef.current = null;
    setDocumentState(null);
    resetDocumentHistory();

    projectsApi.get(projectId)
      .then((loadedProject) => {
        if (!active) return;
        setProject(loadedProject);
        if (loadedProject.projectType === "design") {
          const saved = readDocument(loadedProject);
          const initialDocument = saved ?? createDocument(loadedProject);
          documentStateRef.current = initialDocument;
          setDocumentState(initialDocument);
          resetDocumentHistory();
          if (saved) {
            setRevision(0);
            setSavedRevision(0);
            setSaveStatus("saved");
          } else {
            setRevision(1);
            setSavedRevision(0);
            setSaveStatus("unsaved");
          }
        }
      })
      .catch((loadError) => {
        console.error("Could not load editor project:", loadError);
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load this project.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [projectId, resetDocumentHistory]);

  useEffect(() => {
    try {
      window.localStorage.setItem("ams-editor-theme", theme);
    } catch (storageError) {
      console.warn("Could not persist editor theme:", storageError);
    }
  }, [theme]);

  useEffect(() => {
    const existing = window.document.getElementById("ams-google-font-library") as HTMLLinkElement | null;
    const link = existing ?? window.document.createElement("link");
    link.id = "ams-google-font-library";
    link.rel = "stylesheet";
    link.href = GOOGLE_FONTS_STYLESHEET_URL;
    if (!existing) window.document.head.appendChild(link);
    return () => {
      // Keep the stylesheet cached in the document while navigating between projects.
    };
  }, []);

  useEffect(() => {
    let active = true;
    listStoredFonts()
      .then(async (fonts) => {
        for (const font of fonts) {
          try { await activateStoredFont(font); }
          catch (fontError) { console.warn(`Could not activate local font ${font.family}:`, fontError); }
        }
        if (active) setUploadedFonts(fonts);
      })
      .catch((storageError) => {
        console.warn("Could not load local fonts:", storageError);
        if (active) setFontStorageMessage(storageError instanceof Error ? storageError.message : "Local font storage is unavailable.");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (activePanel !== "uploads") return;
    let active = true;
    setMediaLoading(true);
    setMediaMessage("");
    mediaApi.list()
      .then((assets) => { if (active) setMediaAssets(assets); })
      .catch((loadError) => {
        console.error("Could not load private media library:", loadError);
        if (active) setMediaMessage(loadError instanceof Error ? loadError.message : "Could not load your media library.");
      })
      .finally(() => { if (active) setMediaLoading(false); });
    return () => { active = false; };
  }, [activePanel, projectId]);

  useEffect(() => {
    try { window.localStorage.setItem("ams-font-favorites", JSON.stringify(favoriteFonts)); }
    catch (storageError) { console.warn("Could not save font favorites:", storageError); }
  }, [favoriteFonts]);

  useEffect(() => {
    try { window.localStorage.setItem("ams-font-recents", JSON.stringify(recentFonts)); }
    catch (storageError) { console.warn("Could not save recent fonts:", storageError); }
  }, [recentFonts]);

  const saveDocument = useCallback(async (manual = false) => {
    if (!project || !documentState || saveInFlightRef.current) return;
    const savingRevision = revision;
    saveInFlightRef.current = true;
    setSaveStatus("saving");
    try {
      await projectsApi.update(project.id, {
        editorState: documentState,
      });
      setSavedRevision((current) => Math.max(current, savingRevision));
      setSaveStatus(savingRevision === revision ? "saved" : "unsaved");
    } catch (saveError) {
      console.error("Design document save failed:", saveError);
      setSaveStatus("error");
      if (manual) setError(saveError instanceof Error ? saveError.message : "Could not save this design.");
    } finally {
      saveInFlightRef.current = false;
    }
  }, [project, documentState, revision]);

  const downloadDesignPng = useCallback(async () => {
    if (!project || !documentState || exportingPng) return;
    const artboard = stageRef.current?.querySelector<HTMLElement>(".dse-artboard");
    if (!artboard) {
      setExportMessage("Canvas is not ready yet.");
      return;
    }

    setExportingPng(true);
    setExportMessage(`Preparing ${exportFormat.toUpperCase()} · ${exportScale}x…`);
    try {
      await exportDesignArtboard(
        artboard,
        project.name,
        project.width,
        project.height,
        documentState.layers,
        { format: exportFormat, scale: exportScale, projectId: project.id, provider: "auto" },
      );
      setExportMessage(`${exportFormat.toUpperCase()} downloaded`);
      window.setTimeout(() => setExportMessage(""), 4500);
    } catch (exportError) {
      console.error("Design export failed:", exportError);
      setExportMessage(exportError instanceof Error ? exportError.message : "Could not export this design.");
    } finally {
      setExportingPng(false);
    }
  }, [project, documentState, exportingPng, exportFormat, exportScale]);

  useEffect(() => {
    if (!project || !documentState || revision <= savedRevision) return;
    const timer = window.setTimeout(() => { void saveDocument(false); }, 900);
    return () => window.clearTimeout(timer);
  }, [project, documentState, revision, savedRevision, saveDocument]);

  const commitDocumentChange = useCallback((updater: (current: DesignDocument) => DesignDocument) => {
    const current = documentStateRef.current;
    if (!current) return;

    const next = updater(current);
    if (next === current) return;

    if (!pendingHistoryBeforeRef.current) {
      pendingHistoryBeforeRef.current = cloneDesignDocument(current);
    }
    // Any new edit after Undo creates a new branch, so previously available
    // Redo states are no longer valid.
    historyFutureRef.current = [];

    documentStateRef.current = next;
    setDocumentState(next);
    setRevision((value) => value + 1);
    setSaveStatus("unsaved");
    setError("");

    // Normal property edits are grouped while the user is actively changing a
    // control. Canvas pointer gestures use explicit start/end transactions so
    // a full move/resize/rotation always becomes exactly one history entry.
    if (!historyBatchActiveRef.current) {
      if (historyTimerRef.current !== null) window.clearTimeout(historyTimerRef.current);
      historyTimerRef.current = window.setTimeout(() => {
        historyTimerRef.current = null;
        flushPendingHistory();
      }, 500);
    }
    refreshHistoryAvailability();
  }, [flushPendingHistory, refreshHistoryAvailability]);

  const undoDocumentChange = useCallback(() => {
    historyBatchActiveRef.current = false;
    flushPendingHistory();
    const previous = historyPastRef.current.pop();
    if (!previous) return;

    const current = documentStateRef.current;
    if (current) historyFutureRef.current.push(cloneDesignDocument(current));
    const restored = cloneDesignDocument(previous);
    documentStateRef.current = restored;
    setDocumentState(restored);
    setRevision((value) => value + 1);
    setSaveStatus("unsaved");
    setError("");
    refreshHistoryAvailability();
  }, [flushPendingHistory, refreshHistoryAvailability]);

  const redoDocumentChange = useCallback(() => {
    historyBatchActiveRef.current = false;
    flushPendingHistory();
    const next = historyFutureRef.current.pop();
    if (!next) return;

    const current = documentStateRef.current;
    if (current) historyPastRef.current.push(cloneDesignDocument(current));
    if (historyPastRef.current.length > 100) historyPastRef.current.shift();
    const restored = cloneDesignDocument(next);
    documentStateRef.current = restored;
    setDocumentState(restored);
    setRevision((value) => value + 1);
    setSaveStatus("unsaved");
    setError("");
    refreshHistoryAvailability();
  }, [flushPendingHistory, refreshHistoryAvailability]);

  useEffect(() => {
    const handleHistoryShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      const isTextEntry = Boolean(
        target?.isContentEditable || tagName === "input" || tagName === "textarea" || tagName === "select",
      );
      if (isTextEntry || !(event.ctrlKey || event.metaKey)) return;

      const key = event.key.toLowerCase();
      if (key === "z") {
        event.preventDefault();
        if (event.shiftKey) redoDocumentChange();
        else undoDocumentChange();
      } else if (key === "y") {
        event.preventDefault();
        redoDocumentChange();
      }
    };

    window.addEventListener("keydown", handleHistoryShortcut);
    return () => window.removeEventListener("keydown", handleHistoryShortcut);
  }, [redoDocumentChange, undoDocumentChange]);

  const currentBackgroundFill: CanvasBackgroundFill = documentState?.canvas.backgroundFill ?? {
    type: "solid",
    colors: [{ color: documentState?.canvas.background ?? "#FFFFFF", position: 0 }],
    angle: 90,
  };

  const updateBackground = (background: string) => {
    commitDocumentChange((current) => ({
      ...current,
      canvas: {
        ...current.canvas,
        background,
        backgroundFill: { type: "solid", colors: [{ color: background, position: 0 }], angle: 90 },
      },
    }));
  };

  const updateBackgroundFill = (patch: Partial<CanvasBackgroundFill>) => {
    commitDocumentChange((current) => {
      const existing = current.canvas.backgroundFill ?? {
        type: "solid" as const,
        colors: [{ color: current.canvas.background, position: 0 }],
        angle: 90,
      };
      const next = { ...existing, ...patch };
      const fallbackColor = next.colors[0]?.color ?? current.canvas.background;
      return { ...current, canvas: { ...current.canvas, background: fallbackColor, backgroundFill: next } };
    });
  };

  const setGradientStopCount = (count: 2 | 3 | 4) => {
    const defaults = ["#7C5CFC", "#27C2D1", "#F59E0B", "#EC4899"];
    const current = currentBackgroundFill.colors;
    const colors = Array.from({ length: count }, (_, index) => current[index] ?? {
      color: defaults[index] ?? "#FFFFFF",
      position: Math.round((index / (count - 1)) * 100),
    }).map((stop, index) => ({ ...stop, position: Math.round((index / (count - 1)) * 100) }));
    updateBackgroundFill({ type: "linear", colors, angle: currentBackgroundFill.angle ?? 90 });
  };

  const updateGradientStop = (index: number, patch: { color?: string; position?: number }) => {
    const colors = currentBackgroundFill.colors.map((stop, stopIndex) =>
      stopIndex === index ? { ...stop, ...patch } : stop,
    );
    updateBackgroundFill({ colors });
  };

  const applyBackgroundPreset = (colors: string[], angle = 90, type: "linear" | "radial" = "linear") => {
    updateBackgroundFill({
      type,
      angle,
      colors: colors.map((color, index) => ({ color, position: Math.round((index / (colors.length - 1)) * 100) })),
    });
  };

  const addTextLayer = (preset: TextPreset, position?: { x: number; y: number }) => {
    if (!project) return;
    const existingTextCount = documentState?.layers.filter(isTextLayer).length ?? 0;
    const baseFontSize = Math.max(24, Math.round(project.width * preset.sizeFactor));
    const layer: DesignTextLayer = {
      id: createLayerId(),
      type: "text",
      name: `${preset.label} ${existingTextCount + 1}`,
      text: preset.defaultText,
      x: Math.round(position?.x ?? project.width * 0.08),
      y: Math.round(position?.y ?? project.height * 0.12 + existingTextCount * baseFontSize * 1.35),
      width: Math.round(project.width * 0.82),
      fontFamily: preset.label.toLowerCase().includes("body")
        ? (documentState?.typography?.body ?? activeFontFamily)
        : activeFontFamily,
      fontSize: baseFontSize,
      color: "#171923",
      fontWeight: preset.weight,
      fontStyle: "normal",
      textDecoration: "none",
      textAlign: "left",
      opacity: 1,
      locked: false,
      aspectLocked: true,
      rotation: 0,
      ...(preset.dynamicType ? { dynamicType: preset.dynamicType } : {}),
      fillMode: "solid",
      gradientStart: "#7C5CFC",
      gradientEnd: "#27C2D1",
      gradientAngle: 90,
      imageFillUrl: "",
      outlineEnabled: false,
      outlineColor: "#000000",
      outlineWidth: 2,
      shadowEnabled: false,
      shadowColor: "#000000",
      shadowBlur: 12,
      shadowX: 3,
      shadowY: 4,
      glowEnabled: false,
      glowColor: "#8B5CF6",
      glowBlur: 16,
      letterSpacing: 0,
      lineHeight: 1.16,
      textTransform: "none",
      animation: "none",
      animationDuration: 700,
      animationDelay: 0,
    };

    commitDocumentChange((current) => ({
      ...current,
      layers: [...current.layers, layer],
    }));
    setSelectedLayerId(layer.id);
    setSelectedLayerIds([layer.id]);
    setShowCanvasInfo(false);
  };

  const addElementFromAsset = (asset: ElementAsset, position?: { x: number; y: number }) => {
    if (!project) return;
    const width = Math.min(project.width * 0.82, asset.width ?? Math.max(120, Math.round(project.width * 0.24)));
    const height = Math.min(project.height * 0.82, asset.height ?? Math.max(90, Math.round(project.height * 0.2)));
    const layer: DesignElementLayer = {
      id: createLayerId(),
      type: "element",
      name: asset.name,
      category: asset.category,
      visual: asset.visual,
      label: asset.preview,
      x: Math.round(position?.x ?? (project.width - width) / 2),
      y: Math.round(position?.y ?? (project.height - height) / 2),
      width,
      height,
      fill: asset.fill,
      stroke: asset.stroke ?? "#263247",
      strokeWidth: asset.stroke ? 3 : 0,
      opacity: 1,
      rotation: 0,
      locked: false,
      aspectLocked: true,
      ...(asset.animation ? { animation: asset.animation } : {}),
    };
    commitDocumentChange((current) => ({ ...current, layers: [...current.layers, layer] }));
    setSelectedLayerId(layer.id);
    setSelectedLayerIds([layer.id]);
    setShowCanvasInfo(false);
  };

  const addDrawingLayer = (drawing: DrawingLayerInput) => {
    if (!project) return;
    const layer: DesignElementLayer = {
      id: createLayerId(),
      type: "element",
      name: drawing.tool === "signature" ? "Signature" : drawing.tool === "line" ? "Line drawing" : `${drawing.tool === "pen" ? "Pen" : "Pencil"} stroke`,
      category: "Drawings",
      visual: "drawing",
      label: drawing.tool,
      x: drawing.x,
      y: drawing.y,
      width: drawing.width,
      height: drawing.height,
      fill: drawing.color,
      stroke: drawing.color,
      strokeWidth: drawing.strokeWidth,
      opacity: 1,
      rotation: 0,
      locked: false,
      aspectLocked: false,
      pathData: drawing.pathData,
      drawingTool: drawing.tool,
      ...(drawing.lineStart && drawing.lineEnd ? { lineStart: drawing.lineStart, lineEnd: drawing.lineEnd } : {}),
    };
    commitDocumentChange((current) => ({ ...current, layers: [...current.layers, layer] }));
    setSelectedLayerId(layer.id);
    setSelectedLayerIds([layer.id]);
    setShowCanvasInfo(false);
    if (drawing.tool === "line") setDrawingTool("select");
  };

  const addStickyNote = () => {
    if (!project) return;
    const asset = ELEMENT_LIBRARY.find((item) => item.id === "shape-sticky-note");
    if (asset) addElementFromAsset(asset, { x: Math.round(project.width * 0.12), y: Math.round(project.height * 0.12) });
    activateDrawingTool("select");
  };

  const addQuickElement = (id: string) => {
    activateDrawingTool("select");
    const asset = ELEMENT_LIBRARY.find((item) => item.id === id);
    if (asset) addElementFromAsset(asset);
  };

  const activateDrawingTool = (tool: DrawingTool) => {
    setEraserMode(false);
    setDrawingTool(tool);
  };

  const addPlatformElementToCanvas = (element: PlatformLibraryElement): boolean => {
    if (!project) return false;
    const primaryAsset = element.assets.find((asset) => asset.role === "primary")
      ?? element.assets.find((asset) => asset.role === "thumbnail")
      ?? element.assets[0];
    const sourceConfig = element.sourceConfig ?? {};
    // Visual Builder writes a shared artifact envelope: { type, config }.
    // Promote config properties into the runtime defaults so Visual Builder
    // elements render in the same editor components as code-created elements.
    const visualConfig = sourceConfig.config && typeof sourceConfig.config === "object" && !Array.isArray(sourceConfig.config)
      ? sourceConfig.config as Record<string, unknown> : {};
    const defaultProps = { ...visualConfig, ...(element.defaultProps ?? {}) };
    const sourceLanguageValue = sourceConfig.language ?? sourceConfig.codeLanguage ?? sourceConfig.editorLanguage;
    const rawSourceLanguage = typeof sourceLanguageValue === "string" ? sourceLanguageValue.toLowerCase() : "";
    const sourceLanguage = rawSourceLanguage === "html_css" || rawSourceLanguage === "htm" ? "html" : rawSourceLanguage;
    const sourceCodeValue = sourceConfig.code ?? sourceConfig.sourceCode ?? sourceConfig.markup ?? sourceConfig.html;
    const sourceCode = typeof sourceCodeValue === "string" ? sourceCodeValue : "";
    const categoryKey = element.category.key.toLowerCase();
    const rawUrl = primaryAsset?.url || (typeof sourceConfig.url === "string" ? sourceConfig.url : typeof sourceConfig.src === "string" ? sourceConfig.src : "");
    const mimeType = String(sourceConfig.mimeType ?? "").toLowerCase();
    const mimeFormat = mimeType.includes("image/gif") ? "gif"
      : mimeType.includes("image/webp") ? "webp"
      : mimeType.includes("image/png") ? "png"
      : mimeType.includes("image/svg") ? "svg"
      : mimeType.includes("image/") ? "jpg"
      : mimeType.includes("video/webm") ? "webm"
      : mimeType.includes("video/") ? "mp4"
      : mimeType.includes("audio/wav") ? "wav"
      : mimeType.includes("audio/ogg") ? "ogg"
      : mimeType.includes("audio/") ? "mp3"
      : mimeType.includes("model/gltf-binary") ? "glb"
      : mimeType.includes("model/gltf+json") ? "gltf" : "";
    let sourceUrl = "";
    try {
      const parsedUrl = new URL(rawUrl);
      if (parsedUrl.protocol === "https:") sourceUrl = parsedUrl.toString();
    } catch { /* Missing or unsupported external asset URL is represented by a safe placeholder layer. */ }
    const urlFormat = rawUrl.match(/\.([a-z0-9]+)(?:$|[?#])/i)?.[1] ?? "";
    const format = String(primaryAsset?.format || sourceConfig.format || mimeFormat || sourceLanguage || urlFormat || "").toLowerCase().replace(/^\./, "");

    let parsedCode: unknown = null;
    if (sourceCode.trim()) {
      try { parsedCode = JSON.parse(sourceCode) as unknown; } catch { parsedCode = null; }
    }

    const lottieLike = (value: unknown): boolean => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return false;
      const candidate = value as Record<string, unknown>;
      return Array.isArray(candidate.layers) && (typeof candidate.fr === "number" || typeof candidate.v === "string");
    };

    let renderType = "native";
    let visual = "rectangle";
    let imageUrl = "";
    const resourceType = primaryAsset?.resourceType ?? "";
    const isVideoFormat = ["mp4", "webm", "mov"].includes(format) || resourceType === "video";
    const isAudioFormat = ["mp3", "wav", "ogg", "m4a", "aac", "flac"].includes(format);
    const isImageFormat = ["png", "jpg", "jpeg", "webp", "avif", "gif", "svg"].includes(format) || resourceType === "image";
    const isModelFormat = ["glb", "gltf"].includes(format);
    const safeSvgCode = sourceLanguage === "svg" && /<svg(?:\s|>)/i.test(sourceCode.trim())
      ? sourceCode
          .replace(/<\s*(script|foreignObject|iframe|object|embed)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
          .replace(/<\s*(script|foreignObject|iframe|object|embed)\b[^>]*\/?\s*>/gi, "")
          .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
          .replace(/(?:href|xlink:href|src)\s*=\s*(["'])\s*(?:javascript:|https?:|\/\/)[\s\S]*?\1/gi, "")
          .replace(/url\(\s*(["']?)\s*(?:https?:|\/\/|javascript:)[^)]+\)/gi, "none")
      : "";

    const isApprovedMediaEmbedUrl = /(?:youtube\.com|youtu\.be|vimeo\.com)/i.test(rawUrl);
    if (safeSvgCode) {
      renderType = "svg";
      visual = "platform";
    } else if (element.sourceMethod === "embed" || (categoryKey === "videos" && isApprovedMediaEmbedUrl)) {
      renderType = "embed";
      visual = "platform";
    } else if (isVideoFormat || categoryKey === "videos") {
      renderType = "video";
      visual = "platform";
    } else if (isAudioFormat || categoryKey === "audio") {
      renderType = "audio";
      visual = "platform";
    } else if (isModelFormat || categoryKey === "three_d") {
      renderType = "3d";
      visual = "platform";
    } else if (categoryKey === "animations" && (format === "json" || format === "lottie" || sourceLanguage === "json" || lottieLike(parsedCode))) {
      renderType = "lottie";
      visual = "platform";
    } else if (categoryKey === "animations" && isImageFormat && sourceUrl && ["gif", "webp", "avif", "png", "jpg", "jpeg"].includes(format)) {
      imageUrl = sourceUrl;
      renderType = "image";
      visual = "image";
    } else if (sourceLanguage === "html" || sourceLanguage === "css" || typeof sourceConfig.html === "string" || typeof sourceConfig.markup === "string") {
      renderType = "html";
      visual = "platform";
    } else if (categoryKey === "charts") {
      renderType = "chart";
      visual = "platform";
    } else if (categoryKey === "forms") {
      renderType = "form";
      visual = "platform";
    } else if (categoryKey === "sheets") {
      renderType = "sheet";
      visual = "platform";
    } else if (categoryKey === "tables") {
      renderType = "table";
      visual = "platform";
    } else if (categoryKey === "frames") {
      renderType = "frame";
      visual = "platform";
    } else if (categoryKey === "grids") {
      renderType = "grid";
      visual = "platform";
    } else if (categoryKey === "mockups") {
      renderType = "mockup";
      visual = "platform";
    } else if ((isImageFormat || categoryKey === "photos" || categoryKey === "graphics") && sourceUrl) {
      imageUrl = sourceUrl;
      renderType = "image";
      visual = "image";
    } else {
      const categoryVisuals: Record<string, string> = {
        shapes: "rectangle", graphics: "rectangle", animations: "emoji", photos: "image",
        videos: "platform", audio: "platform", charts: "chart-bars", forms: "form-button",
        sheets: "sheet", tables: "table", frames: "frame", grids: "grid-2",
        mockups: "mockup-phone", three_d: "platform",
      };
      const rawVisualCandidate = typeof defaultProps.visual === "string" ? defaultProps.visual
        : typeof defaultProps.shape === "string" ? defaultProps.shape
          : typeof defaultProps.graphicType === "string" ? defaultProps.graphicType
            : typeof sourceConfig.visual === "string" ? sourceConfig.visual
              : typeof sourceConfig.shape === "string" ? sourceConfig.shape : "";
      const visualAliases: Record<string, string> = { rect: "rectangle", square: "rectangle", rounded_rectangle: "rectangle", rounded: "rectangle", ellipse: "circle" };
      const candidateVisual = visualAliases[rawVisualCandidate.toLowerCase()] ?? rawVisualCandidate;
      const availableVisuals = new Set(ELEMENT_VISUALS);
      if (categoryVisuals[categoryKey] === "platform") {
        renderType = categoryKey === "audio" ? "audio" : categoryKey === "videos" ? "video" : categoryKey === "three_d" ? "3d" : "unsupported";
        visual = "platform";
      } else {
        visual = availableVisuals.has(candidateVisual as ElementAsset["visual"])
          ? candidateVisual
          : categoryVisuals[categoryKey] ?? "rectangle";
      }
    }

    const widthValue = Number(defaultProps.width ?? primaryAsset?.width ?? 240);
    const heightValue = Number(defaultProps.height ?? primaryAsset?.height ?? 160);
    const width = Math.min(project.width * 0.82, Math.max(60, Number.isFinite(widthValue) ? widthValue : 240));
    const height = Math.min(project.height * 0.82, Math.max(60, Number.isFinite(heightValue) ? heightValue : 160));
    const fillValue = typeof defaultProps.fill === "string" ? defaultProps.fill
      : typeof defaultProps.color === "string" ? defaultProps.color : "#2874F0";
    const strokeValue = typeof defaultProps.stroke === "string" ? defaultProps.stroke : "#263247";
    const sourceCss = sourceLanguage === "css" && sourceCode ? sourceCode : typeof sourceConfig.css === "string" ? sourceConfig.css : "";
    const platformCode = sourceLanguage === "css"
      ? (typeof sourceConfig.html === "string" ? sourceConfig.html : typeof sourceConfig.markup === "string" ? sourceConfig.markup : '<div class="ams-css-motion-target"></div>')
      : sourceCode;
    const sourceData = sourceConfig.data ?? defaultProps.data ?? parsedCode ?? (Object.keys(visualConfig).length ? visualConfig : null);
    const svgUsesPaintDefinitions = /<\s*(?:defs|pattern|linearGradient|radialGradient|clipPath|mask|filter|symbol|marker)\b/i.test(safeSvgCode);
    const layer: DesignElementLayer = {
      id: createLayerId(), type: "element", name: element.name, category: element.category.name,
      visual, label: element.name, x: Math.round((project.width - width) / 2), y: Math.round((project.height - height) / 2),
      width, height, fill: fillValue, stroke: strokeValue,
      strokeWidth: Number(defaultProps.strokeWidth ?? 0) || 0,
      opacity: Math.max(0.1, Math.min(1, Number(defaultProps.opacity ?? 1))), rotation: 0,
      cornerRadius: Math.max(0, Number(defaultProps.cornerRadius ?? defaultProps.radius ?? 14)),
      locked: false, aspectLocked: true,
      shadowEnabled: Boolean(defaultProps.shadowEnabled),
      shadowColor: typeof defaultProps.shadowColor === "string" ? defaultProps.shadowColor : "#0F172A",
      shadowBlur: Number(defaultProps.shadowBlur ?? 16) || 0,
      shadowX: Number(defaultProps.shadowX ?? 0) || 0,
      shadowY: Number(defaultProps.shadowY ?? 6) || 0,
      glowEnabled: Boolean(defaultProps.glowEnabled),
      glowColor: typeof defaultProps.glowColor === "string" ? defaultProps.glowColor : "#8B5CF6",
      glowBlur: Number(defaultProps.glowBlur ?? 18) || 0,
      blurAmount: Number(defaultProps.blurAmount ?? 0) || 0,
      brightness: Number(defaultProps.brightness ?? 1) || 1,
      contrast: Number(defaultProps.contrast ?? 1) || 1,
      saturation: Number(defaultProps.saturation ?? 1) || 1,
      ...(imageUrl ? { imageUrl, imageFit: "contain" as const } : {}),
      ...(typeof defaultProps.animation === "string" && ["float", "pulse", "spin", "shimmer", "bounce", "fade", "slide-up", "slide-left", "zoom-in", "wiggle"].includes(defaultProps.animation)
        ? { animation: defaultProps.animation as DesignElementLayer["animation"] } : {}),
      animationDuration: Math.max(100, Number(defaultProps.animationDuration ?? 1600)),
      animationDelay: Math.max(0, Number(defaultProps.animationDelay ?? 0)),
      animationLoop: defaultProps.animationLoop !== false,
      ...(renderType === "svg" ? { platformSvgRecolorEnabled: defaultProps.recolorable === true || (defaultProps.recolorable !== false && !svgUsesPaintDefinitions) } : {}),
      platformElementId: element.id,
      platformCategoryKey: categoryKey,
      platformRenderType: renderType,
      platformSourceUrl: sourceUrl,
      platformPosterUrl: element.assets.find((asset) => asset.role === "thumbnail")?.url || "",
      platformSourceFormat: format,
      platformSourceMimeType: typeof sourceConfig.mimeType === "string" ? sourceConfig.mimeType : "",
      platformSourceLanguage: sourceLanguage,
      platformSourceCode: platformCode,
      platformSourceCss: sourceCss,
      platformSourceData: sourceData,
      platformSourceConfig: sourceConfig,
      platformDefaultProps: defaultProps,
      platformEditSchema: element.editSchema,
      platformVersionNumber: element.versionNumber,
    };
    commitDocumentChange((current) => ({ ...current, layers: [...current.layers, layer] }));
    setSelectedLayerId(layer.id);
    setSelectedLayerIds([layer.id]);
    setShowCanvasInfo(false);
    return true;
  };

  const handleMediaFileSelection = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0 || mediaUploading) return;

    const startedAt = Date.now();
    const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
    let settledBytes = 0;
    let activeFileLoadedBytes = 0;
    let activeFileName = files[0]?.name ?? "Preparing files";
    let activeFileIndex = 0;
    let activeStage: MediaUploadStage = "preparing";
    const refreshUploadDetails = () => {
      const elapsedMs = Date.now() - startedAt;
      const processedBytes = Math.min(totalBytes, settledBytes + activeFileLoadedBytes);
      const progress = totalBytes > 0 ? Math.floor((processedBytes / totalBytes) * 100) : 0;
      const speedBytesPerSecond = elapsedMs > 0 ? processedBytes / (elapsedMs / 1000) : 0;
      const remainingMs = speedBytesPerSecond > 0
        ? Math.max(0, ((totalBytes - processedBytes) / speedBytesPerSecond) * 1000)
        : null;
      setMediaUploadProgress(Math.min(99, progress));
      setMediaUploadDetails({
        fileName: activeFileName,
        currentFile: activeFileIndex + 1,
        totalFiles: files.length,
        stage: activeStage,
        progress: Math.min(99, progress),
        elapsedMs,
        remainingMs,
        speedBytesPerSecond,
        processedBytes,
        totalBytes,
      });
    };

    setMediaUploading(true);
    setMediaMessage("");
    setMediaUploadProgress(0);
    setMediaUploadDetails({
      fileName: activeFileName,
      currentFile: 1,
      totalFiles: files.length,
      stage: activeStage,
      progress: 0,
      elapsedMs: 0,
      remainingMs: null,
      speedBytesPerSecond: 0,
      processedBytes: 0,
      totalBytes,
    });
    let uploadedCount = 0;
    const failures: string[] = [];

    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      if (!file) continue;
      activeFileName = file.name;
      activeFileIndex = index;
      activeFileLoadedBytes = 0;
      activeStage = "preparing";
      refreshUploadDetails();
      try {
        const asset = await mediaApi.uploadImage(
          file,
          undefined,
          (stage) => {
            activeStage = stage;
            refreshUploadDetails();
          },
          (transfer) => {
            activeFileLoadedBytes = transfer.loadedBytes;
            refreshUploadDetails();
          },
        );
        setMediaAssets((current) => [asset, ...current.filter((item) => item.id !== asset.id)]);
        if (replaceImageTargetRef.current) {
          const targetId = replaceImageTargetRef.current;
          replaceImageTargetRef.current = null;
          commitDocumentChange((current) => ({
            ...current,
            layers: current.layers.map((layer) => layer.id === targetId
              ? {
                  ...layer,
                  imageUrl: asset.url,
                  mediaId: asset.id,
                  label: asset.originalFilename,
                  name: asset.originalFilename.replace(/\.[^.]+$/, "") || "Image",
                }
              : layer),
          }));
        }
        uploadedCount += 1;
      } catch (uploadError) {
        failures.push(`${file.name}: ${uploadError instanceof Error ? uploadError.message : "Upload failed"}`);
      }
      settledBytes += file.size;
      activeFileLoadedBytes = 0;
      refreshUploadDetails();
    }

    const elapsedText = formatTransferDuration(Date.now() - startedAt);
    setMediaUploading(false);
    setMediaUploadProgress(0);
    setMediaUploadDetails(null);
    if (failures.length > 0) {
      setMediaMessage(`${uploadedCount} uploaded. ${failures.length} failed. Completed in ${elapsedText}. ${failures.join(" · ")}`);
    } else {
      setMediaMessage(`${uploadedCount} image${uploadedCount === 1 ? "" : "s"} uploaded to your private library in ${elapsedText}.`);
    }
  };

  const addUploadedImageToCanvas = (asset: StudioMediaAsset) => {
    if (!project) return;
    const sourceWidth = Math.max(1, asset.width || 1200);
    const sourceHeight = Math.max(1, asset.height || 800);
    const scale = Math.min(
      (project.width * 0.74) / sourceWidth,
      (project.height * 0.74) / sourceHeight,
      1,
    );
    const width = Math.max(40, Math.round(sourceWidth * scale));
    const height = Math.max(40, Math.round(sourceHeight * scale));
    const layer: DesignElementLayer = {
      id: createLayerId(),
      type: "element",
      name: asset.originalFilename.replace(/\.[^.]+$/, "") || "Uploaded image",
      category: "Uploads",
      visual: "image",
      label: asset.originalFilename,
      x: Math.round((project.width - width) / 2),
      y: Math.round((project.height - height) / 2),
      width,
      height,
      fill: "#FFFFFF",
      stroke: "#FFFFFF",
      strokeWidth: 0,
      opacity: 1,
      rotation: 0,
      locked: false,
      aspectLocked: true,
      imageUrl: asset.url,
      mediaId: asset.id,
      imageFit: "contain",
    };
    commitDocumentChange((current) => ({ ...current, layers: [...current.layers, layer] }));
    setSelectedLayerId(layer.id);
    setSelectedLayerIds([layer.id]);
    setShowCanvasInfo(false);
  };

  const deleteUploadedMedia = async (asset: StudioMediaAsset) => {
    const confirmed = window.confirm(`Permanently delete “${asset.originalFilename}” from your Cloudinary media library? Existing designs using this image will no longer display it.`);
    if (!confirmed) return;
    try {
      await mediaApi.delete(asset.id);
      setMediaAssets((current) => current.filter((item) => item.id !== asset.id));
      setMediaMessage("Image deleted from your media library.");
    } catch (deleteError) {
      setMediaMessage(deleteError instanceof Error ? deleteError.message : "Could not delete this image.");
    }
  };

  const updateElementLayer = (id: string, patch: Partial<DesignElementLayer>) => {
    commitDocumentChange((current) => ({
      ...current,
      layers: current.layers.map((layer) => layer.id === id ? { ...layer, ...patch } : layer),
    }));
  };

  // Authenticated Cloudinary delivery URLs are temporary. Refresh them when a
  // saved project opens, without changing the published version pinned to a layer.
  useEffect(() => {
    const currentProjectId = project?.id;
    if (!currentProjectId || !documentState) return;
    const platformLayers = documentState.layers.filter(isElementLayer)
      .filter((layer) => typeof layer.platformElementId === "string" && Boolean(layer.platformElementId));
    if (platformLayers.length === 0) return;
    const refreshKey = `${currentProjectId}:${platformLayers.map((layer) => `${layer.platformElementId}:${layer.platformVersionNumber ?? 0}`).sort().join("|")}`;
    if (refreshedPlatformUrlsRef.current.has(refreshKey)) return;
    refreshedPlatformUrlsRef.current.add(refreshKey);
    let active = true;
    void Promise.all(platformLayers.map(async (layer) => {
      try {
        const latest = await platformElementsApi.get(String(layer.platformElementId));
        if (Number(latest.versionNumber) !== Number(layer.platformVersionNumber ?? latest.versionNumber)) return null;
        const primary = latest.assets.find((asset) => asset.role === "primary")
          ?? latest.assets.find((asset) => asset.role === "thumbnail")
          ?? latest.assets[0];
        const thumbnail = latest.assets.find((asset) => asset.role === "thumbnail");
        return primary?.url ? { layerId: layer.id, url: primary.url, posterUrl: thumbnail?.url ?? primary.url } : null;
      } catch (refreshError) {
        console.warn(`Could not refresh published element asset ${layer.platformElementId}:`, refreshError);
        return null;
      }
    })).then((results) => {
      if (!active) return;
      const refreshed = new Map<string, { layerId: string; url: string; posterUrl: string }>();
      for (const item of results) if (item) refreshed.set(item.layerId, item);
      if (refreshed.size === 0) return;
      const current = documentStateRef.current;
      if (!current) return;
      let changed = false;
      const layers = current.layers.map((rawLayer) => {
        if (!isElementLayer(rawLayer)) return rawLayer;
        const urls = refreshed.get(rawLayer.id);
        if (!urls || (rawLayer.platformSourceUrl === urls.url && rawLayer.platformPosterUrl === urls.posterUrl && (rawLayer.visual !== "image" || rawLayer.imageUrl === urls.url))) return rawLayer;
        changed = true;
        return {
          ...rawLayer,
          platformSourceUrl: urls.url,
          platformPosterUrl: urls.posterUrl,
          ...(rawLayer.visual === "image" ? { imageUrl: urls.url } : {}),
        };
      });
      if (!changed) return;
      const next = { ...current, layers };
      documentStateRef.current = next;
      setDocumentState(next);
      setRevision((value) => value + 1);
      setSaveStatus("unsaved");
    });
    return () => { active = false; };
  }, [project?.id, documentState]);

  const updateTextLayer = (id: string, patch: Partial<DesignTextLayer>) => {
    commitDocumentChange((current) => ({
      ...current,
      layers: current.layers.map((layer) =>
        layer.id === id ? { ...layer, ...patch } : layer,
      ),
    }));
  };

  const updateSelectedSolidFill = (color: string) => {
    if (selectedTextLayer) {
      updateTextLayer(selectedTextLayer.id, { color, fillMode: "solid" });
    } else if (selectedElementLayer) {
      updateElementLayer(selectedElementLayer.id, { fill: color, fillMode: "solid" });
    }
  };

  const updateSelectedGradientMode = (type: "linear" | "radial") => {
    const stops = selectedGradientStops.length >= 2
      ? selectedGradientStops
      : [{ color: "#7C5CFC", position: 0 }, { color: "#27C2D1", position: 100 }];
    if (selectedTextLayer) {
      updateTextLayer(selectedTextLayer.id, {
        fillMode: "gradient",
        gradientType: type,
        gradientStops: stops,
        gradientStart: stops[0]?.color ?? "#7C5CFC",
        gradientEnd: stops[stops.length - 1]?.color ?? "#27C2D1",
        gradientAngle: selectedGradientAngle,
      });
    } else if (selectedElementLayer) {
      updateElementLayer(selectedElementLayer.id, {
        fillMode: "gradient",
        gradientType: type,
        gradientStops: stops,
        gradientAngle: selectedGradientAngle,
      });
    }
  };

  const updateSelectedGradientStop = (index: number, patch: Partial<GradientStop>) => {
    const nextStops = selectedGradientStops.map((stop, stopIndex) =>
      stopIndex === index ? { ...stop, ...patch } : stop,
    );
    if (selectedTextLayer) {
      updateTextLayer(selectedTextLayer.id, {
        fillMode: "gradient",
        gradientStops: nextStops,
        gradientStart: nextStops[0]?.color,
        gradientEnd: nextStops[nextStops.length - 1]?.color,
      });
    } else if (selectedElementLayer) {
      updateElementLayer(selectedElementLayer.id, { fillMode: "gradient", gradientStops: nextStops });
    }
  };

  const setSelectedGradientStopCount = (count: number) => {
    const defaults = ["#7C5CFC", "#27C2D1", "#F59E0B", "#EC4899", "#16A34A", "#F97316"];
    const nextStops = Array.from({ length: count }, (_, index) => selectedGradientStops[index] ?? {
      color: defaults[index] ?? "#FFFFFF",
      position: Math.round((index / Math.max(1, count - 1)) * 100),
    }).map((stop, index) => ({ ...stop, position: Math.round((index / Math.max(1, count - 1)) * 100) }));
    if (selectedTextLayer) {
      updateTextLayer(selectedTextLayer.id, {
        fillMode: "gradient",
        gradientStops: nextStops,
        gradientStart: nextStops[0]?.color,
        gradientEnd: nextStops[nextStops.length - 1]?.color,
      });
    } else if (selectedElementLayer) {
      updateElementLayer(selectedElementLayer.id, { fillMode: "gradient", gradientStops: nextStops });
    }
  };

  const addSelectedGradientStop = () => {
    if (selectedGradientStops.length >= 6) return;
    const lastPosition = selectedGradientStops[selectedGradientStops.length - 1]?.position ?? 100;
    const nextStops = [...selectedGradientStops, {
      color: "#F59E0B",
      position: Math.max(5, Math.min(95, lastPosition - 10)),
    }].sort((a, b) => a.position - b.position);
    if (selectedTextLayer) updateTextLayer(selectedTextLayer.id, { fillMode: "gradient", gradientStops: nextStops });
    else if (selectedElementLayer) updateElementLayer(selectedElementLayer.id, { fillMode: "gradient", gradientStops: nextStops });
  };

  const removeSelectedGradientStop = (index: number) => {
    if (selectedGradientStops.length <= 2) return;
    const nextStops = selectedGradientStops.filter((_, stopIndex) => stopIndex !== index);
    if (selectedTextLayer) {
      updateTextLayer(selectedTextLayer.id, {
        fillMode: "gradient", gradientStops: nextStops,
        gradientStart: nextStops[0]?.color, gradientEnd: nextStops[nextStops.length - 1]?.color,
      });
    } else if (selectedElementLayer) {
      updateElementLayer(selectedElementLayer.id, { fillMode: "gradient", gradientStops: nextStops });
    }
  };

  const applySelectedGradientPreset = (colors: string[], angle = 90, type: "linear" | "radial" = "linear") => {
    const stops = colors.map((color, index) => ({
      color,
      position: Math.round((index / Math.max(1, colors.length - 1)) * 100),
    }));
    if (selectedTextLayer) {
      updateTextLayer(selectedTextLayer.id, {
        fillMode: "gradient", gradientType: type, gradientStops: stops,
        gradientStart: colors[0], gradientEnd: colors[colors.length - 1], gradientAngle: angle,
      });
    } else if (selectedElementLayer) {
      updateElementLayer(selectedElementLayer.id, {
        fillMode: "gradient", gradientType: type, gradientStops: stops, gradientAngle: angle,
      });
    }
  };

  const setSelectedGradientAngle = (angle: number) => {
    if (selectedTextLayer) updateTextLayer(selectedTextLayer.id, { gradientAngle: angle });
    else if (selectedElementLayer) updateElementLayer(selectedElementLayer.id, { gradientAngle: angle });
  };

  const setSelectedGradientKind = (type: "linear" | "radial") => {
    if (selectedTextLayer) updateTextLayer(selectedTextLayer.id, { gradientType: type, fillMode: "gradient" });
    else if (selectedElementLayer) updateElementLayer(selectedElementLayer.id, { gradientType: type, fillMode: "gradient" });
  };

  const applyFontFamily = (family: string) => {
    setActiveFontFamily(family);
    setRecentFonts((current) => [family, ...current.filter((item) => item !== family)].slice(0, 8));
    if (selectedLayerId) updateTextLayer(selectedLayerId, { fontFamily: family });
  };

  const toggleFavoriteFont = (family: string) => {
    setFavoriteFonts((current) => current.includes(family)
      ? current.filter((item) => item !== family)
      : [...current, family]);
  };

  const applyFontCombination = (combo: (typeof FONT_COMBINATIONS)[number], role: "heading" | "body" = "heading") => {
    const selectedFont = role === "heading" ? combo.heading : combo.body;
    setActiveFontFamily(selectedLayerId ? selectedFont : combo.heading);
    setRecentFonts((current) => [selectedFont, ...current.filter((item) => item !== selectedFont)].slice(0, 8));
    commitDocumentChange((current) => ({
      ...current,
      typography: {
        heading: combo.heading,
        body: combo.body,
        accent: combo.accent,
        combination: combo.name,
      },
      layers: current.layers.map((layer) => {
        if (selectedLayerId && layer.id === selectedLayerId && layer.type === "text") {
          return {
            ...layer,
            fontFamily: selectedFont,
            fontWeight: role === "heading" ? combo.headingWeight : combo.bodyWeight,
          };
        }
        return layer;
      }),
    }));
  };

  const applyTextStylePreset = (preset: TextStylePreset) => {
    if (!selectedLayerId) {
      setFontStorageMessage("Select a text layer on the canvas before applying a text style.");
      return;
    }
    updateTextLayer(selectedLayerId, preset.patch as Partial<DesignTextLayer>);
    if (preset.patch.fontFamily) {
      setActiveFontFamily(preset.patch.fontFamily);
      setRecentFonts((current) => [preset.patch.fontFamily!, ...current.filter((item) => item !== preset.patch.fontFamily)].slice(0, 8));
    }
    setFontStorageMessage(`${preset.name} applied to selected text.`);
  };

  const uploadUserFont = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!fontLicenseConfirmed) {
      setFontStorageMessage("Please confirm that you have permission to use this font in your projects.");
      return;
    }
    if (!isSupportedFontFile(file)) {
      setFontStorageMessage("Supported font files: TTF, OTF, WOFF and WOFF2.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setFontStorageMessage("Font file is too large. The maximum file size is 20 MB.");
      return;
    }

    setFontUploadBusy(true);
    setFontStorageMessage("");
    try {
      const family = createFontFamilyName(file.name);
      const storedFont: StoredUserFont = {
        id: createLayerId(),
        family,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        addedAt: Date.now(),
        blob: file,
      };
      await saveStoredFont(storedFont);
      await activateStoredFont(storedFont);
      const nextFonts = await listStoredFonts();
      setUploadedFonts(nextFonts);
      setActiveFontFamily(family);
      setRecentFonts((current) => [family, ...current.filter((item) => item !== family)].slice(0, 8));
      if (selectedLayerId) updateTextLayer(selectedLayerId, { fontFamily: family });
      setFontStorageMessage(`${family} added to My Fonts on this browser.`);
    } catch (uploadError) {
      console.error("Font upload failed:", uploadError);
      setFontStorageMessage(uploadError instanceof Error ? uploadError.message : "Could not add this font.");
    } finally {
      setFontUploadBusy(false);
    }
  };

  const removeUserFont = async (font: StoredUserFont) => {
    try {
      await deleteStoredFont(font.id);
      setUploadedFonts((current) => current.filter((item) => item.id !== font.id));
      setFontStorageMessage(`${font.family} removed from this browser's font library.`);
    } catch (deleteError) {
      setFontStorageMessage(deleteError instanceof Error ? deleteError.message : "Could not remove this font.");
    }
  };

  const filteredFonts = useMemo(() => {
    const query = fontSearch.trim().toLowerCase();
    return FONT_LIBRARY.filter((font) => {
      const matchesSearch = !query || `${font.family} ${font.category} ${font.style}`.toLowerCase().includes(query);
      const matchesCategory = fontCategory === "All"
        || (fontCategory === "Favorites" ? favoriteFonts.includes(font.family) : font.category === fontCategory);
      return matchesSearch && matchesCategory;
    });
  }, [fontSearch, fontCategory, favoriteFonts]);

  const filteredCombinations = useMemo(() => {
    const query = fontSearch.trim().toLowerCase();
    return FONT_COMBINATIONS.filter((combo) =>
      !query || `${combo.name} ${combo.description} ${combo.heading} ${combo.body} ${combo.accent}`.toLowerCase().includes(query),
    );
  }, [fontSearch]);

  const removeTextLayerById = (id: string) => {
    commitDocumentChange((current) => ({
      ...current,
      layers: current.layers.filter((layer) => layer.id !== id),
    }));
    const remainingSelection = selectedLayerIds.filter((layerId) => layerId !== id);
    setSelectedLayerIds(remainingSelection);
    setSelectedLayerId((current) => current === id ? remainingSelection[remainingSelection.length - 1] ?? null : current);
  };

  const selectLayer = (id: string) => {
    const layer = documentState?.layers.find((item) => item.id === id);
    const groupId = typeof layer?.groupId === "string" ? layer.groupId : null;
    const ids = groupId
      ? documentState?.layers.filter((item) => item.groupId === groupId).map((item) => String(item.id)) ?? [id]
      : [id];
    setSelectedLayerId(id);
    setSelectedLayerIds(ids);
  };

  const selectLayers = (ids: string[], primaryId?: string) => {
    const layers = documentState?.layers ?? [];
    const requested = new Set(ids);
    const requestedGroups = new Set(
      layers.filter((layer) => requested.has(String(layer.id)) && typeof layer.groupId === "string").map((layer) => String(layer.groupId)),
    );
    const expanded = layers
      .filter((layer) => requested.has(String(layer.id)) || (typeof layer.groupId === "string" && requestedGroups.has(layer.groupId)))
      .map((layer) => String(layer.id));
    const uniqueIds = [...new Set(expanded)];
    setSelectedLayerIds(uniqueIds);
    setSelectedLayerId(primaryId && uniqueIds.includes(primaryId) ? primaryId : uniqueIds[uniqueIds.length - 1] ?? null);
  };

  const toggleLayerSelection = (id: string) => {
    const layer = documentState?.layers.find((item) => item.id === id);
    const groupId = typeof layer?.groupId === "string" ? layer.groupId : null;
    const idsToToggle = groupId
      ? documentState?.layers.filter((item) => item.groupId === groupId).map((item) => String(item.id)) ?? [id]
      : [id];
    const allSelected = idsToToggle.every((item) => selectedLayerIds.includes(item));
    const next = allSelected
      ? selectedLayerIds.filter((item) => !idsToToggle.includes(item))
      : [...new Set([...selectedLayerIds, ...idsToToggle])];
    setSelectedLayerIds(next);
    setSelectedLayerId((primary) => next.includes(primary ?? "") ? primary : next[next.length - 1] ?? null);
  };

  const moveSelectedLayersBy = (ids: string[], deltaX: number, deltaY: number) => {
    if (!project || !ids.length) return;
    const idSet = new Set(ids);
    commitDocumentChange((current) => ({
      ...current,
      layers: current.layers.map((layer) => {
        if (!idSet.has(String(layer.id)) || layer.locked === true) return layer;
        return {
          ...layer,
          x: clampWorkspaceCoordinate(Number(layer.x) + deltaX, project.width),
          y: clampWorkspaceCoordinate(Number(layer.y) + deltaY, project.height),
        };
      }),
    }));
  };

  const deleteSelectedLayers = (ids: string[]) => {
    if (!ids.length) return;
    const idSet = new Set(ids);
    commitDocumentChange((current) => ({
      ...current,
      layers: current.layers.filter((layer) => !idSet.has(String(layer.id))),
    }));
    setSelectedLayerIds([]);
    setSelectedLayerId(null);
  };

  const getCurrentSelectionIds = () => [...new Set(selectedLayerIds.length ? selectedLayerIds : selectedLayerId ? [selectedLayerId] : [])];

  const copySelectedLayersToClipboard = () => {
    if (!documentState) return;
    const ids = new Set(getCurrentSelectionIds());
    if (!ids.size) return;
    layerClipboardRef.current = documentState.layers
      .filter((layer) => ids.has(String(layer.id)))
      .map((layer) => ({ ...layer }));
    setClipboardHasLayers(layerClipboardRef.current.length > 0);
  };


  const pasteClipboardLayers = () => {
    const saved = layerClipboardRef.current;
    if (!saved.length) return;
    const groupIds = new Map<string, string>();
    const pasted = saved.map((layer) => {
      const oldGroup = typeof layer.groupId === "string" ? layer.groupId : null;
      const newGroup = oldGroup ? (groupIds.get(oldGroup) ?? createLayerId()) : null;
      if (oldGroup && newGroup) groupIds.set(oldGroup, newGroup);
      return {
        ...layer,
        id: createLayerId(),
        name: `${String(layer.name ?? "Layer")} copy`,
        x: Number(layer.x ?? 0) + 24,
        y: Number(layer.y ?? 0) + 24,
        ...(newGroup ? { groupId: newGroup } : { groupId: undefined }),
      };
    });
    commitDocumentChange((current) => ({ ...current, layers: [...current.layers, ...pasted] }));
    const ids = pasted.map((layer) => String(layer.id));
    setSelectedLayerIds(ids);
    setSelectedLayerId(ids[ids.length - 1] ?? null);
  };

  const toggleSelectedLayerFlip = (axis: "x" | "y") => {
    if (!documentState) return;
    const ids = new Set(getCurrentSelectionIds());
    if (!ids.size) return;
    const field = axis === "x" ? "flipX" : "flipY";
    commitDocumentChange((current) => ({
      ...current,
      layers: current.layers.map((layer) => ids.has(String(layer.id)) && layer.locked !== true
        ? { ...layer, [field]: layer[field] !== true }
        : layer),
    }));
  };

  const moveSelectedLayersToStack = (placement: "front" | "back") => {
    const ids = getCurrentSelectionIds();
    if (!ids.length) return;
    const idSet = new Set(ids);
    commitDocumentChange((current) => {
      const moving = current.layers.filter((layer) => idSet.has(String(layer.id)));
      const remaining = current.layers.filter((layer) => !idSet.has(String(layer.id)));
      return { ...current, layers: placement === "front" ? [...remaining, ...moving] : [...moving, ...remaining] };
    });
  };

  const openCropMode = () => {
    if (!selectedElementLayer || selectedElementLayer.visual !== "image" || selectedElementLayer.locked) return;
    setCropDraft({ top: selectedElementLayer.cropInsets?.top ?? 0, right: selectedElementLayer.cropInsets?.right ?? 0, bottom: selectedElementLayer.cropInsets?.bottom ?? 0, left: selectedElementLayer.cropInsets?.left ?? 0 });
    setCropMode(true);
    setEraserMode(false);
  };

  const applyCrop = () => {
    if (!selectedElementLayer || selectedElementLayer.visual !== "image") return;
    const crop = { ...cropDraft };
    const horizontal = crop.left + crop.right;
    const vertical = crop.top + crop.bottom;
    if (horizontal > 0.85) {
      const scale = 0.85 / horizontal;
      crop.left *= scale;
      crop.right *= scale;
    }
    if (vertical > 0.85) {
      const scale = 0.85 / vertical;
      crop.top *= scale;
      crop.bottom *= scale;
    }
    updateElementLayer(selectedElementLayer.id, { cropInsets: crop });
    setCropMode(false);
  };

  const duplicateSelectedLayers = (ids: string[]) => {
    if (!documentState || !ids.length) return;
    const idSet = new Set(ids);
    const originals = documentState.layers.filter((layer) => idSet.has(String(layer.id)) && layer.locked !== true);
    if (!originals.length) return;
    const newGroupId = originals.length > 1 ? createLayerId() : undefined;
    const duplicates = originals.map((layer) => ({
      ...layer,
      id: createLayerId(),
      name: `${String(layer.name ?? "Layer")} copy`,
      x: Number(layer.x ?? 0) + 24,
      y: Number(layer.y ?? 0) + 24,
      ...(newGroupId ? { groupId: newGroupId } : { groupId: undefined }),
    }));
    commitDocumentChange((current) => ({ ...current, layers: [...current.layers, ...duplicates] }));
    const duplicateIds = duplicates.map((layer) => String(layer.id));
    setSelectedLayerIds(duplicateIds);
    setSelectedLayerId(duplicateIds[duplicateIds.length - 1] ?? null);
  };

  const toggleSelectedLayersLock = (ids: string[]) => {
    if (!ids.length) return;
    const idSet = new Set(ids);
    const selected = documentState?.layers.filter((layer) => idSet.has(String(layer.id))) ?? [];
    const shouldLock = selected.some((layer) => layer.locked !== true);
    commitDocumentChange((current) => ({
      ...current,
      layers: current.layers.map((layer) => idSet.has(String(layer.id)) ? { ...layer, locked: shouldLock } : layer),
    }));
  };

  const groupSelectedLayers = (ids: string[]) => {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length < 2) return;
    const idSet = new Set(uniqueIds);
    const groupId = createLayerId();
    commitDocumentChange((current) => ({
      ...current,
      layers: current.layers.map((layer) => idSet.has(String(layer.id)) ? { ...layer, groupId } : layer),
    }));
    setSelectedLayerIds(uniqueIds);
    setSelectedLayerId(uniqueIds[uniqueIds.length - 1] ?? null);
  };

  const ungroupSelectedLayers = (ids: string[]) => {
    const idSet = new Set(ids);
    commitDocumentChange((current) => ({
      ...current,
      layers: current.layers.map((layer) => {
        if (!idSet.has(String(layer.id))) return layer;
        const ungrouped: Record<string, unknown> = { ...layer };
        delete ungrouped.groupId;
        return ungrouped;
      }),
    }));
  };

  const removeSelectedLayer = () => {
    if (selectedLayerId) removeTextLayerById(selectedLayerId);
  };

  const duplicateTextLayerById = (id: string) => {
    if (!documentState) return;
    const source = documentState.layers.find(
      (layer): layer is DesignTextLayer => isTextLayer(layer) && layer.id === id,
    );
    if (!source) return;
    const duplicate: DesignTextLayer = {
      ...source,
      id: createLayerId(),
      name: `${source.name} copy`,
      x: source.x + 28,
      y: source.y + 28,
    };
    commitDocumentChange((current) => ({
      ...current,
      layers: [...current.layers, duplicate],
    }));
    setSelectedLayerId(duplicate.id);
    setSelectedLayerIds([duplicate.id]);
  };

  const duplicateElementLayerById = (id: string) => {
    if (!documentState) return;
    const source = documentState.layers.find(
      (layer): layer is DesignElementLayer => isElementLayer(layer) && layer.id === id,
    );
    if (!source) return;
    const duplicate: DesignElementLayer = {
      ...source,
      id: createLayerId(),
      name: `${source.name} copy`,
      x: source.x + 24,
      y: source.y + 24,
    };
    commitDocumentChange((current) => ({ ...current, layers: [...current.layers, duplicate] }));
    setSelectedLayerId(duplicate.id);
    setSelectedLayerIds([duplicate.id]);
  };

  const duplicateSelectedLayer = () => {
    if (!selectedLayerId) return;
    const selected = documentState?.layers.find((layer) => layer.id === selectedLayerId);
    if (selected && isElementLayer(selected)) duplicateElementLayerById(selectedLayerId);
    else duplicateTextLayerById(selectedLayerId);
  };

  const clampWorkspaceCoordinate = (value: number, axisSize: number) =>
    Math.max(-axisSize * 3, Math.min(axisSize * 4, Math.round(value)));

  const moveTextLayer = (id: string, x: number, y: number) => {
    if (!project) return;
    updateTextLayer(id, {
      x: clampWorkspaceCoordinate(x, project.width),
      y: clampWorkspaceCoordinate(y, project.height),
    });
  };

  const resizeTextLayer = (id: string, width: number, fontSize: number, x?: number, y?: number) => {
    if (!project) return;
    updateTextLayer(id, {
      width: Math.max(40, Math.min(16384, Math.round(width))),
      fontSize: Math.max(8, Math.min(1200, Math.round(fontSize))),
      ...(typeof x === "number" ? { x: clampWorkspaceCoordinate(x, project.width) } : {}),
      ...(typeof y === "number" ? { y: clampWorkspaceCoordinate(y, project.height) } : {}),
    });
  };

  const moveElementLayer = (id: string, x: number, y: number) => {
    if (!project) return;
    updateElementLayer(id, {
      x: clampWorkspaceCoordinate(x, project.width),
      y: clampWorkspaceCoordinate(y, project.height),
    });
  };

  const resizeElementLayer = (id: string, width: number, height: number, x?: number, y?: number) => {
    if (!project) return;
    const currentLayer = document.layers.find((layer) => String(layer.id) === id);
    const nextWidth = Math.max(24, Math.min(16384, Math.round(width)));
    const nextHeight = Math.max(24, Math.min(16384, Math.round(height)));
    const patch: Partial<DesignElementLayer> = {
      width: nextWidth,
      height: nextHeight,
      ...(typeof x === "number" ? { x: clampWorkspaceCoordinate(x, project.width) } : {}),
      ...(typeof y === "number" ? { y: clampWorkspaceCoordinate(y, project.height) } : {}),
    };
    if (currentLayer && isElementLayer(currentLayer) && currentLayer.visual === "drawing" && currentLayer.drawingTool === "line" && currentLayer.lineStart && currentLayer.lineEnd) {
      const scaleX = nextWidth / Math.max(1, currentLayer.width);
      const scaleY = nextHeight / Math.max(1, currentLayer.height);
      const lineStart = { x: currentLayer.lineStart.x * scaleX, y: currentLayer.lineStart.y * scaleY };
      const lineEnd = { x: currentLayer.lineEnd.x * scaleX, y: currentLayer.lineEnd.y * scaleY };
      patch.lineStart = lineStart;
      patch.lineEnd = lineEnd;
      patch.pathData = `M ${lineStart.x.toFixed(2)} ${lineStart.y.toFixed(2)} L ${lineEnd.x.toFixed(2)} ${lineEnd.y.toFixed(2)}`;
    }
    updateElementLayer(id, patch);
  };

  const rotateTextLayer = (id: string, rotation: number) => {
    updateTextLayer(id, { rotation: Math.round(rotation * 10) / 10 });
  };

  const rotateElementLayer = (id: string, rotation: number) => {
    updateElementLayer(id, { rotation: Math.round(rotation * 10) / 10 });
  };

  // The document stores layers bottom-to-top. The Layers panel displays
  // top-to-bottom, so the target index is translated through a reversed list.
  const moveLayerToPosition = (id: string, targetTopIndex: number) => {
    commitDocumentChange((current) => {
      const topToBottom = [...current.layers].reverse();
      const sourceIndex = topToBottom.findIndex((layer) => String(layer.id) === id);
      if (sourceIndex < 0 || targetTopIndex < 0 || targetTopIndex >= topToBottom.length || sourceIndex === targetTopIndex) return current;
      const [moving] = topToBottom.splice(sourceIndex, 1);
      if (!moving) return current;
      topToBottom.splice(targetTopIndex, 0, moving);
      return { ...current, layers: topToBottom.reverse() };
    });
  };


  const toggleLayerVisibilityById = (id: string) => {
    commitDocumentChange((current) => ({
      ...current,
      layers: current.layers.map((layer) => String(layer.id) === id
        ? { ...layer, visible: layer.visible === false }
        : layer),
    }));
  };

  const setLayersVisibility = (ids: string[], visible: boolean) => {
    if (!ids.length) return;
    const idSet = new Set(ids);
    commitDocumentChange((current) => ({
      ...current,
      layers: current.layers.map((layer) => idSet.has(String(layer.id)) ? { ...layer, visible } : layer),
    }));
  };

  const renameLayerById = (id: string, value: string) => {
    const name = value.trim().slice(0, 80);
    if (!name) return;
    commitDocumentChange((current) => ({
      ...current,
      layers: current.layers.map((layer) => String(layer.id) === id ? { ...layer, name } : layer),
    }));
  };

  const beginRenameLayer = (layer: Record<string, unknown>) => {
    setRenamingLayerId(String(layer.id));
    setRenamingLayerName(String(layer.name ?? layer.type ?? "Layer"));
  };

  const finishRenameLayer = (id: string, save: boolean) => {
    if (save) renameLayerById(id, renamingLayerName);
    setRenamingLayerId(null);
    setRenamingLayerName("");
  };

  const toggleTextLayerLockById = (id: string) => {
    if (!documentState) return;
    const selected = documentState.layers.find(
      (layer): layer is DesignTextLayer => isTextLayer(layer) && layer.id === id,
    );
    if (!selected) return;
    updateTextLayer(selected.id, { locked: !selected.locked });
  };

  const toggleElementLayerLockById = (id: string) => {
    const selected = documentState?.layers.find((layer) => isElementLayer(layer) && layer.id === id);
    if (!selected) return;
    updateElementLayer(id, { locked: !selected.locked });
  };

  const toggleSelectedLayerLock = () => {
    if (!selectedLayerId) return;
    const selected = documentState?.layers.find((layer) => layer.id === selectedLayerId);
    if (selected && isElementLayer(selected)) toggleElementLayerLockById(selectedLayerId);
    else toggleTextLayerLockById(selectedLayerId);
  };

  const fitZoom = useCallback(() => {
    const viewport = stageRef.current;
    if (!viewport || !project) return;
    const padding = isMobileEditor ? 32 : 112;
    const availableWidth = Math.max(100, viewport.clientWidth - padding);
    const availableHeight = Math.max(100, viewport.clientHeight - padding);
    setCanvasPan({ x: 0, y: 0 });
    setZoom(clampZoom(Math.min(availableWidth / project.width, availableHeight / project.height, 1)));
  }, [project, isMobileEditor]);

  useEffect(() => {
    if (!project || project.projectType !== "design") return;
    const frame = window.requestAnimationFrame(fitZoom);
    window.addEventListener("resize", fitZoom);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", fitZoom);
    };
  }, [project, fitZoom]);

  const saveLabel = useMemo(() => {
    if (saveStatus === "loading") return "Loading";
    if (saveStatus === "saving") return "Saving to workspace";
    if (saveStatus === "error") return "Save failed";
    if (revision > savedRevision) return "Unsaved changes";
    return "Saved to Neon";
  }, [saveStatus, revision, savedRevision]);

  if (loading) {
    return <div className="dse-state-screen"><div className="dse-state-card"><div className="dse-loading-mark" /><strong>Opening your project</strong><span>Loading project settings and design document…</span></div></div>;
  }

  if (error && !project) {
    return <div className="dse-state-screen"><div className="dse-state-card"><strong>Could not open project</strong><span>{error}</span><button type="button" onClick={onBack}><ArrowLeft size={15} /> Back to workspace</button></div></div>;
  }

  if (!project) return null;

  // APNI_VIDEO_STUDIO_MVP_V1: Video projects use their own timeline workspace.
  if (project.projectType === "video") {
    return <VideoEditorWorkspace project={project} onBack={onBack} />;
  }

  if (project.projectType !== "design") {
    return (
      <div className="dse-state-screen">
        <div className="dse-state-card dse-coming-card">
          <span className="dse-brand-symbol"><Sparkles size={22} /></span>
          <span className="dse-kicker">APNI MOTION STUDIO</span>
          <h1>{project.projectType === "gif" ? "GIF Studio" : "Video Studio"}</h1>
          <p>This project is saved. The {project.projectType === "gif" ? "GIF" : "video"} editing workspace is the next development phase.</p>
          <button type="button" onClick={onBack}><ArrowLeft size={15} /> Back to workspace</button>
        </div>
      </div>
    );
  }

  const document = documentState ?? createDocument(project);
  const selectedLayerRecord = document.layers.find((layer) => String(layer.id) === selectedLayerId) ?? null;
  const textLayers = document.layers.filter(isTextLayer);
  const elementLayers = document.layers.filter(isElementLayer);
  const orderedLayers = [...document.layers].reverse();
  const normalizedLayerSearch = layerSearch.trim().toLowerCase();
  const filteredOrderedLayers = orderedLayers.filter((layer) => {
    if (!normalizedLayerSearch) return true;
    const searchable = `${String(layer.name ?? "")} ${String(layer.type ?? "")} ${String(layer.category ?? "")}`.toLowerCase();
    return searchable.includes(normalizedLayerSearch);
  });
  const selectedLayerObjects = document.layers.filter((layer) => selectedLayerIds.includes(String(layer.id)));
  const selectedHasGroup = selectedLayerObjects.some((layer) => typeof layer.groupId === "string");
  const selectedHasHidden = selectedLayerObjects.some((layer) => layer.visible === false);
  const selectedTextLayer = textLayers.find((layer) => layer.id === selectedLayerId) ?? null;
  const selectedElementLayer = elementLayers.find((layer) => layer.id === selectedLayerId) ?? null;
  const selectedFillMode: TextFillMode = selectedTextLayer?.fillMode ?? selectedElementLayer?.fillMode ?? "solid";
  const selectedGradientType = selectedTextLayer?.gradientType ?? selectedElementLayer?.gradientType ?? "linear";
  const selectedGradientAngle = selectedTextLayer?.gradientAngle ?? selectedElementLayer?.gradientAngle ?? 90;
  const selectedGradientStops: GradientStop[] = selectedTextLayer?.gradientStops?.length
    ? selectedTextLayer.gradientStops
    : selectedElementLayer?.gradientStops?.length
      ? selectedElementLayer.gradientStops
      : selectedTextLayer
        ? [
            { color: selectedTextLayer.gradientStart ?? "#7C5CFC", position: 0 },
            { color: selectedTextLayer.gradientEnd ?? "#27C2D1", position: 100 },
          ]
        : selectedElementLayer
          ? [{ color: selectedElementLayer.fill, position: 0 }, { color: "#27C2D1", position: 100 }]
          : [{ color: "#7C5CFC", position: 0 }, { color: "#27C2D1", position: 100 }];
  const selectedFillPreview = selectedFillMode === "gradient"
    ? gradientToCss(selectedGradientType, selectedGradientAngle, selectedGradientStops)
    : selectedTextLayer?.color ?? selectedElementLayer?.fill ?? "#7C5CFC";
  const toolShapeAssets = ELEMENT_LIBRARY.filter((asset) => asset.category === "Shapes" && asset.id !== "shape-line" && asset.id !== "shape-sticky-note");
  const presets: TextPreset[] = [
    { label: "Heading", defaultText: "Add a heading", sizeFactor: 0.062, weight: 800 },
    { label: "Subheading", defaultText: "Add a subheading", sizeFactor: 0.043, weight: 650 },
    { label: "Body text", defaultText: "Add a little bit of body text", sizeFactor: 0.026, weight: 400 },
  ];
  const panelTitle: Record<Exclude<EditorPanel, null>, string> = {
    text: "Text", elements: "Elements", uploads: "Uploads", "remove-bg": "Background Remover", brand: "Brand Kit",
    layers: "Layers", fill: "Color & Fill", effects: "Effects", animate: "Animate", position: "Position", canvas: "Canvas", tools: "Creative Tools",
  };
  const togglePanel = (panel: Exclude<EditorPanel, null>) => {
    if (panel !== "tools" || activePanel === "tools") activateDrawingTool("select");
    setActivePanel((current) => current === panel ? null : panel);
  };
  const dragPreset = (event: ReactDragEvent<HTMLButtonElement>, preset: TextPreset) => {
    event.dataTransfer.setData("application/x-apni-text-preset", JSON.stringify(preset));
    event.dataTransfer.effectAllowed = "copy";
  };

  if (loading) {
    return <div className="dse-state-screen"><div className="dse-state-card"><div className="dse-loading-mark" /><strong>Opening your project</strong><span>Loading project settings and design document…</span></div></div>;
  }

  if (error && !project) {
    return <div className="dse-state-screen"><div className="dse-state-card"><strong>Could not open project</strong><span>{error}</span><button type="button" onClick={onBack}><ArrowLeft size={15} /> Back to workspace</button></div></div>;
  }

  if (!project) return null;

  if (project.projectType !== "design") {
    return (
      <div className="dse-state-screen">
        <div className="dse-state-card dse-coming-card">
          <span className="dse-brand-symbol"><Sparkles size={22} /></span>
          <span className="dse-kicker">APNI MOTION STUDIO</span>
          <h1>{project.projectType === "gif" ? "GIF Studio" : "Video Studio"}</h1>
          <p>This project is saved. The {project.projectType === "gif" ? "GIF" : "video"} editing workspace is the next development phase.</p>
          <button type="button" onClick={onBack}><ArrowLeft size={15} /> Back to workspace</button>
        </div>
      </div>
    );
  }

  return (
    <main className={`dse-editor-page${isMobileEditor ? " is-mobile-editor" : ""}`} data-theme={theme}>
      {isMobileEditor && (
        <header className="dse-mobile-topbar">
          <button type="button" className="dse-mobile-topbar-btn dse-mobile-back" onClick={onBack} aria-label="Back to workspace"><ArrowLeft size={19} /></button>
          <div className="dse-mobile-project">
            <strong>{project.name}</strong>
            <span className={`dse-mobile-save${saveStatus === "error" ? " is-error" : ""}`}><i />{saveLabel}</span>
          </div>
          <div className="dse-mobile-topbar-actions">
            <button type="button" className="dse-mobile-topbar-btn" onClick={undoDocumentChange} disabled={!historyState.canUndo} aria-label="Undo" title="Undo"><Undo2 size={18} /></button>
            <button type="button" className="dse-mobile-topbar-btn" onClick={redoDocumentChange} disabled={!historyState.canRedo} aria-label="Redo" title="Redo"><Redo2 size={18} /></button>
            <button type="button" className="dse-mobile-topbar-btn dse-mobile-export-btn" onClick={() => void downloadDesignPng()} disabled={exportingPng || !documentState} aria-label={`Export ${exportFormat.toUpperCase()}`} title={`Export ${exportFormat.toUpperCase()}`}><Download size={17} /><span>{exportingPng ? "…" : "Export"}</span></button>
            <button type="button" className={`dse-mobile-topbar-btn${mobileMoreOpen ? " is-active" : ""}`} onClick={() => setMobileMoreOpen((value) => !value)} aria-label="More options" aria-expanded={mobileMoreOpen}><MoreHorizontal size={19} /></button>
          </div>
        </header>
      )}
      {isMobileEditor && exportMessage && <div className="dse-mobile-export-toast" role="status" aria-live="polite">{exportMessage}</div>}
      {!isMobileEditor && (
      <header className="dse-topbar">
        <div className="dse-topbar-left">
          <button type="button" className="dse-back-button" onClick={onBack} aria-label="Back to workspace"><ArrowLeft size={17} /></button>
          <span className="dse-logo"><Sparkles size={17} /></span>
          <div className="dse-brand-copy"><strong>APNI MOTION</strong><small>DESIGN STUDIO</small></div>
          <span className="dse-top-divider" />
          <div className="dse-project-title"><strong>{project.name}</strong><ChevronDown size={14} /></div>
        </div>
        <div className="dse-topbar-right">
          <span className={`dse-save-state ${saveStatus === "error" ? "is-error" : ""}`}><i />{saveLabel}</span>
          <div className="dse-history-actions" role="toolbar" aria-label="History controls">
            <button type="button" onClick={undoDocumentChange} disabled={!historyState.canUndo} title="Undo · Ctrl+Z" aria-label="Undo"><Undo2 size={16} /></button>
            <button type="button" onClick={redoDocumentChange} disabled={!historyState.canRedo} title="Redo · Ctrl+Shift+Z" aria-label="Redo"><Redo2 size={16} /></button>
          </div>
          <button type="button" className="dse-theme-toggle" onClick={() => setTheme((current) => current === "light" ? "dark" : "light")} aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`} title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}>
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}<span>{theme === "light" ? "Night mode" : "Light mode"}</span>
          </button>
          {exportMessage && <span className={`dse-export-status${exportMessage.endsWith("downloaded") ? " is-success" : exportMessage.startsWith("Preparing") ? "" : " is-error"}`} role="status" aria-live="polite">{exportMessage}</span>}
          <button type="button" className="dse-save-button" onClick={() => void saveDocument(true)} disabled={saveStatus === "saving" || !documentState}><Save size={15} /> Save</button>
          <div className="dse-export-controls" aria-label="Export settings">
            <label className="dse-export-select-wrap">
              <span className="dse-sr-only">Export format</span>
              <select className="dse-export-select" value={exportFormat} onChange={(event) => setExportFormat(event.target.value as ExportFormat)} disabled={exportingPng} aria-label="Export format">
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
                <option value="webp">WebP</option>
              </select>
            </label>
            <label className="dse-export-select-wrap">
              <span className="dse-sr-only">Export scale</span>
              <select className="dse-export-select dse-export-scale" value={exportScale} onChange={(event) => setExportScale(Number(event.target.value) as ExportScale)} disabled={exportingPng} aria-label="Export resolution">
                <option value={1}>1x</option>
                <option value={2}>2x</option>
                <option value={3}>3x</option>
              </select>
            </label>
          </div>
          <button type="button" className="dse-export-button" onClick={() => void downloadDesignPng()} disabled={exportingPng || !documentState} title={`Download the artboard as ${exportFormat.toUpperCase()} at ${exportScale}x resolution`}><Download size={15} /> {exportingPng ? "Exporting…" : `Download ${exportFormat.toUpperCase()}`}</button>
        </div>
      </header>
      )}

      {!isMobileEditor && (<>
      {drawingTool === "line" && (
        <div className="dse-context-toolbar-wrap">
          <div className="dse-context-toolbar dse-element-context-toolbar dse-line-draw-toolbar" role="toolbar" aria-label="New line settings">
            <strong className="dse-selected-element-name">New line</strong>
            <label className="dse-line-color-control"><span>Color</span><input type="color" value={drawingColor} onChange={(event) => setDrawingColor(event.target.value)} aria-label="New line color" /></label>
            <label className="dse-line-width-control"><span>Weight <strong>{drawingSize}px</strong></span><input type="range" min="1" max="36" step="1" value={drawingSize} onChange={(event) => setDrawingSize(Number(event.target.value))} aria-label="New line weight" /></label>
            <small className="dse-line-toolbar-help">Drag once to create; then Select to move, resize, rotate or bend endpoints.</small>
          </div>
        </div>
      )}

      {selectedTextLayer && drawingTool === "select" && (
        <div className="dse-context-toolbar-wrap">
          <div className="dse-context-toolbar" role="toolbar" aria-label="Text formatting toolbar">
            <select className="dse-toolbar-font" value={selectedTextLayer.fontFamily} onChange={(event) => applyFontFamily(event.target.value)} aria-label="Font family">
              {!FONT_LIBRARY.some((font) => font.family === selectedTextLayer.fontFamily) && <option value={selectedTextLayer.fontFamily}>{selectedTextLayer.fontFamily}</option>}
              {FONT_LIBRARY.map((font) => <option key={font.family} value={font.family}>{font.family}</option>)}
              {uploadedFonts.map((font) => <option key={font.id} value={font.family}>{font.family} · My Font</option>)}
            </select>
            <div className="dse-toolbar-size">
              <button type="button" onClick={() => updateTextLayer(selectedTextLayer.id, { fontSize: Math.max(8, selectedTextLayer.fontSize - 2) })} aria-label="Decrease font size"><Minus size={14} /></button>
              <input type="number" min={8} max={700} value={selectedTextLayer.fontSize} onChange={(event) => updateTextLayer(selectedTextLayer.id, { fontSize: Math.max(8, Math.min(700, Number(event.target.value) || 8)) })} aria-label="Font size" />
              <button type="button" onClick={() => updateTextLayer(selectedTextLayer.id, { fontSize: Math.min(700, selectedTextLayer.fontSize + 2) })} aria-label="Increase font size">+</button>
            </div>
            {selectedElementLayer?.visual !== "image" && <button type="button" className={`dse-toolbar-fill-button${activePanel === "fill" ? " is-active" : ""}`} onClick={() => togglePanel("fill")} title="Color and gradient"><span style={{ background: selectedFillPreview }} /><Palette size={15} /><small>Fill</small></button>}
            <span className="dse-toolbar-divider" />
            <button type="button" className={selectedTextLayer.fontWeight >= 700 ? "is-active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { fontWeight: selectedTextLayer.fontWeight >= 700 ? 400 : 700 })} title="Bold"><Bold size={16} /></button>
            <button type="button" className={selectedTextLayer.fontStyle === "italic" ? "is-active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { fontStyle: selectedTextLayer.fontStyle === "italic" ? "normal" : "italic" })} title="Italic"><Italic size={16} /></button>
            <button type="button" className={selectedTextLayer.textDecoration === "underline" ? "is-active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { textDecoration: selectedTextLayer.textDecoration === "underline" ? "none" : "underline" })} title="Underline"><Underline size={16} /></button>
            <span className="dse-toolbar-divider" />
            <button type="button" className={selectedTextLayer.textAlign === "left" ? "is-active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { textAlign: "left" })} title="Align left"><AlignLeft size={16} /></button>
            <button type="button" className={selectedTextLayer.textAlign === "center" ? "is-active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { textAlign: "center" })} title="Align center"><AlignCenter size={16} /></button>
            <button type="button" className={selectedTextLayer.textAlign === "right" ? "is-active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { textAlign: "right" })} title="Align right"><AlignRight size={16} /></button>
            <button type="button" className={spacingOpen ? "is-active" : ""} onClick={() => setSpacingOpen((value) => !value)} title="Spacing"><ArrowLeftRight size={14} /></button>
            <button type="button" className={activePanel === "effects" ? "is-active" : ""} onClick={() => togglePanel("effects")}>Effects</button>
            <button type="button" className={activePanel === "animate" ? "is-active" : ""} onClick={() => togglePanel("animate")}>Animate</button>
            <button type="button" className={activePanel === "position" ? "is-active" : ""} onClick={() => togglePanel("position")}>Position</button>
            <span className="dse-toolbar-divider" />
            <button type="button" onClick={() => toggleSelectedLayerFlip("x")} title="Flip horizontal"><FlipHorizontal size={15} /></button>
            <button type="button" onClick={() => toggleSelectedLayerFlip("y")} title="Flip vertical"><FlipVertical size={15} /></button>
            <button type="button" onClick={copySelectedLayersToClipboard} title="Copy selected"><Copy size={15} /></button>
            <button type="button" onClick={pasteClipboardLayers} disabled={!clipboardHasLayers} title="Paste copied object">Paste</button>
            <button type="button" onClick={() => moveSelectedLayersToStack("front")} title="Bring to front">Front</button>
            <button type="button" onClick={() => moveSelectedLayersToStack("back")} title="Send to back">Back</button>
            <button type="button" className="dse-toolbar-lock" onClick={toggleSelectedLayerLock} title={selectedTextLayer.locked ? "Unlock layer" : "Lock layer"}>{selectedTextLayer.locked ? <Lock size={15} /> : <Unlock size={15} />}</button>
            <button type="button" className="dse-toolbar-delete" onClick={removeSelectedLayer} title="Delete selected text"><Trash2 size={15} /></button>
            {spacingOpen && (
              <div className="dse-spacing-popover">
                <label>Letter spacing <strong>{selectedTextLayer.letterSpacing ?? 0}px</strong><input type="range" min={-10} max={40} step={0.5} value={selectedTextLayer.letterSpacing ?? 0} onChange={(event) => updateTextLayer(selectedTextLayer.id, { letterSpacing: Number(event.target.value) })} /></label>
                <label>Line spacing <strong>{selectedTextLayer.lineHeight ?? 1.16}</strong><input type="range" min={0.7} max={2.5} step={0.05} value={selectedTextLayer.lineHeight ?? 1.16} onChange={(event) => updateTextLayer(selectedTextLayer.id, { lineHeight: Number(event.target.value) })} /></label>
              </div>
            )}
          </div>
        </div>
      )}

      {selectedElementLayer && drawingTool === "select" && (
        <div className="dse-context-toolbar-wrap">
          <div className="dse-context-toolbar dse-element-context-toolbar" role="toolbar" aria-label="Element toolbar">
            <strong className="dse-selected-element-name">{selectedElementLayer.name}</strong>
            {selectedElementLayer.visual === "sticky-note" && (
              <input
                className="dse-sticky-note-text-input"
                type="text"
                value={selectedElementLayer.label}
                onChange={(event) => updateElementLayer(selectedElementLayer.id, { label: event.target.value })}
                aria-label="Sticky note text"
                placeholder="Write a note..."
              />
            )}
            {selectedElementLayer.visual === "image" && (
              <>
                <button
                  type="button"
                  className={`dse-eraser-mode-button${eraserMode ? " is-active" : ""}`}
                  onClick={() => setEraserMode((current) => !current)}
                  disabled={selectedElementLayer.locked}
                  title={eraserMode ? "Finish erasing" : "Erase parts of this image"}
                  aria-pressed={eraserMode}
                >
                  <Eraser size={15} /> {eraserMode ? "Done" : "Erase"}
                </button>
                {eraserMode && (
                  <label className="dse-eraser-size-control">
                    <span>Brush</span>
                    <strong>{eraserBrushSize}px</strong>
                    <input
                      type="range"
                      min="8"
                      max="160"
                      step="2"
                      value={eraserBrushSize}
                      onChange={(event) => setEraserBrushSize(Number(event.target.value))}
                      aria-label="Eraser brush size"
                    />
                  </label>
                )}
                {Boolean(selectedElementLayer.eraserStrokes?.length) && (
                  <button
                    type="button"
                    className="dse-eraser-restore-button"
                    onClick={() => {
                      setEraserMode(false);
                      beginHistoryTransaction();
                      updateElementLayer(selectedElementLayer.id, { eraserStrokes: [] });
                      endHistoryTransaction();
                    }}
                    title="Restore the original image"
                  >
                    Restore
                  </button>
                )}
              </>
            )}
            {selectedElementLayer.visual === "drawing" && selectedElementLayer.drawingTool === "line" ? (
              <>
                <label className="dse-line-color-control"><span>Line color</span><input type="color" value={selectedElementLayer.stroke || selectedElementLayer.fill} onChange={(event) => { setDrawingColor(event.target.value); updateElementLayer(selectedElementLayer.id, { fill: event.target.value, stroke: event.target.value }); }} aria-label="Selected line color" /></label>
                <label className="dse-line-width-control"><span>Weight <strong>{selectedElementLayer.strokeWidth}px</strong></span><input type="range" min="1" max="36" step="1" value={Math.max(1, selectedElementLayer.strokeWidth)} onChange={(event) => { setDrawingSize(Number(event.target.value)); updateElementLayer(selectedElementLayer.id, { strokeWidth: Number(event.target.value) }); }} aria-label="Selected line weight" /></label>
                <small className="dse-line-toolbar-help">Drag the blue and green points to reshape.</small>
              </>
            ) : <button type="button" className={`dse-toolbar-fill-button${activePanel === "fill" ? " is-active" : ""}`} onClick={() => togglePanel("fill")} title="Color and gradient"><span style={{ background: selectedFillPreview }} /><Palette size={15} /><small>Fill</small></button>}
            <label className="dse-element-opacity">Opacity <input type="range" min="0.1" max="1" step="0.05" value={selectedElementLayer.opacity} onChange={(event) => updateElementLayer(selectedElementLayer.id, { opacity: Number(event.target.value) })} /></label>
            <label className="dse-element-rotation" title="Rotation in degrees">
              <RotateCw size={14} />
              <input
                type="number"
                min="-360"
                max="360"
                value={Math.round(selectedElementLayer.rotation)}
                onChange={(event) => rotateElementLayer(selectedElementLayer.id, Number(event.target.value) || 0)}
                aria-label="Element rotation"
              />
              <span>°</span>
            </label>
            {selectedElementLayer.visual === "image" && (
              <button type="button" className={cropMode ? "is-active" : ""} onClick={() => cropMode ? setCropMode(false) : openCropMode()} disabled={selectedElementLayer.locked} title="Crop image"><Crop size={15} /> Crop</button>
            )}
            {selectedElementLayer.visual === "rectangle" && (
              <label className="dse-corner-radius-control"><span>Corner radius</span><strong>{Math.round(selectedElementLayer.cornerRadius ?? 14)} px</strong><input type="range" min="0" max="100" step="1" value={Math.round(selectedElementLayer.cornerRadius ?? 14)} onChange={(event) => updateElementLayer(selectedElementLayer.id, { cornerRadius: Number(event.target.value) })} aria-label="Rectangle corner radius" /></label>
            )}
            {selectedElementLayer.visual === "image" && (
              <label className="dse-corner-radius-control"><span>Corner radius</span><strong>{Math.round(selectedElementLayer.cornerRadius ?? 0)} px</strong><input type="range" min="0" max="100" step="1" value={Math.round(selectedElementLayer.cornerRadius ?? 0)} onChange={(event) => updateElementLayer(selectedElementLayer.id, { cornerRadius: Number(event.target.value) })} aria-label="Image corner radius" /></label>
            )}
            <span className="dse-toolbar-divider" />
            <button type="button" onClick={() => toggleSelectedLayerFlip("x")} title="Flip horizontal"><FlipHorizontal size={15} /></button>
            <button type="button" onClick={() => toggleSelectedLayerFlip("y")} title="Flip vertical"><FlipVertical size={15} /></button>
            <button type="button" className={activePanel === "effects" ? "is-active" : ""} onClick={() => togglePanel("effects")} title="Color effects, shadow and glow">Effects</button>
            <button type="button" className={activePanel === "animate" ? "is-active" : ""} onClick={() => togglePanel("animate")} title="Animate selected element">Animate</button>
            <button type="button" onClick={() => togglePanel("position")} title="Position and layer order">Position</button>
            <button type="button" onClick={copySelectedLayersToClipboard} title="Copy selected"><Copy size={15} /></button>
            <button type="button" onClick={pasteClipboardLayers} disabled={!clipboardHasLayers} title="Paste copied object">Paste</button>
            <button type="button" onClick={() => moveSelectedLayersToStack("front")} title="Bring to front">Front</button>
            <button type="button" onClick={() => moveSelectedLayersToStack("back")} title="Send to back">Back</button>
            <button type="button" onClick={() => duplicateElementLayerById(selectedElementLayer.id)} title="Duplicate element"><Copy size={15} /></button>
            <button type="button" onClick={toggleSelectedLayerLock} title={selectedElementLayer.locked ? "Unlock element" : "Lock element"}>{selectedElementLayer.locked ? <Lock size={15} /> : <Unlock size={15} />}</button>
            <button type="button" className="dse-toolbar-delete" onClick={removeSelectedLayer} title="Delete element"><Trash2 size={15} /></button>
          </div>
        </div>
      )}

      {cropMode && selectedElementLayer?.visual === "image" && (
        <div className="dse-context-toolbar-wrap dse-crop-toolbar-wrap">
          <div className="dse-crop-toolbar" role="group" aria-label="Image crop controls">
            <strong>Crop image</strong>
            {(["top", "right", "bottom", "left"] as const).map((side) => (
              <label key={side} className="dse-crop-side-control">
                <span>{side}</span>
                <input type="range" min="0" max="40" step="1" value={Math.round(cropDraft[side] * 100)} onChange={(event) => setCropDraft((current) => ({ ...current, [side]: Number(event.target.value) / 100 }))} />
                <strong>{Math.round(cropDraft[side] * 100)}%</strong>
              </label>
            ))}
            <button type="button" onClick={() => setCropDraft({ top: 0, right: 0, bottom: 0, left: 0 })}>Reset</button>
            <button type="button" onClick={() => setCropMode(false)}>Cancel</button>
            <button type="button" className="is-primary" onClick={applyCrop}>Apply crop</button>
          </div>
        </div>
      )}
      </>)}

      {isMobileEditor && (
        <div className="dse-mobile-context-stack">
          {cropMode && selectedElementLayer?.visual === "image" && (
            <div className="dse-mobile-context-toolbar dse-mobile-crop-toolbar" role="group" aria-label="Crop image">
              <strong className="dse-mobile-context-title">Crop</strong>
              {(["top", "right", "bottom", "left"] as const).map((side) => (
                <label key={side} className="dse-mobile-slider-field">
                  <span>{side} {Math.round(cropDraft[side] * 100)}%</span>
                  <input type="range" min="0" max="40" step="1" value={Math.round(cropDraft[side] * 100)} onChange={(event) => setCropDraft((current) => ({ ...current, [side]: Number(event.target.value) / 100 }))} />
                </label>
              ))}
              <button type="button" onClick={() => setCropDraft({ top: 0, right: 0, bottom: 0, left: 0 })}>Reset</button>
              <button type="button" onClick={() => setCropMode(false)}>Cancel</button>
              <button type="button" className="is-primary" onClick={applyCrop}>Apply crop</button>
            </div>
          )}

          {!cropMode && drawingTool === "line" && (
            <div className="dse-mobile-context-toolbar" role="toolbar" aria-label="New line settings">
              <strong className="dse-mobile-context-title">New line</strong>
              <label className="dse-mobile-color-field" title="Line color"><input type="color" value={drawingColor} onChange={(event) => setDrawingColor(event.target.value)} aria-label="New line color" /></label>
              <label className="dse-mobile-slider-field"><span>Weight {drawingSize}px</span><input type="range" min="1" max="36" step="1" value={drawingSize} onChange={(event) => setDrawingSize(Number(event.target.value))} aria-label="New line weight" /></label>
            </div>
          )}

          {!cropMode && drawingTool === "select" && selectedTextLayer && (
            <div className="dse-mobile-context-toolbar" role="toolbar" aria-label="Text editing toolbar">
              <select className="dse-mobile-font-select" value={selectedTextLayer.fontFamily} onChange={(event) => applyFontFamily(event.target.value)} aria-label="Font family">
                {!FONT_LIBRARY.some((font) => font.family === selectedTextLayer.fontFamily) && <option value={selectedTextLayer.fontFamily}>{selectedTextLayer.fontFamily}</option>}
                {FONT_LIBRARY.map((font) => <option key={font.family} value={font.family}>{font.family}</option>)}
                {uploadedFonts.map((font) => <option key={font.id} value={font.family}>{font.family} · My Font</option>)}
              </select>
              <div className="dse-mobile-size-stepper">
                <button type="button" onClick={() => updateTextLayer(selectedTextLayer.id, { fontSize: Math.max(8, selectedTextLayer.fontSize - 2) })} aria-label="Decrease font size"><Minus size={14} /></button>
                <input type="number" min={8} max={700} value={selectedTextLayer.fontSize} onChange={(event) => updateTextLayer(selectedTextLayer.id, { fontSize: Math.max(8, Math.min(700, Number(event.target.value) || 8)) })} aria-label="Font size" />
                <button type="button" onClick={() => updateTextLayer(selectedTextLayer.id, { fontSize: Math.min(700, selectedTextLayer.fontSize + 2) })} aria-label="Increase font size">+</button>
              </div>
              <label className="dse-mobile-color-field" title="Text color"><input type="color" value={selectedTextLayer.color} onChange={(event) => updateTextLayer(selectedTextLayer.id, { color: event.target.value, fillMode: "solid" })} aria-label="Text color" /></label>
              <button type="button" className={selectedTextLayer.fontWeight >= 700 ? "is-active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { fontWeight: selectedTextLayer.fontWeight >= 700 ? 400 : 700 })} aria-label="Bold"><Bold size={16} /></button>
              <button type="button" className={selectedTextLayer.fontStyle === "italic" ? "is-active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { fontStyle: selectedTextLayer.fontStyle === "italic" ? "normal" : "italic" })} aria-label="Italic"><Italic size={16} /></button>
              <button type="button" className={selectedTextLayer.textAlign === "left" ? "is-active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { textAlign: "left" })} aria-label="Align left"><AlignLeft size={16} /></button>
              <button type="button" className={selectedTextLayer.textAlign === "center" ? "is-active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { textAlign: "center" })} aria-label="Align center"><AlignCenter size={16} /></button>
              <button type="button" className={selectedTextLayer.textAlign === "right" ? "is-active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { textAlign: "right" })} aria-label="Align right"><AlignRight size={16} /></button>
              <button type="button" className={spacingOpen ? "is-active" : ""} onClick={() => setSpacingOpen((value) => !value)} aria-label="Spacing"><ArrowLeftRight size={16} /><span>Spacing</span></button>
              <button type="button" className={activePanel === "effects" ? "is-active" : ""} onClick={() => togglePanel("effects")}><span>Effects</span></button>
              <button type="button" className={activePanel === "position" ? "is-active" : ""} onClick={() => togglePanel("position")}><Move size={15} /><span>Position</span></button>
              <button type="button" onClick={() => duplicateTextLayerById(selectedTextLayer.id)} aria-label="Duplicate text"><Copy size={16} /></button>
              <button type="button" className="is-danger" onClick={removeSelectedLayer} aria-label="Delete text"><Trash2 size={16} /></button>
            </div>
          )}

          {!cropMode && drawingTool === "select" && selectedTextLayer && spacingOpen && (
            <div className="dse-mobile-context-toolbar dse-mobile-spacing-row" role="group" aria-label="Text spacing">
              <label className="dse-mobile-slider-field"><span>Line height</span><input type="range" min="0.8" max="2.4" step="0.05" value={selectedTextLayer.lineHeight ?? 1.16} onChange={(event) => updateTextLayer(selectedTextLayer.id, { lineHeight: Number(event.target.value) })} /></label>
              <label className="dse-mobile-slider-field"><span>Letter spacing</span><input type="range" min="-4" max="24" step="1" value={selectedTextLayer.letterSpacing ?? 0} onChange={(event) => updateTextLayer(selectedTextLayer.id, { letterSpacing: Number(event.target.value) })} /></label>
            </div>
          )}

          {!cropMode && drawingTool === "select" && selectedElementLayer && (
            <div className="dse-mobile-context-toolbar" role="toolbar" aria-label="Element editing toolbar">
              {selectedElementLayer.visual === "image" ? (
                <>
                  <button type="button" onClick={() => { replaceImageTargetRef.current = selectedElementLayer.id; mediaUploadInputRef.current?.click(); }} disabled={mediaUploading}><Upload size={16} /><span>Replace</span></button>
                  <button type="button" onClick={() => setCropMode(true)}><Crop size={16} /><span>Crop</span></button>
                  <button type="button" onClick={() => toggleSelectedLayerFlip("x")} aria-label="Flip horizontal"><FlipHorizontal size={16} /></button>
                  <button type="button" onClick={() => toggleSelectedLayerFlip("y")} aria-label="Flip vertical"><FlipVertical size={16} /></button>
                  <button type="button" onClick={() => updateElementLayer(selectedElementLayer.id, { rotation: ((selectedElementLayer.rotation ?? 0) + 15) % 360 })}><RotateCw size={16} /><span>Rotate</span></button>
                  <label className="dse-mobile-slider-field"><span>Opacity</span><input type="range" min="0.1" max="1" step="0.05" value={selectedElementLayer.opacity} onChange={(event) => updateElementLayer(selectedElementLayer.id, { opacity: Number(event.target.value) })} /></label>
                  <button type="button" className={activePanel === "position" ? "is-active" : ""} onClick={() => togglePanel("position")}><Move size={16} /><span>Position</span></button>
                  <button type="button" className="is-danger" onClick={removeSelectedLayer} aria-label="Delete image"><Trash2 size={16} /></button>
                </>
              ) : (
                <>
                  <label className="dse-mobile-color-field" title="Fill color"><input type="color" value={selectedElementLayer.fill} onChange={(event) => updateSelectedSolidFill(event.target.value)} aria-label="Fill color" /></label>
                  <label className="dse-mobile-color-field" title="Border color"><input type="color" value={selectedElementLayer.stroke || "#000000"} onChange={(event) => updateElementLayer(selectedElementLayer.id, { stroke: event.target.value })} aria-label="Border color" /></label>
                  <label className="dse-mobile-slider-field"><span>Radius</span><input type="range" min="0" max="120" step="1" value={selectedElementLayer.cornerRadius ?? 0} onChange={(event) => updateElementLayer(selectedElementLayer.id, { cornerRadius: Number(event.target.value) })} /></label>
                  <label className="dse-mobile-slider-field"><span>Opacity</span><input type="range" min="0.1" max="1" step="0.05" value={selectedElementLayer.opacity} onChange={(event) => updateElementLayer(selectedElementLayer.id, { opacity: Number(event.target.value) })} /></label>
                  <button type="button" onClick={() => updateElementLayer(selectedElementLayer.id, { rotation: ((selectedElementLayer.rotation ?? 0) + 15) % 360 })}><RotateCw size={16} /><span>Rotate</span></button>
                  <button type="button" className={activePanel === "position" ? "is-active" : ""} onClick={() => togglePanel("position")}><Move size={16} /><span>Position</span></button>
                  <button type="button" onClick={() => duplicateElementLayerById(selectedElementLayer.id)} aria-label="Duplicate element"><Copy size={16} /></button>
                  <button type="button" className="is-danger" onClick={removeSelectedLayer} aria-label="Delete element"><Trash2 size={16} /></button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      <div className={`dse-workspace-layout${activePanel ? " has-drawer" : ""}`}>
        <nav className="dse-tool-rail" aria-label="Design tools">
          <button type="button" className="dse-rail-home" onClick={onBack} title="Back to workspace"><ArrowLeft size={18} /></button>
          <span className="dse-rail-divider" />
          <button type="button" className={activePanel === "text" ? "active" : ""} onClick={() => togglePanel("text")} title="Text"><Type size={19} /><small>Text</small></button>
          <button type="button" className={activePanel === "elements" ? "active" : ""} onClick={() => togglePanel("elements")} title="Elements"><Sparkles size={19} /><small>Elements</small></button>
          <button type="button" className={activePanel === "uploads" ? "active" : ""} onClick={() => togglePanel("uploads")} title="Uploads"><ImageIcon size={19} /><small>Uploads</small></button>
          <button type="button" className={activePanel === "remove-bg" ? "active" : ""} onClick={() => togglePanel("remove-bg")} title="Background Remover"><WandSparkles size={19} /><small>Remove BG</small></button>
          <button type="button" className={activePanel === "tools" ? "active" : ""} onClick={() => togglePanel("tools")} title="Creative Tools"><Pencil size={19} /><small>Tools</small></button>
          <button type="button" className={activePanel === "brand" ? "active" : ""} onClick={() => togglePanel("brand")} title="Brand Kit"><Palette size={19} /><small>Brand</small></button>
          <button type="button" className={activePanel === "layers" ? "active" : ""} onClick={() => togglePanel("layers")} title="Layers"><Layers3 size={19} /><small>Layers</small></button>
          <button type="button" className={activePanel === "canvas" ? "active" : ""} onClick={() => togglePanel("canvas")} title="Canvas"><Grid2X2 size={19} /><small>Canvas</small></button>
          <div className="dse-rail-spacer" />
          <span className="dse-rail-save-dot" title={saveLabel} />
        </nav>

        {activePanel && (
          <aside className="dse-context-sidebar">
            <div className="dse-sidebar-heading"><div><strong>{panelTitle[activePanel]}</strong><small>{activePanel === "text" ? `${textLayers.length} text layers · drag onto canvas` : activePanel === "fill" ? (selectedLayerId ? "Edit solid colors and gradients" : "Select an object to edit its fill") : activePanel === "remove-bg" ? "Remove a photo background on this device" : "Workspace tools"}</small></div><button type="button" onClick={() => { if (activePanel === "tools") activateDrawingTool("select"); setActivePanel(null); }} aria-label="Close sidebar">×</button></div>

            {activePanel === "tools" && (
              <div className="dse-sidebar-scroll dse-creative-tools-panel">
                <section className="dse-creative-tools-section">
                  <span className="dse-inspector-label">DRAW ON CANVAS</span>
                  <p className="dse-tools-help">Choose a tool, then drag directly on the artboard. Strokes are saved as editable layers.</p>
                  <div className="dse-draw-tool-grid">
                    <button type="button" className={drawingTool === "select" ? "active" : ""} onClick={() => activateDrawingTool("select")}><MousePointer2 size={17} /><span>Select</span></button>
                    <button type="button" className={drawingTool === "pencil" ? "active" : ""} onClick={() => activateDrawingTool("pencil")}><Pencil size={17} /><span>Pencil</span></button>
                    <button type="button" className={drawingTool === "pen" ? "active" : ""} onClick={() => activateDrawingTool("pen")}><PenLine size={17} /><span>Pen</span></button>
                    <button type="button" className={drawingTool === "line" ? "active" : ""} onClick={() => activateDrawingTool("line")}><Minus size={17} /><span>Line</span></button>
                    <button type="button" className={drawingTool === "signature" ? "active" : ""} onClick={() => activateDrawingTool("signature")}><PenLine size={17} /><span>Signature</span></button>
                  </div>
                  {drawingTool !== "line" && <div className="dse-drawing-controls">
                    <label><span>Stroke color</span><input type="color" value={drawingColor} onChange={(event) => setDrawingColor(event.target.value)} aria-label="Drawing color" /></label>
                    <label className="dse-drawing-size"><span>Brush size <strong>{drawingSize}px</strong></span><input type="range" min="1" max="36" step="1" value={drawingSize} onChange={(event) => setDrawingSize(Number(event.target.value))} aria-label="Drawing brush size" /></label>
                  </div>}
                  {drawingTool !== "select" && <div className="dse-drawing-mode-hint"><span className="dse-drawing-mode-dot" /> {drawingTool === "line" ? "Draw one line, then edit its endpoints in Select mode" : drawingTool === "signature" ? "Sign with your mouse or pen" : `Drawing with ${drawingTool}`}</div>}
                </section>

                <section className="dse-creative-tools-section">
                  <span className="dse-inspector-label"><Shapes size={14} /> SHAPES</span>
                  <p className="dse-tools-help">Editable vector shapes. Select any shape to add it to the artboard.</p>
                  <div className="dse-shape-tool-grid">
                    {toolShapeAssets.map((asset) => (
                      <button key={asset.id} type="button" onClick={() => { activateDrawingTool("select"); addElementFromAsset(asset); }} title={`Add ${asset.name}`}>
                        <span className={`dse-element-card-preview visual-${asset.visual}`} style={{ "--element-fill": asset.fill, "--element-stroke": asset.stroke ?? "transparent" } as CSSProperties}>{asset.preview}</span>
                        <small>{asset.name}</small>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="dse-creative-tools-section">
                  <span className="dse-inspector-label">QUICK ADD</span>
                  <div className="dse-quick-insert-grid">
                    <button type="button" onClick={addStickyNote}><StickyNote size={19} /><span>Sticky note</span></button>
                    <button type="button" onClick={() => addQuickElement("table-pricing")}><Table2 size={19} /><span>Table</span></button>
                    <button type="button" onClick={() => addQuickElement("chart-bars")}><BarChart3 size={19} /><span>Bar chart</span></button>
                    <button type="button" onClick={() => addQuickElement("chart-pie")}><PieChart size={19} /><span>Pie chart</span></button>
                    <button type="button" onClick={() => addQuickElement("chart-line")}><LineChart size={19} /><span>Line chart</span></button>
                  </div>
                  <p className="dse-tools-help">Tables and charts are visual inserts. Detailed cell and data editing is separate functionality.</p>
                </section>
              </div>
            )}

            {activePanel === "text" && (
              <div className="dse-sidebar-scroll">
                <div className="dse-text-search"><Search size={14} aria-hidden="true" /><input type="search" value={fontSearch} onChange={(event) => setFontSearch(event.target.value)} placeholder="Search fonts and combinations" /></div>
                <button type="button" className="dse-add-text-primary" onClick={() => { const headingPreset = presets[0]; if (headingPreset) addTextLayer(headingPreset); }}><Type size={16} /> Add a text box</button>
                <div className="dse-sidebar-section"><span className="dse-inspector-label">DEFAULT TEXT STYLES</span>
                  {presets.map((preset, index) => (
                    <button key={preset.label} type="button" draggable onDragStart={(event) => dragPreset(event, preset)} onClick={() => addTextLayer(preset)} className={`dse-preset-card preset-${index}`}>
                      <span className="dse-preset-preview" style={{ fontSize: index === 0 ? 23 : index === 1 ? 17 : 12, fontWeight: preset.weight }}>{index === 0 ? "Aa" : index === 1 ? "Ab" : "Text"}</span>
                      <span><strong>{preset.label}</strong><small>Drag onto the artboard</small></span>
                      <span className="dse-drag-grip"><GripVertical size={14} aria-hidden="true" /></span>
                    </button>
                  ))}
                </div>
                <div className="dse-sidebar-section dse-font-library-section">
                  <div className="dse-font-library-heading">
                    <span className="dse-inspector-label">TYPOGRAPHY STUDIO</span>
                    <small>{FONT_LIBRARY.length} fonts · {FONT_COMBINATIONS.length} pairings · {TEXT_STYLE_PRESETS.length} styles</small>
                  </div>
                  <div className="dse-font-library-tabs dse-font-library-tabs-five">
                    <button type="button" className={fontLibraryTab === "fonts" ? "active" : ""} onClick={() => setFontLibraryTab("fonts")}>Fonts</button>
                    <button type="button" className={fontLibraryTab === "combinations" ? "active" : ""} onClick={() => setFontLibraryTab("combinations")}>Pairs</button>
                    <button type="button" className={fontLibraryTab === "styles" ? "active" : ""} onClick={() => setFontLibraryTab("styles")}>Styles</button>
                    <button type="button" className={fontLibraryTab === "my-fonts" ? "active" : ""} onClick={() => setFontLibraryTab("my-fonts")}>My Fonts</button>
                    <button type="button" className={fontLibraryTab === "providers" ? "active" : ""} onClick={() => setFontLibraryTab("providers")}>Sources</button>
                  </div>
                  {fontLibraryTab === "fonts" && (
                    <>
                      <div className="dse-font-category-row">
                        {FONT_CATEGORIES.map((category) => (
                          <button key={category} type="button" className={fontCategory === category ? "active" : ""} onClick={() => setFontCategory(category)}>{category}</button>
                        ))}
                      </div>
                      {recentFonts.length > 0 && fontCategory === "All" && !fontSearch && (
                        <div className="dse-font-recents"><span className="dse-inspector-label">RECENTLY USED</span><div>
                          {recentFonts.slice(0, 4).map((family) => <button type="button" key={family} onClick={() => applyFontFamily(family)} style={{ fontFamily: `"${family}", sans-serif` }}>{family}</button>)}
                        </div></div>
                      )}
                      <div className="dse-font-library-grid">
                        {filteredFonts.map((font) => (
                          <div className={`dse-font-card${activeFontFamily === font.family || selectedTextLayer?.fontFamily === font.family ? " active" : ""}`} key={font.family}>
                            <button type="button" className="dse-font-card-apply" onClick={() => applyFontFamily(font.family)}>
                              <strong style={{ fontFamily: `"${font.family}", sans-serif` }}>Ag</strong>
                              <span>{font.family}</span>
                              <small>{font.style}</small>
                            </button>
                            <button type="button" className={`dse-font-favorite${favoriteFonts.includes(font.family) ? " active" : ""}`} onClick={() => toggleFavoriteFont(font.family)} title={favoriteFonts.includes(font.family) ? "Remove favorite" : "Add favorite"} aria-label={`${favoriteFonts.includes(font.family) ? "Remove" : "Add"} ${font.family} ${favoriteFonts.includes(font.family) ? "from" : "to"} favorites`}>
                              <Star size={14} fill={favoriteFonts.includes(font.family) ? "currentColor" : "none"} />
                            </button>
                          </div>
                        ))}
                      </div>
                      {filteredFonts.length === 0 && <div className="dse-font-empty">No fonts found. Try another search or category.</div>}
                    </>
                  )}
                  {fontLibraryTab === "combinations" && (
                    <div className="dse-font-combo-list">
                      {filteredCombinations.map((combo) => (
                        <article className="dse-font-combo-card" key={combo.name}>
                          <div className="dse-font-combo-preview">
                            <strong style={{ fontFamily: `"${combo.heading}", serif`, fontWeight: combo.headingWeight }}>Create Something</strong>
                            <span style={{ fontFamily: `"${combo.body}", sans-serif`, fontWeight: combo.bodyWeight }}>A beautifully balanced design system.</span>
                            <em style={{ fontFamily: `"${combo.accent}", cursive` }}>Make it yours</em>
                          </div>
                          <div className="dse-font-combo-meta"><strong>{combo.name}</strong><small>{combo.description}</small><small>Heading: {combo.heading} · Body: {combo.body} · Accent: {combo.accent}</small></div>
                          <div className="dse-font-combo-actions">
                            <button type="button" onClick={() => applyFontCombination(combo, "heading")}>Apply heading</button>
                            <button type="button" onClick={() => applyFontCombination(combo, "body")}>Apply body</button>
                          </div>
                        </article>
                      ))}
                      {filteredCombinations.length === 0 && <div className="dse-font-empty">No combinations found for this search.</div>}
                    </div>
                  )}
                  {fontLibraryTab === "styles" && (
                    <>
                      <div className="dse-style-category-row">
                        {(["All", "Glow", "Gradient", "Outline", "3D & Shadow", "Editorial", "Display"] as const).map((category) => (
                          <button key={category} type="button" className={textStyleCategory === category ? "active" : ""} onClick={() => setTextStyleCategory(category)}>{category}</button>
                        ))}
                      </div>
                      {fontStorageMessage && <div className="dse-font-storage-message">{fontStorageMessage}</div>}
                      <div className="dse-text-style-grid">
                        {TEXT_STYLE_PRESETS.filter((style) => {
                          const query = fontSearch.trim().toLowerCase();
                          const categoryMatch = textStyleCategory === "All" || style.category === textStyleCategory;
                          const searchMatch = !query || `${style.name} ${style.description} ${style.category} ${style.sample}`.toLowerCase().includes(query);
                          return categoryMatch && searchMatch;
                        }).map((style) => {
                          const patch = style.patch;
                          const previewStyle: CSSProperties = {
                            fontFamily: `"${patch.fontFamily ?? "Poppins"}", sans-serif`,
                            fontWeight: patch.fontWeight ?? 800,
                            fontStyle: patch.fontStyle ?? "normal",
                            color: patch.fillMode === "gradient" ? "transparent" : (patch.color ?? "#202033"),
                            backgroundImage: patch.fillMode === "gradient" ? `linear-gradient(${patch.gradientAngle ?? 90}deg, ${(patch.gradientStops ?? [{ color: patch.gradientStart ?? "#7C5CFC", position: 0 }, { color: patch.gradientEnd ?? "#27C2D1", position: 100 }]).map((stop) => `${stop.color} ${stop.position}%`).join(", ")})` : undefined,
                            backgroundClip: patch.fillMode === "gradient" ? "text" : undefined,
                            WebkitBackgroundClip: patch.fillMode === "gradient" ? "text" : undefined,
                            WebkitTextFillColor: patch.fillMode === "gradient" ? "transparent" : undefined,
                            WebkitTextStroke: patch.outlineEnabled ? `${patch.outlineWidth ?? 2}px ${patch.outlineColor ?? "#000000"}` : undefined,
                            textShadow: patch.glowEnabled ? `0 0 ${patch.glowBlur ?? 16}px ${patch.glowColor ?? "#8B5CF6"}` : patch.shadowEnabled ? `${patch.shadowX ?? 3}px ${patch.shadowY ?? 4}px ${patch.shadowBlur ?? 8}px ${patch.shadowColor ?? "#000000"}` : undefined,
                            letterSpacing: patch.letterSpacing ?? 0,
                          };
                          return <button type="button" key={style.id} className="dse-text-style-card" onClick={() => applyTextStylePreset(style)} title={selectedTextLayer ? `Apply ${style.name}` : "Select a text layer first"}>
                            <span className="dse-text-style-preview" style={previewStyle}>{style.sample}</span>
                            <strong>{style.name}</strong>
                            <small>{style.category} · {style.description}</small>
                          </button>;
                        })}
                      </div>
                      {!selectedTextLayer && <p className="dse-font-library-note">Add or select a text layer on the canvas, then choose a style.</p>}
                    </>
                  )}
                  {fontLibraryTab === "my-fonts" && (
                    <div className="dse-my-fonts-panel">
                      <div className="dse-my-fonts-upload-card">
                        <span className="dse-my-fonts-icon"><Upload size={20} /></span>
                        <strong>Bring your own fonts</strong>
                        <p>Import TTF, OTF, WOFF or WOFF2 files. They stay in this browser on this device.</p>
                        <button type="button" onClick={() => fontUploadInputRef.current?.click()} disabled={fontUploadBusy}><Upload size={14} />{fontUploadBusy ? "Adding font…" : "Upload font"}</button>
                        <input ref={fontUploadInputRef} className="dse-hidden-font-input" type="file" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" onChange={(event) => void uploadUserFont(event)} />
                        <label className="dse-font-license-check"><input type="checkbox" checked={fontLicenseConfirmed} onChange={(event) => setFontLicenseConfirmed(event.target.checked)} /> I have permission to use and embed this font in my designs.</label>
                      </div>
                      {fontStorageMessage && <div className="dse-font-storage-message">{fontStorageMessage}</div>}
                      <div className="dse-my-fonts-list">
                        {uploadedFonts.map((font) => <article className="dse-user-font-row" key={font.id}>
                          <button type="button" onClick={() => applyFontFamily(font.family)}><strong style={{ fontFamily: `"${font.family}", sans-serif` }}>Ag</strong><span><b>{font.family}</b><small>{font.fileName} · {(font.size / 1024 / 1024).toFixed(2)} MB</small></span></button>
                          <button type="button" onClick={() => void removeUserFont(font)} aria-label={`Remove ${font.family}`} title="Remove font"><X size={14} /></button>
                        </article>)}
                        {uploadedFonts.length === 0 && <div className="dse-font-empty">No custom fonts yet. Upload a font file to add it to this browser's private library.</div>}
                      </div>
                      <p className="dse-font-library-note">Local browser storage only. These fonts are not uploaded to your Apni Motion account or shared with other users.</p>
                    </div>
                  )}
                  {fontLibraryTab === "providers" && (
                    <div className="dse-font-provider-list">
                      {FONT_PROVIDERS.map((provider) => <article className="dse-font-provider-card" key={provider.id}>
                        <div><strong>{provider.name}</strong><small>{provider.description}</small></div>
                        <span className={`dse-provider-status ${provider.connection}`}>{provider.connection === "built-in" ? "Built in" : provider.connection === "download-import" ? "Download + Import" : "License review"}</span>
                        <a href={provider.url} target="_blank" rel="noreferrer">Open source <ExternalLink size={12} /></a>
                      </article>)}
                      <p className="dse-font-library-note">Provider links are source directories, not automatic account integrations. Only import font files when their license permits use in an editor/SaaS product.</p>
                    </div>
                  )}
                  <div className="dse-font-library-note">Google Fonts load when online. Favorites and recent fonts are saved in this browser. Custom fonts use IndexedDB on this device.</div>
                </div>
                <div className="dse-sidebar-section"><span className="dse-inspector-label">DYNAMIC TEXT</span>
                  <button type="button" className="dse-dynamic-text-card" onClick={() => addTextLayer({ label: "Page number", defaultText: "1", sizeFactor: 0.028, weight: 600, dynamicType: "page-number" })}><span>1 / 1</span><span><strong>Page numbers</strong><small>Current page number</small></span></button>
                  <button type="button" className="dse-dynamic-text-card" onClick={() => addTextLayer({ label: "Current date", defaultText: new Date().toLocaleDateString(), sizeFactor: 0.026, weight: 400, dynamicType: "current-date" })}><span>24</span><span><strong>Current date</strong><small>Insert today's date</small></span></button>
                  <button type="button" className="dse-dynamic-text-card" onClick={() => addTextLayer({ label: "Project name", defaultText: project.name, sizeFactor: 0.03, weight: 650, dynamicType: "project-name" })}><span>Ab</span><span><strong>Project name</strong><small>Uses this project title</small></span></button>
                </div>
                <div className="dse-sidebar-tip"><Sparkles size={15} /><span>Tip: drag a text style directly onto the canvas, or click to add it in the center.</span></div>
              </div>
            )}

            {activePanel === "fill" && (
              <div className="dse-sidebar-scroll dse-fill-panel">
                {!selectedTextLayer && !selectedElementLayer ? (
                  <div className="dse-sidebar-empty"><Palette size={24} /><strong>Select an object first</strong><p>Choose text or an editable shape on the canvas, then open its Fill controls.</p></div>
                ) : (
                  <>
                    <section className="dse-inspector-section">
                      <span className="dse-inspector-label">APPLY TO SELECTED {selectedTextLayer ? "TEXT" : "ELEMENT"}</span>
                      <div className="dse-fill-preview" style={{ background: selectedFillPreview }} />
                      {selectedElementLayer?.platformRenderType === "svg" && <label className="dse-toggle-field"><input type="checkbox" checked={selectedElementLayer.platformSvgRecolorEnabled !== false} onChange={(event) => updateElementLayer(selectedElementLayer.id, { platformSvgRecolorEnabled: event.target.checked })} /> Recolor monochrome SVG</label>}
                      <div className={`dse-fill-mode-tabs${selectedTextLayer ? " has-image" : ""}`}>
                        <button type="button" className={selectedFillMode === "solid" ? "active" : ""} onClick={() => updateSelectedSolidFill(selectedTextLayer?.color ?? selectedElementLayer?.fill ?? "#7C5CFC")}>Solid</button>
                        <button type="button" className={selectedFillMode === "gradient" ? "active" : ""} onClick={() => updateSelectedGradientMode("linear")}>Gradient</button>
                        {selectedTextLayer && <button type="button" className={selectedFillMode === "image" ? "active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { fillMode: "image" })}>Image fill</button>}
                      </div>
                    </section>

                    {selectedFillMode === "solid" && (
                      <section className="dse-inspector-section">
                        <div className="dse-fill-section-heading"><span className="dse-inspector-label">SOLID COLORS</span><strong>{selectedTextLayer?.color ?? selectedElementLayer?.fill ?? "#7C5CFC"}</strong></div>
                        <div className="dse-solid-palette">
                          {[["#111827", "#334155", "#64748B", "#94A3B8", "#CBD5E1", "#FFFFFF"], ["#7C3AED", "#8B5CF6", "#A78BFA", "#C4B5FD", "#E9D5FF", "#F5F3FF"], ["#DC2626", "#F97316", "#F59E0B", "#EAB308", "#84CC16", "#16A34A"], ["#0D9488", "#06B6D4", "#0EA5E9", "#2563EB", "#4F46E5", "#DB2777"]].map((row, rowIndex) => <div key={rowIndex}>{row.map((color) => <button key={color} type="button" style={{ background: color }} className={(selectedTextLayer?.color ?? selectedElementLayer?.fill) === color ? "selected" : ""} onClick={() => updateSelectedSolidFill(color)} title={color} />)}</div>)}
                        </div>
                        <label className="dse-custom-color-row"><span>Custom color</span><input type="color" value={selectedTextLayer?.color ?? selectedElementLayer?.fill ?? "#7C5CFC"} onChange={(event) => updateSelectedSolidFill(event.target.value)} /></label>
                      </section>
                    )}

                    {selectedFillMode === "gradient" && (
                      <>
                        <section className="dse-inspector-section">
                          <span className="dse-inspector-label">GRADIENT TYPE</span>
                          <div className="dse-gradient-mode-row">
                            <button type="button" className={selectedGradientType === "linear" ? "active" : ""} onClick={() => setSelectedGradientKind("linear")}>Linear</button>
                            <button type="button" className={selectedGradientType === "radial" ? "active" : ""} onClick={() => setSelectedGradientKind("radial")}>Radial</button>
                          </div>
                          <div className="dse-gradient-count-row"><span>Color stops</span>{([2, 3, 4] as const).map((count) => <button key={count} type="button" className={selectedGradientStops.length === count ? "active" : ""} onClick={() => setSelectedGradientStopCount(count)}>{count}</button>)}<button type="button" onClick={addSelectedGradientStop} disabled={selectedGradientStops.length >= 6} title="Add color stop">+</button></div>
                          <div className="dse-gradient-stop-list">{selectedGradientStops.map((stop, index) => <div className="dse-gradient-stop" key={`${index}-${stop.position}`}>
                            <label><span className="dse-gradient-stop-swatch" style={{ background: stop.color }} /><strong>Color {index + 1}</strong><input type="color" value={stop.color} onChange={(event) => updateSelectedGradientStop(index, { color: event.target.value })} /></label>
                            <small>Position · {stop.position}%</small><input type="range" min="0" max="100" value={stop.position} onChange={(event) => updateSelectedGradientStop(index, { position: Number(event.target.value) })} />
                            {selectedGradientStops.length > 2 && <button type="button" className="dse-gradient-stop-remove" onClick={() => removeSelectedGradientStop(index)}>Remove stop</button>}
                          </div>)}</div>
                          {selectedGradientType === "linear" && <label className="dse-field-label">Angle · {selectedGradientAngle}°<input type="range" min="0" max="360" value={selectedGradientAngle} onChange={(event) => setSelectedGradientAngle(Number(event.target.value))} /></label>}
                        </section>
                        <section className="dse-inspector-section">
                          <span className="dse-inspector-label">GRADIENT COMBINATIONS</span>
                          <div className="dse-gradient-presets dse-selected-gradient-presets">
                            <button type="button" style={{ background: "linear-gradient(110deg,#F97316,#EC4899)" }} onClick={() => applySelectedGradientPreset(["#F97316", "#EC4899"], 110)}>Sunset</button>
                            <button type="button" style={{ background: "linear-gradient(110deg,#2563EB,#22D3EE,#A7F3D0)" }} onClick={() => applySelectedGradientPreset(["#2563EB", "#22D3EE", "#A7F3D0"], 110)}>Ocean</button>
                            <button type="button" style={{ background: "linear-gradient(110deg,#111827,#7C3AED,#EC4899,#F59E0B)" }} onClick={() => applySelectedGradientPreset(["#111827", "#7C3AED", "#EC4899", "#F59E0B"], 110)}>Cosmic</button>
                            <button type="button" style={{ background: "radial-gradient(circle,#FBCFE8,#A78BFA,#312E81)" }} onClick={() => applySelectedGradientPreset(["#FBCFE8", "#A78BFA", "#312E81"], 90, "radial")}>Aurora</button>
                            <button type="button" style={{ background: "linear-gradient(110deg,#FDE68A,#F59E0B,#B45309)" }} onClick={() => applySelectedGradientPreset(["#FDE68A", "#F59E0B", "#B45309"], 110)}>Gold</button>
                            <button type="button" style={{ background: "linear-gradient(110deg,#D1FAE5,#2DD4BF,#0F766E)" }} onClick={() => applySelectedGradientPreset(["#D1FAE5", "#2DD4BF", "#0F766E"], 110)}>Mint</button>
                            <button type="button" style={{ background: "linear-gradient(110deg,#FF4D8D,#9B5DE5,#00BBF9)" }} onClick={() => applySelectedGradientPreset(["#FF4D8D", "#9B5DE5", "#00BBF9"], 110)}>Pop</button>
                            <button type="button" style={{ background: "linear-gradient(110deg,#0F172A,#475569,#CBD5E1)" }} onClick={() => applySelectedGradientPreset(["#0F172A", "#475569", "#CBD5E1"], 110)}>Silver</button>
                          </div>
                        </section>
                      </>
                    )}

                    {selectedFillMode === "image" && selectedTextLayer && (
                      <section className="dse-inspector-section"><span className="dse-inspector-label">IMAGE TEXTURE</span><label className="dse-field-label">Image URL<input type="url" placeholder="https://…" value={selectedTextLayer.imageFillUrl ?? ""} onChange={(event) => updateTextLayer(selectedTextLayer.id, { imageFillUrl: event.target.value })} /></label><small className="dse-field-help">Image fill uses an HTTPS image URL for now.</small></section>
                    )}
                  </>
                )}
              </div>
            )}

            {activePanel === "effects" && selectedTextLayer && (
              <div className="dse-sidebar-scroll">
                <section className="dse-inspector-section"><span className="dse-inspector-label">OUTLINE</span><label className="dse-toggle-field"><input type="checkbox" checked={Boolean(selectedTextLayer.outlineEnabled)} onChange={(event) => updateTextLayer(selectedTextLayer.id, { outlineEnabled: event.target.checked })} /> Enable outline</label>{selectedTextLayer.outlineEnabled && <div className="dse-field-grid"><label className="dse-field-label">Stroke color<input type="color" value={selectedTextLayer.outlineColor ?? "#000000"} onChange={(event) => updateTextLayer(selectedTextLayer.id, { outlineColor: event.target.value })} /></label><label className="dse-field-label">Width<input type="number" min="0" max="24" value={selectedTextLayer.outlineWidth ?? 2} onChange={(event) => updateTextLayer(selectedTextLayer.id, { outlineWidth: Number(event.target.value) || 0 })} /></label></div>}</section>
                <section className="dse-inspector-section"><span className="dse-inspector-label">SHADOW & LIGHTING</span><label className="dse-toggle-field"><input type="checkbox" checked={Boolean(selectedTextLayer.shadowEnabled)} onChange={(event) => updateTextLayer(selectedTextLayer.id, { shadowEnabled: event.target.checked })} /> Drop shadow</label>{selectedTextLayer.shadowEnabled && <><div className="dse-field-grid"><label className="dse-field-label">Shadow color<input type="color" value={selectedTextLayer.shadowColor ?? "#000000"} onChange={(event) => updateTextLayer(selectedTextLayer.id, { shadowColor: event.target.value })} /></label><label className="dse-field-label">Blur<input type="number" min="0" max="80" value={selectedTextLayer.shadowBlur ?? 12} onChange={(event) => updateTextLayer(selectedTextLayer.id, { shadowBlur: Number(event.target.value) || 0 })} /></label></div><div className="dse-field-grid"><label className="dse-field-label">Offset X<input type="number" value={selectedTextLayer.shadowX ?? 3} onChange={(event) => updateTextLayer(selectedTextLayer.id, { shadowX: Number(event.target.value) || 0 })} /></label><label className="dse-field-label">Offset Y<input type="number" value={selectedTextLayer.shadowY ?? 4} onChange={(event) => updateTextLayer(selectedTextLayer.id, { shadowY: Number(event.target.value) || 0 })} /></label></div></>}</section>
                <section className="dse-inspector-section"><label className="dse-toggle-field"><input type="checkbox" checked={Boolean(selectedTextLayer.glowEnabled)} onChange={(event) => updateTextLayer(selectedTextLayer.id, { glowEnabled: event.target.checked })} /> Glow / lighting</label>{selectedTextLayer.glowEnabled && <div className="dse-field-grid"><label className="dse-field-label">Glow color<input type="color" value={selectedTextLayer.glowColor ?? "#8B5CF6"} onChange={(event) => updateTextLayer(selectedTextLayer.id, { glowColor: event.target.value })} /></label><label className="dse-field-label">Strength<input type="range" min="0" max="80" value={selectedTextLayer.glowBlur ?? 16} onChange={(event) => updateTextLayer(selectedTextLayer.id, { glowBlur: Number(event.target.value) })} /></label></div>}</section>
              </div>
            )}

            {activePanel === "effects" && selectedElementLayer && (
              <div className="dse-sidebar-scroll">
                <section className="dse-inspector-section">
                  <span className="dse-inspector-label">STROKE & OUTLINE</span>
                  <div className="dse-field-grid">
                    <label className="dse-field-label">Stroke color<input type="color" value={selectedElementLayer.stroke || "#263247"} onChange={(event) => updateElementLayer(selectedElementLayer.id, { stroke: event.target.value })} /></label>
                    <label className="dse-field-label">Stroke width · {Math.round(selectedElementLayer.strokeWidth || 0)}px<input type="range" min="0" max="32" step="1" value={selectedElementLayer.strokeWidth || 0} onChange={(event) => updateElementLayer(selectedElementLayer.id, { strokeWidth: Number(event.target.value) })} /></label>
                  </div>
                  {selectedElementLayer.visual === "rectangle" && <label className="dse-field-label">Corner radius · {Math.round(selectedElementLayer.cornerRadius ?? 14)}px<input type="range" min="0" max="120" step="1" value={selectedElementLayer.cornerRadius ?? 14} onChange={(event) => updateElementLayer(selectedElementLayer.id, { cornerRadius: Number(event.target.value) })} /></label>}
                  {selectedElementLayer.platformRenderType === "svg" && <label className="dse-toggle-field"><input type="checkbox" checked={selectedElementLayer.platformSvgRecolorEnabled !== false} onChange={(event) => updateElementLayer(selectedElementLayer.id, { platformSvgRecolorEnabled: event.target.checked })} /> Recolor monochrome SVG using Fill color</label>}
                </section>
                <section className="dse-inspector-section">
                  <span className="dse-inspector-label">SHADOW & LIGHTING</span>
                  <label className="dse-toggle-field"><input type="checkbox" checked={Boolean(selectedElementLayer.shadowEnabled)} onChange={(event) => updateElementLayer(selectedElementLayer.id, { shadowEnabled: event.target.checked })} /> Drop shadow</label>
                  {selectedElementLayer.shadowEnabled && <>
                    <div className="dse-field-grid"><label className="dse-field-label">Shadow color<input type="color" value={selectedElementLayer.shadowColor ?? "#0F172A"} onChange={(event) => updateElementLayer(selectedElementLayer.id, { shadowColor: event.target.value })} /></label><label className="dse-field-label">Blur<input type="range" min="0" max="80" value={selectedElementLayer.shadowBlur ?? 16} onChange={(event) => updateElementLayer(selectedElementLayer.id, { shadowBlur: Number(event.target.value) })} /></label></div>
                    <div className="dse-field-grid"><label className="dse-field-label">Offset X<input type="number" min="-80" max="80" value={selectedElementLayer.shadowX ?? 0} onChange={(event) => updateElementLayer(selectedElementLayer.id, { shadowX: Number(event.target.value) || 0 })} /></label><label className="dse-field-label">Offset Y<input type="number" min="-80" max="80" value={selectedElementLayer.shadowY ?? 6} onChange={(event) => updateElementLayer(selectedElementLayer.id, { shadowY: Number(event.target.value) || 0 })} /></label></div>
                  </>}
                  <label className="dse-toggle-field"><input type="checkbox" checked={Boolean(selectedElementLayer.glowEnabled)} onChange={(event) => updateElementLayer(selectedElementLayer.id, { glowEnabled: event.target.checked })} /> Glow / lighting</label>
                  {selectedElementLayer.glowEnabled && <div className="dse-field-grid"><label className="dse-field-label">Glow color<input type="color" value={selectedElementLayer.glowColor ?? "#8B5CF6"} onChange={(event) => updateElementLayer(selectedElementLayer.id, { glowColor: event.target.value })} /></label><label className="dse-field-label">Strength<input type="range" min="0" max="80" value={selectedElementLayer.glowBlur ?? 18} onChange={(event) => updateElementLayer(selectedElementLayer.id, { glowBlur: Number(event.target.value) })} /></label></div>}
                </section>
                <section className="dse-inspector-section">
                  <span className="dse-inspector-label">IMAGE & COLOR ADJUSTMENTS</span>
                  <label className="dse-field-label">Blur · {Number(selectedElementLayer.blurAmount ?? 0).toFixed(0)}px<input type="range" min="0" max="24" value={selectedElementLayer.blurAmount ?? 0} onChange={(event) => updateElementLayer(selectedElementLayer.id, { blurAmount: Number(event.target.value) })} /></label>
                  <label className="dse-field-label">Brightness · {Math.round((selectedElementLayer.brightness ?? 1) * 100)}%<input type="range" min="0.2" max="2" step="0.05" value={selectedElementLayer.brightness ?? 1} onChange={(event) => updateElementLayer(selectedElementLayer.id, { brightness: Number(event.target.value) })} /></label>
                  <label className="dse-field-label">Contrast · {Math.round((selectedElementLayer.contrast ?? 1) * 100)}%<input type="range" min="0.2" max="2" step="0.05" value={selectedElementLayer.contrast ?? 1} onChange={(event) => updateElementLayer(selectedElementLayer.id, { contrast: Number(event.target.value) })} /></label>
                  <label className="dse-field-label">Saturation · {Math.round((selectedElementLayer.saturation ?? 1) * 100)}%<input type="range" min="0" max="2" step="0.05" value={selectedElementLayer.saturation ?? 1} onChange={(event) => updateElementLayer(selectedElementLayer.id, { saturation: Number(event.target.value) })} /></label>
                  <button type="button" onClick={() => updateElementLayer(selectedElementLayer.id, { blurAmount: 0, brightness: 1, contrast: 1, saturation: 1, shadowEnabled: false, glowEnabled: false, shadowBlur: 16, shadowX: 0, shadowY: 6, glowBlur: 18 })}>Reset effects</button>
                </section>
              </div>
            )}

            {activePanel === "animate" && selectedElementLayer && (
              <div className="dse-sidebar-scroll">
                <section className="dse-inspector-section">
                  <span className="dse-inspector-label">ELEMENT ANIMATIONS</span>
                  <div className="dse-animation-grid">
                    {([{ value: "none", label: "None", sample: "—" }, { value: "float", label: "Float", sample: "↕" }, { value: "pulse", label: "Pulse", sample: "◉" }, { value: "spin", label: "Spin", sample: "↻" }, { value: "shimmer", label: "Shimmer", sample: "✧" }, { value: "bounce", label: "Bounce", sample: "↟" }, { value: "fade", label: "Fade", sample: "◌" }, { value: "slide-up", label: "Slide up", sample: "↑" }, { value: "slide-left", label: "Slide left", sample: "←" }, { value: "zoom-in", label: "Zoom", sample: "⊕" }, { value: "wiggle", label: "Wiggle", sample: "⌁" }] as const).map((item) => <button key={item.value} type="button" className={(selectedElementLayer.animation ?? "none") === item.value ? "active" : ""} onClick={() => updateElementLayer(selectedElementLayer.id, { animation: item.value === "none" ? undefined : item.value })}><strong>{item.sample}</strong><small>{item.label}</small></button>)}
                  </div>
                </section>
                <section className="dse-inspector-section">
                  <span className="dse-inspector-label">TIMING & PLAYBACK</span>
                  <label className="dse-field-label">Duration · {selectedElementLayer.animationDuration ?? 1600}ms<input type="range" min="100" max="10000" step="100" value={selectedElementLayer.animationDuration ?? 1600} onChange={(event) => updateElementLayer(selectedElementLayer.id, { animationDuration: Number(event.target.value) })} /></label>
                  <label className="dse-field-label">Delay · {selectedElementLayer.animationDelay ?? 0}ms<input type="range" min="0" max="5000" step="100" value={selectedElementLayer.animationDelay ?? 0} onChange={(event) => updateElementLayer(selectedElementLayer.id, { animationDelay: Number(event.target.value) })} /></label>
                  <label className="dse-toggle-field"><input type="checkbox" checked={selectedElementLayer.animationLoop !== false} onChange={(event) => updateElementLayer(selectedElementLayer.id, { animationLoop: event.target.checked })} /> Loop animation</label>
                  <small className="dse-field-help">Animation preview runs on the canvas. Timeline keyframes and export rendering are separate systems.</small>
                </section>
              </div>
            )}

            {activePanel === "animate" && selectedTextLayer && (
              <div className="dse-sidebar-scroll"><section className="dse-inspector-section"><span className="dse-inspector-label">TEXT ANIMATIONS</span><div className="dse-animation-grid">
                {([{ value: "none", label: "None", sample: "Aa" }, { value: "typewriter", label: "Typewriter", sample: "ABC|" }, { value: "rise", label: "Ascend", sample: "↑ Aa" }, { value: "shift", label: "Shift", sample: "A↔" }, { value: "block", label: "Block", sample: "■ Aa" }, { value: "burst", label: "Burst", sample: "✦ Aa" }, { value: "bounce", label: "Bounce", sample: "↕ Aa" }, { value: "roll", label: "Roll", sample: "↻ Aa" }, { value: "spread", label: "Spread", sample: "A B C" }, { value: "clarify", label: "Clarify", sample: "Aa" }, { value: "slide-left", label: "Slide left", sample: "← Aa" }, { value: "slide-right", label: "Slide right", sample: "Aa →" }, { value: "pop", label: "Pop", sample: "✧ Aa" }, { value: "fade", label: "Fade", sample: "Aa" }, { value: "blur", label: "Blur", sample: "A◌a" }, { value: "zoom", label: "Zoom", sample: "⊕ Aa" }] as const).map((item) => <button key={item.value} type="button" className={(selectedTextLayer.animation ?? "none") === item.value ? "active" : ""} onClick={() => updateTextLayer(selectedTextLayer.id, { animation: item.value })}><strong>{item.sample}</strong><small>{item.label}</small></button>)}
              </div></section><section className="dse-inspector-section"><span className="dse-inspector-label">TIMING</span><div className="dse-field-grid"><label className="dse-field-label">Duration (ms)<input type="number" min="100" max="5000" step="100" value={selectedTextLayer.animationDuration ?? 700} onChange={(event) => updateTextLayer(selectedTextLayer.id, { animationDuration: Math.max(100, Math.min(5000, Number(event.target.value) || 700)) })} /></label><label className="dse-field-label">Delay (ms)<input type="number" min="0" max="5000" step="100" value={selectedTextLayer.animationDelay ?? 0} onChange={(event) => updateTextLayer(selectedTextLayer.id, { animationDelay: Math.max(0, Math.min(5000, Number(event.target.value) || 0)) })} /></label></div><small className="dse-field-help">This is a visual preview. Page transitions and timeline playback will be added with the multi-page editor.</small></section></div>
            )}

            {activePanel === "position" && selectedTextLayer && (
              <div className="dse-sidebar-scroll"><div className="dse-position-tabs"><button className="active" type="button">Arrange</button><button type="button" onClick={() => setActivePanel("layers")}>Layers</button></div>
                <section className="dse-inspector-section"><span className="dse-inspector-label">ALIGN TO PAGE</span><div className="dse-align-grid"><button type="button" onClick={() => moveTextLayer(selectedTextLayer.id, selectedTextLayer.x, 0)}>Top</button><button type="button" onClick={() => moveTextLayer(selectedTextLayer.id, 0, selectedTextLayer.y)}>Left</button><button type="button" onClick={() => moveTextLayer(selectedTextLayer.id, selectedTextLayer.x, Math.round((project.height - selectedTextLayer.fontSize) / 2))}>Middle</button><button type="button" onClick={() => moveTextLayer(selectedTextLayer.id, Math.round((project.width - selectedTextLayer.width) / 2), selectedTextLayer.y)}>Center</button><button type="button" onClick={() => moveTextLayer(selectedTextLayer.id, selectedTextLayer.x, Math.max(0, project.height - selectedTextLayer.fontSize * 1.5))}>Bottom</button><button type="button" onClick={() => moveTextLayer(selectedTextLayer.id, Math.max(0, project.width - selectedTextLayer.width), selectedTextLayer.y)}>Right</button></div></section>
                <section className="dse-inspector-section"><span className="dse-inspector-label">ADVANCED POSITION</span><div className="dse-field-grid"><label className="dse-field-label">Width (px)<input type="number" min="40" max={project.width} value={selectedTextLayer.width} onChange={(event) => resizeTextLayer(selectedTextLayer.id, Number(event.target.value) || 40, selectedTextLayer.fontSize)} /></label><label className="dse-field-label">Font size<input type="number" min="8" max="700" value={selectedTextLayer.fontSize} onChange={(event) => updateTextLayer(selectedTextLayer.id, { fontSize: Math.max(8, Number(event.target.value) || 8) })} /></label><label className="dse-field-label">X<input type="number" value={Math.round(selectedTextLayer.x)} onChange={(event) => moveTextLayer(selectedTextLayer.id, Number(event.target.value) || 0, selectedTextLayer.y)} /></label><label className="dse-field-label">Y<input type="number" value={Math.round(selectedTextLayer.y)} onChange={(event) => moveTextLayer(selectedTextLayer.id, selectedTextLayer.x, Number(event.target.value) || 0)} /></label><label className="dse-field-label">Rotate (°)<input type="number" min="-180" max="180" value={selectedTextLayer.rotation ?? 0} onChange={(event) => updateTextLayer(selectedTextLayer.id, { rotation: Math.max(-180, Math.min(180, Number(event.target.value) || 0)) })} /></label></div><label className="dse-field-label">Opacity · {Math.round(selectedTextLayer.opacity * 100)}%<input type="range" min="0.1" max="1" step="0.05" value={selectedTextLayer.opacity} onChange={(event) => updateTextLayer(selectedTextLayer.id, { opacity: Number(event.target.value) })} /></label></section>
                <section className="dse-inspector-section"><span className="dse-inspector-label">RESIZE BEHAVIOUR</span><label className="dse-toggle-field"><input type="checkbox" checked={selectedTextLayer.aspectLocked ?? true} onChange={(event) => updateTextLayer(selectedTextLayer.id, { aspectLocked: event.target.checked })} /> Lock corner proportions</label><small className="dse-field-help">Corner handles keep width and font size proportional. Side handles adjust one axis.</small></section>
                <section className="dse-inspector-section"><span className="dse-inspector-label">LAYER ACTIONS</span><div className="dse-layer-actions"><button type="button" onClick={toggleSelectedLayerLock}>{selectedTextLayer.locked ? <Unlock size={14} /> : <Lock size={14} />}{selectedTextLayer.locked ? "Unlock" : "Lock"}</button><button type="button" onClick={duplicateSelectedLayer}><Copy size={14} />Duplicate</button><button type="button" className="danger" onClick={removeSelectedLayer}><Trash2 size={14} />Delete</button></div></section>
              </div>
            )}

            {activePanel === "layers" && (
              <div className="dse-sidebar-scroll dse-layers-manager">
                <div className="dse-layers-summary">
                  <div><strong>{document.layers.length} layers</strong><small>Top to bottom · drag to reorder</small></div>
                  <span className="dse-layer-count-pill">{document.layers.filter((layer) => layer.visible !== false).length} visible</span>
                </div>
                <label className="dse-layer-search">
                  <Search size={15} />
                  <input type="search" value={layerSearch} onChange={(event) => setLayerSearch(event.target.value)} placeholder="Search layers" aria-label="Search layers" />
                  {layerSearch && <button type="button" onClick={() => setLayerSearch("")} aria-label="Clear layer search">×</button>}
                </label>
                {selectedLayerIds.length > 0 && (
                  <div className="dse-layer-bulk-actions">
                    <span>{selectedLayerIds.length} selected</span>
                    <div>
                      <button type="button" onClick={() => duplicateSelectedLayers(selectedLayerIds)} title="Duplicate selected"><Copy size={14} /></button>
                      {selectedLayerIds.length > 1 && (selectedHasGroup
                        ? <button type="button" onClick={() => ungroupSelectedLayers(selectedLayerIds)} title="Ungroup selected"><Ungroup size={14} /></button>
                        : <button type="button" onClick={() => groupSelectedLayers(selectedLayerIds)} title="Group selected"><Group size={14} /></button>)}
                      <button type="button" onClick={() => setLayersVisibility(selectedLayerIds, selectedHasHidden)} title={selectedHasHidden ? "Show selected" : "Hide selected"}>{selectedHasHidden ? <Eye size={14} /> : <EyeOff size={14} />}</button>
                      <button type="button" onClick={() => toggleSelectedLayersLock(selectedLayerIds)} title="Toggle lock"><Lock size={14} /></button>
                      <button type="button" className="is-danger" onClick={() => deleteSelectedLayers(selectedLayerIds)} title="Delete selected"><Trash2 size={14} /></button>
                    </div>
                  </div>
                )}
                <section className="dse-layer-list" aria-label="Document layers">
                  {filteredOrderedLayers.length === 0 ? (
                    <div className="dse-layers-empty"><Layers3 size={24} /><strong>{document.layers.length ? "No matching layers" : "No layers yet"}</strong><small>{document.layers.length ? "Try another search term." : "Add text or elements to start building your design."}</small></div>
                  ) : filteredOrderedLayers.map((layer) => {
                    const id = String(layer.id);
                    const textLayer = isTextLayer(layer) ? layer : null;
                    const elementLayer = isElementLayer(layer) ? layer : null;
                    const selected = selectedLayerIds.includes(id) || selectedLayerId === id;
                    const hidden = layer.visible === false;
                    const locked = layer.locked === true;
                    const fullIndex = orderedLayers.findIndex((item) => String(item.id) === id);
                    const layerName = String(layer.name ?? (textLayer ? "Text" : elementLayer ? "Element" : layer.type ?? "Layer"));
                    return (
                      <div
                        key={id}
                        draggable={renamingLayerId !== id}
                        onDragStart={(event) => { setLayerDraggingId(id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", id); }}
                        onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setLayerDragOverId(id); }}
                        onDrop={(event) => { event.preventDefault(); const sourceId = layerDraggingId || event.dataTransfer.getData("text/plain"); if (sourceId) { const sourceIndex = orderedLayers.findIndex((item) => String(item.id) === sourceId); const destinationIndex = sourceIndex >= 0 && sourceIndex < fullIndex ? fullIndex - 1 : fullIndex; moveLayerToPosition(sourceId, destinationIndex); } setLayerDraggingId(null); setLayerDragOverId(null); }}
                        onDragEnd={() => { setLayerDraggingId(null); setLayerDragOverId(null); }}
                        className={`dse-layer-row${selected ? " active" : ""}${hidden ? " is-hidden" : ""}${layerDraggingId === id ? " is-dragging" : ""}${layerDragOverId === id ? " is-drop-target" : ""}`}
                      >
                        <span className="dse-layer-grip" title="Drag to reorder"><GripVertical size={15} /></span>
                        <button type="button" className="dse-layer-select" onClick={() => selectLayer(id)} onDoubleClick={() => beginRenameLayer(layer)} title="Select layer · double-click to rename">
                          <span className="dse-layer-type-icon">{textLayer ? <Type size={14} /> : elementLayer ? <Sparkles size={14} /> : <Layers3 size={14} />}</span>
                          {renamingLayerId === id ? (
                            <input autoFocus value={renamingLayerName} maxLength={80} onChange={(event) => setRenamingLayerName(event.target.value)} onBlur={() => finishRenameLayer(id, true)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); finishRenameLayer(id, true); } if (event.key === "Escape") { event.preventDefault(); finishRenameLayer(id, false); } }} onClick={(event) => event.stopPropagation()} aria-label="Rename layer" />
                          ) : <span className="dse-layer-name">{layerName}</span>}
                          {typeof layer.groupId === "string" && <small className="dse-layer-group-badge">GROUP</small>}
                        </button>
                        <button type="button" className="dse-layer-icon-button" onClick={() => toggleLayerVisibilityById(id)} title={hidden ? "Show layer" : "Hide layer"} aria-label={hidden ? "Show layer" : "Hide layer"}>{hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                        <button type="button" className="dse-layer-icon-button" onClick={() => locked ? (textLayer ? toggleTextLayerLockById(id) : elementLayer ? toggleElementLayerLockById(id) : toggleSelectedLayersLock([id])) : (textLayer ? toggleTextLayerLockById(id) : elementLayer ? toggleElementLayerLockById(id) : toggleSelectedLayersLock([id]))} title={locked ? "Unlock layer" : "Lock layer"} aria-label={locked ? "Unlock layer" : "Lock layer"}>{locked ? <Lock size={14} /> : <Unlock size={14} />}</button>
                        <div className="dse-layer-order-controls">
                          <button type="button" onClick={() => moveLayerToPosition(id, Math.max(0, fullIndex - 1))} disabled={fullIndex === 0} title="Bring forward"><ArrowUp size={12} /></button>
                          <button type="button" onClick={() => moveLayerToPosition(id, Math.min(orderedLayers.length - 1, fullIndex + 1))} disabled={fullIndex === orderedLayers.length - 1} title="Send backward"><ArrowDown size={12} /></button>
                        </div>
                      </div>
                    );
                  })}
                </section>
                <div className="dse-layer-footer-actions">
                  <button type="button" onClick={() => { if (selectedLayerIds.length) duplicateSelectedLayers(selectedLayerIds); else if (selectedLayerId) duplicateSelectedLayers([selectedLayerId]); }} disabled={!selectedLayerId}><Copy size={14} />Duplicate</button>
                  <button type="button" className="danger" onClick={() => deleteSelectedLayers(selectedLayerIds.length ? selectedLayerIds : selectedLayerId ? [selectedLayerId] : [])} disabled={!selectedLayerId}><Trash2 size={14} />Delete</button>
                </div>
                <p className="dse-layer-tip">Tip: double-click a name to rename. Drag a layer or use the arrows to change stacking order.</p>
              </div>
            )}

            {activePanel === "position" && (
              <div className="dse-sidebar-scroll">
                <section className="dse-inspector-section">
                  <span className="dse-inspector-label">LAYER ORDER</span>
                  <p className="dse-position-order-help">Change which object appears in front of or behind other layers.</p>
                  <div className="dse-position-order-grid">
                    <button type="button" onClick={() => moveSelectedLayersToStack("front")} disabled={!selectedLayerId}>Bring to front</button>
                    <button type="button" onClick={() => moveSelectedLayersToStack("back")} disabled={!selectedLayerId}>Send to back</button>
                  </div>
                  {selectedLayerId && <div className="dse-position-order-grid is-secondary">
                    <button type="button" onClick={() => { const index = orderedLayers.findIndex((layer) => String(layer.id) === selectedLayerId); moveLayerToPosition(selectedLayerId, Math.max(0, index - 1)); }}>Bring forward</button>
                    <button type="button" onClick={() => { const index = orderedLayers.findIndex((layer) => String(layer.id) === selectedLayerId); moveLayerToPosition(selectedLayerId, Math.min(orderedLayers.length - 1, index + 1)); }}>Send backward</button>
                  </div>}
                </section>
                {selectedLayerRecord && (
                  <section className="dse-inspector-section">
                    <span className="dse-inspector-label">SELECTED OBJECT</span>
                    <div className="dse-property-row"><span>Name</span><strong>{String(selectedLayerRecord.name ?? "Layer")}</strong></div>
                    <div className="dse-property-row"><span>X position</span><strong>{Math.round(Number(selectedLayerRecord.x ?? 0))} px</strong></div>
                    <div className="dse-property-row"><span>Y position</span><strong>{Math.round(Number(selectedLayerRecord.y ?? 0))} px</strong></div>
                  </section>
                )}
              </div>
            )}

            {activePanel === "canvas" && (
              <div className="dse-sidebar-scroll">
                <section className="dse-inspector-section">
                  <span className="dse-inspector-label">ARTBOARD</span>
                  <div className="dse-property-row"><span>Width</span><strong>{project.width} px</strong></div>
                  <div className="dse-property-row"><span>Height</span><strong>{project.height} px</strong></div>
                  <div className="dse-property-row"><span>Ratio</span><strong>{project.aspectRatio}</strong></div>
                  <div className="dse-property-row"><span>Format</span><strong>{project.formatCode || "Custom design"}</strong></div>
                </section>
                <section className="dse-inspector-section">
                  <span className="dse-inspector-label">BACKGROUND TYPE</span>
                  <div className="dse-gradient-mode-row">
                    {(["solid", "linear", "radial"] as const).map((mode) => <button key={mode} type="button" className={currentBackgroundFill.type === mode ? "active" : ""} onClick={() => mode === "solid" ? updateBackground(document.canvas.background) : updateBackgroundFill({ type: mode, colors: currentBackgroundFill.colors.length >= 2 ? currentBackgroundFill.colors : [{ color: document.canvas.background, position: 0 }, { color: "#7C5CFC", position: 100 }] })}>{mode === "solid" ? "Solid" : mode === "linear" ? "Linear" : "Radial"}</button>)}
                  </div>
                </section>
                {currentBackgroundFill.type === "solid" ? (
                  <section className="dse-inspector-section">
                    <span className="dse-inspector-label">SOLID COLOR</span>
                    <label className="dse-color-control"><span className="dse-color-swatch" style={{ background: document.canvas.background }} /><span><strong>Canvas color</strong><small>{document.canvas.background}</small></span><input type="color" value={document.canvas.background} onChange={(event) => updateBackground(event.target.value)} /></label>
                    <div className="dse-color-presets">{["#FFFFFF", "#F3F4F6", "#111827", "#0B1020", "#FFF7ED", "#EEF2FF"].map((color) => <button key={color} type="button" style={{ background: color }} onClick={() => updateBackground(color)} aria-label={`Set background ${color}`} />)}</div>
                  </section>
                ) : (
                  <section className="dse-inspector-section">
                    <span className="dse-inspector-label">GRADIENT COLORS</span>
                    <div className="dse-gradient-count-row"><span>Color stops</span>{([2, 3, 4] as const).map((count) => <button key={count} type="button" className={currentBackgroundFill.colors.length === count ? "active" : ""} onClick={() => setGradientStopCount(count)}>{count}</button>)}</div>
                    <div className="dse-gradient-stop-list">{currentBackgroundFill.colors.map((stop, index) => <div className="dse-gradient-stop" key={`${index}-${stop.position}`}>
                      <label><span className="dse-gradient-stop-swatch" style={{ background: stop.color }} /><strong>Color {index + 1}</strong><input type="color" value={stop.color} onChange={(event) => updateGradientStop(index, { color: event.target.value })} /></label>
                      <small>Position · {stop.position}%</small><input type="range" min="0" max="100" value={stop.position} onChange={(event) => updateGradientStop(index, { position: Number(event.target.value) })} />
                    </div>)}</div>
                    {currentBackgroundFill.type === "linear" && <label className="dse-field-label">Angle · {currentBackgroundFill.angle}°<input type="range" min="0" max="360" value={currentBackgroundFill.angle} onChange={(event) => updateBackgroundFill({ angle: Number(event.target.value) })} /></label>}
                  </section>
                )}
                <section className="dse-inspector-section">
                  <span className="dse-inspector-label">GRADIENT PRESETS</span>
                  <div className="dse-gradient-presets">
                    <button type="button" style={{ background: "linear-gradient(110deg,#F97316,#EC4899)" }} onClick={() => applyBackgroundPreset(["#F97316", "#EC4899"], 110)}>Sunset</button>
                    <button type="button" style={{ background: "linear-gradient(110deg,#2563EB,#22D3EE,#A7F3D0)" }} onClick={() => applyBackgroundPreset(["#2563EB", "#22D3EE", "#A7F3D0"], 110)}>Ocean</button>
                    <button type="button" style={{ background: "linear-gradient(110deg,#111827,#7C3AED,#EC4899,#F59E0B)" }} onClick={() => applyBackgroundPreset(["#111827", "#7C3AED", "#EC4899", "#F59E0B"], 110)}>Cosmic</button>
                    <button type="button" style={{ background: "radial-gradient(circle,#FBCFE8,#A78BFA,#312E81)" }} onClick={() => applyBackgroundPreset(["#FBCFE8", "#A78BFA", "#312E81"], 90, "radial")}>Aurora</button>
                    <button type="button" style={{ background: "linear-gradient(110deg,#FDE68A,#F59E0B,#B45309)" }} onClick={() => applyBackgroundPreset(["#FDE68A", "#F59E0B", "#B45309"], 110)}>Gold</button>
                    <button type="button" style={{ background: "linear-gradient(110deg,#D1FAE5,#2DD4BF,#0F766E)" }} onClick={() => applyBackgroundPreset(["#D1FAE5", "#2DD4BF", "#0F766E"], 110)}>Mint</button>
                  </div>
                </section>
              </div>
            )}

            {activePanel === "elements" && (
              <ElementsLibraryPanel onAddPlatformElement={addPlatformElementToCanvas} />
            )}
            {activePanel === "uploads" && (
              <div className="dse-sidebar-scroll dse-media-panel">
                <input
                  ref={mediaUploadInputRef}
                  className="dse-media-hidden-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  multiple
                  onChange={(event) => void handleMediaFileSelection(event)}
                />
                <div className="dse-media-upload-card">
                  <span className="dse-media-upload-icon"><Upload size={20} /></span>
                  <strong>Upload images</strong>
                  <small>JPG, PNG, WebP, GIF and AVIF · up to 15 MB each</small>
                  <button type="button" onClick={() => mediaUploadInputRef.current?.click()} disabled={mediaUploading}>
                    <Upload size={14} /> {mediaUploading ? "Uploading…" : "Choose images"}
                  </button>
                  {mediaUploading && mediaUploadDetails && (
                    <div className="dse-media-progress-card" role="status" aria-live="polite">
                      <div className="dse-media-progress-heading">
                        <span className="dse-media-progress-spinner" aria-hidden="true" />
                        <div className="dse-media-progress-heading-copy">
                          <strong>
                            {mediaUploadDetails.stage === "preparing" ? "Preparing upload…" : mediaUploadDetails.stage === "uploading" ? "Uploading to secure storage…" : "Saving to your library…"}
                          </strong>
                          <small title={mediaUploadDetails.fileName}>{mediaUploadDetails.fileName} · File {mediaUploadDetails.currentFile} of {mediaUploadDetails.totalFiles}</small>
                        </div>
                        <b>{mediaUploadDetails.progress}%</b>
                      </div>
                      <div className="dse-media-progress" aria-label={`Batch progress ${mediaUploadDetails.progress}%`}>
                        <span style={{ width: `${mediaUploadProgress}%` }} />
                      </div>
                      <div className="dse-media-progress-stats">
                        <span>Elapsed: {formatTransferDuration(mediaUploadDetails.elapsedMs)}</span>
                        <span>{mediaUploadDetails.stage === "saving" ? "Finishing current file…" : mediaUploadDetails.remainingMs === null ? "Calculating time left…" : `About ${formatTransferDuration(mediaUploadDetails.remainingMs)} left`}</span>
                      </div>
                      <div className="dse-media-progress-footnote">
                        <span>{formatTransferSize(mediaUploadDetails.processedBytes)} / {formatTransferSize(mediaUploadDetails.totalBytes)} processed</span>
                        <span>{mediaUploadDetails.speedBytesPerSecond > 0 ? `${formatTransferSize(mediaUploadDetails.speedBytesPerSecond)}/s avg.` : "Measuring speed…"}</span>
                      </div>
                    </div>
                  )}
                </div>
                {mediaMessage && <div className="dse-media-message" role="status">{mediaMessage}</div>}
                <div className="dse-media-library-heading">
                  <div><strong>My private media</strong><small>{mediaAssets.length} of up to 100 recent assets shown</small></div>
                  <button type="button" onClick={() => {
                    setMediaLoading(true);
                    mediaApi.list().then(setMediaAssets).catch((loadError) => setMediaMessage(loadError instanceof Error ? loadError.message : "Could not refresh media.")).finally(() => setMediaLoading(false));
                  }} disabled={mediaLoading} title="Refresh media"><RefreshCw size={14} className={mediaLoading ? "is-spinning" : ""} /></button>
                </div>
                <div className="dse-element-search"><Search size={14} aria-hidden="true" /><input type="search" value={mediaSearch} onChange={(event) => setMediaSearch(event.target.value)} placeholder="Search your uploads…" /></div>
                {mediaLoading && mediaAssets.length === 0 && <div className="dse-font-empty">Loading your private media…</div>}
                {!mediaLoading && mediaAssets.length === 0 && <div className="dse-media-empty"><ImageIcon size={25} /><strong>No uploaded images yet</strong><small>Upload an image. It will be saved to your account and available in future projects.</small></div>}
                <div className="dse-media-grid">
                  {mediaAssets.filter((asset) => asset.originalFilename.toLowerCase().includes(mediaSearch.trim().toLowerCase())).map((asset) => (
                    <article className="dse-media-card" key={asset.id}>
                      <button type="button" className="dse-media-add" onClick={() => addUploadedImageToCanvas(asset)} title="Add image to canvas">
                        <img src={asset.url} alt={asset.originalFilename} loading="lazy" />
                        <span className="dse-media-add-overlay">＋ Add to canvas</span>
                      </button>
                      <div className="dse-media-card-meta"><strong title={asset.originalFilename}>{asset.originalFilename}</strong><small>{asset.width} × {asset.height} · {(asset.bytes / (1024 * 1024)).toFixed(2)} MB</small></div>
                      <button type="button" className="dse-media-delete" onClick={() => void deleteUploadedMedia(asset)} title="Delete image"><Trash2 size={12} /></button>
                    </article>
                  ))}
                </div>
              </div>
            )}
            {activePanel === "remove-bg" && (
              <BackgroundRemoverPanel
                onAssetSaved={(asset) => setMediaAssets((current) => [asset, ...current.filter((item) => item.id !== asset.id)])}
                onAddToCanvas={(asset) => { addUploadedImageToCanvas(asset); setActivePanel(null); }}
              />
            )}
            {activePanel === "brand" && <div className="dse-sidebar-empty"><Palette size={24} /><strong>Brand Kit</strong><p>Your saved logos, colors and fonts will be available here once Brand Kit is connected to the editor.</p></div>}
          </aside>
        )}

        <section className="dse-center-panel">
          <div className="dse-canvas-toolbar"><div><span className="dse-canvas-kicker">ARTBOARD</span><strong>{project.width} × {project.height} px</strong></div><div className="dse-zoom-controls"><button type="button" onClick={() => setZoom((current) => clampZoom(current - 0.1))} aria-label="Zoom out"><ZoomOut size={16} /></button><span>{Math.round(zoom * 100)}%</span><button type="button" onClick={() => setZoom((current) => clampZoom(current + 0.1))} aria-label="Zoom in"><ZoomIn size={16} /></button><button type="button" onClick={fitZoom} title="Fit canvas"><Maximize2 size={15} /></button></div></div>
          <div className="dse-stage" ref={stageRef}>
            <DesignCanvas width={project.width} height={project.height} backgroundColor={document.canvas.background} backgroundFill={document.canvas.backgroundFill} zoom={zoom} pan={canvasPan} onPanChange={setCanvasPan} onZoomChange={(nextZoom) => setZoom(clampZoom(nextZoom))} textLayers={textLayers.filter((layer) => layer.visible !== false)} elementLayers={elementLayers.filter((layer) => layer.visible !== false)} layerOrder={document.layers.map((layer) => String(layer.id))} selectedLayerId={selectedLayerId} selectedLayerIds={selectedLayerIds} onSelectLayer={selectLayer} onSelectLayers={selectLayers} onToggleLayerSelection={toggleLayerSelection} onMoveLayers={moveSelectedLayersBy} onDeleteLayers={deleteSelectedLayers} onDuplicateLayers={duplicateSelectedLayers} onToggleLockLayers={toggleSelectedLayersLock} onGroupLayers={groupSelectedLayers} onUngroupLayers={ungroupSelectedLayers} onHistoryTransactionStart={beginHistoryTransaction} onHistoryTransactionEnd={endHistoryTransaction} onMoveLayer={moveTextLayer} onResizeLayer={resizeTextLayer} onRotateLayer={rotateTextLayer} onUpdateText={(id, text) => updateTextLayer(id, { text })} onClearSelection={() => { setSelectedLayerId(null); setSelectedLayerIds([]); }} onDuplicateLayer={duplicateTextLayerById} onDeleteLayer={removeTextLayerById} onToggleLockLayer={toggleTextLayerLockById} onMoveElement={moveElementLayer} onResizeElement={resizeElementLayer} onRotateElement={rotateElementLayer} onDuplicateElement={duplicateElementLayerById} onDeleteElement={removeTextLayerById} onToggleLockElement={toggleElementLayerLockById} eraserMode={eraserMode} eraserBrushSize={eraserBrushSize} drawingTool={drawingTool} drawingColor={drawingColor} drawingSize={drawingSize} onAddDrawing={addDrawingLayer} onUpdateElement={updateElementLayer} onUpdateEraserStrokes={(id, strokes) => updateElementLayer(id, { eraserStrokes: strokes })} projectName={project.name} onDropTextPreset={(preset, x, y) => addTextLayer(preset, { x, y })} onDropElement={(asset, x, y) => addElementFromAsset(asset, { x, y })} />
            {isMobileEditor && (
              <div className="dse-mobile-zoom-controls" role="group" aria-label="Canvas zoom">
                <button type="button" onClick={() => setZoom((current) => clampZoom(current - 0.1))} aria-label="Zoom out"><ZoomOut size={16} /></button>
                <span>{Math.round(zoom * 100)}%</span>
                <button type="button" onClick={() => setZoom((current) => clampZoom(current + 0.1))} aria-label="Zoom in"><ZoomIn size={16} /></button>
                <button type="button" onClick={fitZoom} aria-label="Fit canvas" title="Fit canvas"><Maximize2 size={15} /></button>
              </div>
            )}
            {showCanvasInfo && document.layers.length === 0 && <div className="dse-stage-hint">Drag text or an element from the sidebar onto this artboard, or select an item to add it.</div>}
            <button type="button" className="dse-stage-info-toggle" onClick={() => setShowCanvasInfo((value) => !value)}>{showCanvasInfo ? "Hide hint" : "Show hint"}</button>
          </div>
          <footer className="dse-statusbar"><span><i /> Canvas ready</span><span>{textLayers.length + elementLayers.length} layer{textLayers.length + elementLayers.length === 1 ? "" : "s"}</span><span>{project.aspectRatio} ratio</span></footer>
        </section>
      </div>

      {isMobileEditor && (
        <>
          <nav className="dse-mobile-bottom-toolbar" aria-label="Editing tools">
            <button type="button" className={activePanel === "canvas" ? "is-active" : ""} onClick={() => togglePanel("canvas")}><Grid2X2 size={20} /><span>Design</span></button>
            <button type="button" className={activePanel === "elements" ? "is-active" : ""} onClick={() => togglePanel("elements")}><Sparkles size={20} /><span>Elements</span></button>
            <button type="button" className={activePanel === "text" ? "is-active" : ""} onClick={() => togglePanel("text")}><Type size={20} /><span>Text</span></button>
            <button type="button" className={activePanel === "uploads" ? "is-active" : ""} onClick={() => togglePanel("uploads")}><Upload size={20} /><span>Uploads</span></button>
            <button type="button" onClick={() => setActivePanel("uploads")}><ImageIcon size={20} /><span>Images</span></button>
            <button type="button" className={activePanel === "position" ? "is-active" : ""} onClick={() => togglePanel("position")}><Move size={20} /><span>Position</span></button>
            <button type="button" className={activePanel === "layers" ? "is-active" : ""} onClick={() => togglePanel("layers")}><Layers3 size={20} /><span>Layers</span></button>
          </nav>

          {mobileMoreOpen && (
            <div className="dse-mobile-more-layer">
              <button type="button" className="dse-mobile-more-scrim" aria-label="Close more options" onClick={() => setMobileMoreOpen(false)} />
              <section className="dse-mobile-more-panel" aria-label="More options">
                <div className="dse-mobile-more-heading"><strong>More options</strong><button type="button" onClick={() => setMobileMoreOpen(false)} aria-label="Close more options">×</button></div>
                <button type="button" onClick={() => { void saveDocument(true); setMobileMoreOpen(false); }} disabled={saveStatus === "saving" || !documentState}><Save size={16} /> Save project</button>
                <button type="button" onClick={() => { setTheme((current) => current === "light" ? "dark" : "light"); setMobileMoreOpen(false); }}>{theme === "light" ? <Moon size={16} /> : <Sun size={16} />} Switch to {theme === "light" ? "dark" : "light"} mode</button>
                <div className="dse-mobile-more-row">
                  <label>Format
                    <select value={exportFormat} onChange={(event) => setExportFormat(event.target.value as ExportFormat)} disabled={exportingPng} aria-label="Export format">
                      <option value="png">PNG</option>
                      <option value="jpg">JPG</option>
                      <option value="webp">WebP</option>
                    </select>
                  </label>
                  <label>Resolution
                    <select value={exportScale} onChange={(event) => setExportScale(Number(event.target.value) as ExportScale)} disabled={exportingPng} aria-label="Export resolution">
                      <option value={1}>1x</option>
                      <option value={2}>2x</option>
                      <option value={3}>3x</option>
                    </select>
                  </label>
                </div>
                <button type="button" className="is-primary" onClick={() => { setMobileMoreOpen(false); void downloadDesignPng(); }} disabled={exportingPng || !documentState}><Download size={16} /> {exportingPng ? "Exporting…" : `Export ${exportFormat.toUpperCase()}`}</button>
                <button type="button" onClick={() => { setMobileMoreOpen(false); setActivePanel("brand"); }}><Palette size={16} /> Brand kit</button>
                <button type="button" onClick={() => { setMobileMoreOpen(false); setActivePanel("remove-bg"); }}><WandSparkles size={16} /> Remove background</button>
              </section>
            </div>
          )}
        </>
      )}
    </main>
  );
}

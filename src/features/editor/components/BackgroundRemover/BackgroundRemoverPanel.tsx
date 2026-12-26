import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type CSSProperties } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ImagePlus,
  LoaderCircle,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
  WandSparkles,
} from "lucide-react";
import { mediaApi, type StudioMediaAsset } from "../../../../services/mediaApi";
import "./BackgroundRemoverPanel.css";

type Props = {
  onAssetSaved: (asset: StudioMediaAsset) => void;
  onAddToCanvas: (asset: StudioMediaAsset) => void;
};

type WorkerResponse =
  | { type: "progress"; requestId: string; status?: string; progress?: number; message?: string }
  | { type: "success"; requestId: string; buffer: ArrayBuffer; width: number; height: number }
  | { type: "error"; requestId: string; message: string };

type PanelStatus = "empty" | "ready" | "processing" | "done" | "saving" | "error";
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

function outputName(fileName: string) {
  const stem = fileName.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9-_]+/g, "-").slice(0, 70) || "image";
  return `${stem}-background-removed.png`;
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function BackgroundRemoverPanel({ onAssetSaved, onAddToCanvas }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [resultUrl, setResultUrl] = useState("");
  const [savedAsset, setSavedAsset] = useState<StudioMediaAsset | null>(null);
  const [status, setStatus] = useState<PanelStatus>("empty");
  const [progress, setProgress] = useState(0);
  const [saveProgress, setSaveProgress] = useState(0);
  const [compare, setCompare] = useState(50);
  const [message, setMessage] = useState("");
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [resultUrl]);

  const acceptFile = (file?: File) => {
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      setMessage("Please choose a JPG, PNG or WebP image.");
      setStatus("error");
      return;
    }
    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      setMessage("Image size must be between 1 byte and 15 MB.");
      setStatus("error");
      return;
    }

    setSourceFile(file);
    setSourceUrl(URL.createObjectURL(file));
    setResultFile(null);
    setResultUrl("");
    setSavedAsset(null);
    setCompare(50);
    setProgress(0);
    setSaveProgress(0);
    setMessage("Photo ready. Remove the background when you are ready.");
    setStatus("ready");
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    acceptFile(event.target.files?.[0]);
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    acceptFile(event.dataTransfer.files?.[0]);
  };

  const removeBackground = async () => {
    if (!sourceFile || status === "processing" || status === "saving") return;
    setStatus("processing");
    setProgress(0);
    setMessage("Loading the background-removal model. The first load downloads it once; your browser can cache it for later use.");
    setResultFile(null);
    setResultUrl("");
    setSavedAsset(null);

    const worker = new Worker(
      new URL("./backgroundRemoval.worker.ts", import.meta.url),
      { type: "module", name: "apnistudio-background-removal" },
    );
    workerRef.current?.terminate();
    workerRef.current = worker;
    const requestId = `bg-${Date.now()}-${Math.random().toString(16).slice(2)}`;

    try {
      const buffer = await sourceFile.arrayBuffer();
      const result = await new Promise<{ buffer: ArrayBuffer; width: number; height: number }>((resolve, reject) => {
        worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
          const payload = event.data;
          if (!payload || payload.requestId !== requestId) return;
          if (payload.type === "progress") {
            if (typeof payload.progress === "number") setProgress(Math.max(0, Math.min(100, Math.round(payload.progress))));
            if (payload.message) setMessage(payload.message);
            else if (payload.status === "ready") setMessage("AI model ready. Removing the background…");
            else if (payload.status === "progress_total") setMessage("Downloading AI model…");
            return;
          }
          if (payload.type === "success") {
            resolve({ buffer: payload.buffer, width: payload.width, height: payload.height });
            return;
          }
          if (payload.type === "error") reject(new Error(payload.message));
        };
        worker.onerror = (event) => reject(new Error(event.message || "Background removal worker failed."));
        worker.postMessage({ type: "remove", requestId, buffer, mimeType: sourceFile.type }, [buffer]);
      });

      const blob = new Blob([result.buffer], { type: "image/png" });
      if (blob.size === 0) throw new Error("The background-removal model returned an empty image.");
      const outputFile = new File([blob], outputName(sourceFile.name), { type: "image/png", lastModified: Date.now() });
      setResultFile(outputFile);
      setResultUrl(URL.createObjectURL(blob));
      setProgress(100);
      setCompare(50);
      setMessage(`Background removed. Transparent PNG · ${result.width} × ${result.height} px · ${formatBytes(blob.size)}.`);
      setStatus("done");
    } catch (error) {
      console.error("Background removal failed:", error);
      setMessage(error instanceof Error ? error.message : "Background removal failed. Please try another image.");
      setStatus("error");
    } finally {
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
    }
  };

  const downloadPng = () => {
    if (!resultFile) return;
    const url = URL.createObjectURL(resultFile);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = resultFile.name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const saveToLibrary = async () => {
    if (!resultFile || status === "saving") return;
    setStatus("saving");
    setSaveProgress(0);
    setMessage("Saving the transparent PNG to your private media library…");
    try {
      const asset = await mediaApi.uploadImage(resultFile, setSaveProgress);
      setSavedAsset(asset);
      onAssetSaved(asset);
      setMessage("Saved to your private Media Library. You can now add it to the Canvas.");
      setStatus("done");
    } catch (error) {
      console.error("Could not save background-removed image:", error);
      setMessage(error instanceof Error ? error.message : "Could not save the processed image to your media library.");
      setStatus("error");
    }
  };

  const reset = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setSourceFile(null);
    setSourceUrl("");
    setResultFile(null);
    setResultUrl("");
    setSavedAsset(null);
    setStatus("empty");
    setProgress(0);
    setSaveProgress(0);
    setMessage("");
    setCompare(50);
    if (inputRef.current) inputRef.current.value = "";
  };

  const busy = status === "processing" || status === "saving";

  return (
    <div className="dse-sidebar-scroll dse-bg-panel">
      <div className="dse-bg-intro">
        <span className="dse-bg-intro-icon"><WandSparkles size={18} /></span>
        <div><strong>AI Background Remover</strong><small>Remove a photo background locally in your browser.</small></div>
      </div>

      {!sourceFile ? (
        <div
          className={`dse-bg-dropzone${dragActive ? " is-drag-active" : ""}`}
          onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
        >
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} hidden />
          <span className="dse-bg-upload-icon"><ImagePlus size={25} /></span>
          <strong>Drop an image here</strong>
          <small>JPG, PNG or WebP · up to 15 MB</small>
          <button type="button" onClick={() => inputRef.current?.click()}><Upload size={14} /> Choose image</button>
          <span className="dse-bg-privacy-note">Your original photo is processed on this device. It is not uploaded for AI processing.</span>
        </div>
      ) : (
        <>
          <div className="dse-bg-source-row">
            <img src={sourceUrl} alt="Selected source" />
            <div><strong title={sourceFile.name}>{sourceFile.name}</strong><small>{formatBytes(sourceFile.size)} · Original image</small></div>
            <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} title="Choose another image"><RotateCcw size={14} /></button>
            <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} hidden />
          </div>

          {resultUrl ? (
            <div className="dse-bg-result-card">
              <div className="dse-bg-preview-heading"><strong>Before / After</strong><span><CheckCircle2 size={13} /> Transparent result</span></div>
              <div className="dse-bg-compare" style={{ "--compare-position": `${compare}%` } as CSSProperties}>
                <img className="dse-bg-compare-original" src={sourceUrl} alt="Original image" />
                <div className="dse-bg-compare-processed"><img src={resultUrl} alt="Background removed transparent image" /></div>
                <span className="dse-bg-label dse-bg-label-before">After</span>
                <span className="dse-bg-label dse-bg-label-after">Before</span>
                <span className="dse-bg-compare-divider"><i /></span>
              </div>
              <label className="dse-bg-compare-control"><span>After</span><input type="range" min="0" max="100" value={compare} onChange={(event) => setCompare(Number(event.target.value))} aria-label="Before and after comparison" /><span>Before</span></label>
              <div className="dse-bg-output-meta"><span>PNG · {resultFile ? formatBytes(resultFile.size) : "—"}</span><span>Transparent background</span></div>
              <button type="button" className="dse-bg-download-button" onClick={downloadPng}><Download size={15} /> Download transparent PNG</button>
              {!savedAsset ? (
                <button type="button" className="dse-bg-save-button" onClick={() => void saveToLibrary()} disabled={status === "saving"}>
                  {status === "saving" ? <LoaderCircle size={15} className="is-spinning" /> : <Save size={15} />}
                  {status === "saving" ? `Saving ${saveProgress}%` : "Save to Media Library"}
                </button>
              ) : (
                <button type="button" className="dse-bg-save-button is-saved" onClick={() => onAddToCanvas(savedAsset)}><ImagePlus size={15} /> Add to Canvas</button>
              )}
              {status === "saving" && <div className="dse-bg-progress"><span style={{ width: `${saveProgress}%` }} /></div>}
              <button type="button" className="dse-bg-reset-button" onClick={reset}><RotateCcw size={13} /> Process another image</button>
            </div>
          ) : (
            <div className="dse-bg-start-card">
              <div className="dse-bg-source-preview"><img src={sourceUrl} alt="Image selected for background removal" /></div>
              <p>Ready to remove the background from this image.</p>
              <button type="button" className="dse-bg-remove-button" onClick={() => void removeBackground()} disabled={busy}>
                {busy ? <LoaderCircle size={16} className="is-spinning" /> : <Sparkles size={16} />}
                {busy ? "Processing image…" : "Remove Background"}
              </button>
              {status === "processing" && <div className="dse-bg-progress"><span style={{ width: `${progress}%` }} /></div>}
              {status === "processing" && <small className="dse-bg-progress-label">{progress > 0 ? `${progress}% model download` : "Loading model / processing…"}</small>}
              <button type="button" className="dse-bg-reset-button" onClick={reset} disabled={busy}><RotateCcw size={13} /> Choose another image</button>
            </div>
          )}
        </>
      )}

      {message && (
        <div className={`dse-bg-message${status === "error" ? " is-error" : status === "done" ? " is-success" : ""}`} role="status">
          {status === "error" ? <AlertCircle size={14} /> : status === "done" ? <CheckCircle2 size={14} /> : <Sparkles size={14} />}
          <span>{message}</span>
        </div>
      )}

      <div className="dse-bg-model-note">
        <strong>About this model</strong>
        <p>Uses the lightweight MODNet portrait-matting model. It works best for people and portraits; results can vary on products, pets and complex objects.</p>
        <small>First-use model download is about 6.6 MB (quantized). It is cached by your browser for later sessions.</small>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clapperboard,
  Clock3,
  Film,
  Maximize2,
  Pause,
  Play,
  Plus,
  Scissors,
  SkipBack,
  SkipForward,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { projectsApi, type StudioProject } from "../../services/projectsApi";
import "./VideoEditorWorkspace.css";

type VideoClip = {
  id: string;
  mediaId: string;
  name: string;
  duration: number;
  trimStart: number;
  trimEnd: number;
  start: number;
  muted: boolean;
  volume: number;
};

type VideoOverlay = {
  id: string;
  text: string;
  start: number;
  duration: number;
};

type VideoDocument = {
  schemaVersion: 1;
  kind: "video";
  clips: VideoClip[];
  overlays: VideoOverlay[];
};

type StoredVideoMedia = {
  id: string;
  projectId: string;
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
};

type VideoEditorWorkspaceProps = {
  project: StudioProject;
  onBack: () => void;
};

const VIDEO_DB_NAME = "apni-motion-video-media-v1";
const VIDEO_DB_STORE = "project-media";
const TIMELINE_SCALE = 82;

function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `video-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createEmptyDocument(): VideoDocument {
  return { schemaVersion: 1, kind: "video", clips: [], overlays: [] };
}

function isVideoDocument(value: unknown): value is VideoDocument {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<VideoDocument>;
  const validClips = Array.isArray(candidate.clips) && candidate.clips.every((clip) =>
    Boolean(clip) && typeof clip.id === "string" && typeof clip.mediaId === "string" &&
    typeof clip.name === "string" && typeof clip.duration === "number" &&
    typeof clip.trimStart === "number" && typeof clip.trimEnd === "number" && typeof clip.start === "number",
  );
  const validOverlays = Array.isArray(candidate.overlays) && candidate.overlays.every((overlay) =>
    Boolean(overlay) && typeof overlay.id === "string" && typeof overlay.text === "string" &&
    typeof overlay.start === "number" && typeof overlay.duration === "number",
  );
  return candidate.schemaVersion === 1 && candidate.kind === "video" && validClips && validOverlays;
}

function formatTime(seconds: number) {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const minutes = Math.floor(safe / 60);
  const remaining = safe - minutes * 60;
  return `${String(minutes).padStart(2, "0")}:${remaining.toFixed(2).padStart(5, "0")}`;
}

function clipLength(clip: VideoClip) {
  return Math.max(0, clip.trimEnd - clip.trimStart);
}

function reflowClips(clips: VideoClip[]) {
  let cursor = 0;
  return clips.map((clip) => {
    const next = { ...clip, start: cursor };
    cursor += clipLength(next);
    return next;
  });
}

function getTimelineEnd(document: VideoDocument) {
  return Math.max(
    0,
    ...document.clips.map((clip) => clip.start + clipLength(clip)),
    ...document.overlays.map((overlay) => overlay.start + overlay.duration),
  );
}

function openVideoDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser does not support local video storage."));
      return;
    }
    const request = indexedDB.open(VIDEO_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(VIDEO_DB_STORE)) {
        db.createObjectStore(VIDEO_DB_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local video storage."));
  });
}

async function storeVideoMedia(media: StoredVideoMedia) {
  const db = await openVideoDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(VIDEO_DB_STORE, "readwrite");
    transaction.objectStore(VIDEO_DB_STORE).put(media);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not store the video file in this browser."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Video storage was interrupted."));
  });
  db.close();
}

async function loadProjectMedia(projectId: string): Promise<StoredVideoMedia[]> {
  const db = await openVideoDatabase();
  const media = await new Promise<StoredVideoMedia[]>((resolve, reject) => {
    const transaction = db.transaction(VIDEO_DB_STORE, "readonly");
    const request = transaction.objectStore(VIDEO_DB_STORE).getAll();
    request.onsuccess = () => resolve((request.result as StoredVideoMedia[]).filter((item) => item.projectId === projectId));
    request.onerror = () => reject(request.error ?? new Error("Could not read local video files."));
  });
  db.close();
  return media;
}

function readVideoMetadata(file: File): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const width = video.videoWidth || 1920;
      const height = video.videoHeight || 1080;
      URL.revokeObjectURL(url);
      if (duration <= 0) reject(new Error(`${file.name}: browser could not read the video duration.`));
      else resolve({ duration, width, height });
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`${file.name}: this video format or codec is not supported by the browser.`));
    };
    video.src = url;
  });
}

export default function VideoEditorWorkspace({ project, onBack }: VideoEditorWorkspaceProps) {
  const [documentState, setDocumentState] = useState<VideoDocument>(createEmptyDocument);
  const [loading, setLoading] = useState(true);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [playhead, setPlayhead] = useState(0);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"loading" | "saved" | "saving" | "unsaved" | "error">("loading");
  const [message, setMessage] = useState("");
  const [importing, setImporting] = useState(false);
  const [revision, setRevision] = useState(0);
  const [savedRevision, setSavedRevision] = useState(0);
  const [timelineZoom, setTimelineZoom] = useState(1);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());

  const clips = documentState.clips;
  const overlays = documentState.overlays;
  const selectedClip = clips.find((clip) => clip.id === selectedClipId) ?? null;
  const selectedOverlay = overlays.find((overlay) => overlay.id === selectedOverlayId) ?? null;
  const timelineDuration = Math.max(1, getTimelineEnd(documentState));
  const activeClip = useMemo(
    () => clips.find((clip) => playhead >= clip.start && playhead < clip.start + clipLength(clip) - 0.001)
      ?? clips.find((clip) => Math.abs(playhead - clip.start) < 0.05)
      ?? null,
    [clips, playhead],
  );
  const activeUrl = activeClip ? mediaUrls[activeClip.mediaId] : undefined;
  const activeOverlay = overlays.find((overlay) => playhead >= overlay.start && playhead < overlay.start + overlay.duration);
  const saveLabel = saveStatus === "saving" ? "Saving to workspace" : saveStatus === "error" ? "Save needs attention" : saveStatus === "unsaved" ? "Unsaved changes" : "Saved to Neon";

  useEffect(() => {
    let active = true;
    setLoading(true);
    const saved = isVideoDocument(project.editorState) ? project.editorState : createEmptyDocument();
    setDocumentState(saved);
    setPlayhead(0);
    setSelectedClipId(saved.clips[0]?.id ?? null);
    setSelectedOverlayId(null);
    setRevision(0);
    setSavedRevision(0);
    setSaveStatus("saved");
    setMessage("");

    loadProjectMedia(project.id)
      .then((assets) => {
        if (!active) return;
        const urls: Record<string, string> = {};
        for (const asset of assets) {
          const url = URL.createObjectURL(asset.blob);
          objectUrlsRef.current.add(url);
          urls[asset.id] = url;
        }
        setMediaUrls(urls);
        const missing = saved.clips.filter((clip) => !urls[clip.mediaId]).length;
        if (missing) setMessage(`${missing} video file(s) are not stored in this browser. Re-import them to relink the clips.`);
      })
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not restore local video files.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      setIsPlaying(false);
    };
  }, [project.id]);

  useEffect(() => () => {
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current.clear();
  }, []);

  useEffect(() => {
    if (loading || revision <= savedRevision) return;
    const snapshot = documentState;
    const savingRevision = revision;
    const timer = window.setTimeout(() => {
      setSaveStatus("saving");
      projectsApi.update(project.id, { editorState: snapshot as unknown as Record<string, unknown> })
        .then(() => {
          setSavedRevision((current) => Math.max(current, savingRevision));
          setSaveStatus(revision === savingRevision ? "saved" : "unsaved");
          setMessage("");
        })
        .catch((error) => {
          setSaveStatus("error");
          setMessage(error instanceof Error ? error.message : "Could not save the video timeline.");
        });
    }, 750);
    return () => window.clearTimeout(timer);
  }, [documentState, loading, project.id, revision, savedRevision]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeClip || !activeUrl) return;
    const localTime = activeClip.trimStart + Math.max(0, playhead - activeClip.start);
    video.volume = Math.max(0, Math.min(1, activeClip.volume / 100));
    video.muted = activeClip.muted;
    if (Math.abs(video.currentTime - localTime) > 0.35) {
      try { video.currentTime = Math.min(activeClip.trimEnd, localTime); } catch { /* metadata may still be loading */ }
    }
    if (isPlaying) {
      void video.play().catch(() => setIsPlaying(false));
    } else {
      video.pause();
    }
  }, [activeClip?.id, activeUrl, isPlaying, playhead, activeClip?.trimStart, activeClip?.start, activeClip?.trimEnd]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.code === "Space") {
        event.preventDefault();
        setIsPlaying((value) => !value);
      } else if ((event.key === "Delete" || event.key === "Backspace") && selectedClipId) {
        event.preventDefault();
        deleteSelectedClip();
      } else if (event.key.toLowerCase() === "s" && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        splitSelectedClip();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const commitDocument = useCallback((updater: (current: VideoDocument) => VideoDocument) => {
    setDocumentState((current) => updater(current));
    setRevision((current) => current + 1);
    setSaveStatus("unsaved");
  }, []);

  const importVideos = async (files: FileList | File[]) => {
    const selectedFiles = Array.from(files).filter((file) => file.type.startsWith("video/"));
    if (!selectedFiles.length) {
      setMessage("Select a supported video file (MP4, WebM or MOV). Audio and image files are not accepted yet.");
      return;
    }
    setImporting(true);
    setMessage(`Importing ${selectedFiles.length} video file(s)…`);
    const newClips: VideoClip[] = [];
    const newUrls: Record<string, string> = {};
    const failures: string[] = [];
    for (const file of selectedFiles) {
      try {
        const metadata = await readVideoMetadata(file);
        const mediaId = createId();
        await storeVideoMedia({
          id: mediaId,
          projectId: project.id,
          name: file.name,
          mimeType: file.type || "video/mp4",
          size: file.size,
          blob: file,
        });
        const objectUrl = URL.createObjectURL(file);
        objectUrlsRef.current.add(objectUrl);
        newUrls[mediaId] = objectUrl;
        const duration = metadata.duration;
        newClips.push({
          id: createId(),
          mediaId,
          name: file.name,
          duration,
          trimStart: 0,
          trimEnd: duration,
          start: 0,
          muted: false,
          volume: 100,
        });
      } catch (error) {
        failures.push(error instanceof Error ? error.message : `${file.name}: import failed.`);
      }
    }
    if (newClips.length) {
      setMediaUrls((current) => ({ ...current, ...newUrls }));
      const appendedClips = reflowClips([...documentState.clips, ...newClips]);
      const firstNewClip = appendedClips[documentState.clips.length];
      commitDocument((current) => ({ ...current, clips: appendedClips }));
      if (firstNewClip) {
        setSelectedClipId(firstNewClip.id);
        setSelectedOverlayId(null);
        setPlayhead(firstNewClip.start);
      }
    }
    if (failures.length) {
      setMessage(`${newClips.length} imported, ${failures.length} failed. ${failures[0]}`);
    } else {
      setMessage(`${newClips.length} video file(s) added to the timeline. Files stay in this browser for now.`);
    }
    setImporting(false);
    if (videoInputRef.current) videoInputRef.current.value = "";
  };

  const deleteSelectedClip = () => {
    if (!selectedClipId) return;
    const index = clips.findIndex((clip) => clip.id === selectedClipId);
    const nextClips = reflowClips(clips.filter((clip) => clip.id !== selectedClipId));
    commitDocument((current) => ({ ...current, clips: nextClips }));
    setSelectedClipId(nextClips[Math.min(index, nextClips.length - 1)]?.id ?? null);
    setPlayhead(Math.min(playhead, getTimelineEnd({ ...documentState, clips: nextClips })));
    setIsPlaying(false);
  };

  const splitSelectedClip = () => {
    if (!selectedClip) return;
    const localTime = selectedClip.trimStart + (playhead - selectedClip.start);
    if (localTime <= selectedClip.trimStart + 0.12 || localTime >= selectedClip.trimEnd - 0.12) {
      setMessage("Move the playhead inside the selected clip before splitting.");
      return;
    }
    const first: VideoClip = { ...selectedClip, id: createId(), trimEnd: localTime };
    const second: VideoClip = { ...selectedClip, id: createId(), trimStart: localTime };
    const nextClips = reflowClips(clips.flatMap((clip) => clip.id === selectedClip.id ? [first, second] : [clip]));
    const secondClip = nextClips.find((clip) => clip.id === second.id);
    commitDocument((current) => ({ ...current, clips: nextClips }));
    setSelectedClipId(second.id);
    setPlayhead(secondClip?.start ?? playhead);
    setMessage("Clip split at the playhead.");
  };

  const updateSelectedClip = (patch: Partial<VideoClip>) => {
    if (!selectedClip) return;
    let invalidTrim = false;
    const nextClips = reflowClips(clips.map((clip) => {
      if (clip.id !== selectedClip.id) return clip;
      const next = { ...clip, ...patch };
      if (next.trimEnd <= next.trimStart + 0.12 || next.trimEnd > next.duration) {
        invalidTrim = true;
        return clip;
      }
      return next;
    }));
    if (invalidTrim) {
      setMessage("Trim end must be after trim start and within the source video duration.");
      return;
    }
    commitDocument((current) => ({ ...current, clips: nextClips }));
  };

  const moveSelectedClip = (direction: -1 | 1) => {
    if (!selectedClip) return;
    const index = clips.findIndex((clip) => clip.id === selectedClip.id);
    const target = index + direction;
    if (target < 0 || target >= clips.length) return;
    const next = [...clips];
    [next[index], next[target]] = [next[target], next[index]];
    const reflowed = reflowClips(next);
    commitDocument((current) => ({ ...current, clips: reflowed }));
  };

  const addTextOverlay = () => {
    const overlay: VideoOverlay = { id: createId(), text: "Your title", start: playhead, duration: 3 };
    commitDocument((current) => ({ ...current, overlays: [...current.overlays, overlay] }));
    setSelectedOverlayId(overlay.id);
    setSelectedClipId(null);
    setMessage("Text layer added. Edit its content in the right panel.");
  };

  const updateOverlay = (patch: Partial<VideoOverlay>) => {
    if (!selectedOverlayId) return;
    commitDocument((current) => ({
      ...current,
      overlays: current.overlays.map((overlay) => overlay.id === selectedOverlayId ? { ...overlay, ...patch } : overlay),
    }));
  };

  const removeSelectedOverlay = () => {
    if (!selectedOverlayId) return;
    commitDocument((current) => ({ ...current, overlays: current.overlays.filter((overlay) => overlay.id !== selectedOverlayId) }));
    setSelectedOverlayId(null);
  };

  const changePlayhead = (value: number) => {
    const next = Math.max(0, Math.min(timelineDuration, value));
    setPlayhead(next);
    const clip = clips.find((item) => next >= item.start && next < item.start + clipLength(item));
    if (clip) setSelectedClipId(clip.id);
  };

  const handleVideoTimeUpdate = () => {
    if (!activeClip || !videoRef.current) return;
    const currentTime = videoRef.current.currentTime;
    if (currentTime >= activeClip.trimEnd - 0.04) {
      const nextClip = clips.find((clip) => clip.start >= activeClip.start + clipLength(activeClip) - 0.02 && clip.id !== activeClip.id);
      if (nextClip) {
        setSelectedClipId(nextClip.id);
        setPlayhead(nextClip.start);
      } else {
        setPlayhead(activeClip.start + clipLength(activeClip));
        setIsPlaying(false);
      }
      return;
    }
    setPlayhead(activeClip.start + Math.max(0, currentTime - activeClip.trimStart));
  };

  const seekToStart = () => changePlayhead(0);
  const seekToEnd = () => changePlayhead(timelineDuration);
  const timelineWidth = Math.max(760, timelineDuration * TIMELINE_SCALE * timelineZoom + 120);

  if (loading) {
    return <div className="av-editor-loading"><div className="av-spinner" /><strong>Preparing Video Studio</strong><span>Loading project timeline and local media…</span></div>;
  }

  return (
    <main className="av-video-editor">
      <header className="av-topbar">
        <div className="av-topbar-left">
          <button className="av-icon-button" type="button" onClick={onBack} title="Back to workspace"><ArrowLeft size={18} /></button>
          <span className="av-brand-mark"><Clapperboard size={19} /></span>
          <div className="av-brand-copy"><strong>APNI MOTION</strong><small>VIDEO STUDIO</small></div>
          <span className="av-top-divider" />
          <div className="av-project-name"><strong>{project.name}</strong><span>{project.width} × {project.height} · {project.frameRate} FPS</span></div>
        </div>
        <div className="av-topbar-right">
          <span className={`av-save-state av-save-${saveStatus}`}><i />{saveLabel}</span>
          <button type="button" className="av-export-button" disabled title="Video export/encoding will be added in the export-engine phase">Export video <ChevronDown size={15} /></button>
        </div>
      </header>

      <section className="av-workspace">
        <aside className="av-tool-rail">
          <button type="button" className="active"><Film size={19} /><span>Media</span></button>
          <button type="button" onClick={addTextOverlay}><Type size={19} /><span>Text</span></button>
          <button type="button" onClick={() => setMessage("Audio track editing is the next timeline module.")}><Volume2 size={19} /><span>Audio</span></button>
          <button type="button" onClick={() => setMessage("Transitions and effects are planned for the next video-editor phase.")}><Clapperboard size={19} /><span>Effects</span></button>
        </aside>

        <aside className="av-media-panel">
          <div className="av-panel-heading"><div><span>PROJECT ASSETS</span><strong>Media</strong></div><span className="av-count">{clips.length}</span></div>
          <button type="button" className="av-import-button" onClick={() => videoInputRef.current?.click()} disabled={importing}><Upload size={16} />{importing ? "Importing…" : "Import video"}</button>
          <input ref={videoInputRef} className="av-hidden-input" type="file" accept="video/*" multiple onChange={(event) => { if (event.currentTarget.files) void importVideos(event.currentTarget.files); }} />
          <div className="av-media-list">
            {clips.length ? clips.map((clip, index) => (
              <button type="button" key={clip.id} className={`av-media-item${selectedClipId === clip.id ? " selected" : ""}`} onClick={() => { setSelectedClipId(clip.id); setSelectedOverlayId(null); changePlayhead(clip.start); }}>
                <span className="av-media-thumb"><Film size={18} /></span>
                <span className="av-media-meta"><strong>{clip.name}</strong><small>{formatTime(clipLength(clip))} · Video {index + 1}</small></span>
              </button>
            )) : (
              <div className="av-empty-media"><span><Upload size={20} /></span><strong>No media yet</strong><small>Import MP4, WebM or MOV videos to start your edit.</small></div>
            )}
          </div>
          <div className="av-local-note"><strong>Local media storage</strong><span>Video files stay in this browser. Timeline settings are saved to your Neon project.</span></div>
        </aside>

        <section className="av-center-workspace">
          <div className="av-preview-toolbar"><span><i /> PREVIEW</span><span>{project.aspectRatio} <ChevronDown size={13} /></span></div>
          <div className="av-preview-stage">
            <div className="av-preview-frame" style={{ aspectRatio: `${project.width} / ${project.height}` }}>
              {activeClip && activeUrl ? (
                <video
                  key={activeClip.id}
                  ref={videoRef}
                  src={activeUrl}
                  className="av-preview-video"
                  playsInline
                  preload="metadata"
                  muted={activeClip.muted}
                  onLoadedMetadata={() => {
                    if (!videoRef.current || !activeClip) return;
                    const localTime = activeClip.trimStart + Math.max(0, playhead - activeClip.start);
                    videoRef.current.currentTime = Math.min(activeClip.trimEnd, localTime);
                    videoRef.current.volume = Math.max(0, Math.min(1, activeClip.volume / 100));
                    videoRef.current.muted = activeClip.muted;
                    if (isPlaying) void videoRef.current.play().catch(() => setIsPlaying(false));
                  }}
                  onTimeUpdate={handleVideoTimeUpdate}
                  onEnded={handleVideoTimeUpdate}
                />
              ) : (
                <div className="av-preview-empty"><span><Clapperboard size={30} /></span><strong>{clips.length ? "Media file unavailable" : "Your video preview"}</strong><small>{clips.length ? "Re-import the source video from this browser." : "Import a video to see it here. Your timeline will appear below."}</small><button type="button" onClick={() => videoInputRef.current?.click()}><Plus size={15} /> Add first video</button></div>
              )}
              {activeOverlay && <div className="av-title-overlay">{activeOverlay.text}</div>}
            </div>
          </div>
          <div className="av-transport">
            <div className="av-transport-left"><button type="button" onClick={seekToStart} title="Go to start"><SkipBack size={17} /></button><button type="button" className="av-play-button" onClick={() => { if (!clips.length) { setMessage("Import a video before playback."); return; } if (playhead >= timelineDuration - 0.05) setPlayhead(0); setIsPlaying((value) => !value); }} title={isPlaying ? "Pause (Space)" : "Play (Space)"}>{isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button><button type="button" onClick={seekToEnd} title="Go to end"><SkipForward size={17} /></button></div>
            <div className="av-time-display"><strong>{formatTime(playhead)}</strong><span>/ {formatTime(timelineDuration)}</span></div>
            <div className="av-transport-right">{selectedClip && <button type="button" onClick={() => updateSelectedClip({ muted: !selectedClip.muted })} title={selectedClip.muted ? "Unmute clip" : "Mute clip"}>{selectedClip.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}</button>}<button type="button" onClick={() => setMessage("Preview is fitted to the project aspect ratio.")} title="Preview fit"><Maximize2 size={16} /></button></div>
          </div>

          <section className="av-timeline-panel">
            <div className="av-timeline-header"><div><strong>Timeline</strong><span>{clips.length} video clips · {overlays.length} text layers</span></div><div className="av-timeline-tools"><button type="button" title="Add text layer" onClick={addTextOverlay}><Type size={15} /> Add text</button><button type="button" title="Zoom out" onClick={() => setTimelineZoom((value) => Math.max(0.5, Number((value - 0.15).toFixed(2))))}>−</button><span>{Math.round(timelineZoom * 100)}%</span><button type="button" title="Zoom in" onClick={() => setTimelineZoom((value) => Math.min(2.5, Number((value + 0.15).toFixed(2))))}>+</button></div></div>
            <div className="av-timeline-scroll" ref={timelineRef}>
              <div className="av-timeline-content" style={{ width: timelineWidth }}>
                <div className="av-ruler-row"><span className="av-track-label-spacer">TIME</span><div className="av-ruler" style={{ backgroundSize: `${TIMELINE_SCALE * timelineZoom}px 100%` }}>{Array.from({ length: Math.ceil(timelineDuration) + 1 }, (_, index) => <span key={index} style={{ left: index * TIMELINE_SCALE * timelineZoom }}>{formatTime(index)}</span>)}</div></div>
                <div className="av-track-row"><span className="av-track-name"><Film size={14} /> Video 1</span><div className="av-track-lane" style={{ backgroundSize: `${TIMELINE_SCALE * timelineZoom}px 100%` }}>{clips.map((clip) => <button type="button" key={clip.id} className={`av-timeline-clip${selectedClipId === clip.id ? " selected" : ""}`} style={{ left: clip.start * TIMELINE_SCALE * timelineZoom, width: Math.max(76, clipLength(clip) * TIMELINE_SCALE * timelineZoom) }} onClick={() => { setSelectedClipId(clip.id); setSelectedOverlayId(null); changePlayhead(clip.start); }} title={`${clip.name} · ${formatTime(clipLength(clip))}`}><span className="av-clip-strip"><i /><i /><i /><i /><i /><i /></span><strong>{clip.name}</strong><small>{formatTime(clipLength(clip))}</small></button>)}</div></div>
                <div className="av-track-row av-title-track"><span className="av-track-name"><Type size={14} /> Text</span><div className="av-track-lane" style={{ backgroundSize: `${TIMELINE_SCALE * timelineZoom}px 100%` }}>{overlays.map((overlay) => <button type="button" key={overlay.id} className={`av-timeline-title${selectedOverlayId === overlay.id ? " selected" : ""}`} style={{ left: overlay.start * TIMELINE_SCALE * timelineZoom, width: Math.max(72, overlay.duration * TIMELINE_SCALE * timelineZoom) }} onClick={() => { setSelectedOverlayId(overlay.id); setSelectedClipId(null); setPlayhead(overlay.start); }}><Type size={13} /><strong>{overlay.text || "Text"}</strong></button>)}</div></div>
                <div className="av-playhead" style={{ left: 82 + playhead * TIMELINE_SCALE * timelineZoom }}><span>{formatTime(playhead)}</span><i /></div>
              </div>
            </div>
            <label className="av-scrub-control"><span>Playhead</span><input type="range" min={0} max={timelineDuration} step={0.01} value={Math.min(playhead, timelineDuration)} onChange={(event) => changePlayhead(Number(event.target.value))} /><strong>{formatTime(playhead)}</strong></label>
          </section>
        </section>

        <aside className="av-inspector">
          <div className="av-panel-heading"><div><span>PROPERTIES</span><strong>{selectedClip ? "Video clip" : selectedOverlay ? "Text layer" : "Project"}</strong></div><button type="button" className="av-panel-more" title="Project properties"><ChevronDown size={16} /></button></div>
          {selectedClip ? (
            <div className="av-inspector-content">
              <div className="av-inspector-file"><span><Film size={18} /></span><div><strong>{selectedClip.name}</strong><small>Video clip · {formatTime(selectedClip.duration)}</small></div></div>
              <div className="av-inspector-group"><label>Trim start <strong>{formatTime(selectedClip.trimStart)}</strong></label><input type="number" min={0} max={selectedClip.duration} step={0.1} value={Number(selectedClip.trimStart.toFixed(2))} onChange={(event) => updateSelectedClip({ trimStart: Number(event.target.value) })} /></div>
              <div className="av-inspector-group"><label>Trim end <strong>{formatTime(selectedClip.trimEnd)}</strong></label><input type="number" min={0.1} max={selectedClip.duration} step={0.1} value={Number(selectedClip.trimEnd.toFixed(2))} onChange={(event) => updateSelectedClip({ trimEnd: Number(event.target.value) })} /></div>
              <div className="av-inspector-group"><label>Clip volume <strong>{selectedClip.muted ? "Muted" : `${selectedClip.volume}%`}</strong></label><input type="range" min={0} max={100} value={selectedClip.muted ? 0 : selectedClip.volume} onChange={(event) => updateSelectedClip({ volume: Number(event.target.value), muted: false })} /></div>
              <div className="av-inspector-actions"><button type="button" onClick={() => moveSelectedClip(-1)} disabled={clips.findIndex((clip) => clip.id === selectedClip.id) === 0}><SkipBack size={14} /> Move left</button><button type="button" onClick={() => moveSelectedClip(1)} disabled={clips.findIndex((clip) => clip.id === selectedClip.id) === clips.length - 1}><SkipForward size={14} /> Move right</button></div>
              <div className="av-inspector-actions"><button type="button" onClick={splitSelectedClip}><Scissors size={14} /> Split at playhead</button><button type="button" className="danger" onClick={deleteSelectedClip}><Trash2 size={14} /> Delete</button></div>
              <div className="av-shortcut-note">Shortcuts: Space = play/pause · S = split · Delete = remove clip</div>
            </div>
          ) : selectedOverlay ? (
            <div className="av-inspector-content">
              <div className="av-inspector-group"><label>Text content</label><textarea value={selectedOverlay.text} maxLength={120} onChange={(event) => updateOverlay({ text: event.target.value })} rows={4} /></div>
              <div className="av-inspector-group"><label>Start time (sec)</label><input type="number" min={0} step={0.1} value={selectedOverlay.start} onChange={(event) => updateOverlay({ start: Math.max(0, Number(event.target.value)) })} /></div>
              <div className="av-inspector-group"><label>Duration (sec)</label><input type="number" min={0.2} step={0.1} value={selectedOverlay.duration} onChange={(event) => updateOverlay({ duration: Math.max(0.2, Number(event.target.value)) })} /></div>
              <button type="button" className="av-delete-layer" onClick={removeSelectedOverlay}><Trash2 size={14} /> Delete text layer</button>
            </div>
          ) : (
            <div className="av-project-inspector"><span><Clapperboard size={22} /></span><strong>{project.name}</strong><small>{project.width} × {project.height} px</small><small>{project.frameRate} frames per second</small><div><Clock3 size={14} /> {formatTime(timelineDuration)} timeline</div><p>Select a clip or text layer to edit its properties.</p></div>
          )}
        </aside>
      </section>

      {message && <div className={`av-message${saveStatus === "error" ? " is-error" : ""}`} role="status"><span>{message}</span><button type="button" onClick={() => setMessage("")} aria-label="Dismiss message"><X size={15} /></button></div>}
      <footer className="av-footer"><span><i /> Local preview active</span><span><Check size={13} /> Timeline auto-saves to Neon</span><span>Source video files remain on this browser</span></footer>
    </main>
  );
}

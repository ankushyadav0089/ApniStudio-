import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  Clapperboard,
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
  ChevronDown,
  Edit3,
  Wand2,
  Text as TextIcon,
  Mic,
  Headphones,
  Clock,
  Download,
  Film as FilmIcon,
} from "lucide-react";
import { projectsApi, type StudioProject } from "../../services/projectsApi";
import "./VideoEditorWorkspace.css";

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

type TrackKind = "video" | "audio" | "text" | "effect";

interface TimelineClip {
  id: string;
  trackId: string;
  trackKind: TrackKind;
  mediaId: string;
  name: string;
  sourceDuration: number; // full source length (seconds)
  trimStart: number;      // in-source start
  trimEnd: number;        // in-source end
  start: number;          // timeline position (seconds)
  duration: number;       // timeline length (seconds)
  muted: boolean;
  volume: number;
  opacity: number;
  text?: string;          // for text tracks
  fontSize?: number;
  fontFamily?: string;
  color?: string;
  transitionIn?: string;  // "fade" | "slide" | "zoom" | "none"
  transitionOut?: string;
  transitionDuration?: number;
  x?: number;             // position within frame (percent)
  y?: number;
  scale?: number;
  rotation?: number;
}

interface TimelineTrack {
  id: string;
  kind: TrackKind;
  name: string;
  locked: boolean;
  visible: boolean;
  clips: TimelineClip[];
}

interface TimelineDocument {
  schemaVersion: 1;
  kind: "video";
  width: number;
  height: number;
  fps: number;
  aspectRatio: string;
  tracks: TimelineTrack[];
}

interface StoredVideoMedia {
  id: string;
  projectId: string;
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

const DEFAULT_TRACKS: TimelineTrack[] = [
  { id: "track-video-1", kind: "video", name: "Video 1", locked: false, visible: true, clips: [] },
  { id: "track-video-2", kind: "video", name: "Video 2", locked: false, visible: true, clips: [] },
  { id: "track-audio-1", kind: "audio", name: "Audio 1", locked: false, visible: true, clips: [] },
  { id: "track-audio-2", kind: "audio", name: "Audio 2", locked: false, visible: true, clips: [] },
  { id: "track-text", kind: "text", name: "Text", locked: false, visible: true, clips: [] },
  { id: "track-effect", kind: "effect", name: "Effects", locked: false, visible: true, clips: [] },
];

const TRACK_HEIGHT = 56;
const TIMELINE_SCALE = 120; // px per second
const MIN_CLIP_WIDTH = 60;

function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `clip-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatTime(seconds: number) {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const minutes = Math.floor(safe / 60);
  const remaining = safe - minutes * 60;
  return `${String(minutes).padStart(2, "0")}:${remaining.toFixed(2).padStart(5, "0")}`;
}

function clipLength(clip: TimelineClip) {
  return Math.max(0, clip.trimEnd - clip.trimStart);
}

function reflowTrackClips(clips: TimelineClip[]) {
  // Sort by start, keep absolute positions (no auto-reflow unless user requests)
  return [...clips].sort((a, b) => a.start - b.start);
}

function getTimelineEnd(tracks: TimelineTrack[]) {
  return Math.max(
    0,
    ...tracks.flatMap((track) =>
      track.clips.map((clip) => clip.start + clip.duration)
    ),
  );
}

function openVideoDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser does not support local video storage."));
      return;
    }
    const request = indexedDB.open("apni-motion-video-media-v2", 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("project-media")) {
        db.createObjectStore("project-media", { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local video storage."));
  });
}

async function storeVideoMedia(media: StoredVideoMedia) {
  const db = await openVideoDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction("project-media", "readwrite");
    transaction.objectStore("project-media").put(media);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not store the video file in this browser."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Video storage was interrupted."));
  });
  db.close();
}

async function loadProjectMedia(projectId: string): Promise<StoredVideoMedia[]> {
  const db = await openVideoDatabase();
  const media = await new Promise<StoredVideoMedia[]>((resolve, reject) => {
    const transaction = db.transaction("project-media", "readonly");
    const request = transaction.objectStore("project-media").getAll();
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

/* ------------------------------------------------------------------ */
/* Component                                                          */
/* ------------------------------------------------------------------ */

type VideoEditorWorkspaceProps = {
  project: StudioProject;
  onBack: () => void;
};

export default function VideoEditorWorkspace({ project, onBack }: VideoEditorWorkspaceProps) {
  /* ---- State ---- */
  const [documentState, setDocumentState] = useState<TimelineDocument>({
    schemaVersion: 1,
    kind: "video",
    width: project.width,
    height: project.height,
    fps: project.frameRate || 30,
    aspectRatio: project.aspectRatio || "16:9",
    tracks: DEFAULT_TRACKS.map((t) => ({ ...t, clips: [] })),
  });
  const [loading, setLoading] = useState(true);
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});
  const [mediaList, setMediaList] = useState<StoredVideoMedia[]>([]);
  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"loading" | "saved" | "saving" | "unsaved" | "error">("loading");
  const [message, setMessage] = useState("");
  const [importing, setImporting] = useState(false);
  const [revision, setRevision] = useState(0);
  const [savedRevision, setSavedRevision] = useState(0);
  const [timelineZoom, setTimelineZoom] = useState(1);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<"inspector" | "text" | "captions" | "tts" | "export" | null>("inspector");
  const [isDraggingClip, setIsDraggingClip] = useState<{ clipId: string; startX: number; startTime: number } | null>(null);
  const [isTrimming, setIsTrimming] = useState<{ clipId: string; side: "left" | "right"; startTime: number; startTrim: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; clipId: string | null } | null>(null);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [exportFormat, setExportFormat] = useState<"mp4" | "mov" | "webm">("mp4");
  const [exportResolution, setExportResolution] = useState<"1080p" | "720p" | "480p">("1080p");
  const [exportFps, setExportFps] = useState<24 | 30 | 60>(30);

  /* ---- Refs ---- */
  const videoInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const timelineContainerRef = useRef<HTMLDivElement>(null);
  const playheadLineRef = useRef<HTMLDivElement>(null);
  const animationFrameRef = useRef<number>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const saveTimeoutRef = useRef<number | null>(null);

  /* ---- Derived ---- */
  const tracks = documentState.tracks;
  const allClips = tracks.flatMap((track) => track.clips);
  const selectedClip = allClips.find((c) => c.id === selectedClipId) ?? null;
  const selectedTrack = tracks.find((t) => t.clips.some((c) => c.id === selectedClipId)) ?? null;
  const timelineDuration = Math.max(1, getTimelineEnd(tracks));
  const activeClip = allClips.find(
    (clip) => playhead >= clip.start && playhead < clip.start + clip.duration - 0.001
  ) ?? allClips.find((clip) => Math.abs(playhead - clip.start) < 0.05) ?? null;
  const activeUrl = activeClip ? mediaUrls[activeClip.mediaId] : undefined;
  const playheadLeft = 82 + playhead * TIMELINE_SCALE * timelineZoom;
  const timelineWidth = Math.max(900, timelineDuration * TIMELINE_SCALE * timelineZoom + 200);

  /* ---- Effects ---- */
  useEffect(() => {
    if (loading || revision <= savedRevision) return;
    const snapshot = documentState;
    const savingRevision = revision;
    if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = window.setTimeout(() => {
      setSaveStatus("saving");
      projectsApi
        .update(project.id, { editorState: snapshot as unknown as Record<string, unknown> })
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
    return () => window.clearTimeout(saveTimeoutRef.current!);
  }, [documentState, loading, project.id, revision, savedRevision]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const saved = isTimelineDocument(project.editorState) ? project.editorState : createEmptyDocument();
    setDocumentState(saved);
    setPlayhead(0);
    setSelectedClipId(saved.tracks[0]?.clips[0]?.id ?? null);
    setRevision(0);
    setSavedRevision(0);
    setSaveStatus("saved");

    loadProjectMedia(project.id)
      .then((assets) => {
        if (!active) return;
        setMediaList(assets);
        const urls: Record<string, string> = {};
        for (const asset of assets) {
          const url = URL.createObjectURL(asset.blob);
          objectUrlsRef.current.add(url);
          urls[asset.id] = url;
        }
        setMediaUrls(urls);
      })
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not restore local media.");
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
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
  }, []);

  /* ---- Playback loop ---- */
  useEffect(() => {
    if (!isPlaying) return;
    const step = () => {
      animationFrameRef.current = requestAnimationFrame(() => {
        const video = videoRef.current;
        const clip = activeClip;
        if (video && clip && mediaUrls[clip.mediaId]) {
          const localTime = clip.trimStart + Math.max(0, playhead - clip.start);
          if (Math.abs(video.currentTime - localTime) > 0.2) {
            try { video.currentTime = Math.min(clip.trimEnd, localTime); } catch { /* ignore */ }
          }
          if (video.currentTime >= clip.trimEnd - 0.04) {
            const nextClip = allClips.find(
              (c) => c.trackId === clip.trackId && c.start >= clip.start + clip.duration - 0.02 && c.id !== clip.id
            );
            if (nextClip) {
              setPlayhead(nextClip.start);
            } else {
              setPlayhead(clip.start + clip.duration);
              setIsPlaying(false);
            }
            return;
          }
          setPlayhead((prev) => prev + 1 / 60);
        } else {
          setIsPlaying(false);
        }
      });
    };
    step();
    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [isPlaying, activeClip, allClips, mediaUrls]);

  /* ---- Video sync ---- */
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeClip || !activeUrl) return;
    video.volume = Math.max(0, Math.min(1, (selectedClip?.volume ?? 100) / 100));
    video.muted = activeClip.muted;
    const localTime = activeClip.trimStart + Math.max(0, playhead - activeClip.start);
    if (Math.abs(video.currentTime - localTime) > 0.35) {
      try { video.currentTime = Math.min(activeClip.trimEnd, localTime); } catch { /* ignore */ }
    }
    if (isPlaying) {
      void video.play().catch(() => setIsPlaying(false));
    } else {
      video.pause();
    }
  }, [activeClip?.id, activeUrl, isPlaying, playhead, activeClip?.trimStart, activeClip?.start, activeClip?.trimEnd, selectedClip?.volume, selectedClip?.muted]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.code === "Space") {
        event.preventDefault();
        if (allClips.length === 0) { setMessage("Import media first."); return; }
        setIsPlaying((v) => !v);
      } else if (event.key === "Delete" || event.key === "Backspace") {
        if (selectedClipId) { event.preventDefault(); deleteSelectedClip(); }
      } else if (event.key.toLowerCase() === "s" && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        splitSelectedClip();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [allClips.length, selectedClipId]);

  /* ---- Document helpers ---- */
  function isTimelineDocument(value: unknown): value is TimelineDocument {
    if (!value || typeof value !== "object") return false;
    const c = value as Partial<TimelineDocument>;
    return c.schemaVersion === 1 && c.kind === "video" && Array.isArray(c.tracks);
  }

  function createEmptyDocument(): TimelineDocument {
    return {
      schemaVersion: 1,
      kind: "video",
      width: project.width,
      height: project.height,
      fps: project.frameRate || 30,
      aspectRatio: project.aspectRatio || "16:9",
      tracks: DEFAULT_TRACKS.map((t) => ({ ...t, clips: [] })),
    };
  }

  const commitDocument = useCallback((updater: (current: TimelineDocument) => TimelineDocument) => {
    setDocumentState((current) => updater(current));
    setRevision((current) => current + 1);
    setSaveStatus("unsaved");
  }, []);

  /* ---- Clip actions ---- */
  const importVideos = async (files: FileList | File[]) => {
    const selectedFiles = Array.from(files).filter((file) => file.type.startsWith("video/"));
    if (!selectedFiles.length) {
      setMessage("Select supported video files (MP4, WebM, MOV).");
      return;
    }
    setImporting(true);
    setMessage(`Importing ${selectedFiles.length} file(s)…`);
    const newClips: TimelineClip[] = [];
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
        const track = documentState.tracks.find((t) => t.kind === "video" && !t.locked)!;
        newClips.push({
          id: createId(),
          trackId: track.id,
          trackKind: "video",
          mediaId,
          name: file.name,
          sourceDuration: duration,
          trimStart: 0,
          trimEnd: duration,
          start: track.clips.length > 0 ? Math.max(...track.clips.map((c) => c.start + c.duration)) : 0,
          duration: Math.min(duration, 10),
          muted: false,
          volume: 100,
          opacity: 1,
          transitionIn: "none",
          transitionOut: "none",
          transitionDuration: 0.3,
          x: 50,
          y: 50,
          scale: 100,
          rotation: 0,
        });
      } catch (error) {
        failures.push(error instanceof Error ? error.message : `${file.name}: import failed.`);
      }
    }

    if (newClips.length) {
      setMediaUrls((current) => ({ ...current, ...newUrls }));
      commitDocument((current) => {
        const track = current.tracks.find((t) => t.id === newClips[0]!.trackId)!;
        return {
          ...current,
          tracks: current.tracks.map((t) =>
            t.id === track.id ? { ...t, clips: [...t.clips, ...newClips] } : t
          ),
        };
      });
      const firstNew = newClips[0];
      if (firstNew) {
        setSelectedClipId(firstNew.id);
        setPlayhead(firstNew.start);
        setActivePanel("inspector");
      }
    }

    if (failures.length) setMessage(`${newClips.length} imported, ${failures.length} failed.`);
    else setMessage(`${newClips.length} video file(s) added to timeline.`);
    setImporting(false);
    if (videoInputRef.current) videoInputRef.current.value = "";
  };

  const addTextClip = () => {
    if (!selectedTrack || selectedTrack.kind !== "text") {
      const textTrack = documentState.tracks.find((t) => t.kind === "text")!;
      commitDocument((current) => {
        return {
          ...current,
          tracks: current.tracks.map((t) =>
            t.id === textTrack.id
              ? {
                  ...t,
                  clips: [
                    ...t.clips,
                    {
                      id: createId(),
                      trackId: textTrack.id,
                      trackKind: "text",
                      mediaId: "text-placeholder",
                      name: "Text Clip",
                      sourceDuration: 5,
                      trimStart: 0,
                      trimEnd: 5,
                      start: playhead,
                      duration: 4,
                      muted: false,
                      volume: 100,
                      opacity: 1,
                      text: "Your title",
                      fontSize: 48,
                      fontFamily: "Inter",
                      color: "#ffffff",
                      x: 50,
                      y: 20,
                      scale: 100,
                      rotation: 0,
                    },
                  ],
                }
              : t
          ),
        };
      });
    } else {
      commitDocument((current) => {
        return {
          ...current,
          tracks: current.tracks.map((t) =>
            t.id === selectedTrack.id
              ? {
                  ...t,
                  clips: [
                    ...t.clips,
                    {
                      id: createId(),
                      trackId: t.id,
                      trackKind: "text",
                      mediaId: "text-placeholder",
                      name: "Text Clip",
                      sourceDuration: 5,
                      trimStart: 0,
                      trimEnd: 5,
                      start: playhead,
                      duration: 4,
                      muted: false,
                      volume: 100,
                      opacity: 1,
                      text: "Your title",
                      fontSize: 48,
                      fontFamily: "Inter",
                      color: "#ffffff",
                      x: 50,
                      y: 20,
                      scale: 100,
                      rotation: 0,
                    },
                  ],
                }
              : t
          ),
        };
      });
    }
    setMessage("Text clip added to timeline.");
  };

  const deleteSelectedClip = () => {
    if (!selectedClipId) return;
    commitDocument((current) => ({
      ...current,
      tracks: current.tracks.map((t) => ({
        ...t,
        clips: t.clips.filter((c) => c.id !== selectedClipId),
      })),
    }));
    setSelectedClipId(null);
    setIsPlaying(false);
    setMessage("Clip deleted.");
  };

  const splitSelectedClip = () => {
    if (!selectedClip) return;
    const localTime = selectedClip.trimStart + (playhead - selectedClip.start);
    if (localTime <= selectedClip.trimStart + 0.12 || localTime >= selectedClip.trimEnd - 0.12) {
      setMessage("Move playhead inside the clip before splitting.");
      return;
    }
    const first: TimelineClip = { ...selectedClip, id: createId(), trimEnd: localTime, duration: localTime - selectedClip.trimStart };
    const second: TimelineClip = { ...selectedClip, id: createId(), trimStart: localTime, start: selectedClip.start + (localTime - selectedClip.trimStart), duration: selectedClip.trimEnd - localTime };
    commitDocument((current) => ({
      ...current,
      tracks: current.tracks.map((t) =>
        t.id === selectedClip.trackId
          ? {
              ...t,
              clips: t.clips.flatMap((c) => (c.id === selectedClip.id ? [first, second] : [c])),
            }
          : t
      ),
    }));
    setSelectedClipId(second.id);
    setPlayhead(second.start);
    setMessage("Clip split at playhead.");
  };

  const updateSelectedClip = (patch: Partial<TimelineClip>) => {
    if (!selectedClip) return;
    commitDocument((current) => ({
      ...current,
      tracks: current.tracks.map((t) =>
        t.id === selectedClip.trackId
          ? {
              ...t,
              clips: t.clips.map((c) => (c.id === selectedClip.id ? { ...c, ...patch } : c)),
            }
          : t
      ),
    }));
  };

  const moveClipToTrack = (clipId: string, targetTrackId: string) => {
    const clip = allClips.find((c) => c.id === clipId);
    if (!clip) return;
    const targetTrack = tracks.find((t) => t.id === targetTrackId);
    if (!targetTrack) return;
    commitDocument((current) => ({
      ...current,
      tracks: current.tracks.map((t) => {
        if (t.id === clip.trackId) {
          return { ...t, clips: t.clips.filter((c) => c.id !== clipId) };
        }
        if (t.id === targetTrackId) {
          return {
            ...t,
            clips: [...t.clips, { ...clip, trackId: targetTrackId, trackKind: targetTrack.kind }],
          };
        }
        return t;
      }),
    }));
  };

  /* ---- Drag / Trim handlers ---- */
  const startClipDrag = (clipId: string, clientX: number) => {
    const clip = allClips.find((c) => c.id === clipId);
    if (!clip) return;
    setIsDraggingClip({ clipId, startX: clientX, startTime: clip.start });
    setSelectedClipId(clipId);
  };

  const startClipTrim = (clipId: string, side: "left" | "right", clientX: number) => {
    const clip = allClips.find((c) => c.id === clipId);
    if (!clip) return;
    setIsTrimming({ clipId, side, startX: clientX, startTrim: side === "left" ? clip.trimStart : clip.trimEnd });
    setSelectedClipId(clipId);
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (isDraggingClip) {
      const dx = (event.clientX - isDraggingClip.startX) / (TIMELINE_SCALE * timelineZoom);
      const nextStart = Math.max(0, isDraggingClip.startTime + dx);
      commitDocument((current) => ({
        ...current,
        tracks: current.tracks.map((t) =>
          t.id === isDraggingClip!.clipId && false ? t : t
        ).map((t) =>
          t.clips.some((c) => c.id === isDraggingClip!.clipId)
            ? {
                ...t,
                clips: t.clips.map((c) =>
                  c.id === isDraggingClip!.clipId ? { ...c, start: nextStart } : c
                ),
              }
            : t
        ),
      }));
    }
    if (isTrimming) {
      const dx = (event.clientX - isTrimming.startX) / (TIMELINE_SCALE * timelineZoom);
      const clip = allClips.find((c) => c.id === isTrimming!.clipId);
      if (!clip) return;
      if (isTrimming.side === "left") {
        const nextTrimStart = Math.max(0, Math.min(clip.trimEnd - 0.12, isTrimming.startTrim + dx));
        const durationChange = clip.trimStart - nextTrimStart;
        const nextStart = Math.max(0, clip.start - durationChange);
        commitDocument((current) => ({
          ...current,
          tracks: current.tracks.map((t) =>
            t.clips.some((c) => c.id === clip.id)
              ? {
                  ...t,
                  clips: t.clips.map((c) =>
                    c.id === clip.id ? { ...c, trimStart: nextTrimStart, start: nextStart } : c
                  ),
                }
              : t
          ),
        }));
      } else {
        const nextTrimEnd = Math.max(clip.trimStart + 0.12, Math.min(clip.sourceDuration, isTrimming.startTrim + dx));
        commitDocument((current) => ({
          ...current,
          tracks: current.tracks.map((t) =>
            t.clips.some((c) => c.id === clip.id)
              ? {
                  ...t,
                  clips: t.clips.map((c) =>
                    c.id === clip.id ? { ...c, trimEnd: nextTrimEnd, duration: nextTrimEnd - c.trimStart } : c
                  ),
                }
              : t
          ),
        }));
      }
    }
  };

  const handlePointerUp = () => {
    setIsDraggingClip(null);
    setIsTrimming(null);
  };

  useEffect(() => {
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [isDraggingClip, isTrimming]);

  const changePlayhead = (value: number) => {
    const next = Math.max(0, Math.min(timelineDuration, value));
    setPlayhead(next);
    const clip = allClips.find((item) => next >= item.start && next < item.start + item.duration);
    if (clip) setSelectedClipId(clip.id);
  };

  const seekToStart = () => changePlayhead(0);
  const seekToEnd = () => changePlayhead(timelineDuration);

  /* ---- Timeline rendering ---- */
  const renderTrack = (track: TimelineTrack) => {
    const clips = track.clips;
    return (
      <div key={track.id} className="ve-track-row">
        <div className="ve-track-label">
          {track.kind === "video" && <FilmIcon size={13} />}
          {track.kind === "audio" && <Headphones size={13} />}
          {track.kind === "text" && <TextIcon size={13} />}
          {track.kind === "effect" && <Wand2 size={13} />}
          <span>{track.name}</span>
          {track.locked && <LockIcon size={11} className="ve-lock-badge" />}
        </div>
        <div className="ve-track-lane" style={{ height: TRACK_HEIGHT }}>
          <div className="ve-track-grid" />
          {clips.map((clip) => {
            const isSelected = clip.id === selectedClipId;
            const left = 82 + clip.start * TIMELINE_SCALE * timelineZoom;
            const width = Math.max(MIN_CLIP_WIDTH, clip.duration * TIMELINE_SCALE * timelineZoom);
            const url = mediaUrls[clip.mediaId];
            const isVideo = clip.trackKind === "video" && url;
            return (
              <div
                key={clip.id}
                className={`ve-clip ${isSelected ? "ve-clip-selected" : ""} ve-clip-${clip.trackKind}`}
                style={{
                  left,
                  width,
                  height: TRACK_HEIGHT - 8,
                  top: 4,
                  backgroundImage: url ? `url(${url})` : undefined,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (e.button !== 0) return;
                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  const offset = e.clientX - rect.left;
                  if (offset < 12) startClipTrim(clip.id, "left", e.clientX);
                  else if (offset > width - 12) startClipTrim(clip.id, "right", e.clientX);
                  else startClipDrag(clip.id, e.clientX);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({ x: e.clientX, y: e.clientY, clipId: clip.id });
                  setSelectedClipId(clip.id);
                }}
                title={`${clip.name} · ${formatTime(clip.duration)}`}
              >
                <div className="ve-clip-bar" />
                {clip.trackKind === "video" && url ? (
                  <img className="ve-clip-thumb" src={url} alt="" />
                ) : null}
                <div className="ve-clip-label">
                  <span className="ve-clip-name">{clip.name}</span>
                  <span className="ve-clip-dur">{formatTime(clip.duration)}</span>
                </div>
                {clip.transitionIn !== "none" && <div className="ve-transition-badge ve-transition-in">{clip.transitionIn}</div>}
                {clip.transitionOut !== "none" && <div className="ve-transition-badge ve-transition-out">{clip.transitionOut}</div>}
                {isSelected && (
                  <div className="ve-clip-handler ve-clip-handler-left" onPointerDown={(e) => { e.stopPropagation(); startClipTrim(clip.id, "left", e.clientX); }} />
                )}
                {isSelected && (
                  <div className="ve-clip-handler ve-clip-handler-right" onPointerDown={(e) => { e.stopPropagation(); startClipTrim(clip.id, "right", e.clientX); }} />
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  /* ---- Context Menu ---- */
  const showContextMenu = contextMenu ? (
    <div
      className="ve-context-menu"
      style={{ left: contextMenu.x, top: contextMenu.y }}
      onPointerLeave={() => setContextMenu(null)}
    >
      <div className="ve-context-item" onClick={() => { splitSelectedClip(); setContextMenu(null); }}>
        <Scissors size={13} /> Split at playhead
      </div>
      <div className="ve-context-item" onClick={() => { deleteSelectedClip(); setContextMenu(null); }}>
        <Trash2 size={13} /> Delete
      </div>
      <div className="ve-context-divider" />
      <div className="ve-context-item" onClick={() => { setContextMenu(null); setActivePanel("inspector"); }}>
        <Edit3 size={13} /> Properties
      </div>
    </div>
  ) : null;

  /* ---- Export ---- */
  const triggerExport = () => {
    setMessage("Export engine will render MP4 from timeline (FFmpeg/WASM phase).");
    setShowExportDialog(false);
  };

  /* ---- Render ---- */
  if (loading) {
    return (
      <div className="ve-loading">
        <div className="ve-spinner" />
        <strong>Loading Video Studio</strong>
        <span>Preparing timeline and local media…</span>
      </div>
    );
  }

  return (
    <div className="ve-app">
      {showContextMenu && showContextMenu}

      {/* Top Bar */}
      <header className="ve-topbar">
        <div className="ve-topbar-left">
          <button className="ve-icon-btn" type="button" onClick={onBack} title="Back to workspace">
            <ArrowLeft size={18} />
          </button>
          <div className="ve-brand-mark">
            <Clapperboard size={20} />
          </div>
          <div className="ve-brand-copy">
            <strong>APNI MOTION</strong>
            <small>VIDEO STUDIO</small>
          </div>
          <span className="ve-top-divider" />
          <div className="ve-project-name">
            <strong>{project.name}</strong>
            <span>{project.width} × {project.height} · {project.frameRate} FPS</span>
          </div>
        </div>
        <div className="ve-topbar-right">
          <span className={`ve-save-state ve-save-${saveStatus}`}>
            <i />
            {saveStatus === "saving" ? "Saving to workspace" : saveStatus === "error" ? "Save needs attention" : saveStatus === "unsaved" ? "Unsaved changes" : "Saved"}
          </span>
          <button
            type="button"
            className="ve-export-button"
            onClick={() => setShowExportDialog(true)}
            title="Export video"
          >
            <Download size={15} /> Export <ChevronDown size={14} />
          </button>
        </div>
      </header>

      <div className="ve-workspace">
        {/* Left Tool Rail */}
        <aside className="ve-tool-rail">
          <button
            type="button"
            className={`ve-rail-btn ${activePanel === null ? "active" : ""}`}
            onClick={() => setActivePanel(null)}
            title="Media"
          >
            <FilmIcon size={18} />
            <span>Media</span>
          </button>
          <button
            type="button"
            className={`ve-rail-btn ${activePanel === "text" ? "active" : ""}`}
            onClick={() => setActivePanel("text")}
            title="Text"
          >
            <TextIcon size={18} />
            <span>Text</span>
          </button>
          <button
            type="button"
            className={`ve-rail-btn ${activePanel === "captions" ? "active" : ""}`}
            onClick={() => setActivePanel("captions")}
            title="Captions"
          >
            <Mic size={18} />
            <span>Captions</span>
          </button>
          <button
            type="button"
            className={`ve-rail-btn ${activePanel === "tts" ? "active" : ""}`}
            onClick={() => setActivePanel("tts")}
            title="Voiceover"
          >
            <Headphones size={18} />
            <span>TTS</span>
          </button>
          <button
            type="button"
            className={`ve-rail-btn ${activePanel === "export" ? "active" : ""}`}
            onClick={() => setShowExportDialog(true)}
            title="Export"
          >
            <Download size={18} />
            <span>Export</span>
          </button>
        </aside>

        {/* Media Panel */}
        <aside className="ve-media-panel">
          <div className="ve-panel-head">
            <div>
              <span className="ve-panel-label">PROJECT ASSETS</span>
              <strong>Media Library</strong>
            </div>
            <span className="ve-count">{mediaList.length}</span>
          </div>
          <button
            type="button"
            className="ve-import-btn"
            onClick={() => videoInputRef.current?.click()}
            disabled={importing}
          >
            <Upload size={16} /> {importing ? "Importing…" : "Import video"}
          </button>
          <input
            ref={videoInputRef}
            className="ve-hidden"
            type="file"
            accept="video/*,audio/*,image/*"
            multiple
            onChange={(e) => { if (e.currentTarget.files) void importVideos(e.currentTarget.files); }}
          />
          <div className="ve-media-list">
            {mediaList.length ? (
              mediaList.map((asset) => (
                <button
                  type="button"
                  key={asset.id}
                  className="ve-media-item"
                  onClick={() => {
                    const track = documentState.tracks.find((t) => t.kind === "video" && !t.locked)!;
                    const objectUrl = URL.createObjectURL(asset.blob);
                    objectUrlsRef.current.add(objectUrl);
                    const newUrls = { ...mediaUrls, [asset.id]: objectUrl };
                    setMediaUrls(newUrls);
                    commitDocument((current) => ({
                      ...current,
                      tracks: current.tracks.map((t) =>
                        t.id === track.id
                          ? {
                              ...t,
                              clips: [
                                ...t.clips,
                                {
                                  id: createId(),
                                  trackId: track.id,
                                  trackKind: "video",
                                  mediaId: asset.id,
                                  name: asset.name,
                                  sourceDuration: asset.size > 0 ? 10 : 10,
                                  trimStart: 0,
                                  trimEnd: 10,
                                  start: track.clips.length > 0 ? Math.max(...track.clips.map((c) => c.start + c.duration)) : 0,
                                  duration: 10,
                                  muted: false,
                                  volume: 100,
                                  opacity: 1,
                                  x: 50,
                                  y: 50,
                                  scale: 100,
                                  rotation: 0,
                                },
                              ],
                          }
                          : t
                      ),
                    }));
                    setMessage(`${asset.name} added to timeline.`);
                  }}
                >
                  <span className="ve-media-thumb"><FilmIcon size={17} /></span>
                  <span className="ve-media-meta">
                    <strong>{asset.name}</strong>
                    <small>{asset.mimeType}</small>
                  </span>
                </button>
              ))
            ) : (
              <div className="ve-empty-media">
                <span><Upload size={22} /></span>
                <strong>No media yet</strong>
                <small>Import MP4, WebM, MOV videos to begin editing.</small>
              </div>
            )}
          </div>
          <div className="ve-local-note">
            <strong>Local media storage</strong>
            <span>Video files stay in this browser. Timeline auto-saves to your project.</span>
          </div>
        </aside>

        {/* Center Workspace */}
        <section className="ve-center">
          <div className="ve-preview-wrap">
            <div className="ve-preview-toolbar">
              <span className="ve-preview-label">PREVIEW</span>
              <span>{project.aspectRatio} <ChevronDown size={12} /></span>
            </div>
            <div className="ve-preview-stage">
              <div className="ve-preview-frame">
                {activeClip && activeUrl ? (
                  <div className="ve-video-container">
                    <video
                      key={activeClip.id}
                      ref={videoRef}
                      src={activeUrl}
                      className="ve-preview-video"
                      playsInline
                      preload="metadata"
                      muted={activeClip.muted}
                      onLoadedMetadata={() => {
                        const video = videoRef.current;
                        if (!video || !activeClip) return;
                        const localTime = activeClip.trimStart + Math.max(0, playhead - activeClip.start);
                        video.currentTime = Math.min(activeClip.trimEnd, localTime);
                        video.volume = Math.max(0, Math.min(1, activeClip.volume / 100));
                        video.muted = activeClip.muted;
                        if (isPlaying) void video.play().catch(() => setIsPlaying(false));
                      }}
                      onTimeUpdate={() => {
                        if (!activeClip || !videoRef.current) return;
                        const currentTime = videoRef.current.currentTime;
                        if (currentTime >= activeClip.trimEnd - 0.04) {
                          const nextClip = allClips.find(
                            (c) => c.trackId === activeClip!.trackId && c.start >= activeClip.start + activeClip.duration - 0.02 && c.id !== activeClip.id
                          );
                          if (nextClip) {
                            setSelectedClipId(nextClip.id);
                            setPlayhead(nextClip.start);
                          } else {
                            setPlayhead(activeClip.start + activeClip.duration);
                            setIsPlaying(false);
                          }
                          return;
                        }
                        setPlayhead(activeClip.start + Math.max(0, currentTime - activeClip.trimStart));
                      }}
                      onEnded={() => setIsPlaying(false)}
                    />
                    <div className="ve-playhead-overlay" style={{ left: `${((playhead - activeClip.start) / activeClip.duration) * 100}%` }} />
                  </div>
                ) : (
                  <div className="ve-preview-empty">
                    <span><Clapperboard size={34} /></span>
                    <strong>{mediaList.length ? "Preview your video" : "Your video preview"}</strong>
                    <small>{mediaList.length ? "Select a clip on the timeline to preview." : "Import media to get started."}</small>
                    <button type="button" onClick={() => videoInputRef.current?.click()}>
                      <Plus size={15} /> Add media
                    </button>
                  </div>
                )}
                {activeClip && activeClip.trackKind === "text" && (
                  <div className="ve-title-preview">
                    {activeClip.text || "Text"}
                  </div>
                )}
              </div>
            </div>

            <div className="ve-transport">
              <div className="ve-transport-left">
                <button type="button" onClick={seekToStart} title="Go to start">
                  <SkipBack size={17} />
                </button>
                <button
                  type="button"
                  className="ve-play-btn"
                  onClick={() => {
                    if (allClips.length === 0) { setMessage("Import media first."); return; }
                    if (playhead >= timelineDuration - 0.05) setPlayhead(0);
                    setIsPlaying((v) => !v);
                  }}
                  title={isPlaying ? "Pause (Space)" : "Play (Space)"}
                >
                  {isPlaying ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
                </button>
                <button type="button" onClick={seekToEnd} title="Go to end">
                  <SkipForward size={17} />
                </button>
              </div>
              <div className="ve-time-display">
                <strong>{formatTime(playhead)}</strong>
                <span>/ {formatTime(timelineDuration)}</span>
              </div>
              <div className="ve-transport-right">
                {selectedClip && (
                  <button
                    type="button"
                    onClick={() => updateSelectedClip({ muted: !selectedClip.muted })}
                    title={selectedClip.muted ? "Unmute" : "Mute clip"}
                  >
                    {selectedClip.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
                  </button>
                )}
                <button type="button" title="Fit preview">
                  <Maximize2 size={16} />
                </button>
              </div>
            </div>

            {/* Timeline */}
            <section className="ve-timeline-panel">
              <div className="ve-timeline-head">
                <div>
                  <strong>Timeline</strong>
                  <span>{allClips.length} clips · {tracks.length} tracks</span>
                </div>
                <div className="ve-timeline-tools">
                  <button type="button" onClick={addTextClip} title="Add text layer">
                    <TextIcon size={14} /> Add text
                  </button>
                  <button type="button" title="Zoom out" onClick={() => setTimelineZoom((v) => Math.max(0.5, Number((v - 0.1).toFixed(2))))}>
                    −
                  </button>
                  <span>{Math.round(timelineZoom * 100)}%</span>
                  <button type="button" title="Zoom in" onClick={() => setTimelineZoom((v) => Math.min(2.5, Number((v + 0.1).toFixed(2))))}>
                    +
                  </button>
                </div>
              </div>
              <div className="ve-timeline-scroll" ref={timelineContainerRef} onPointerDown={(e) => {
                if (e.target === e.currentTarget) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const clickTime = (e.clientX - rect.left - 82) / (TIMELINE_SCALE * timelineZoom);
                  changePlayhead(Math.max(0, clickTime));
                }
              }}>
                <div className="ve-timeline-content" style={{ width: timelineWidth }}>
                  {/* Ruler */}
                  <div className="ve-ruler-row">
                    <span className="ve-track-label-spacer">TIME</span>
                    <div className="ve-ruler" style={{ backgroundSize: `${TIMELINE_SCALE * timelineZoom}px 100%` }}>
                      {Array.from({ length: Math.ceil(timelineDuration) + 1 }, (_, i) => (
                        <span key={i} style={{ left: i * TIMELINE_SCALE * timelineZoom }}>{formatTime(i)}</span>
                      ))}
                    </div>
                  </div>
                  {/* Tracks */}
                  {tracks.map((track) => (
                    <div key={track.id} className="ve-track-group">
                      {renderTrack(track)}
                    </div>
                  ))}
                  {/* Playhead */}
                  <div
                    className="ve-playhead-line"
                    style={{ left: playheadLeft }}
                    ref={playheadLineRef}
                  >
                    <span className="ve-playhead-time">{formatTime(playhead)}</span>
                    <div className="ve-playhead-tri" />
                  </div>
                  <div className="ve-scrub">
                    <label className="ve-scrub-label">Playhead</label>
                    <input
                      type="range"
                      min={0}
                      max={timelineDuration}
                      step={0.01}
                      value={Math.min(playhead, timelineDuration)}
                      onChange={(e) => changePlayhead(Number(e.target.value))}
                    />
                    <strong>{formatTime(playhead)}</strong>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Right Inspector */}
          <aside className="ve-inspector">
            <div className="ve-panel-head">
              <div>
                <span className="ve-panel-label">PROPERTIES</span>
                <strong>{selectedClip ? "Clip properties" : "Project"}</strong>
              </div>
              <button type="button" className="ve-panel-more" title="More options">
                <ChevronDown size={16} />
              </button>
            </div>

            {activePanel === "captions" && <CaptionsPanel />}
            {activePanel === "tts" && <TTSPanel />}
            {activePanel === "export" && <ExportDialog onClose={() => setShowExportDialog(false)} onExport={triggerExport} />}
            {activePanel === null && selectedClip ? (
              <ClipInspector
                clip={selectedClip}
                onUpdate={updateSelectedClip}
                onDelete={deleteSelectedClip}
                onSplit={splitSelectedClip}
                mediaUrls={mediaUrls}
              />
            ) : activePanel === null && !selectedClip ? (
              <ProjectInspector project={project} timelineDuration={timelineDuration} />
            ) : activePanel === "text" && selectedClip ? (
              <TextInspector clip={selectedClip} onUpdate={updateSelectedClip} />
            ) : null}
          </aside>
        </section>
      </div>

      {message && (
        <div className={`ve-message ${saveStatus === "error" ? "ve-message-error" : ""}`} role="status">
          <span>{message}</span>
          <button type="button" onClick={() => setMessage("")} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      <footer className="ve-footer">
        <span><i /> Local preview active</span>
        <span><CheckIcon size={13} /> Timeline auto-saves to project</span>
        <span>Space = play/pause · S = split · Delete = remove</span>
      </footer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sub-components                                                     */
/* ------------------------------------------------------------------ */

function LockIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="ve-lock-icon">
      <rect width="11" height="11" x="7" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function CheckIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function ClipInspector({
  clip,
  onUpdate,
  onDelete,
  onSplit,
  mediaUrls,
}: {
  clip: TimelineClip;
  onUpdate: (patch: Partial<TimelineClip>) => void;
  onDelete: () => void;
  onSplit: () => void;
  mediaUrls: Record<string, string>;
}) {
  const url = mediaUrls[clip.mediaId];
  return (
    <div className="ve-inspector-content">
      <div className="ve-inspector-file">
        <span>{clip.trackKind === "video" ? <FilmIcon size={18} /> : clip.trackKind === "audio" ? <Headphones size={18} /> : <TextIcon size={18} />}</span>
        <div>
          <strong>{clip.name}</strong>
          <small>{clip.trackKind} · {formatTime(clip.duration)}</small>
        </div>
      </div>

      {clip.trackKind === "video" && url && (
        <>
          <div className="ve-inspector-group">
            <label>Trim start <strong>{formatTime(clip.trimStart)}</strong></label>
            <input
              type="number"
              min={0}
              max={clip.sourceDuration}
              step={0.1}
              value={Number(clip.trimStart.toFixed(2))}
              onChange={(e) => onUpdate({ trimStart: Number(e.target.value) })}
            />
          </div>
          <div className="ve-inspector-group">
            <label>Trim end <strong>{formatTime(clip.trimEnd)}</strong></label>
            <input
              type="number"
              min={0.1}
              max={clip.sourceDuration}
              step={0.1}
              value={Number(clip.trimEnd.toFixed(2))}
              onChange={(e) => onUpdate({ trimEnd: Number(e.target.value) })}
            />
          </div>
          <div className="ve-inspector-group">
            <label>Volume <strong>{clip.muted ? "Muted" : `${clip.volume}%`}</strong></label>
            <input
              type="range"
              min={0}
              max={100}
              value={clip.muted ? 0 : clip.volume}
              onChange={(e) => onUpdate({ volume: Number(e.target.value), muted: false })}
            />
          </div>
          <div className="ve-inspector-group">
            <label>Opacity <strong>{Math.round(clip.opacity * 100)}%</strong></label>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(clip.opacity * 100)}
              onChange={(e) => onUpdate({ opacity: Number(e.target.value) / 100 })}
            />
          </div>
          <div className="ve-inspector-group">
            <label>Scale <strong>{Math.round(clip.scale ?? 100)}%</strong></label>
            <input
              type="number"
              min={10}
              max={300}
              step={10}
              value={clip.scale ?? 100}
              onChange={(e) => onUpdate({ scale: Number(e.target.value) })}
            />
          </div>
        </>
      )}

      {clip.trackKind === "text" && (
        <>
          <div className="ve-inspector-group">
            <label>Text content</label>
            <textarea
              value={clip.text ?? ""}
              maxLength={200}
              onChange={(e) => onUpdate({ text: e.target.value })}
              rows={3}
            />
          </div>
          <div className="ve-inspector-group">
            <label>Font size <strong>{clip.fontSize ?? 48}px</strong></label>
            <input
              type="number"
              min={12}
              max={200}
              step={2}
              value={clip.fontSize ?? 48}
              onChange={(e) => onUpdate({ fontSize: Number(e.target.value) })}
            />
          </div>
          <div className="ve-inspector-group">
            <label>Color</label>
            <input
              type="color"
              value={clip.color ?? "#ffffff"}
              onChange={(e) => onUpdate({ color: e.target.value })}
            />
          </div>
        </>
      )}

      <div className="ve-inspector-actions">
        <button type="button" onClick={onSplit}><Scissors size={14} /> Split at playhead</button>
        <button type="button" className="ve-btn-danger" onClick={onDelete}><Trash2 size={14} /> Delete</button>
      </div>
      <div className="ve-shortcut-note">Shortcuts: Space = play/pause · S = split · Delete = remove</div>
    </div>
  );
}

function TextInspector({
  clip,
  onUpdate,
}: {
  clip: TimelineClip;
  onUpdate: (patch: Partial<TimelineClip>) => void;
}) {
  return (
    <div className="ve-inspector-content">
      <div className="ve-inspector-file">
        <span><TextIcon size={18} /></span>
        <div>
          <strong>{clip.name}</strong>
          <small>Text layer · {formatTime(clip.duration)}</small>
        </div>
      </div>
      <div className="ve-inspector-group">
        <label>Text content</label>
        <textarea value={clip.text ?? ""} maxLength={200} onChange={(e) => onUpdate({ text: e.target.value })} rows={3} />
      </div>
      <div className="ve-inspector-group">
        <label>Font size <strong>{clip.fontSize ?? 48}px</strong></label>
        <input type="number" min={12} max={200} step={2} value={clip.fontSize ?? 48} onChange={(e) => onUpdate({ fontSize: Number(e.target.value) })} />
      </div>
      <div className="ve-inspector-group">
        <label>Color</label>
        <input type="color" value={clip.color ?? "#ffffff"} onChange={(e) => onUpdate({ color: e.target.value })} />
      </div>
      <div className="ve-inspector-group">
        <label>Position X <strong>{Math.round(clip.x ?? 50)}%</strong></label>
        <input type="range" min={0} max={100} value={clip.x ?? 50} onChange={(e) => onUpdate({ x: Number(e.target.value) })} />
      </div>
      <div className="ve-inspector-group">
        <label>Position Y <strong>{Math.round(clip.y ?? 20)}%</strong></label>
        <input type="range" min={0} max={100} value={clip.y ?? 20} onChange={(e) => onUpdate({ y: Number(e.target.value) })} />
      </div>
    </div>
  );
}

function ProjectInspector({
  project,
  timelineDuration,
}: {
  project: StudioProject;
  timelineDuration: number;
}) {
  return (
    <div className="ve-project-inspector">
      <span><Clapperboard size={24} /></span>
      <strong>{project.name}</strong>
      <small>{project.width} × {project.height} px</small>
      <small>{project.frameRate} fps</small>
      <div><Clock size={14} /> {formatTime(timelineDuration)} timeline</div>
      <p>Select a clip on the timeline to edit its properties.</p>
    </div>
  );
}

function CaptionsPanel() {
  return (
    <div className="ve-inspector-content">
      <div className="ve-inspector-file">
        <span><Mic size={18} /></span>
        <div>
          <strong>Auto Captions</strong>
          <small>Whisper speech-to-text</small>
        </div>
      </div>
      <div className="ve-inspector-group">
        <label>Language</label>
        <select className="ve-select" defaultValue="hi">
          <option value="hi">Hindi (हिन्दी)</option>
          <option value="en">English</option>
          <option value="auto">Auto-detect</option>
        </select>
      </div>
      <div className="ve-inspector-group">
        <label>Export format</label>
        <select className="ve-select" defaultValue="srt">
          <option value="srt">SRT</option>
          <option value="vtt">VTT</option>
          <option value="txt">TXT</option>
        </select>
      </div>
      <button type="button" className="ve-btn-primary" onClick={() => {
        // Placeholder: connect to Whisper backend
      }}>
        Generate captions from audio
      </button>
      <p className="ve-hint">Word-level timestamps will appear on the text track.</p>
    </div>
  );
}

function TTSPanel() {
  return (
    <div className="ve-inspector-content">
      <div className="ve-inspector-file">
        <span><Headphones size={18} /></span>
        <div>
          <strong>Voiceover (TTS)</strong>
          <small>Piper text-to-speech</small>
        </div>
      </div>
      <div className="ve-inspector-group">
        <label>Voice</label>
        <select className="ve-select" defaultValue="en-US-lessac">
          <option value="en-US-lessac">English - Lessac</option>
          <option value="hi-IN">Hindi - IN</option>
        </select>
      </div>
      <div className="ve-inspector-group">
        <label>Speed</label>
        <input type="range" min="0.5" max="2" step="0.1" defaultValue="1" />
      </div>
      <textarea className="ve-tts-text" placeholder="Type voiceover text here…" rows={4} />
      <button type="button" className="ve-btn-primary" style={{ marginTop: 10 }} onClick={() => {
        // Placeholder: connect to Piper TTS backend
      }}>
        Generate audio
      </button>
      <p className="ve-hint">Audio will be added to Audio 1 track.</p>
    </div>
  );
}

function ExportDialog({
  onClose,
  onExport,
}: {
  onClose: () => void;
  onExport: () => void;
}) {
  return (
    <div className="ve-modal-overlay" onClick={onClose}>
      <div className="ve-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ve-modal-head">
          <strong>Export video</strong>
          <button type="button" className="ve-modal-close" onClick={onClose}><X size={20} /></button>
        </div>
        <div className="ve-modal-body">
          <div className="ve-inspector-group">
            <label>Format</label>
            <select className="ve-select" defaultValue="mp4">
              <option value="mp4">MP4 (H.264)</option>
              <option value="mov">MOV (QuickTime)</option>
              <option value="webm">WebM (VP9)</option>
            </select>
          </div>
          <div className="ve-inspector-group">
            <label>Resolution</label>
            <select className="ve-select" defaultValue="1080p">
              <option value="1080p">1920 × 1080 (1080p)</option>
              <option value="720p">1280 × 720 (720p)</option>
              <option value="480p">854 × 480 (480p)</option>
            </select>
          </div>
          <div className="ve-inspector-group">
            <label>Frame rate</label>
            <select className="ve-select" defaultValue="30">
              <option value="24">24 fps</option>
              <option value="30">30 fps</option>
              <option value="60">60 fps</option>
            </select>
          </div>
          <div className="ve-inspector-group">
            <label>Include captions</label>
            <select className="ve-select" defaultValue="true">
              <option value="true">Yes (burn-in subtitles)</option>
              <option value="false">No</option>
            </select>
          </div>
          <p className="ve-hint">Export will use FFmpeg (server or WASM) to render the timeline.</p>
        </div>
        <div className="ve-modal-footer">
          <button type="button" className="ve-btn-outline" onClick={onClose}>Cancel</button>
          <button type="button" className="ve-btn-primary" onClick={onExport}>Export video</button>
        </div>
      </div>
    </div>
  );
}
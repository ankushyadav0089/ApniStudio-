import { useEffect, useMemo, useRef, useState } from "react";
import type { DesignElementLayer } from "../../types/design.types";
import type * as ThreeTypes from "three";
import type { AnimationConfigWithData, AnimationItem } from "lottie-web";
import "./PlatformElementVisual.css";

type PlatformElementVisualProps = { layer: DesignElementLayer };
type RowValue = string | number | boolean | null;
type DataRow = RowValue[];

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function parseJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value) as unknown; } catch { return null; }
}

function asText(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function safeExternalUrl(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" ? parsed.toString() : "";
  } catch { return ""; }
}

function sanitizeMarkup(markup: string): string {
  return markup
    .replace(/<\s*(script|foreignObject|iframe|object|embed|base|form)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|foreignObject|iframe|object|embed|base|form)\b[^>]*\/?\s*>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:href|src)\s*=\s*(["'])\s*(?:javascript:|https?:\/\/|\/\/)[\s\S]*?\1/gi, "")
    .replace(/url\(\s*(["']?)\s*(?:https?:|\/\/|javascript:)[^)]+\)/gi, "none");
}


function sanitizeLottieData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeLottieData);
  if (!value || typeof value !== "object") return value;
  const input = value as Record<string, unknown>;
  const output: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(input)) {
    // Lottie expression strings are executable code. They are deliberately excluded from user/admin assets.
    if ((key === "x" || key.toLowerCase().includes("expression")) && typeof child === "string") continue;
    if ((key === "p" || key === "u") && typeof child === "string" && /^(?:https?:|\/\/|\/)/i.test(child)) continue;
    output[key] = sanitizeLottieData(child);
  }
  return output;
}

function makeSandboxDocument(html: string, css: string): string {
  const safeHtml = sanitizeMarkup(html);
  const safeCss = css.replace(/@import[^;]+;?/gi, "").replace(/url\(\s*(["']?)\s*(?:https?:|\/\/|javascript:)[^)]+\)/gi, "none");
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; media-src data: blob:;"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden}body{display:grid;place-items:center;padding:4px}${safeCss}</style></head><body>${safeHtml}</body></html>`;
}

function parseRows(value: unknown): { headers: string[]; rows: DataRow[] } {
  const parsed = parseJson(value);
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) return { headers: ["Column 1", "Column 2"], rows: [] };
    if (Array.isArray(parsed[0])) {
      const matrix = parsed as unknown[][];
      return {
        headers: matrix[0].map((cell, index) => String(cell ?? `Column ${index + 1}`)),
        rows: matrix.slice(1).map((row) => row.map((cell) => cell == null || ["string", "number", "boolean"].includes(typeof cell) ? cell as RowValue : JSON.stringify(cell))),
      };
    }
    const records = parsed.map(asRecord);
    const headers = [...new Set(records.flatMap((record) => Object.keys(record)))];
    return { headers: headers.length ? headers : ["Name", "Value"], rows: records.map((record) => headers.map((header) => {
      const value = record[header];
      return value == null || ["string", "number", "boolean"].includes(typeof value) ? value as RowValue : JSON.stringify(value);
    })) };
  }
  const record = asRecord(parsed);
  const headersValue = Array.isArray(record.headers) ? record.headers : Array.isArray(record.columns) ? record.columns : [];
  const rowsValue = Array.isArray(record.rows) ? record.rows : Array.isArray(record.data) ? record.data : [];
  return {
    headers: headersValue.map((item) => typeof item === "string" ? item : asText(asRecord(item).label, "Column")),
    rows: rowsValue.map((row) => Array.isArray(row) ? row.map((cell) => cell == null || ["string", "number", "boolean"].includes(typeof cell) ? cell as RowValue : JSON.stringify(cell)) : Object.values(asRecord(row)).map((cell) => cell == null || ["string", "number", "boolean"].includes(typeof cell) ? cell as RowValue : JSON.stringify(cell))),
  };
}

function parseChartData(value: unknown) {
  const parsed = asRecord(parseJson(value));
  const rawData = Array.isArray(parsed.data) ? parsed.data : [];
  const points = rawData.map((item, index) => {
    if (Array.isArray(item)) return { label: String(item[0] ?? `Item ${index + 1}`), value: Number(item[1] ?? 0) };
    const row = asRecord(item);
    const valueCandidate = row.value ?? row.y ?? row.count ?? Object.values(row).find((v) => typeof v === "number");
    return { label: String(row.label ?? row.name ?? row.x ?? `Item ${index + 1}`), value: Number(valueCandidate ?? 0) };
  }).filter((item) => Number.isFinite(item.value));
  return points.length ? points : [
    { label: "Jan", value: 32 }, { label: "Feb", value: 58 }, { label: "Mar", value: 42 }, { label: "Apr", value: 76 },
  ];
}

function ChartVisual({ data, props }: { data: unknown; props: Record<string, unknown> }) {
  const points = useMemo(() => parseChartData(data), [data]);
  const max = Math.max(1, ...points.map((point) => point.value));
  const type = asText(props.chartType, "bar").toLowerCase();
  const color = asText(props.color ?? props.fill, "#2874F0");
  const width = 640;
  const height = 360;
  if (type === "pie" || type === "donut") {
    const total = points.reduce((sum, point) => sum + Math.max(0, point.value), 0) || 1;
    let offset = 0;
    const palette = [color, "#25B7A7", "#F59E0B", "#EC6688", "#8B6CE3", "#4E9FE8"];
    const segments = points.map((point, index) => {
      const share = Math.max(0, point.value) / total;
      const segment = { offset, share, color: palette[index % palette.length] };
      offset += share * 100;
      return segment;
    });
    return <div className="ams-platform-chart-wrap"><svg viewBox="0 0 360 300" role="img" aria-label={`${type} chart`}><circle cx="180" cy="145" r="96" fill="none" stroke="rgba(128,140,160,.16)" strokeWidth={type === "donut" ? 42 : 0} />{segments.map((segment, index) => <circle key={index} cx="180" cy="145" r="86" fill="none" stroke={segment.color} strokeWidth={type === "donut" ? 42 : 172} strokeDasharray={`${segment.share * 540.35} ${540.35}`} strokeDashoffset={-segment.offset * 5.4035} transform="rotate(-90 180 145)" />)}</svg><div className="ams-platform-chart-legend">{points.map((point, index) => <span key={`${point.label}-${index}`}><i style={{ background: [color,"#25B7A7","#F59E0B","#EC6688","#8B6CE3","#4E9FE8"][index % 6] }} />{point.label}</span>)}</div></div>;
  }
  const slot = width / Math.max(1, points.length);
  if (type === "line" || type === "area") {
    const coordinates = points.map((point, index) => `${(index + 0.5) * slot},${height - 36 - (Math.max(0, point.value) / max) * (height - 72)}`);
    const path = coordinates.map((point, index) => `${index === 0 ? "M" : "L"} ${point}`).join(" ");
    return <svg className="ams-platform-chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${type} chart`}><path d="M 0 324 H 640 M 0 220 H 640 M 0 116 H 640" stroke="rgba(120,130,150,.2)" strokeDasharray="5 7" fill="none" />{type === "area" && <path d={`${path} L ${width - slot / 2} ${height - 36} L ${slot / 2} ${height - 36} Z`} fill={color} opacity=".14" />}<path d={path} stroke={color} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none" />{points.map((point, index) => <circle key={point.label + index} cx={(index + 0.5) * slot} cy={height - 36 - (Math.max(0, point.value) / max) * (height - 72)} r="8" fill={color} />)}</svg>;
  }
  return <svg className="ams-platform-chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Bar chart"><path d="M 0 324 H 640 M 0 220 H 640 M 0 116 H 640" stroke="rgba(120,130,150,.2)" strokeDasharray="5 7" fill="none" />{points.map((point, index) => { const barWidth = Math.min(64, slot * 0.58); const barHeight = (Math.max(0, point.value) / max) * 260; return <g key={point.label + index}><rect x={index * slot + (slot - barWidth) / 2} y={height - 36 - barHeight} width={barWidth} height={barHeight} rx="9" fill={color} /><text x={index * slot + slot / 2} y="350" fontSize="15" textAnchor="middle" fill="currentColor">{point.label.slice(0, 8)}</text></g>; })}</svg>;
}

function DataTable({ data, striped = true }: { data: unknown; striped?: boolean }) {
  const table = useMemo(() => parseRows(data), [data]);
  const headers = table.headers.length ? table.headers : ["Column 1", "Column 2"];
  const rows = table.rows.length ? table.rows : [["Example item", "Ready"], ["Another item", "Draft"]];
  return <div className="ams-platform-data-table"><table><thead><tr>{headers.map((header, index) => <th key={`${header}-${index}`}>{header}</th>)}</tr></thead><tbody>{rows.slice(0, 30).map((row, rowIndex) => <tr className={striped && rowIndex % 2 ? "is-striped" : ""} key={rowIndex}>{headers.map((_, colIndex) => <td key={colIndex}>{String(row[colIndex] ?? "")}</td>)}</tr>)}</tbody></table></div>;
}

function SafeMediaImage({ url, name }: { url: string; name: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [url]);
  if (!url || failed) return <div className="ams-platform-media-fallback"><span>▧</span><small>{failed ? "Image format or asset could not load" : "Image asset is unavailable"}</small></div>;
  return <img src={url} alt={name} draggable={false} onError={() => setFailed(true)} />;
}

function VideoVisual({ url, posterUrl, name }: { url: string; posterUrl: string; name: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [url]);
  return <div className="ams-platform-video" onPointerDown={(event) => {
    if ((event.target as HTMLElement).closest("video")) event.stopPropagation();
  }}>
    <span className="ams-platform-media-drag-handle" title="Drag to move this video layer">↕ {name}</span>
    {url && !failed
      ? <video src={url} controls playsInline preload="metadata" poster={posterUrl || undefined} onError={() => setFailed(true)} />
      : <div className="ams-platform-media-fallback"><span>▶</span><small>{failed ? `This browser cannot decode ${name}. Try MP4 (H.264) or WebM.` : "Video source is unavailable"}</small></div>}
  </div>;
}

function AudioVisual({ url, name }: { url: string; name: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [url]);
  return <div className="ams-platform-audio" onPointerDown={(event) => {
    if ((event.target as HTMLElement).closest("audio")) event.stopPropagation();
  }}>
    <span className="ams-platform-media-drag-handle" title="Drag to move this audio layer">↕ {name}</span>
    <div className="ams-platform-audio-icon">♫</div>
    <strong>{name}</strong>
    <div className="ams-platform-waveform" aria-hidden="true">{Array.from({ length: 48 }, (_, index) => <i key={index} style={{ height: `${18 + ((index * 37 + 19) % 72)}%` }} />)}</div>
    {url && !failed ? <audio src={url} controls preload="metadata" onError={() => setFailed(true)} /> : <small>{failed ? "Audio format or asset could not load" : "Audio source URL is missing"}</small>}
  </div>;
}

function LottieVisual({ layer, url, code }: { layer: DesignElementLayer; url: string; code: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    let animation: AnimationItem | null = null;
    const run = async () => {
      if (!hostRef.current) return;
      try {
        let parsed = parseJson(code);
        if ((!parsed || typeof parsed !== "object") && url) {
          const response = await fetch(url);
          if (!response.ok) throw new Error(`Animation download failed (${response.status}).`);
          parsed = await response.json() as unknown;
        }
        if (!parsed || typeof parsed !== "object") {
          setError("This Lottie element has no valid JSON data.");
          return;
        }
        const module = await import("lottie-web");
        if (cancelled || !hostRef.current) return;
        // lottie-web exposes its player as the default export. Casting the
        // default value to the module namespace breaks TS because the namespace
        // itself does not own loadAnimation; the player does.
        const lottie = module.default;
        hostRef.current.replaceChildren();
        const config = asRecord(layer.platformSourceConfig);
        const animationOptions: AnimationConfigWithData<"svg"> = {
          container: hostRef.current,
          renderer: "svg",
          loop: config.loop !== false,
          autoplay: true,
          animationData: sanitizeLottieData(parsed),
          rendererSettings: { preserveAspectRatio: "xMidYMid meet", progressiveLoad: true },
        };
        animation = lottie.loadAnimation(animationOptions);
        setError("");
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Lottie preview failed to load.");
      }
    };
    void run();
    return () => { cancelled = true; animation?.destroy(); };
  }, [url, code, layer.platformSourceConfig]);
  return <div className="ams-platform-lottie"><div ref={hostRef} className="ams-platform-lottie-host" />{error && <div className="ams-platform-render-error">{error}</div>}</div>;
}

function ThreeDVisual({ url, layer }: { url: string; layer: DesignElementLayer }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let disposed = false;
    let frame = 0;
    let threeModule: typeof import("three") | null = null;
    let renderer: ThreeTypes.WebGLRenderer | null = null;
    let scene: ThreeTypes.Scene | null = null;
    let camera: ThreeTypes.PerspectiveCamera | null = null;
    let object: ThreeTypes.Object3D | null = null;
    let mixer: ThreeTypes.AnimationMixer | null = null;
    let clock: ThreeTypes.Clock | null = null;
    let observer: ResizeObserver | null = null;
    const run = async () => {
      const host = hostRef.current;
      if (!host) return;
      try {
        const THREE = await import("three");
        threeModule = THREE;
        const loaderModule = await import("three/addons/loaders/GLTFLoader.js");
        if (disposed || !hostRef.current) return;
        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(36, 1, 0.1, 1000);
        camera.position.set(0, 0, 5);
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setClearColor(0x000000, 0);
        host.replaceChildren(renderer.domElement);
        const ambient = new THREE.AmbientLight(0xffffff, 1.8);
        const key = new THREE.DirectionalLight(0xffffff, 2.2);
        key.position.set(3, 5, 6);
        scene.add(ambient, key);
        if (url) {
          const manager = new THREE.LoadingManager();
          const trustedOrigin = new URL(url).origin;
          manager.setURLModifier((requestedUrl) => {
            if (/^(?:data:|blob:)/i.test(requestedUrl)) return requestedUrl;
            try {
              const resolved = new URL(requestedUrl, url);
              return resolved.origin === trustedOrigin ? resolved.toString() : "";
            } catch { return ""; }
          });
          const loader = new loaderModule.GLTFLoader(manager);
          const gltf = await loader.loadAsync(url);
          if (disposed) return;
          object = gltf.scene;
          if (gltf.animations.length) {
            mixer = new THREE.AnimationMixer(gltf.scene);
            gltf.animations.forEach((clip) => mixer?.clipAction(clip).play());
          }
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          gltf.scene.position.sub(center);
          const maxDimension = Math.max(size.x, size.y, size.z, 0.001);
          gltf.scene.scale.setScalar(2.2 / maxDimension);
          camera.position.set(0, 0, Math.max(3.5, maxDimension * 2.8));
          scene.add(gltf.scene);
        } else {
          const config = asRecord(layer.platformSourceConfig);
          const sceneData = asRecord(parseJson(layer.platformSourceData));
          const defaults = { ...config, ...sceneData, ...asRecord(layer.platformDefaultProps) };
          const color = asText(defaults.materialColor ?? defaults.color ?? layer.fill, "#2874F0");
          const modelType = asText(defaults.modelType ?? defaults.object, "torus").toLowerCase();
          const geometry = modelType === "cube" ? new THREE.BoxGeometry(1.6, 1.6, 1.6)
            : modelType === "sphere" ? new THREE.SphereGeometry(1, 48, 32)
            : modelType === "cylinder" ? new THREE.CylinderGeometry(0.8, 0.8, 1.8, 48)
            : modelType === "cone" ? new THREE.ConeGeometry(1, 1.8, 48)
            : modelType === "torus" ? new THREE.TorusGeometry(0.8, 0.32, 24, 64)
            : new THREE.TorusKnotGeometry(0.85, 0.28, 120, 18);
          const material = new THREE.MeshStandardMaterial({
            color,
            metalness: Math.max(0, Math.min(1, Number(defaults.metalness ?? 0.25))),
            roughness: Math.max(0, Math.min(1, Number(defaults.roughness ?? 0.4))),
          });
          const mesh = new THREE.Mesh(geometry, material);
          const scale = Math.max(0.1, Math.min(3, Number(defaults.scale ?? 1)));
          mesh.scale.setScalar(scale);
          mesh.rotation.y = (Number(defaults.rotation ?? 0) * Math.PI) / 180;
          object = mesh;
          scene.add(mesh);
        }
        const resize = () => {
          if (!hostRef.current || !renderer || !camera) return;
          const bounds = hostRef.current.getBoundingClientRect();
          const width = Math.max(1, bounds.width);
          const height = Math.max(1, bounds.height);
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
          renderer.setSize(width, height);
        };
        observer = new ResizeObserver(resize);
        observer.observe(host);
        resize();
        clock = new THREE.Clock();
        const animate = () => {
          if (disposed || !renderer || !scene || !camera) return;
          const delta = clock?.getDelta() ?? 0.016;
          mixer?.update(delta);
          if (object && !mixer) object.rotation.y += 0.006;
          renderer.render(scene, camera);
          frame = window.requestAnimationFrame(animate);
        };
        animate();
        setError("");
      } catch (loadError) {
        if (!disposed) setError(loadError instanceof Error ? loadError.message : "3D preview could not be loaded.");
      }
    };
    void run();
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      if (scene && threeModule) {
        scene.traverse((child) => {
          if (child instanceof threeModule!.Mesh) {
            child.geometry.dispose();
            const materials = Array.isArray(child.material) ? child.material : [child.material];
            materials.forEach((material) => material.dispose());
          }
        });
        if (object) scene.remove(object);
      }
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [url, layer.fill]);
  return <div className="ams-platform-3d"><div ref={hostRef} className="ams-platform-3d-host" />{error && <div className="ams-platform-render-error">{error}</div>}</div>;
}

function SpreadsheetVisual({ url, inlineData }: { url: string; inlineData: unknown }) {
  const [data, setData] = useState<unknown>(inlineData);
  const [error, setError] = useState("");
  useEffect(() => { setData(inlineData); }, [inlineData]);
  useEffect(() => {
    if (!url || !/\.(xlsx|xls|csv)(?:$|\?)/i.test(url)) return;
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Spreadsheet download failed (${response.status}).`);
        const buffer = await response.arrayBuffer();
        const XLSX = await import("xlsx");
        const workbook = XLSX.read(buffer, { type: "array" });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: "" }) as unknown[];
        if (active) { setData(rows); setError(""); }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Spreadsheet could not be parsed.");
      }
    };
    void load();
    return () => { active = false; };
  }, [url]);
  return <div className="ams-platform-sheet"><DataTable data={data} />{error && <div className="ams-platform-render-error">{error}</div>}</div>;
}

function getEmbedUrl(value: unknown): string {
  const raw = safeExternalUrl(value);
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.hostname === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : "";
    }
    if (url.hostname === "youtube.com" || url.hostname === "www.youtube.com" || url.hostname === "www.youtube-nocookie.com") {
      const id = url.searchParams.get("v") ?? url.pathname.split("/").filter(Boolean).pop();
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : "";
    }
    if (url.hostname === "vimeo.com" || url.hostname === "www.vimeo.com") {
      const id = url.pathname.split("/").filter(Boolean).pop();
      return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : "";
    }
    return "";
  } catch { return ""; }
}

function makeSafeInlineSvg(markup: string, fill: string, recolor: boolean): string {
  let svg = markup.trim();
  if (!/^<svg(?:\s|>)/i.test(svg)) return "";
  svg = svg
    .replace(/<\s*(script|foreignObject|iframe|object|embed|audio|video)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|foreignObject|iframe|object|embed|audio|video)\b[^>]*\/?>/gi, "")
    .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_match, css: string) => {
      const safeCss = css
        .replace(/@import[^;]+;?/gi, "")
        .replace(/@font-face\s*\{[^}]*\}/gi, "")
        .replace(/expression\s*\([^)]*\)/gi, "none")
        .replace(/url\(\s*(["']?)\s*(?!#|data:image\/(?:png|jpeg|gif|webp);base64,)[^)]+\)/gi, "none");
      return `<style>${safeCss}</style>`;
    })
    .replace(/<\?xml[^>]*\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:href|xlink:href|src)\s*=\s*(["'])\s*(?:javascript:|vbscript:|https?:|\/\/|data:(?!image\/(?:png|jpeg|gif|webp);base64,))[\s\S]*?\1/gi, "")
    .replace(/url\(\s*(["']?)\s*(?:https?:|\/\/|javascript:|vbscript:|data:(?!image\/(?:png|jpeg|gif|webp);base64,))[^)]+\)/gi, "none");
  if (recolor) {
    svg = svg
      .replace(/\sfill\s*=\s*(["'])(?!none\b|url\()[^"']*\1/gi, ' fill="currentColor"')
      .replace(/\sstroke\s*=\s*(["'])(?!none\b|url\()[^"']*\1/gi, ' stroke="currentColor"')
      .replace(/\sstyle\s*=\s*(["'])(.*?)\1/gi, (_match, quote: string, style: string) => ` style=${quote}${style.replace(/fill\s*:\s*(?!none\b|url\()[^;]+/gi, "fill:currentColor").replace(/stroke\s*:\s*(?!none\b|url\()[^;]+/gi, "stroke:currentColor")}${quote}`);
  }
  const safeFill = /^#[0-9a-f]{3,8}$/i.test(fill) ? fill : "#2874F0";
  const rootStyle = `color:${safeFill};width:100%;height:100%;max-width:100%;max-height:100%;display:block`;
  return svg.replace(/<svg\b([^>]*)>/i, (_match, attributes: string) => {
    const styleMatch = attributes.match(/\sstyle\s*=\s*(["'])(.*?)\1/i);
    const nextAttributes = styleMatch
      ? attributes.replace(styleMatch[0], ` style="${styleMatch[2]};${rootStyle}"`)
      : `${attributes} style="${rootStyle}"`;
    return `<svg${nextAttributes}>`;
  });
}

function InlineSvgVisual({ layer, code }: { layer: DesignElementLayer; code: string }) {
  const markup = useMemo(
    () => makeSafeInlineSvg(code, layer.fill, layer.platformSvgRecolorEnabled !== false),
    [code, layer.fill, layer.platformSvgRecolorEnabled],
  );
  if (!markup) return <div className="ams-platform-empty">SVG source is empty or invalid.</div>;
  return <div className="ams-platform-svg" role="img" aria-label={layer.name} dangerouslySetInnerHTML={{ __html: markup }} />;
}

export default function PlatformElementVisual({ layer }: PlatformElementVisualProps) {
  const config = asRecord(layer.platformSourceConfig);
  const defaults = asRecord(layer.platformDefaultProps);
  const kind = asText(layer.platformRenderType, "unsupported");
  const url = safeExternalUrl(layer.platformSourceUrl);
  const code = asText(layer.platformSourceCode);
  const css = asText(layer.platformSourceCss ?? config.css);
  const data = layer.platformSourceData ?? config.data ?? defaults.data ?? parseJson(code);
  const embedCode = asText(config.embedCode);
  const embedSrc = embedCode.match(/\bsrc\s*=\s*(["'])(.*?)\1/i)?.[2] ?? "";
  const embedCandidate = config.url ?? config.embedUrl ?? (embedSrc || layer.platformSourceUrl);
  const embedUrl = getEmbedUrl(embedCandidate);

  if (kind === "svg") return <InlineSvgVisual layer={layer} code={code} />;
  if (kind === "image") return <div className="ams-platform-image"><SafeMediaImage url={url || layer.imageUrl || ""} name={layer.name} /></div>;
  if (kind === "video") return <VideoVisual url={url} posterUrl={safeExternalUrl(layer.platformPosterUrl)} name={layer.name} />;
  if (kind === "audio") return <AudioVisual url={url} name={layer.name} />;
  if (kind === "lottie") return <LottieVisual layer={layer} url={url} code={code} />;
  if (kind === "3d") return <ThreeDVisual url={url} layer={layer} />;
  if (kind === "html") {
    const document = makeSandboxDocument(code || "<div style='font:600 18px Arial;color:#2874F0'>HTML element</div>", css);
    return <iframe className="ams-platform-html" title={`${layer.name} HTML preview`} sandbox="" srcDoc={document} />;
  }
  if (kind === "embed") return embedUrl
    ? <div className="ams-platform-embed-wrap"><span className="ams-platform-media-drag-handle" title="Drag to move this embed">↕ {layer.name}</span><iframe className="ams-platform-embed" title={`${layer.name} embed`} src={embedUrl} sandbox="allow-scripts allow-same-origin allow-presentation" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen /></div>
    : <div className="ams-platform-empty">Only approved YouTube and Vimeo embeds are supported.</div>;
  if (kind === "chart") return <div className="ams-platform-visual-card"><strong>{asText(defaults.title ?? config.title, layer.name)}</strong><ChartVisual data={data} props={{ ...config, ...defaults }} /></div>;
  if (kind === "table" || kind === "sheet") return <div className="ams-platform-visual-card"><strong>{asText(defaults.title ?? config.title, layer.name)}</strong><SpreadsheetVisual url={url} inlineData={data} /></div>;
  if (kind === "form") {
    const form = asRecord(parseJson(data));
    const fields = Array.isArray(form.fields) ? form.fields : Array.isArray(defaults.fields) ? defaults.fields : [
      { label: "Name", type: "text", placeholder: "Your name" }, { label: "Email", type: "email", placeholder: "you@example.com" },
    ];
    return <div className="ams-platform-form"><strong>{asText(defaults.title ?? form.title, layer.name)}</strong>{fields.slice(0, 12).map((field, index) => { const item = asRecord(field); const label = asText(item.label, `Field ${index + 1}`); const type = asText(item.type, "text"); return <label key={index}>{label}{type === "checkbox" ? <span className="ams-platform-form-checkbox" /> : <span className="ams-platform-form-input">{asText(item.placeholder, `Enter ${label.toLowerCase()}`)}</span>}</label>; })}<div className="ams-platform-form-submit">{asText(defaults.submitLabel, "Submit")}</div></div>;
  }
  if (kind === "frame") return <div className="ams-platform-frame" style={{ borderColor: asText(defaults.borderColor, "#FFFFFF"), borderWidth: `${Math.max(0, Number(defaults.borderWidth ?? 10))}px`, borderRadius: `${Math.max(0, Number(defaults.cornerRadius ?? 12))}px` }}>{url ? <SafeMediaImage url={url} name={layer.name} /> : <span>Drop photo here</span>}</div>;
  if (kind === "grid") {
    const count = Math.max(1, Math.min(36, Number(defaults.count ?? 9)));
    const columns = Math.max(1, Math.min(8, Number(defaults.columns ?? 3)));
    return <div className="ams-platform-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: `${Math.max(0, Number(defaults.gap ?? 8))}px` }}>{Array.from({ length: count }, (_, index) => <div key={index} style={{ borderRadius: `${Math.max(0, Number(defaults.cornerRadius ?? 8))}px` }}>{index === 0 && url ? <SafeMediaImage url={url} name={`${layer.name} grid slot`} /> : <span>＋</span>}</div>)}</div>;
  }
  if (kind === "mockup") return <div className={`ams-platform-mockup is-${asText(defaults.device, "phone")}`}><div className="ams-platform-mockup-screen">{url ? <SafeMediaImage url={url} name={layer.name} /> : <span>{layer.name}</span>}</div><i /></div>;
  if (kind === "unsupported") return <div className="ams-platform-empty">Unsupported format: {asText(layer.platformSourceFormat, "unknown")}</div>;
  return <div className="ams-platform-empty">{layer.name}</div>;
}

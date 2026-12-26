import { useEffect, useState, type CSSProperties, type ChangeEvent } from "react";
import {
  Activity, Box, ChartColumn, CheckSquare, Clock3, Film, Frame, Grid2X2,
  Image as ImageIcon, LayoutGrid, LoaderCircle, Music2, Search, Shapes, Sheet,
  Sparkles, Table2, WandSparkles, X,
} from "lucide-react";
import {
  platformElementsApi,
  type PlatformLibraryCategory,
  type PlatformLibraryElement,
} from "../../../../services/platformElementsApi";
import "./ElementsLibraryPanel.css";

type Props = {
  onAddPlatformElement: (element: PlatformLibraryElement) => boolean;
};

type CategoryView = { key: string; label: string; icon: string; count?: number };

const CATEGORY_FALLBACK: CategoryView[] = [
  { key: "shapes", label: "Shapes", icon: "shapes" },
  { key: "graphics", label: "Graphics", icon: "graphics" },
  { key: "animations", label: "Animations", icon: "animations" },
  { key: "photos", label: "Photos", icon: "photos" },
  { key: "videos", label: "Videos", icon: "videos" },
  { key: "audio", label: "Audio", icon: "audio" },
  { key: "charts", label: "Charts", icon: "charts" },
  { key: "forms", label: "Forms", icon: "forms" },
  { key: "sheets", label: "Sheets", icon: "sheets" },
  { key: "tables", label: "Tables", icon: "tables" },
  { key: "frames", label: "Frames", icon: "frames" },
  { key: "grids", label: "Grids", icon: "grids" },
  { key: "mockups", label: "Mockups", icon: "mockups" },
  { key: "three_d", label: "3D", icon: "three_d" },
];

const CATEGORY_ICON: Record<string, typeof Shapes> = {
  shapes: Shapes,
  graphics: Sparkles,
  animations: Activity,
  photos: ImageIcon,
  videos: Film,
  audio: Music2,
  charts: ChartColumn,
  forms: CheckSquare,
  sheets: Sheet,
  tables: Table2,
  frames: Frame,
  grids: Grid2X2,
  mockups: LayoutGrid,
  three_d: Box,
};

const RECENTS_KEY = "ams-platform-elements-recent-v2";

function readRecentIds(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECENTS_KEY) || "[]") as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string").slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

function writeRecentId(id: string) {
  const current = readRecentIds().filter((item) => item !== id);
  window.localStorage.setItem(RECENTS_KEY, JSON.stringify([id, ...current].slice(0, 8)));
}

function getElementAsset(element: PlatformLibraryElement) {
  return element.assets.find((asset) => asset.role === "thumbnail")
    ?? element.assets.find((asset) => asset.role === "primary")
    ?? element.assets[0];
}

function getSvgCode(element: PlatformLibraryElement): string {
  const language = typeof element.sourceConfig.language === "string" ? element.sourceConfig.language.toLowerCase() : "";
  const code = typeof element.sourceConfig.code === "string" ? element.sourceConfig.code : "";
  return language === "svg" && code.trim().startsWith("<svg") ? code : "";
}

function safeSvgDocument(svg: string) {
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:;"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;width:100%;height:100%;display:grid;place-items:center;background:transparent;overflow:hidden}svg{max-width:94%;max-height:94%;width:auto;height:auto}</style></head><body>${svg}</body></html>`;
}
function safeHtmlCssDocument(html: string, css: string) {
  const safeHtml = html
    .replace(/<\s*(script|iframe|object|embed|form|base|applet)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|iframe|object|embed|form|base|applet)\b[^>]*\/?\s*>/gi, "")
    .replace(/\s+on[a-z][a-z0-9_-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:href|src)\s*=\s*(["'])\s*(?:javascript:|vbscript:|https?:|\/\/)[\s\S]*?\1/gi, "");
  const safeCss = css
    .replace(/@import\s+[^;]+;?/gi, "")
    .replace(/url\(\s*(['"]?)(?!#|data:image\/(?:png|jpeg|gif|webp);base64,)[^)]+\)/gi, "none")
    .replace(/expression\s*\([^)]*\)/gi, "")
    .replace(/<\/style/gi, "<\\/style");
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:;"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden}body{display:grid;place-items:center;padding:3px}${safeCss}</style></head><body>${safeHtml}</body></html>`;
}
function getHtmlCssPreview(element: PlatformLibraryElement): string | null {
  const config = element.sourceConfig ?? {};
  const language = typeof config.language === "string" ? config.language.toLowerCase() : "";
  const code = typeof config.code === "string" ? config.code : "";
  if (language === "html" || language === "htm") {
    const html = code || (typeof config.html === "string" ? config.html : typeof config.markup === "string" ? config.markup : "");
    if (html.trim()) return safeHtmlCssDocument(html, typeof config.css === "string" ? config.css : "");
  }
  // Existing CSS-only records remain previewable while they are edited/migrated.
  if (language === "css" && code.trim()) {
    const html = typeof config.html === "string" ? config.html : typeof config.markup === "string" ? config.markup : '<div class="ams-css-motion-target"></div>';
    return safeHtmlCssDocument(html, code);
  }
  return null;
}

function ElementPreview({ element }: { element: PlatformLibraryElement }) {
  if (element.isLocked) {
    return <div className="ams-elements-locked-preview">
      <div className="ams-elements-locked-icon"><span>✦</span><small>LOCKED</small></div>
      <strong>{element.minPlanRequired.toUpperCase()} ELEMENT</strong>
      <small>Upgrade or earn loyalty access to unlock</small>
      <span className="ams-elements-preview-watermark">APNI STUDIO · PREVIEW</span>
    </div>;
  }
  const asset = getElementAsset(element);
  if (asset?.resourceType === "image" && asset.url) {
    return <img className="ams-elements-thumb-image" src={asset.url} alt={element.name} loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; event.currentTarget.parentElement?.classList.add("has-preview-error"); }} />;
  }
  if (asset?.resourceType === "video" && asset.url) {
    return <video className="ams-elements-thumb-video" src={asset.url} muted playsInline preload="metadata" onError={(event) => { event.currentTarget.style.display = "none"; event.currentTarget.parentElement?.classList.add("has-preview-error"); }} />;
  }
  if (asset?.resourceType === "raw" && asset.url && ["json", "lottie"].includes(asset.format.toLowerCase())) {
    return <div className="ams-elements-thumb-glyph"><WandSparkles size={26} /><small>Motion asset</small></div>;
  }
  const svg = getSvgCode(element);
  if (svg) return <iframe className="ams-elements-thumb-svg" title={`${element.name} preview`} sandbox="" srcDoc={safeSvgDocument(svg)} />;
  const htmlCssPreview = getHtmlCssPreview(element);
  if (htmlCssPreview) return <iframe className="ams-elements-thumb-svg" title={`${element.name} HTML and CSS preview`} sandbox="" srcDoc={htmlCssPreview} />;

  const defaults = element.defaultProps ?? {};
  const color = typeof defaults.fill === "string" ? defaults.fill : typeof defaults.color === "string" ? defaults.color : "#6B63D9";
  const previewLabel: Record<string, string> = {
    shapes: "◇", graphics: "✦", animations: "✧", photos: "▧", videos: "▶", audio: "♫",
    charts: "▥", forms: "☑", sheets: "▦", tables: "▤", frames: "▣", grids: "▦", mockups: "▣", three_d: "◈",
  };
  return <div className="ams-elements-thumb-glyph" style={{ "--ams-thumb-accent": color } as CSSProperties}>
    <span>{previewLabel[element.category.key] ?? "✦"}</span>
  </div>;
}

export default function ElementsLibraryPanel({ onAddPlatformElement }: Props) {
  const [categories, setCategories] = useState<CategoryView[]>(CATEGORY_FALLBACK);
  const [activeCategory, setActiveCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [platformItems, setPlatformItems] = useState<PlatformLibraryElement[]>([]);
  const [recentItems, setRecentItems] = useState<PlatformLibraryElement[]>([]);
  const [loading, setLoading] = useState(false);
  const [categoryLoading, setCategoryLoading] = useState(true);
  const [recentLoading, setRecentLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [hasVisited, setHasVisited] = useState(() => readRecentIds().length > 0);

  useEffect(() => {
    let active = true;
    platformElementsApi.categories()
      .then((items: PlatformLibraryCategory[]) => {
        if (!active || items.length === 0) return;
        setCategories(items.map((item) => ({ key: item.categoryKey, label: item.name, icon: item.iconKey, count: item.publishedCount })));
      })
      .catch((loadError) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Published library is unavailable. Check the Elements API.");
      })
      .finally(() => { if (active) setCategoryLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      platformElementsApi.list({
        categoryKey: activeCategory === "all" ? undefined : activeCategory,
        search,
        page: 1,
        pageSize: 60,
      })
        .then((result) => { if (active) setPlatformItems(result.items ?? []); })
        .catch((loadError) => {
          if (active) {
            setPlatformItems([]);
            setError(loadError instanceof Error ? loadError.message : "Published elements could not be loaded.");
          }
        })
        .finally(() => { if (active) setLoading(false); });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [activeCategory, search]);

  useEffect(() => {
    let active = true;
    const ids = readRecentIds();
    if (ids.length === 0) return () => { active = false; };
    setRecentLoading(true);
    Promise.all(ids.map(async (id) => {
      try { return await platformElementsApi.get(id); } catch { return null; }
    }))
      .then((items) => { if (active) setRecentItems(items.filter((item): item is PlatformLibraryElement => item !== null)); })
      .finally(() => { if (active) setRecentLoading(false); });
    return () => { active = false; };
  }, []);

  const handlePlatformAdd = (element: PlatformLibraryElement) => {
    if (element.isLocked) {
      setNotice(`${element.name} requires ${element.minPlanRequired.toUpperCase()} access. Upgrade your plan or contact support for loyalty access.`);
      return;
    }
    writeRecentId(element.id);
    setHasVisited(true);
    setRecentItems((current) => [element, ...current.filter((item) => item.id !== element.id)].slice(0, 8));
    const added = onAddPlatformElement(element);
    setNotice(added
      ? `Added “${element.name}” to your canvas.`
      : `“${element.name}” is published, but this asset type is not yet insertable on the current canvas.`);
  };

  const renderRecent = (element: PlatformLibraryElement) => (
    <button className="ams-elements-recent-card" key={element.id} type="button" onClick={() => handlePlatformAdd(element)}>
      <span className="ams-elements-recent-preview"><ElementPreview element={element} /></span>
      <strong>{element.name}</strong>
    </button>
  );

  return (
    <div className="ams-elements-library">
      {!hasVisited && (
        <section className="ams-elements-welcome">
          <div className="ams-elements-welcome-icon"><Sparkles size={18} /></div>
          <div><strong>Welcome to Elements</strong><p>Explore published elements by category, or search the library.</p></div>
        </section>
      )}

      {hasVisited && (recentItems.length > 0 || recentLoading) && (
        <section className="ams-elements-recent-section">
          <div className="ams-elements-section-heading"><strong><Clock3 size={13} /> Recently viewed</strong><small>{recentLoading ? "Loading..." : `${recentItems.length} recent`}</small></div>
          <div className="ams-elements-recent-row">{recentItems.map(renderRecent)}</div>
        </section>
      )}

      <label className="ams-elements-search">
        <Search size={16} />
        <input type="search" value={search} onChange={(event: ChangeEvent<HTMLInputElement>) => setSearch(event.target.value)} placeholder="Search elements, graphics, photos..." />
        {search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><X size={14} /></button>}
      </label>

      <div className="ams-elements-category-header"><strong>Categories</strong><small>{categoryLoading ? "Loading..." : `${categories.length} categories`}</small></div>
      <div className="ams-elements-category-slider" role="tablist" aria-label="Element categories">
        <button type="button" role="tab" aria-selected={activeCategory === "all"} className={activeCategory === "all" ? "active" : ""} onClick={() => setActiveCategory("all")}>
          <Sparkles size={15} /><span>All</span>
        </button>
        {categories.map((category) => {
          const Icon = CATEGORY_ICON[category.key] ?? Shapes;
          return <button key={category.key} type="button" role="tab" aria-selected={activeCategory === category.key} className={activeCategory === category.key ? "active" : ""} onClick={() => setActiveCategory(category.key)} title={category.label}>
            <Icon size={15} /><span>{category.label}</span>{typeof category.count === "number" && <small>{category.count}</small>}
          </button>;
        })}
      </div>

      <div className="ams-elements-result-heading">
        <strong>{activeCategory === "all" ? "All elements" : categories.find((category) => category.key === activeCategory)?.label ?? activeCategory}</strong>
        <small>{platformItems.length} published</small>
      </div>

      {notice && <div className="ams-elements-notice" role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss"><X size={13} /></button></div>}
      {error && <div className="ams-elements-error" role="status">{error}</div>}
      {loading && <div className="ams-elements-loading"><LoaderCircle size={17} className="ams-elements-spin" /> Loading published elements...</div>}

      <div className="ams-elements-grid">
        {platformItems.map((element) => (
          <button key={element.id} type="button" className={`ams-elements-card${element.isLocked ? " is-locked" : ""}`} onClick={() => handlePlatformAdd(element)} title={element.isLocked ? `Requires ${element.minPlanRequired} access` : `Add ${element.name} to canvas`}>
            <span className="ams-elements-card-preview"><ElementPreview element={element} /></span>
            <span className="ams-elements-card-name">{element.name}</span>
            <span className="ams-elements-card-category">{element.category.name}</span>
          </button>
        ))}
      </div>

      {!loading && !error && platformItems.length === 0 && (
        <div className="ams-elements-empty">
          <div><Sparkles size={22} /></div>
          <strong>No published elements here yet</strong>
          <p>Elements published by AdminStudio will appear in this category.</p>
        </div>
      )}
    </div>
  );
}

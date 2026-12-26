import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowLeft,
  Copy,
  LoaderCircle,
  Palette,
  Plus,
  Save,
  Sparkles,
  Star,
  Trash2,
  Type,
  X,
} from "lucide-react";
import {
  brandKitsApi,
  type BrandColors,
  type BrandFonts,
  type BrandKit,
  type BrandKitPayload,
} from "../../services/brandKitsApi";
import "./BrandKitPage.css";

type Props = { onBack: () => void };
type EditorMode = "create" | "edit";

const DEFAULT_COLORS: BrandColors = {
  primary: "#7C5CFC",
  secondary: "#252A3A",
  accent: "#27C2D1",
  background: "#0B1020",
  text: "#FFFFFF",
};

const DEFAULT_FONTS: BrandFonts = {
  heading: "Inter",
  body: "Inter",
  accent: "Inter",
};

const emptyPayload = (): BrandKitPayload => ({
  name: "My Brand Kit",
  brandName: "",
  tagline: "",
  websiteUrl: "",
  description: "",
  logoUrl: "",
  colors: { ...DEFAULT_COLORS },
  fonts: { ...DEFAULT_FONTS },
  isDefault: false,
});

const COLOR_FIELDS: Array<{ key: keyof BrandColors; label: string }> = [
  { key: "primary", label: "Primary" },
  { key: "secondary", label: "Secondary" },
  { key: "accent", label: "Accent" },
  { key: "background", label: "Background" },
  { key: "text", label: "Text" },
];

const FONT_OPTIONS = ["Inter", "Poppins", "Roboto", "Montserrat", "DM Sans", "Lato", "Playfair Display", "Space Grotesk"];

export default function BrandKitPage({ onBack }: Props) {
  const [items, setItems] = useState<BrandKit[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [editorMode, setEditorMode] = useState<EditorMode | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BrandKitPayload>(emptyPayload);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await brandKitsApi.list());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load brand kits.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) => `${item.name} ${item.brandName} ${item.tagline}`.toLowerCase().includes(query));
  }, [items, search]);

  const openCreate = () => {
    setEditingId(null);
    const next = emptyPayload();
    next.isDefault = items.length === 0;
    setForm(next);
    setEditorMode("create");
  };

  const openEdit = (item: BrandKit) => {
    setEditingId(item.id);
    setForm({
      name: item.name,
      brandName: item.brandName,
      tagline: item.tagline || "",
      websiteUrl: item.websiteUrl || "",
      description: item.description || "",
      logoUrl: item.logoUrl || "",
      colors: { ...DEFAULT_COLORS, ...item.colors },
      fonts: { ...DEFAULT_FONTS, ...item.fonts },
      isDefault: item.isDefault,
    });
    setEditorMode("edit");
  };

  const updateField = <K extends keyof BrandKitPayload>(key: K, value: BrandKitPayload[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const updateColor = (key: keyof BrandColors, value: string) => {
    setForm((current) => ({ ...current, colors: { ...current.colors, [key]: value } }));
  };

  const updateFont = (key: keyof BrandFonts, value: string) => {
    setForm((current) => ({ ...current, fonts: { ...current.fonts, [key]: value } }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (!form.name.trim() || !form.brandName.trim()) {
      setNotice("Add a Brand Kit name and brand name first.");
      return;
    }
    if (form.websiteUrl && !/^https?:\/\//i.test(form.websiteUrl)) {
      setNotice("Website URL must start with http:// or https://.");
      return;
    }
    setSaving(true);
    setNotice("");
    try {
      const saved = editorMode === "edit" && editingId
        ? await brandKitsApi.update(editingId, form)
        : await brandKitsApi.create(form);
      setItems((current) => {
        const withoutSaved = current.filter((item) => item.id !== saved.id);
        const resetDefaults = saved.isDefault ? withoutSaved.map((item) => ({ ...item, isDefault: false })) : withoutSaved;
        return [saved, ...resetDefaults].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
      });
      setEditorMode(null);
      setNotice(editorMode === "edit" ? "Brand Kit updated." : "Brand Kit created and saved.");
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Could not save Brand Kit.");
    } finally {
      setSaving(false);
    }
  };

  const makeDefault = async (item: BrandKit) => {
    setBusyId(item.id);
    try {
      const saved = await brandKitsApi.update(item.id, { isDefault: true });
      setItems((current) => current.map((entry) => entry.id === saved.id ? saved : { ...entry, isDefault: false }));
      setNotice(`${saved.name} is now your default Brand Kit.`);
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Could not set default Brand Kit.");
    } finally {
      setBusyId(null);
    }
  };

  const duplicate = async (item: BrandKit) => {
    setBusyId(item.id);
    try {
      const copy = await brandKitsApi.duplicate(item.id);
      setItems((current) => [copy, ...current]);
      setNotice("Brand Kit duplicated.");
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Could not duplicate Brand Kit.");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (item: BrandKit) => {
    if (item.isDefault && items.length > 1) {
      setNotice("Choose another default Brand Kit before deleting this one.");
      return;
    }
    if (!window.confirm(`Delete “${item.name}”? This cannot be undone.`)) return;
    setBusyId(item.id);
    try {
      await brandKitsApi.delete(item.id);
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setNotice("Brand Kit deleted.");
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Could not delete Brand Kit.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="ams-brandkit-page" aria-labelledby="ams-brandkit-title">
      <button className="ams-brandkit-back" type="button" onClick={onBack}><ArrowLeft size={16} /> Back to workspace</button>

      <div className="ams-brandkit-heading">
        <div>
          <span className="ams-brandkit-eyebrow"><Sparkles size={14} /> YOUR CREATIVE IDENTITY</span>
          <h1 id="ams-brandkit-title">Brand Kit</h1>
          <p>Keep your logos, colors and typography organized for consistent creative work.</p>
        </div>
        <button className="ams-brandkit-primary" type="button" onClick={openCreate}><Plus size={17} /> Create Brand Kit</button>
      </div>

      <div className="ams-brandkit-info"><Palette size={18} /><span><strong>One identity, consistent creations.</strong><small>Set up your brand once. Your saved identity can be applied to templates and editor tools in a later phase.</small></span></div>

      <div className="ams-brandkit-toolbar">
        <div><strong>Your Brand Kits</strong><span>{items.length} saved</span></div>
        <input aria-label="Search Brand Kits" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search brand kits..." />
      </div>

      {loading ? (
        <div className="ams-brandkit-state"><LoaderCircle className="ams-brandkit-spin" size={22} /> Loading your Brand Kits...</div>
      ) : error ? (
        <div className="ams-brandkit-state ams-brandkit-state-error"><strong>Could not load Brand Kits</strong><span>{error}</span><button type="button" onClick={() => void load()}>Try again</button></div>
      ) : filteredItems.length === 0 ? (
        <div className="ams-brandkit-empty">
          <span className="ams-brandkit-empty-icon"><Palette size={25} /></span>
          <h2>{search ? "No matching Brand Kits" : "Create your first Brand Kit"}</h2>
          <p>{search ? "Try a different search term." : "Add your brand identity, choose your colors and fonts, and keep everything ready for future projects."}</p>
          {!search && <button className="ams-brandkit-primary" type="button" onClick={openCreate}><Plus size={16} /> Create your first Brand Kit</button>}
        </div>
      ) : (
        <div className="ams-brandkit-grid">
          {filteredItems.map((item) => (
            <article className="ams-brandkit-card" key={item.id}>
              <div className="ams-brandkit-card-preview" style={{ background: item.colors.background, color: item.colors.text }}>
                {item.logoUrl ? <img src={item.logoUrl} alt={`${item.brandName} logo`} /> : <span className="ams-brandkit-logo-fallback">{item.brandName.slice(0, 2).toUpperCase()}</span>}
                <div><strong>{item.brandName}</strong><small>{item.tagline || "Your brand tagline"}</small></div>
                {item.isDefault && <span className="ams-brandkit-default"><Star size={12} fill="currentColor" /> DEFAULT</span>}
                <div className="ams-brandkit-swatches">{COLOR_FIELDS.slice(0, 4).map(({ key }) => <i key={key} style={{ background: item.colors[key] }} />)}</div>
              </div>
              <div className="ams-brandkit-card-body">
                <div className="ams-brandkit-card-title"><div><strong>{item.name}</strong><small>{item.websiteUrl || "No website added"}</small></div><span className="ams-brandkit-date">{new Date(item.updatedAt).toLocaleDateString()}</span></div>
                <div className="ams-brandkit-card-actions">
                  <button type="button" onClick={() => openEdit(item)}>Edit</button>
                  {!item.isDefault && <button type="button" disabled={busyId === item.id} onClick={() => void makeDefault(item)}><Star size={13} /> Set default</button>}
                  <button type="button" aria-label={`Duplicate ${item.name}`} disabled={busyId === item.id} onClick={() => void duplicate(item)}><Copy size={14} /></button>
                  <button type="button" className="ams-brandkit-delete" aria-label={`Delete ${item.name}`} disabled={busyId === item.id} onClick={() => void remove(item)}><Trash2 size={14} /></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {editorMode && (
        <div className="ams-brandkit-overlay" onMouseDown={() => { if (!saving) setEditorMode(null); }}>
          <form className="ams-brandkit-editor" onSubmit={submit} onMouseDown={(event) => event.stopPropagation()}>
            <div className="ams-brandkit-editor-head"><div><span className="ams-brandkit-eyebrow"><Palette size={13} /> BRAND SETTINGS</span><h2>{editorMode === "edit" ? "Edit Brand Kit" : "Create Brand Kit"}</h2><p>Save the details you want to reuse across your creative work.</p></div><button type="button" className="ams-brandkit-close" onClick={() => setEditorMode(null)} aria-label="Close editor"><X size={18} /></button></div>

            <div className="ams-brandkit-form-grid">
              <label>Brand Kit name<input value={form.name} onChange={(event) => updateField("name", event.target.value)} placeholder="e.g. My YouTube Brand" maxLength={80} required /></label>
              <label>Brand name<input value={form.brandName} onChange={(event) => updateField("brandName", event.target.value)} placeholder="e.g. Studio North" maxLength={120} required /></label>
              <label>Tagline<input value={form.tagline} onChange={(event) => updateField("tagline", event.target.value)} placeholder="Your brand's short message" maxLength={180} /></label>
              <label>Website URL<input value={form.websiteUrl} onChange={(event) => updateField("websiteUrl", event.target.value)} placeholder="https://yourwebsite.com" /></label>
              <label className="ams-brandkit-full">Logo URL<input value={form.logoUrl} onChange={(event) => updateField("logoUrl", event.target.value)} placeholder="https://... (logo upload will be connected later)" /></label>
              <label className="ams-brandkit-full">Brand description<textarea value={form.description} onChange={(event) => updateField("description", event.target.value)} placeholder="What does your brand create?" rows={3} maxLength={1000} /></label>
            </div>

            <div className="ams-brandkit-form-section"><div><Palette size={16} /><strong>Brand Colors</strong></div><div className="ams-brandkit-color-grid">{COLOR_FIELDS.map(({ key, label }) => <label key={key}><span>{label}</span><span className="ams-brandkit-color-input"><input type="color" value={form.colors[key]} onChange={(event) => updateColor(key, event.target.value)} /><code>{form.colors[key].toUpperCase()}</code></span></label>)}</div></div>

            <div className="ams-brandkit-form-section"><div><Type size={16} /><strong>Typography</strong></div><div className="ams-brandkit-form-grid">{(["heading", "body", "accent"] as const).map((key) => <label key={key}>{key === "heading" ? "Heading font" : key === "body" ? "Body font" : "Accent font"}<select value={form.fonts[key]} onChange={(event) => updateFont(key, event.target.value)}>{FONT_OPTIONS.map((font) => <option key={font} value={font}>{font}</option>)}</select></label>)}</div></div>

            <label className="ams-brandkit-default-check"><input type="checkbox" checked={form.isDefault} onChange={(event) => updateField("isDefault", event.target.checked)} /> Set as my default Brand Kit</label>

            <div className="ams-brandkit-live-preview" style={{ background: form.colors.background, color: form.colors.text }}>
              {form.logoUrl ? <img src={form.logoUrl} alt="Brand logo preview" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : <span>{(form.brandName || "BR").slice(0, 2).toUpperCase()}</span>}
              <div><small>LIVE BRAND PREVIEW</small><strong style={{ fontFamily: form.fonts.heading }}>{form.brandName || "Your Brand Name"}</strong><p style={{ fontFamily: form.fonts.body }}>{form.tagline || "Your tagline appears here"}</p></div>
              <div className="ams-brandkit-preview-colors">{COLOR_FIELDS.slice(0, 4).map(({ key }) => <i key={key} style={{ background: form.colors[key] }} />)}</div>
            </div>

            <div className="ams-brandkit-editor-actions"><button type="button" className="ams-brandkit-secondary" onClick={() => setEditorMode(null)} disabled={saving}>Cancel</button><button type="submit" className="ams-brandkit-primary" disabled={saving}><Save size={15} /> {saving ? "Saving..." : editorMode === "edit" ? "Save Changes" : "Create Brand Kit"}</button></div>
          </form>
        </div>
      )}

      {notice && <div className="ams-brandkit-toast"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss notification"><X size={14} /></button></div>}
    </section>
  );
}

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Play,
  Plus,
  Search,
  LayoutDashboard,
  FolderOpen,
  LayoutTemplate,
  Settings,
  CircleHelp,
  Film,
  Monitor,
  Smartphone,
  Square,
  X,
  ChevronDown,
  Sparkles,
  ArrowUpRight,
  Sun,
  Moon,
  LogOut,
  UserRound,
  Bell,
  Layers,
  Image,
  Palette,
  Clapperboard,
  Clock3,
  Menu,
  Check,
  HardDrive,
  History,
} from "lucide-react";
import { authClient } from "../../services/authClient";
import { projectsApi, type StudioProject } from "../../services/projectsApi";
import UpgradePlansPage from "../UpgradePlansPage/UpgradePlansPage";
import BrandKitPage from "../BrandKitPage/BrandKitPage";
import SettingsPage from "../SettingsPage/SettingsPage";
import SupportPage from "../SupportPage/SupportPage";
import "./DashboardPage.css";

type Theme = "dark" | "light";
type AccountUser = { name?: string | null; email?: string | null; image?: string | null };
type ProjectType = "video" | "design" | "gif";
type CreationCategory = ProjectType | "all";
type ProjectFormat = {
  code: string;
  projectType: ProjectType;
  title: string;
  description: string;
  aspectRatio: "16:9" | "9:16" | "1:1" | "4:5" | "4:3" | "custom";
  width: number;
  height: number;
  frameRate: number;
  custom?: boolean;
};

const VIDEO_FORMATS: ProjectFormat[] = [
  { code: "landscape-video", projectType: "video", title: "Landscape Video", description: "YouTube videos, presentations and widescreen stories.", aspectRatio: "16:9", width: 1920, height: 1080, frameRate: 30 },
  { code: "reels", projectType: "video", title: "Instagram Reels", description: "Vertical videos for Instagram and other social platforms.", aspectRatio: "9:16", width: 1080, height: 1920, frameRate: 30 },
  { code: "youtube-shorts", projectType: "video", title: "YouTube Shorts", description: "Short-form vertical videos for YouTube.", aspectRatio: "9:16", width: 1080, height: 1920, frameRate: 30 },
  { code: "square-video", projectType: "video", title: "Square Video", description: "Square videos for social feeds and promotions.", aspectRatio: "1:1", width: 1080, height: 1080, frameRate: 30 },
  { code: "promo-video", projectType: "video", title: "Promotional Video", description: "Product promos, announcements and ads.", aspectRatio: "4:5", width: 1080, height: 1350, frameRate: 30 },
  { code: "gif-animation", projectType: "gif", title: "GIF Animation", description: "Create short looping motion graphics.", aspectRatio: "1:1", width: 800, height: 800, frameRate: 24 },
  { code: "custom-video", projectType: "video", title: "Custom Video Size", description: "Set your own canvas dimensions.", aspectRatio: "custom", width: 1920, height: 1080, frameRate: 30, custom: true },
];

const DESIGN_FORMATS: ProjectFormat[] = [
  { code: "youtube-thumbnail", projectType: "design", title: "YouTube Thumbnail", description: "Eye-catching 16:9 video thumbnails.", aspectRatio: "16:9", width: 1280, height: 720, frameRate: 30 },
  { code: "instagram-post", projectType: "design", title: "Instagram Post", description: "Square posts for your social feed.", aspectRatio: "1:1", width: 1080, height: 1080, frameRate: 30 },
  { code: "instagram-story", projectType: "design", title: "Instagram Story", description: "Vertical stories and social announcements.", aspectRatio: "9:16", width: 1080, height: 1920, frameRate: 30 },
  { code: "poster-flyer", projectType: "design", title: "Poster / Flyer", description: "Promotional posters, flyers and event artwork.", aspectRatio: "4:5", width: 1080, height: 1350, frameRate: 30 },
  { code: "youtube-banner", projectType: "design", title: "YouTube Banner", description: "Channel art and cover graphics.", aspectRatio: "16:9", width: 2560, height: 1440, frameRate: 30 },
  { code: "invitation-card", projectType: "design", title: "Invitation / Card", description: "Invitations, announcements and greeting cards.", aspectRatio: "4:5", width: 1080, height: 1350, frameRate: 30 },
  { code: "custom-design", projectType: "design", title: "Custom Design Size", description: "Create a canvas with your own dimensions.", aspectRatio: "custom", width: 1080, height: 1080, frameRate: 30, custom: true },
];

const ALL_FORMATS: ProjectFormat[] = [...VIDEO_FORMATS, ...DESIGN_FORMATS];

function dateValue(value?: string | null) {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatDate(value?: string | null) {
  const timestamp = dateValue(value);
  if (!timestamp) return "Not available";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(timestamp);
}

function formatRelativeDate(value?: string | null) {
  const timestamp = dateValue(value);
  if (!timestamp) return "No activity yet";
  const difference = timestamp - Date.now();
  const minutes = Math.round(difference / 60000);
  const hours = Math.round(difference / 3600000);
  const days = Math.round(difference / 86400000);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
  if (Math.abs(hours) < 24) return formatter.format(hours, "hour");
  if (Math.abs(days) < 30) return formatter.format(days, "day");
  return formatDate(value);
}


export default function DashboardPage() {
  const [activeSection, setActiveSection] = useState<"workspace" | "upgrade" | "brand" | "settings" | "support">("workspace");
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectSaving, setProjectSaving] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem("ams-dashboard-theme") === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });
  const [user, setUser] = useState<AccountUser | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [formatPickerOpen, setFormatPickerOpen] = useState(false);
  const [creationCategory, setCreationCategory] = useState<CreationCategory>("all");
  const [selectedFormat, setSelectedFormat] = useState<ProjectFormat | null>(null);
  const [customWidth, setCustomWidth] = useState(1920);
  const [customHeight, setCustomHeight] = useState(1080);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [selectedProject, setSelectedProject] = useState<StudioProject | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [projectName, setProjectName] = useState("");
  const [aspect, setAspect] = useState("16:9");
  const [resolution, setResolution] = useState("1920 × 1080");
  const [fps, setFps] = useState(30);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { localStorage.setItem("ams-dashboard-theme", theme); } catch { /* storage may be unavailable */ }
  }, [theme]);

  useEffect(() => {
    let active = true;
    authClient.getSession()
      .then(({ data }) => {
        const account = data?.user as AccountUser | undefined;
        if (active && account) setUser(account);
      })
      .catch((error) => console.error("Could not load account details:", error));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setProjectsLoading(true);
    projectsApi.list()
      .then((items) => {
        if (active) setProjects(items);
      })
      .catch((error) => {
        console.error("Could not load projects:", error);
        if (active) {
          setNotice(error instanceof Error ? error.message : "Could not load projects.");
        }
      })
      .finally(() => {
        if (active) setProjectsLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProfileOpen(false);
        setModalOpen(false);
        setFormatPickerOpen(false);
        setSelectedProject(null);
        setMobileNavOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onEscape);
    };
  }, []);

  const name = user?.name || user?.email?.split("@")[0] || "Creator";
  const firstName = name.trim().split(/\s+/)[0] || "Creator";
  const initials = name.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("") || "AM";
  const sortedProjects = [...projects].sort((a, b) => dateValue(b.updatedAt) - dateValue(a.updatedAt));
  const visibleProjects = sortedProjects.filter((project) => project.name.toLowerCase().includes(search.toLowerCase()));
  const activeProjects = projects.filter((project) => project.status !== "archived" && project.status !== "deleted");
  const continueProjects = activeProjects.slice(0, 3);
  const lastEditedProject = sortedProjects[0];
  const activityItems = sortedProjects.slice(0, 5).map((project) => {
    const created = dateValue(project.createdAt);
    const updated = dateValue(project.updatedAt);
    const wasUpdated = updated > created + 60_000;
    return {
      id: project.id,
      title: wasUpdated ? `Updated “${project.name}”` : `Created “${project.name}”`,
      detail: `${project.width} × ${project.height} · ${project.frameRate} FPS`,
      date: project.updatedAt || project.createdAt,
      kind: wasUpdated ? "updated" : "created",
    };
  });

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 4200);
  };

  const startProject = (category: ProjectType | undefined = undefined, formatCode?: string) => {
    setMobileNavOpen(false);
    setProjectName("");
    if (formatCode) {
      const preset = ALL_FORMATS.find((item) => item.code === formatCode);
      if (preset) {
        chooseFormat(preset);
        return;
      }
    }
    setCreationCategory(category ?? "all");
    setFormatPickerOpen(true);
  };

  const chooseFormat = (preset: ProjectFormat) => {
    setSelectedFormat(preset);
    setCreationCategory(preset.projectType);
    setAspect(preset.aspectRatio);
    setResolution(`${preset.width} × ${preset.height}`);
    setFps(preset.frameRate);
    setCustomWidth(preset.width);
    setCustomHeight(preset.height);
    setProjectName("");
    setFormatPickerOpen(false);
    setModalOpen(true);
  };

  const launchProjectEditor = (projectId: string) => {
    setSelectedProject(null);
    window.history.pushState({}, "", `/editor/${encodeURIComponent(projectId)}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  const openProjectDetails = async (project: StudioProject) => {
    setDetailsLoading(true);
    setSelectedProject(project);
    try {
      const latest = await projectsApi.get(project.id);
      setSelectedProject(latest);
      setProjects((current) => current.map((item) => item.id === latest.id ? latest : item));
    } catch (error) {
      console.error("Could not load project details:", error);
      showNotice(error instanceof Error ? error.message : "Could not load project details.");
    } finally {
      setDetailsLoading(false);
    }
  };

  const createProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!projectName.trim() || projectSaving) return;

    const [presetWidth, presetHeight] = resolution.split("×").map((value) => Number(value.trim()));
    const width = selectedFormat?.custom ? customWidth : presetWidth;
    const height = selectedFormat?.custom ? customHeight : presetHeight;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 8192 || height > 8192) {
      showNotice("Canvas width and height must be between 1 and 8192 pixels.");
      return;
    }

    try {
      setProjectSaving(true);
      const created = await projectsApi.create({
        name: projectName.trim(),
        aspectRatio: aspect as "16:9" | "9:16" | "1:1" | "4:5" | "4:3" | "custom",
        width,
        height,
        frameRate: fps,
        projectType: selectedFormat?.projectType ?? "video",
        formatCode: selectedFormat?.code ?? "landscape-video",
      });
      setProjects((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setModalOpen(false);
      setProjectName("");
      if (created.projectType === "video") {
        // APNI_VIDEO_STUDIO_MVP_V1: Open newly created video projects directly in Video Studio.
        window.history.pushState({}, "", `/editor/${encodeURIComponent(created.id)}`);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
      showNotice("Project saved to your Neon workspace.");
    } catch (error) {
      console.error("Create project failed:", error);
      showNotice(error instanceof Error ? error.message : "Could not save project.");
    } finally {
      setProjectSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      setLogoutLoading(true);
      const result = await authClient.signOut();
      if (result?.error) throw new Error(result.error.message || "Sign out failed.");
      window.location.replace("/");
    } catch (error) {
      setLogoutLoading(false);
      showNotice(error instanceof Error ? error.message : "Could not sign out. Please try again.");
    }
  };

  const nav: Array<{ label: string; icon: typeof LayoutDashboard; active?: boolean; action: () => void }> = [
    { label: "My Workspace", icon: LayoutDashboard, active: activeSection === "workspace", action: () => { setActiveSection("workspace"); setMobileNavOpen(false); setSearch(""); window.scrollTo({ top: 0, behavior: "smooth" }); } },
    { label: "Create Project", icon: Plus, action: () => startProject() },
    { label: "Templates", icon: LayoutTemplate, action: () => showNotice("The template library is planned for a later update.") },
    { label: "My Projects", icon: FolderOpen, action: () => { setActiveSection("workspace"); setSearch(""); setMobileNavOpen(false); window.setTimeout(() => document.getElementById("recent-projects")?.scrollIntoView({ behavior: "smooth" }), 0); } },
    { label: "Media Library", icon: Image, active: activeSection === "upgrade", action: () => { setActiveSection("upgrade"); setMobileNavOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); } },
    { label: "Brand Kit", icon: Palette, active: activeSection === "brand", action: () => { setActiveSection("brand"); setMobileNavOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); } },
  ];

  return (
    <div className={`ams-dashboard ${theme === "light" ? "ams-light" : "ams-dark"}`}>
      <div className="ams-ambient" aria-hidden="true">
        <span className="ams-ambient-orb orb-a" />
        <span className="ams-ambient-orb orb-b" />
        <span className="ams-ambient-orb orb-c" />
      </div>

      {mobileNavOpen && <button className="ams-mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}

      <aside className={`ams-sidebar ${mobileNavOpen ? "ams-sidebar-open" : ""}`}>
        <a href="#dashboard" className="ams-brand">
          <span className="ams-brand-mark"><Play size={18} fill="currentColor" /></span>
          <span className="ams-brand-copy">Apni<span>Motion</span><small>CREATIVE STUDIO</small></span>
        </a>

        <div className="ams-workspace-switcher">
          <span className="ams-workspace-avatar">A</span>
          <span className="ams-workspace-copy"><strong>My Workspace</strong><small>Personal workspace</small></span>
          <ChevronDown size={15} />
        </div>

        <span className="ams-side-label">WORKSPACE</span>
        <nav className="ams-side-nav" aria-label="Workspace navigation">
          {nav.map(({ label, icon: Icon, active, action }) => (
            <button key={label} className={`ams-side-link ${active ? "is-active" : ""}`} onClick={action}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {label === "My Projects" && <small>{projects.length}</small>}
            </button>
          ))}
        </nav>

        <span className="ams-side-label ams-preferences-label">PREFERENCES</span>
        <nav className="ams-side-nav">
          <button className={`ams-side-link ${activeSection === "settings" ? "is-active" : ""}`} onClick={() => { setActiveSection("settings"); setMobileNavOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Settings size={18} /><span>Settings</span></button>
          <button className={`ams-side-link ${activeSection === "support" ? "is-active" : ""}`} onClick={() => { setActiveSection("support"); setMobileNavOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}><CircleHelp size={18} /><span>Help & Support</span></button>
        </nav>

        <div className="ams-sidebar-bottom">
          <div className="ams-upgrade-card">
            <span className="ams-upgrade-icon"><Sparkles size={19} /></span>
            <strong>Make room for big ideas.</strong>
            <p>Start with a blank canvas and build your next visual story.</p>
            <button onClick={() => startProject()}>Create a project <ArrowUpRight size={14} /></button>
          </div>
          <div className="ams-sidebar-foot"><span className="ams-online-dot" /> Studio workspace <span>v0.1</span></div>
        </div>
      </aside>

      <main className="ams-main" id="dashboard">
        <header className="ams-topbar">
          <div className="ams-topbar-left">
            <button className="ams-mobile-menu" onClick={() => setMobileNavOpen((value) => !value)} aria-label="Open navigation"><Menu size={19} /></button>
            <div className="ams-breadcrumb"><span>Workspace</span><b>/</b><strong>{{ workspace: "My Workspace", upgrade: "Upgrade to Pro", brand: "Brand Kit", settings: "Settings", support: "Help & Support" }[activeSection]}</strong></div>
          </div>
          <div className="ams-topbar-actions">
            <label className="ams-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects, templates..." /><kbd>⌘ K</kbd></label>
            <button className="ams-new-project" onClick={() => startProject()}><Plus size={17} /> <span>New Project</span></button>
            <button className="ams-icon-button" aria-label="Notifications" onClick={() => showNotice("You are all caught up. Notifications will appear here.")}><Bell size={18} /><i /></button>
            <button className="ams-icon-button ams-theme-button" aria-label="Toggle light and dark theme" title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} onClick={() => setTheme((value) => value === "dark" ? "light" : "dark")}>{theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}</button>
            <div className="ams-profile-wrap" ref={profileRef}>
              <button className={`ams-profile-trigger ${profileOpen ? "is-open" : ""}`} onClick={() => setProfileOpen((value) => !value)} aria-expanded={profileOpen} aria-label="Open account menu">
                {user?.image ? <img src={user.image} alt="Profile" /> : <span className="ams-profile-initials">{initials}</span>}
                <ChevronDown size={14} />
              </button>
              {profileOpen && (
                <div className="ams-profile-menu">
                  <div className="ams-profile-summary">
                    {user?.image ? <img src={user.image} alt="" /> : <span className="ams-profile-initials">{initials}</span>}
                    <div><strong>{name}</strong><small>{user?.email || "Signed-in account"}</small></div>
                  </div>
                  <div className="ams-menu-divider" />
                  <button onClick={() => { setProfileOpen(false); setActiveSection("settings"); window.scrollTo({ top: 0, behavior: "smooth" }); }}><UserRound size={16} /> Account settings</button>
                  <button onClick={() => { setTheme((value) => value === "dark" ? "light" : "dark"); setProfileOpen(false); }}>{theme === "dark" ? <Sun size={16} /> : <Moon size={16} />} Switch to {theme === "dark" ? "light" : "dark"} mode</button>
                  <div className="ams-menu-divider" />
                  <button className="ams-logout" onClick={handleLogout} disabled={logoutLoading}><LogOut size={16} /> {logoutLoading ? "Signing out..." : "Sign out"}</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="ams-content">
          {activeSection === "upgrade" ? (
            <UpgradePlansPage onBack={() => setActiveSection("workspace")} />
          ) : activeSection === "brand" ? (
            <BrandKitPage onBack={() => setActiveSection("workspace")} />
          ) : activeSection === "settings" ? (
            <SettingsPage user={user} theme={theme} onThemeChange={setTheme} onLogout={handleLogout} onBack={() => setActiveSection("workspace")} />
          ) : activeSection === "support" ? (
            <SupportPage onBack={() => setActiveSection("workspace")} />
          ) : (
            <>
          <section className="ams-main-grid">
            <div className="ams-primary-column">
              <section className="ams-create-hub">
                <div className="ams-create-hub-heading">
                  <div>
                    <span className="ams-section-kicker">YOUR CREATIVE SPACE</span>
                    <h1>Welcome back, <em>{firstName}.</em></h1>
                    <p>What would you like to create today?</p>
                  </div>
                  <span className="ams-create-hub-note"><Sparkles size={14} /> One studio. Every idea.</span>
                </div>
                <div className="ams-create-mode-grid">
                  <button type="button" className="ams-create-mode-card ams-video-mode" onClick={() => startProject("video")}>
                    <span className="ams-mode-card-glow" />
                    <span className="ams-mode-copy">
                      <span className="ams-mode-eyebrow"><Film size={13} /> VIDEO STUDIO</span>
                      <strong>Create a video</strong>
                      <small>Make videos, reels, shorts, promotional ads and GIFs.</small>
                      <span className="ams-mode-cta">Explore video formats <ArrowUpRight size={15} /></span>
                    </span>
                    <span className="ams-mode-visual ams-video-visual" aria-hidden="true">
                      <span className="ams-visual-frame frame-back" />
                      <span className="ams-visual-frame frame-front"><i /><b>YOUR STORY<br /><em>IN MOTION</em></b><small>00:12 / 00:30</small></span>
                      <span className="ams-visual-timeline"><i /><i /><i /><b /></span>
                      <span className="ams-visual-play"><Play size={15} fill="currentColor" /></span>
                    </span>
                  </button>
                  <button type="button" className="ams-create-mode-card ams-design-mode" onClick={() => startProject("design")}>
                    <span className="ams-mode-card-glow" />
                    <span className="ams-mode-copy">
                      <span className="ams-mode-eyebrow"><Palette size={13} /> DESIGN STUDIO</span>
                      <strong>Create a design</strong>
                      <small>Design thumbnails, social posts, posters, banners and more.</small>
                      <span className="ams-mode-cta">Explore design formats <ArrowUpRight size={15} /></span>
                    </span>
                    <span className="ams-mode-visual ams-design-visual" aria-hidden="true">
                      <span className="ams-design-sheet sheet-back"><i /><i /><i /></span>
                      <span className="ams-design-sheet sheet-front"><small>CREATIVE<br />IDEAS</small><b>MAKE IT<br /><em>MATTER.</em></b><i /></span>
                      <span className="ams-design-sticker">Aa</span>
                    </span>
                  </button>
                </div>
                <div className="ams-create-hub-footer"><span><Check size={13} /> Shared elements and Brand Kit</span><span><Check size={13} /> Video and image projects in one workspace</span></div>
              </section>

              <section className="ams-workspace-stats" aria-label="Workspace overview">
                <article className="ams-stat-card">
                  <span className="ams-stat-icon stat-violet"><FolderOpen size={18} /></span>
                  <div><small>Total Projects</small><strong>{projectsLoading ? "—" : projects.length}</strong><span>Saved in your workspace</span></div>
                </article>
                <article className="ams-stat-card">
                  <span className="ams-stat-icon stat-cyan"><Layers size={18} /></span>
                  <div><small>Active Projects</small><strong>{projectsLoading ? "—" : activeProjects.length}</strong><span>Not archived</span></div>
                </article>
                <article className="ams-stat-card">
                  <span className="ams-stat-icon stat-pink"><History size={18} /></span>
                  <div><small>Last Edited</small><strong className="ams-stat-date">{projectsLoading ? "—" : lastEditedProject ? formatRelativeDate(lastEditedProject.updatedAt) : "No activity"}</strong><span>{lastEditedProject ? lastEditedProject.name : "Your next project starts here"}</span></div>
                </article>
                <article className="ams-stat-card ams-storage-stat">
                  <span className="ams-stat-icon stat-amber"><HardDrive size={18} /></span>
                  <div><small>Storage Used</small><strong className="ams-stat-date">Not available</strong><span>Storage tracking starts with Media Library</span></div>
                </article>
              </section>

              <section className="ams-continue-section">
                <div className="ams-section-heading">
                  <div><span className="ams-section-kicker">PICK UP WHERE YOU LEFT OFF</span><h2>Continue Working</h2><p>Open a project to view its details and current settings.</p></div>
                  <button onClick={() => { setSearch(""); document.getElementById("recent-projects")?.scrollIntoView({ behavior: "smooth" }); }}>All projects <ArrowUpRight size={14} /></button>
                </div>
                {projectsLoading ? (
                  <div className="ams-continue-empty"><Clock3 size={18} /><span>Loading your workspace...</span></div>
                ) : continueProjects.length === 0 ? (
                  <div className="ams-empty-projects"><div className="ams-empty-icon"><FolderOpen size={25} /></div><div><strong>No active projects yet</strong><p>Create a project and it will appear here for quick access.</p></div><button onClick={() => startProject()}><Plus size={15} /> New Project</button></div>
                ) : (
                  <div className="ams-continue-grid">
                    {continueProjects.map((project, index) => (
                      <button type="button" className="ams-continue-card" key={project.id} onClick={() => openProjectDetails(project)}>
                        <span className={`ams-continue-thumb thumb-${index % 4}`}>{project.projectType === "design" ? <Image size={22} /> : project.projectType === "gif" ? <Sparkles size={22} /> : <Film size={22} />}<small>{project.aspectRatio}</small></span>
                        <span className="ams-continue-copy"><strong>{project.name}</strong><small>{project.width} × {project.height} · {project.frameRate} FPS</small><small className="ams-continue-updated">Edited {formatRelativeDate(project.updatedAt)}</small></span>
                        <ArrowUpRight size={15} />
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="ams-recent-section" id="recent-projects">
                <div className="ams-section-heading"><div><span className="ams-section-kicker">YOUR PROJECT LIBRARY</span><h2>Recent Projects</h2><p>Your latest saved projects, synced with your Neon account.</p></div><button onClick={() => setSearch("")}>Clear search <X size={14} /></button></div>
                {projectsLoading ? (
                  <div className="ams-empty-projects"><div className="ams-empty-icon"><Clock3 size={25} /></div><div><strong>Loading your projects...</strong><p>Syncing your workspace with Neon.</p></div></div>
                ) : visibleProjects.length === 0 ? (
                  <div className="ams-empty-projects"><div className="ams-empty-icon"><FolderOpen size={25} /></div><div><strong>{search ? "No projects match your search" : "Your canvas is waiting"}</strong><p>{search ? "Try another project name." : "Create your first project to see it appear here."}</p></div><button onClick={() => startProject()}><Plus size={15} /> New Project</button></div>
                ) : (
                  <div className="ams-project-grid">
                    {visibleProjects.map((project, index) => (
                      <article className="ams-project-card" key={project.id} style={{ animationDelay: `${index * 65}ms` }} role="button" tabIndex={0} aria-label={`Open details for ${project.name}`} onClick={() => openProjectDetails(project)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openProjectDetails(project); } }}>
                        <div className={`ams-project-thumb thumb-${index % 4}`}><div className="ams-thumb-orbit" />{project.projectType === "design" ? <Image size={30} /> : project.projectType === "gif" ? <Sparkles size={30} /> : <Film size={30} />}<span>{project.aspectRatio}</span><small className="ams-project-type-label">{(project.projectType || "video").toUpperCase()}</small><span className="ams-project-open-indicator" aria-hidden="true"><ArrowUpRight size={15} /></span></div>
                        <div className="ams-project-info"><strong>{project.name}</strong><small>{project.width} × {project.height} · {project.frameRate} FPS</small></div>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <section className="ams-activity-section">
                <div className="ams-section-heading compact"><div><span className="ams-section-kicker">YOUR WORKSPACE HISTORY</span><h2>Recent Activity</h2><p>Recent project activity based on saved project records.</p></div></div>
                {projectsLoading ? (
                  <div className="ams-activity-empty">Loading recent activity...</div>
                ) : activityItems.length === 0 ? (
                  <div className="ams-activity-empty">Your project activity will appear here after you create a project.</div>
                ) : (
                  <div className="ams-activity-list">
                    {activityItems.map((item) => (
                      <div className="ams-activity-row" key={item.id}>
                        <span className={`ams-activity-dot ${item.kind}`}><History size={14} /></span>
                        <span className="ams-activity-copy"><strong>{item.title}</strong><small>{item.detail}</small></span>
                        <time dateTime={item.date}>{formatRelativeDate(item.date)}</time>
                      </div>
                    ))}
                  </div>
                )}
                <p className="ams-data-note">Activity is derived from project creation and update timestamps. A full event history can be added later.</p>
              </section>
            </div>

            <aside className="ams-right-column">
              <section className="ams-workspace-card">
                <div className="ams-workspace-card-head"><span className="ams-workspace-symbol"><Sparkles size={18} /></span><div><strong>{name}</strong><small>Personal creative space</small></div><span className="ams-status-pill">ACTIVE</span></div>
                <div className="ams-workspace-card-body"><span>YOUR CREATIVE FLOW</span><strong>Start with an idea.<br />Shape it frame by frame.</strong><p>{projects.length ? `${projects.length} saved project${projects.length === 1 ? "" : "s"} in your workspace.` : "Your workspace is ready for your first project."}</p><button onClick={() => startProject()}>Create a project <ArrowUpRight size={14} /></button></div>
                <div className="ams-workspace-card-foot"><span><Check size={13} /> Account connected</span><span><Check size={13} /> Studio ready</span></div>
              </section>

              <section className="ams-recent-templates-card">
                <div className="ams-right-heading"><span className="ams-right-heading-icon"><LayoutTemplate size={17} /></span><h2>Recently Used Templates</h2></div>
                <div className="ams-template-placeholder"><span><LayoutTemplate size={19} /></span><strong>No templates used yet</strong><p>Templates you use will appear here for faster access.</p><small>Template Library is the next workspace module.</small></div>
              </section>

              <section className="ams-quick-create-card">
                <div className="ams-right-heading"><span className="ams-right-heading-icon"><Clapperboard size={17} /></span><h2>Quick Create</h2></div>
                <p className="ams-right-subtitle">Choose a canvas format to begin.</p>
                <div className="ams-quick-list">
                  <button onClick={() => startProject("video", "landscape-video")}><span className="quick-format-icon format-youtube"><Monitor size={19} /></span><span><strong>Landscape Video</strong><small>16:9 · 1920 × 1080</small></span><ArrowUpRight size={16} /></button>
                  <button onClick={() => startProject("video", "reels")}><span className="quick-format-icon format-reels"><Smartphone size={19} /></span><span><strong>Instagram Reels</strong><small>9:16 · 1080 × 1920</small></span><ArrowUpRight size={16} /></button>
                  <button onClick={() => startProject("design", "youtube-thumbnail")}><span className="quick-format-icon format-square"><Image size={19} /></span><span><strong>YouTube Thumbnail</strong><small>16:9 · 1280 × 720</small></span><ArrowUpRight size={16} /></button>
                  <button onClick={() => startProject("design", "instagram-post")}><span className="quick-format-icon format-portrait"><Square size={19} /></span><span><strong>Instagram Post</strong><small>1:1 · 1080 × 1080</small></span><ArrowUpRight size={16} /></button>
                </div>
              </section>

              <section className="ams-start-card"><span className="ams-start-card-icon"><Sparkles size={19} /></span><div><strong>Small details. Big impact.</strong><p>Build a composition, animate its elements and refine the result on your timeline.</p></div><button onClick={() => startProject()}>Open a blank canvas <ArrowUpRight size={14} /></button></section>
            </aside>
          </section>

          <footer className="ams-footer"><span>© {new Date().getFullYear()} Apni Motion Studio</span><span>Designed for creators who care about every frame.</span></footer>
            </>
          )}
        </div>
      </main>

      {notice && <div className="ams-toast"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss"><X size={14} /></button></div>}

      {selectedProject && (
        <div className="ams-modal-overlay" onMouseDown={() => { if (!detailsLoading) setSelectedProject(null); }}>
          <section className="ams-project-details-modal" role="dialog" aria-modal="true" aria-labelledby="ams-project-details-title" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="ams-modal-close" onClick={() => setSelectedProject(null)} aria-label="Close project details"><X size={18} /></button>
            <span className="ams-section-kicker"><FolderOpen size={13} /> PROJECT DETAILS</span>
            <h2 id="ams-project-details-title">{selectedProject.name}</h2>
            <p>Project information from your saved workspace.</p>
            {detailsLoading ? <div className="ams-details-loading">Refreshing project details...</div> : (
              <>
                <div className="ams-details-preview"><Film size={31} /><span>{selectedProject.aspectRatio}</span></div>
                <div className="ams-details-grid">
                  <div><small>Resolution</small><strong>{selectedProject.width} × {selectedProject.height}</strong></div>
                  <div><small>Frame Rate</small><strong>{selectedProject.frameRate} FPS</strong></div>
                  <div><small>Creation Type</small><strong className="ams-status-text">{selectedProject.projectType || "video"} · {selectedProject.formatCode || "landscape-video"}</strong></div><div><small>Status</small><strong className="ams-status-text">{selectedProject.status}</strong></div>
                  <div><small>Created</small><strong>{formatDate(selectedProject.createdAt)}</strong></div>
                  <div><small>Last Modified</small><strong>{formatDate(selectedProject.updatedAt)}</strong></div>
                  <div><small>Last Opened</small><strong>{formatDate(selectedProject.lastOpenedAt)}</strong></div>
                </div>
                <div className="ams-editor-coming-note"><Sparkles size={16} /><span><strong>{selectedProject.projectType === "design" ? "Design Studio is ready" : "Creative workspace"}</strong><small>{selectedProject.projectType === "design" ? "Open this project in Design Studio to view its canvas and document settings." : "Your project is saved. The dedicated video and GIF editing tools will be added in the next phase."}</small></span></div>
              </>
            )}
            <div className="ams-modal-actions">
              <button type="button" className="ams-cancel-button" onClick={() => setSelectedProject(null)}>Close</button>
              {!detailsLoading && (
                <button
                  type="button"
                  className="ams-new-project"
                  onClick={() => launchProjectEditor(selectedProject.id)}
                >
                  <Play size={15} fill="currentColor" />
                  Open {selectedProject.projectType === "design" ? "Design Studio" : selectedProject.projectType === "gif" ? "GIF Studio" : "Video Studio"}
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {formatPickerOpen && (
        <div className="ams-modal-overlay" onMouseDown={() => setFormatPickerOpen(false)}>
          <section className="ams-format-picker" role="dialog" aria-modal="true" aria-labelledby="ams-format-picker-title" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="ams-modal-close" onClick={() => setFormatPickerOpen(false)} aria-label="Close format picker"><X size={18} /></button>
            <span className="ams-section-kicker"><Sparkles size={13} /> START SOMETHING NEW</span>
            <h2 id="ams-format-picker-title">Choose your creation format</h2>
            <p className="ams-format-picker-intro">Pick a starting canvas. You can name and configure your project next.</p>
            <div className="ams-format-tabs" role="tablist" aria-label="Creation type">
              {(["all", "video", "design", "gif"] as CreationCategory[]).map((category) => (
                <button type="button" role="tab" aria-selected={creationCategory === category} key={category} className={creationCategory === category ? "selected" : ""} onClick={() => setCreationCategory(category)}>
                  {category === "all" ? "All formats" : category === "video" ? "Video" : category === "design" ? "Design" : "GIF"}
                </button>
              ))}
            </div>
            <div className="ams-format-grid">
              {ALL_FORMATS.filter((format) => creationCategory === "all" || format.projectType === creationCategory).map((format, index) => (
                <button type="button" className={`ams-format-card format-card-${format.projectType}`} key={format.code} onClick={() => chooseFormat(format)}>
                  <span className={`ams-format-art format-art-${index % 6}`}>
                    {format.projectType === "design" ? <Image size={23} /> : format.projectType === "gif" ? <Sparkles size={23} /> : format.aspectRatio === "9:16" ? <Smartphone size={23} /> : format.aspectRatio === "1:1" ? <Square size={23} /> : <Monitor size={23} />}
                    <small>{format.aspectRatio === "custom" ? "CUSTOM" : format.aspectRatio}</small>
                  </span>
                  <span className="ams-format-card-copy"><strong>{format.title}</strong><small>{format.width} × {format.height} px</small><span>{format.description}</span></span>
                  <ArrowUpRight size={15} className="ams-format-arrow" />
                </button>
              ))}
            </div>
            <div className="ams-format-picker-foot"><span><Check size={13} /> Video and design projects share your workspace.</span><span>More templates will be added later.</span></div>
          </section>
        </div>
      )}

      {modalOpen && (
        <div className="ams-modal-overlay" onMouseDown={() => setModalOpen(false)}>
          <form className="ams-project-modal" onSubmit={createProject} onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="ams-modal-close" onClick={() => setModalOpen(false)} aria-label="Close"><X size={18} /></button>
            <span className="ams-section-kicker"><Sparkles size={13} /> NEW CREATION</span>
            <h2>Create {selectedFormat?.projectType === "design" ? "a design" : selectedFormat?.projectType === "gif" ? "a GIF" : "a video"}</h2><p>Choose your canvas settings before you start.</p>
            {selectedFormat && <div className="ams-selected-format"><span className="ams-selected-format-icon">{selectedFormat.projectType === "design" ? <Image size={17} /> : selectedFormat.projectType === "gif" ? <Sparkles size={17} /> : <Film size={17} />}</span><span><strong>{selectedFormat.title}</strong><small>{selectedFormat.description}</small></span></div>}
            <label htmlFor="ams-project-name">Project name</label><input id="ams-project-name" value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="Untitled project" autoFocus required maxLength={80} />
            <label>Aspect ratio</label><div className="ams-aspect-options">{["16:9", "9:16", "1:1", "4:5", "custom"].map((value) => <button type="button" key={value} className={aspect === value ? "selected" : ""} onClick={() => setAspect(value)}>{value}</button>)}</div>
            {selectedFormat?.custom ? (
              <div className="ams-modal-row">
                <div><label htmlFor="ams-custom-width">Custom width (px)</label><input id="ams-custom-width" type="number" min={1} max={8192} value={customWidth} onChange={(event) => setCustomWidth(Number(event.target.value))} /></div>
                <div><label htmlFor="ams-custom-height">Custom height (px)</label><input id="ams-custom-height" type="number" min={1} max={8192} value={customHeight} onChange={(event) => setCustomHeight(Number(event.target.value))} /></div>
              </div>
            ) : selectedFormat?.projectType === "design" ? (
              <div><label htmlFor="ams-resolution">Canvas resolution</label><select id="ams-resolution" value={resolution} onChange={(event) => setResolution(event.target.value)}><option>{`${selectedFormat.width} × ${selectedFormat.height}`}</option><option>1920 × 1080</option><option>1080 × 1920</option><option>1080 × 1080</option><option>1080 × 1350</option><option>1280 × 720</option><option>2560 × 1440</option></select></div>
            ) : (
              <div className="ams-modal-row"><div><label htmlFor="ams-resolution">Resolution</label><select id="ams-resolution" value={resolution} onChange={(event) => setResolution(event.target.value)}><option>{selectedFormat ? `${selectedFormat.width} × ${selectedFormat.height}` : "1920 × 1080"}</option><option>1920 × 1080</option><option>1080 × 1920</option><option>1080 × 1080</option><option>1080 × 1350</option><option>1280 × 720</option><option>2560 × 1440</option></select></div><div><label htmlFor="ams-fps">Frame rate</label><select id="ams-fps" value={fps} onChange={(event) => setFps(Number(event.target.value))}><option value={24}>24 FPS</option><option value={30}>30 FPS</option><option value={60}>60 FPS</option></select></div></div>
            )}
            <div className="ams-modal-note">Your project will be saved to your Neon workspace. Open it from Recent Projects to enter its creative workspace.</div>
            <div className="ams-modal-actions"><button type="button" className="ams-cancel-button" onClick={() => setModalOpen(false)}>Cancel</button><button type="submit" className="ams-new-project" disabled={projectSaving}><Plus size={16} /> {projectSaving ? "Saving..." : "Create project"}</button></div>
          </form>
        </div>
      )}
    </div>
  );
}

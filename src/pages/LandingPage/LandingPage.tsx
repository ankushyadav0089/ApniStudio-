import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  Play,
  Search,
  Menu,
  X,
  ArrowRight,
  Type,
  Captions,
  Mic,
  Scissors,
  Sparkles,
  Image as ImageIcon,
  LayoutTemplate,
  Upload,
  Download,
  Film,
  Layers,
  Check,
  Plus,
  Zap,
  ShieldCheck,
  Send,
  FolderOpen,
  Music,
  MousePointer2,
  SlidersHorizontal,
} from "lucide-react";
import "./LandingPage.css";

type LandingPageProps = {
  onGetStarted: () => void;
};

const NAV_LINKS = [
  { label: "Studio", href: "#studio" },
  { label: "Features", href: "#features" },
  { label: "Templates", href: "#templates" },
  { label: "Workflow", href: "#workflow" },
  { label: "Pricing", href: "#pricing" },
];

const FEATURES = [
  { icon: Layers, title: "Multi-track timeline", desc: "Arrange video, audio, text and visual elements across independent tracks." },
  { icon: MousePointer2, title: "Precise canvas control", desc: "Position, scale, rotate and organize every element on your stage." },
  { icon: Zap, title: "Keyframe animation", desc: "Animate properties over time and shape motion with interpolation." },
  { icon: Music, title: "Audio layers", desc: "Bring music, voice and sound effects into the same editing workflow." },
  { icon: Scissors, title: "Transitions & effects", desc: "Build smoother sequences with editable visual treatments and transitions." },
  { icon: FolderOpen, title: "Media library", desc: "Keep project media organized and ready to use in your compositions." },
  { icon: Type, title: "Text & shapes", desc: "Create titles, labels and graphic elements directly on the canvas." },
  { icon: Download, title: "Export workflow", desc: "Prepare your composition for rendering and shareable output." },
];

const TEMPLATE_CATEGORIES = ["All", "Social", "Product", "Typography", "Cinematic"];
const TEMPLATES = [
  { title: "Social Reel Opener", category: "Social", duration: "00:15", theme: "template-violet", label: "VERTICAL VIDEO" },
  { title: "Product Spotlight", category: "Product", duration: "00:20", theme: "template-cyan", label: "PRODUCT MOTION" },
  { title: "Kinetic Typography", category: "Typography", duration: "00:12", theme: "template-pink", label: "TYPE ANIMATION" },
  { title: "Cinematic Title", category: "Cinematic", duration: "00:18", theme: "template-amber", label: "FILM TITLE" },
  { title: "Creator Intro", category: "Social", duration: "00:10", theme: "template-blue", label: "CHANNEL INTRO" },
  { title: "Brand Story", category: "Product", duration: "00:25", theme: "template-green", label: "BRAND SEQUENCE" },
];

const WORKFLOW = [
  { icon: Upload, title: "Bring in your media", desc: "Start with your footage, images, audio and other creative assets." },
  { icon: Layers, title: "Build your composition", desc: "Arrange layers, shape the scene and create your visual structure." },
  { icon: Zap, title: "Animate with precision", desc: "Add keyframes, control timing and refine the movement frame by frame." },
  { icon: Download, title: "Prepare your export", desc: "Review the sequence and prepare the finished composition for output." },
];

const FAQS = [
  { q: "What is Apni Motion Studio?", a: "Apni Motion Studio is a timeline-based creative editor focused on motion graphics, animation and video editing workflows." },
  { q: "Is it an AI text-to-video generator?", a: "No. The core product is a manual creative editor where you control layers, clips, properties and keyframes. AI-assisted tools may be added separately when they are ready." },
  { q: "Can I use it on mobile and desktop?", a: "The landing website is responsive. The editing workspace is being developed with desktop and mobile layouts in mind; individual editor capabilities may vary by device." },
  { q: "Do I need editing experience?", a: "You can start with a new project and build up gradually. The goal is to make the creative workflow understandable while keeping detailed controls available." },
  { q: "Where will my projects be saved?", a: "Projects are designed to be associated with your account and workspace. Cloud storage limits and availability will be clearly described when plans are finalized." },
];

function useScrolled(threshold = 24) {
  const [scrolled, setScrolled] = useState(false);
  const [scrolledDeep, setScrolledDeep] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > threshold);
      setScrolledDeep(window.scrollY > 720);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);

  return { scrolled, scrolledDeep };
}

export default function LandingPage({ onGetStarted }: LandingPageProps) {
  const { scrolled, scrolledDeep } = useScrolled();
  const [navOpen, setNavOpen] = useState(false);
  const [templateFilter, setTemplateFilter] = useState("All");
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const pageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;

    const nodes = root.querySelectorAll<HTMLElement>(".reveal");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      nodes.forEach((node) => node.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -35px 0px" }
    );

    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  const filteredTemplates = templateFilter === "All"
    ? TEMPLATES
    : TEMPLATES.filter((item) => item.category === templateFilter);

  const closeMenu = () => setNavOpen(false);

  return (
    <div className="lp-page" ref={pageRef}>
      <div className="lp-floating-bg" aria-hidden="true">
        <span className="lp-orb lp-orb-violet" />
        <span className="lp-orb lp-orb-cyan" />
        <span className="lp-orb lp-orb-pink" />
        <span className="lp-orb lp-orb-blue" />
        <span className="lp-orb lp-orb-amber" />
        {Array.from({ length: 18 }, (_, index) => (
          <i key={index} className={`lp-light-particle particle-${index + 1}`} />
        ))}
      </div>
      <header className={`lp-header ${scrolled ? "is-scrolled" : ""}`}>
        <a className="lp-logo" href="#home" onClick={closeMenu} aria-label="Apni Motion Studio home">
          <span className="lp-logo-mark"><Play size={17} fill="currentColor" /></span>
          <span className="lp-logo-word">Apni<span>Motion</span><small>STUDIO</small></span>
        </a>

        <nav className={`lp-nav ${navOpen ? "lp-nav-open" : ""}`} aria-label="Main navigation">
          {NAV_LINKS.map((item) => (
            <a key={item.label} href={item.href} onClick={closeMenu}>{item.label}</a>
          ))}
          <div className="lp-mobile-actions">
            <button className="lp-login-button" onClick={() => { closeMenu(); onGetStarted(); }}>Log in</button>
            <button className="lp-start-button" onClick={() => { closeMenu(); onGetStarted(); }}>
              Get started <ArrowRight size={15} />
            </button>
          </div>
        </nav>

        <div className="lp-header-actions">
          <button className="lp-login-button" onClick={onGetStarted}>Log in</button>
          <button className="lp-start-button" onClick={onGetStarted}>
            Get started <ArrowRight size={15} />
          </button>
        </div>

        <button
          className="lp-menu-button"
          onClick={() => setNavOpen((value) => !value)}
          aria-label={navOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={navOpen}
        >
          {navOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
      </header>

      <main>
        <section className="lp-hero" id="home">
          <div className="lp-hero-orb lp-orb-one" />
          <div className="lp-hero-orb lp-orb-two" />
          <div className="lp-hero-content">
            <div className="lp-announcement"><span className="lp-live-dot" /> THE CREATIVE WORKSPACE FOR MOTION</div>
            <h1>Make every frame <span className="lp-gradient-text">mean something.</span></h1>
            <p className="lp-hero-description">
              Design motion graphics, shape visual stories and build animations with a timeline that puts every layer under your control.
            </p>
            <div className="lp-hero-actions">
              <button className="lp-primary-cta" onClick={onGetStarted}>Start creating <ArrowRight size={17} /></button>
              <a className="lp-demo-cta" href="#studio"><span><Play size={13} fill="currentColor" /></span> Explore the studio</a>
            </div>
            <div className="lp-hero-proof">
              <span><Check size={14} /> Layer-based workflow</span>
              <span><Check size={14} /> Keyframe control</span>
              <span><Check size={14} /> Creative freedom</span>
            </div>
          </div>

          <div className="lp-hero-visual" id="studio">
            <div className="lp-visual-halo" />
            <div className={`lp-editor-window ${previewPlaying ? "is-playing" : "is-paused"}`}>
              <div className="lp-window-topbar">
                <div className="lp-window-dots"><i /><i /><i /></div>
                <span className="lp-window-project"><Film size={12} /> motion-study.apni</span>
                <span className="lp-window-ready"><i /> PREVIEW</span>
              </div>
              <div className="lp-editor-toolbar">
                <span className="active"><MousePointer2 size={15} /></span>
                <span><ImageIcon size={15} /></span>
                <span><Type size={15} /></span>
                <span><Captions size={15} /></span>
                <span><Music size={15} /></span>
                <span className="lp-toolbar-spacer" />
                <span className="lp-resolution">1920 Ã— 1080</span>
                <span className="lp-toolbar-zoom">100%</span>
              </div>

              <div className="lp-editor-body">
                <aside className="lp-editor-tools">
                  <small>TOOLS</small>
                  <span className="selected"><MousePointer2 size={16} /></span>
                  <span><FolderOpen size={16} /></span>
                  <span><Type size={16} /></span>
                  <span><Sparkles size={16} /></span>
                  <span><Scissors size={16} /></span>
                  <span><Mic size={16} /></span>
                </aside>
                <div className="lp-preview-column">
                  <div className="lp-preview-frame">
                    <img src="https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1200&q=85" alt="Cinematic mountain landscape preview" />
                    <div className="lp-preview-vignette" />
                    <div className="lp-preview-title"><small>THE ART OF MOTION</small><strong>FIND YOUR<br /><em>FRAME.</em></strong><span /></div>
                    <span className="lp-preview-corner top-left" />
                    <span className="lp-preview-corner bottom-right" />
                    <button className="lp-preview-play" onClick={() => setPreviewPlaying((value) => !value)} aria-label={previewPlaying ? "Pause preview animation" : "Play preview animation"}>
                      {previewPlaying ? <span className="lp-pause-symbol">â…¡</span> : <Play size={16} fill="currentColor" />}
                    </button>
                    <div className="lp-preview-time">00:04:12 <span>/</span> 00:12:00</div>
                  </div>
                  <div className="lp-preview-caption"><span><i /> LIVE PREVIEW</span><span>FRAME 0126</span></div>
                </div>
              </div>

              <div className="lp-timeline-panel">
                <div className="lp-timeline-header"><strong><SlidersHorizontal size={13} /> TIMELINE</strong><span>00:00:00 â€” 00:12:00</span><span className="lp-timeline-scale">âˆ’ã€€100%ã€€ï¼‹</span></div>
                <div className="lp-ruler"><span>00:00</span><span>00:02</span><span>00:04</span><span>00:06</span><span>00:08</span><span>00:10</span><span>00:12</span></div>
                <div className="lp-track-row"><span className="lp-track-name"><Film size={11} /> VIDEO 01</span><div className="lp-track-lane"><i className="lp-clip clip-violet" /><i className="lp-clip clip-cyan" /><i className="lp-clip clip-pink" /></div></div>
                <div className="lp-track-row"><span className="lp-track-name"><Type size={11} /> TITLE 01</span><div className="lp-track-lane"><i className="lp-clip clip-amber" /></div></div>
                <div className="lp-track-row"><span className="lp-track-name"><Music size={11} /> AUDIO 01</span><div className="lp-track-lane lp-audio-lane"><div className="lp-waveform">{Array.from({ length: 54 }, (_, index) => (
                  <i key={index} style={{ "--wave-delay": `${index * 0.025}s`, "--wave-height": `${18 + ((index * 17) % 68)}%` } as CSSProperties} />
                ))}</div></div></div>
                <div className="lp-animated-playhead"><b /></div>
              </div>
            </div>

            <div className="lp-float-card lp-float-card-top"><span className="lp-float-icon cyan"><Layers size={17} /></span><div><strong>Layer control</strong><small>Every element in place</small></div></div>
            <div className="lp-float-card lp-float-card-bottom"><span className="lp-float-icon pink"><Zap size={17} /></span><div><strong>Keyframe motion</strong><small>Shape every movement</small></div></div>
          </div>
        </section>

        <section className="lp-capability-rail" aria-label="Studio capabilities">
          <div><Layers size={18} /><span>Multi-track editing</span></div>
          <div><Zap size={18} /><span>Keyframe animation</span></div>
          <div><ImageIcon size={18} /><span>Visual composition</span></div>
          <div><Music size={18} /><span>Audio layers</span></div>
          <div><Download size={18} /><span>Export workflow</span></div>
        </section>

        <section className="lp-section" id="features">
          <div className="lp-section-head reveal">
            <span className="lp-eyebrow"><Sparkles size={14} /> BUILT FOR CREATIVE CONTROL</span>
            <h2>Everything you need to <span className="lp-gradient-text">shape the motion.</span></h2>
            <p>A hands-on editing workflow with clear controls, flexible layers and room to make each project your own.</p>
          </div>
          <div className="lp-feature-grid">
            {FEATURES.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <article className={`lp-feature-card reveal accent-${index % 4}`} key={feature.title} style={{ "--reveal-delay": `${(index % 4) * 75}ms` } as CSSProperties}>
                  <span className="lp-feature-icon"><Icon size={21} /></span>
                  <h3>{feature.title}</h3>
                  <p>{feature.desc}</p>
                  <span className="lp-feature-arrow"><ArrowRight size={15} /></span>
                </article>
              );
            })}
          </div>
        </section>

        <section className="lp-showcase-section">
          <div className="lp-showcase-grid">
            <div className="lp-showcase-copy reveal">
              <span className="lp-eyebrow"><MousePointer2 size={14} /> YOUR CANVAS. YOUR RULES.</span>
              <h2>From first layer to final movement.</h2>
              <p>Compose scenes visually, fine-tune properties and build motion step by step. The editor is designed to keep the creative process in your hands.</p>
              <ul>
                <li><Check size={16} /> Arrange and manage multiple tracks</li>
                <li><Check size={16} /> Fine-tune position, scale and rotation</li>
                <li><Check size={16} /> Animate properties with keyframes</li>
                <li><Check size={16} /> Keep media and project elements organized</li>
              </ul>
              <button className="lp-outline-cta" onClick={onGetStarted}>Explore your workspace <ArrowRight size={16} /></button>
            </div>
            <div className="lp-property-showcase reveal">
              <div className="lp-property-top"><span>OBJECT PROPERTIES</span><span className="lp-property-dot" /></div>
              <div className="lp-object-preview"><div className="lp-object-orbit orbit-a" /><div className="lp-object-orbit orbit-b" /><div className="lp-object-shape"><span>APNI</span><strong>MOTION</strong><i /></div><span className="lp-transform-handle handle-one" /><span className="lp-transform-handle handle-two" /><span className="lp-transform-handle handle-three" /><span className="lp-transform-handle handle-four" /></div>
              <div className="lp-property-controls">
                <div><span>Position X</span><b>480 px</b><i><em style={{ width: "58%" }} /></i></div>
                <div><span>Position Y</span><b>260 px</b><i><em style={{ width: "38%" }} /></i></div>
                <div><span>Scale</span><b>100%</b><i><em style={{ width: "72%" }} /></i></div>
                <div><span>Rotation</span><b>0Â°</b><i><em style={{ width: "50%" }} /></i></div>
              </div>
              <div className="lp-keyframe-row"><span><Sparkles size={13} /> KEYFRAMES</span><i /><i /><i /><i /><i /></div>
            </div>
          </div>
        </section>

        <section className="lp-section" id="templates">
          <div className="lp-section-head reveal">
            <span className="lp-eyebrow"><LayoutTemplate size={14} /> CREATIVE STARTING POINTS</span>
            <h2>Start with a direction. <span className="lp-gradient-text">Make it yours.</span></h2>
            <p>Explore sample creative directions for social videos, product visuals, typography and cinematic titles.</p>
          </div>
          <div className="lp-template-filters reveal">
            {TEMPLATE_CATEGORIES.map((category) => (
              <button key={category} className={templateFilter === category ? "active" : ""} onClick={() => setTemplateFilter(category)}>{category}</button>
            ))}
          </div>
          <div className="lp-template-grid">
            {filteredTemplates.map((template, index) => (
              <button className="lp-template-card reveal" key={template.title} onClick={onGetStarted} style={{ "--reveal-delay": `${(index % 3) * 80}ms` } as CSSProperties}>
                <span className={`lp-template-art ${template.theme}`}>
                  <span className="lp-template-grain" />
                  <small>{template.label}</small>
                  <strong>{template.title.split(" ").slice(0, 2).join(" ").toUpperCase()}</strong>
                  <i className="template-shape shape-one" /><i className="template-shape shape-two" />
                  <span className="lp-template-duration">{template.duration}</span>
                  <span className="lp-template-play"><Play size={15} fill="currentColor" /></span>
                </span>
                <span className="lp-template-meta"><strong>{template.title}</strong><small>{template.category}</small></span>
              </button>
            ))}
          </div>
        </section>

        <section className="lp-workflow-section" id="workflow">
          <div className="lp-section-head reveal">
            <span className="lp-eyebrow"><Film size={14} /> A CLEAR CREATIVE FLOW</span>
            <h2>Your idea, <span className="lp-gradient-text">frame by frame.</span></h2>
            <p>Move from raw assets to a structured composition with a workflow built around creative decisions.</p>
          </div>
          <div className="lp-workflow-grid">
            {WORKFLOW.map((step, index) => {
              const Icon = step.icon;
              return <article className={`lp-workflow-step reveal step-${index + 1}`} key={step.title}>
                <span className="lp-step-index">0{index + 1}</span>
                <span className="lp-step-icon"><Icon size={22} /></span>
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
                {index < WORKFLOW.length - 1 && <ArrowRight className="lp-step-connector" size={18} />}
              </article>;
            })}
          </div>
        </section>

        <section className="lp-section lp-pricing-section" id="pricing">
          <div className="lp-pricing-panel reveal">
            <div>
              <span className="lp-eyebrow"><ShieldCheck size={14} /> BUILT WITH TRANSPARENCY</span>
              <h2>Clear creative tools.<br /><span className="lp-gradient-text">No hidden promises.</span></h2>
              <p>Apni Motion Studio is being built in stages. Account access, storage limits and paid plans will be published when each offering is ready.</p>
            </div>
            <div className="lp-pricing-status">
              <span className="lp-status-orbit"><Sparkles size={25} /></span>
              <small>PRODUCT ACCESS</small>
              <strong>Early development</strong>
              <p>Join the workspace flow and follow the product as features become available.</p>
              <button className="lp-primary-cta" onClick={onGetStarted}>Get started <ArrowRight size={16} /></button>
            </div>
          </div>
        </section>

        <section className="lp-section lp-faq-section" id="learn">
          <div className="lp-faq-layout">
            <div className="lp-section-head left reveal">
              <span className="lp-eyebrow"><Search size={14} /> GOOD TO KNOW</span>
              <h2>Questions before you create?</h2>
              <p>Here are a few details about the product and the creative workflow.</p>
            </div>
            <div className="lp-faq-list">
              {FAQS.map((faq) => (
                <details className="lp-faq-item reveal" key={faq.q}>
                  <summary>{faq.q}<Plus size={17} /></summary>
                  <p>{faq.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-final-cta reveal">
          <div className="lp-final-glow" />
          <span className="lp-eyebrow"><Sparkles size={14} /> YOUR NEXT PROJECT STARTS HERE</span>
          <h2>Bring your next idea <span className="lp-gradient-text">into motion.</span></h2>
          <p>Step into a creative workspace built for control, detail and the freedom to experiment.</p>
          <button className="lp-primary-cta" onClick={onGetStarted}>Enter the studio <ArrowRight size={17} /></button>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-main">
          <div className="lp-footer-brand">
            <a className="lp-logo" href="#home"><span className="lp-logo-mark"><Play size={16} fill="currentColor" /></span><span className="lp-logo-word">Apni<span>Motion</span><small>STUDIO</small></span></a>
            <p>A hands-on creative workspace for motion graphics, animation and video editing.</p>
            <div className="lp-footer-social"><span><Film size={15} /></span><span><ImageIcon size={15} /></span><span><Send size={15} /></span></div>
          </div>
          <div className="lp-footer-col"><strong>Studio</strong><a href="#studio">Editor preview</a><a href="#features">Features</a><a href="#workflow">Workflow</a></div>
          <div className="lp-footer-col"><strong>Explore</strong><a href="#templates">Creative directions</a><a href="#learn">FAQs</a><a href="#pricing">Access</a></div>
          <div className="lp-footer-col"><strong>Get started</strong><button onClick={onGetStarted}>Log in / Sign up <ArrowRight size={13} /></button><span>More resources will appear here as they become available.</span></div>
        </div>
        <div className="lp-footer-bottom"><span>Â© {new Date().getFullYear()} Apni Motion Studio. All rights reserved.</span><span>Designed for creators who care about every frame.</span></div>
      </footer>

      {scrolledDeep && (
        <div className="lp-scroll-cta">
          <span><Sparkles size={15} /> Ready to make something move?</span>
          <button onClick={onGetStarted}>Get started <ArrowRight size={14} /></button>
        </div>
      )}
    </div>
  );
}


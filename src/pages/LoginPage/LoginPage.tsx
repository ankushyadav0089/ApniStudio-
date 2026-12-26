import { useEffect, useState } from "react";
import { authClient } from "../../services/authClient";
import "./LandingPage.css";

const aiTools = [
  { icon: "✦", label: "AI Video Edit" },
  { icon: "⇄", label: "Text to Video" },
  { icon: "CC", label: "Auto Caption" },
  { icon: "🎙", label: "AI Voice Over" },
  { icon: "◈", label: "Background Remove" },
  { icon: "▦", label: "Effects & Transitions" },
  { icon: "▣", label: "Stock Media" },
  { icon: "▥", label: "Templates" },
];

const useCases = [
  "Reels & Shorts",
  "YouTube Videos",
  "Product Ads",
  "Vlogs",
  "Cinematic Edits",
  "More...",
];

export default function LandingPage() {
  const [scrolled, setScrolled] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 120);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Esc dabane par modal band ho jaaye
  useEffect(() => {
    if (!showLogin) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowLogin(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showLogin]);

  const handleGoogleLogin = async () => {
    try {
      setLoading(true);
      setError("");
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: window.location.origin,
      });
      if (result.error) {
        setError(result.error.message || "Google login failed");
        setLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  };

  return (
    <div className="landing-root">
      {/* NAVBAR */}
      <header className={`landing-navbar ${scrolled ? "is-scrolled" : ""}`}>
        <div className="nav-brand">
          <div className="nav-brand-mark">A</div>
          <span>APNI STUDIO</span>
        </div>

        <nav className="nav-links">
          <a href="#tools">AI Tools</a>
          <a href="#features">Features</a>
          <a href="#usecases">Templates</a>
          <a href="#pricing">Pricing</a>
        </nav>

        <div className="nav-actions">
          <button className="nav-login" onClick={() => setShowLogin(true)}>
            Log In
          </button>
          <button className="nav-cta" onClick={() => setShowLogin(true)}>
            Start Editing Free
          </button>
        </div>
      </header>

      {/* HERO */}
      <section className="hero-section">
        <div className="hero-glow" />

        <div className="hero-content">
          <div className="hero-badge">
            <span className="dot-pulse" /> AI Powered Video Editor
          </div>

          <h1 className="hero-heading">
            Create, Edit &amp; Publish
            <br />
            <span className="hero-accent-text">Stunning Videos</span> with AI
          </h1>

          <p className="hero-sub">
            Professional video editing, AI effects, auto captions,
            transitions — sab ek hi jagah par.
          </p>

          <div className="hero-ctas">
            <button className="cta-primary" onClick={() => setShowLogin(true)}>
              Start Editing Free →
            </button>
            <button className="cta-secondary">▶ Watch Demo</button>
          </div>

          <div className="hero-trust">
            <span>✓ No Watermark</span>
            <span>✓ Cloud Save</span>
            <span>✓ All Devices</span>
          </div>
        </div>

        <div className="hero-mockup">
          <div className="mockup-topbar">
            <span className="mockup-dot" />
            <span className="mockup-dot" />
            <span className="mockup-dot" />
            <span className="mockup-topbar-label">Apni Studio</span>
          </div>
          <div className="mockup-preview">
            <div className="mockup-play">▶</div>
          </div>
          <div className="mockup-timeline">
            <div className="mockup-track mockup-track-video" />
            <div className="mockup-track mockup-track-overlay" />
            <div className="mockup-track mockup-track-audio" />
          </div>

          <div className="float-badge float-badge-1">✦ Auto Caption</div>
          <div className="float-badge float-badge-2">◈ Remove BG</div>
          <div className="float-badge float-badge-3">🎙 AI Voice Over</div>
        </div>
      </section>

      {/* AI TOOLS CHIP ROW */}
      <section id="tools" className="tools-row">
        {aiTools.map((tool) => (
          <div key={tool.label} className="tool-chip">
            <span className="tool-chip-icon">{tool.icon}</span>
            <span>{tool.label}</span>
          </div>
        ))}
      </section>

      {/* FEATURE SECTION */}
      <section id="features" className="feature-section">
        <div className="feature-header">
          <div className="section-eyebrow">Everything You Need</div>
          <h2>
            All-in-One <span className="hero-accent-text">Video Editing</span>{" "}
            Studio
          </h2>
          <p>
            From quick social reels to professional videos — create it all
            with Apni Studio.
          </p>
        </div>

        <div id="usecases" className="usecase-row">
          {useCases.map((item) => (
            <div key={item} className="usecase-chip">
              {item}
            </div>
          ))}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="landing-footer">
        <div className="nav-brand">
          <div className="nav-brand-mark">A</div>
          <span>APNI STUDIO</span>
        </div>
        <p>© 2026 Apni Motion Studio. Built with ❤️ for creators.</p>
      </footer>

      {/* LOGIN MODAL — isi page ke andar, kahin navigate nahi hota */}
      {showLogin && (
        <div
          className="login-overlay"
          onClick={() => setShowLogin(false)}
        >
          <div className="login-card" onClick={(e) => e.stopPropagation()}>
            <button
              className="login-close"
              onClick={() => setShowLogin(false)}
              aria-label="Close"
            >
              ✕
            </button>

            <p className="login-eyebrow">YOUR CREATIVE WORKSPACE</p>
            <h2>Sign in to continue</h2>

            <button
              className="google-login-button"
              onClick={handleGoogleLogin}
              disabled={loading}
            >
              <span className="google-icon">G</span>
              {loading ? "Connecting..." : "Continue with Google"}
            </button>

            {error && <p className="login-error">{error}</p>}

            <p className="login-footer-text">
              By continuing, you agree to our Terms of Service and Privacy
              Policy.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
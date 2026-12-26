import { useState } from "react";
import { X, ShieldCheck } from "lucide-react";
import { authClient } from "../../../services/authClient";
import "./LoginModal.css";

type Props = {
  onClose: () => void;
};

export default function LoginModal({ onClose }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleGoogleLogin = async () => {
    try {
      setLoading(true);
      setError("");

      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: window.location.origin,
      });

      if (result?.error) {
        setError(result.error.message || "Google sign-in failed.");
        setLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
      setLoading(false);
    }
  };

  return (
    <div className="auth-modal-overlay" onMouseDown={onClose}>
      <section
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="auth-modal-close" onClick={onClose} aria-label="Close">
          <X size={19} />
        </button>

        <div className="auth-modal-brand">
          <span className="auth-modal-brand-icon">A</span>
          <span>APNI<span>MOTION</span></span>
        </div>

        <div className="auth-modal-heading">
          <span className="auth-modal-kicker">YOUR CREATIVE WORKSPACE</span>
          <h2 id="auth-modal-title">Welcome to your studio.</h2>
          <p>Sign in to create projects and continue your creative journey.</p>
        </div>

        <button
          className="auth-google-button"
          onClick={handleGoogleLogin}
          disabled={loading}
        >
          <span className="auth-google-icon">G</span>
          {loading ? "Connecting to Google..." : "Continue with Google"}
        </button>

        {error && <p className="auth-modal-error">{error}</p>}

        <div className="auth-modal-secure">
          <ShieldCheck size={15} />
          Secure authentication powered by Neon
        </div>

        <p className="auth-modal-terms">
          By continuing, you agree to our Terms of Service and Privacy Policy.
        </p>
      </section>
    </div>
  );
}

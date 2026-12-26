import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowLeft, Check, CircleUserRound, Laptop, LoaderCircle, LogOut,
  Monitor, Moon, Save, ShieldCheck, Sun, UserRound, WandSparkles,
} from "lucide-react";
import { settingsApi, type UserSettings } from "../../services/settingsApi";
import "./SettingsPage.css";

type AccountUser = { name?: string | null; email?: string | null; image?: string | null };
type Theme = "dark" | "light";
type Props = {
  user: AccountUser | null;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  onLogout: () => void;
  onBack: () => void;
};

type ProfileForm = {
  displayName: string;
  phoneNumber: string;
  creatorType: string;
  primaryGoal: string;
  bio: string;
  websiteUrl: string;
  instagram: string;
  youtube: string;
  linkedin: string;
};

const emptyProfile: ProfileForm = {
  displayName: "", phoneNumber: "", creatorType: "Content Creator", primaryGoal: "Social Media",
  bio: "", websiteUrl: "", instagram: "", youtube: "", linkedin: "",
};

function browserSummary() {
  if (typeof navigator === "undefined") return "Current browser";
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Microsoft Edge" : /Chrome\//.test(ua) ? "Google Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Web browser";
  const platform = /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Linux/.test(ua) ? "Linux" : "Unknown device";
  return `${browser} on ${platform}`;
}

function defaultDimensions(ratio: string) {
  const map: Record<string, [number, number]> = {
    "16:9": [1920, 1080], "9:16": [1080, 1920], "1:1": [1080, 1080], "4:5": [1080, 1350], "4:3": [1440, 1080],
  };
  return map[ratio] || map["16:9"];
}

export default function SettingsPage({ user, theme, onThemeChange, onLogout, onBack }: Props) {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [profile, setProfile] = useState<ProfileForm>({
    ...emptyProfile,
    displayName: user?.name || user?.email?.split("@")[0] || "",
  });
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"profile" | "creator" | "preferences" | "security">("profile");
  const device = useMemo(browserSummary, []);

  useEffect(() => {
    let active = true;
    settingsApi.get()
      .then((result) => {
        if (!active) return;
        setSettings(result);
        setProfile({
          displayName: result.displayName || user?.name || user?.email?.split("@")[0] || "",
          phoneNumber: result.phoneNumber || "",
          creatorType: result.creatorType || "Content Creator",
          primaryGoal: result.primaryGoal || "Social Media",
          bio: result.bio || "",
          websiteUrl: result.websiteUrl || "",
          instagram: result.socialLinks?.instagram || "",
          youtube: result.socialLinks?.youtube || "",
          linkedin: result.socialLinks?.linkedin || "",
        });
        if (result.theme !== theme) onThemeChange(result.theme);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Could not load settings."))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [onThemeChange, theme, user?.email, user?.name]);

  const changeProfile = (key: keyof ProfileForm, value: string) => setProfile((current) => ({ ...current, [key]: value }));

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavingProfile(true);
    setError("");
    setNotice("");
    try {
      const updated = await settingsApi.updateProfile({
        displayName: profile.displayName.trim(),
        phoneNumber: profile.phoneNumber.trim(),
        creatorType: profile.creatorType,
        primaryGoal: profile.primaryGoal,
        bio: profile.bio.trim(),
        websiteUrl: profile.websiteUrl.trim(),
        socialLinks: { instagram: profile.instagram.trim(), youtube: profile.youtube.trim(), linkedin: profile.linkedin.trim() },
        onboardingCompleted: true,
      });
      setSettings(updated);
      setNotice("Your profile has been saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const savePreferences = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!settings) return;
    setSavingPreferences(true);
    setError("");
    setNotice("");
    try {
      const updated = await settingsApi.updatePreferences({
        theme,
        defaultAspectRatio: settings.defaultAspectRatio,
        defaultWidth: settings.defaultWidth,
        defaultHeight: settings.defaultHeight,
        defaultFrameRate: settings.defaultFrameRate,
        autosaveEnabled: settings.autosaveEnabled,
      });
      setSettings(updated);
      setNotice("Workspace preferences have been saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save preferences.");
    } finally {
      setSavingPreferences(false);
    }
  };

  const selectRatio = (ratio: UserSettings["defaultAspectRatio"]) => {
    if (!settings) return;
    const [width, height] = defaultDimensions(ratio);
    setSettings({ ...settings, defaultAspectRatio: ratio, defaultWidth: width, defaultHeight: height });
  };

  return (
    <section className="ams-settings-page" aria-labelledby="ams-settings-title">
      <button className="ams-settings-back" type="button" onClick={onBack}><ArrowLeft size={16} /> Back to workspace</button>
      <div className="ams-settings-heading">
        <div><span className="ams-settings-eyebrow">ACCOUNT & WORKSPACE</span><h1 id="ams-settings-title">Settings</h1><p>Manage your profile, creator details and workspace preferences.</p></div>
        <div className="ams-settings-account-chip"><span className="ams-settings-avatar">{(profile.displayName || user?.email || "A").slice(0, 1).toUpperCase()}</span><span><strong>{profile.displayName || "Your account"}</strong><small>{user?.email || "Signed-in account"}</small></span><ShieldCheck size={17} /></div>
      </div>

      {error && <div className="ams-settings-alert error">{error}</div>}
      {notice && <div className="ams-settings-alert success"><Check size={15} />{notice}</div>}

      <div className="ams-settings-layout">
        <nav className="ams-settings-tabs" aria-label="Settings sections">
          <button className={tab === "profile" ? "active" : ""} onClick={() => setTab("profile")}><CircleUserRound size={17} /> Profile</button>
          <button className={tab === "creator" ? "active" : ""} onClick={() => setTab("creator")}><WandSparkles size={17} /> Creator Profile</button>
          <button className={tab === "preferences" ? "active" : ""} onClick={() => setTab("preferences")}><Monitor size={17} /> Preferences</button>
          <button className={tab === "security" ? "active" : ""} onClick={() => setTab("security")}><ShieldCheck size={17} /> Account & Session</button>
        </nav>

        <div className="ams-settings-panel">
          {loading ? <div className="ams-settings-loading"><LoaderCircle className="spin" size={21} /> Loading your settings...</div> : (
            <>
              {tab === "profile" && (
                <form onSubmit={saveProfile} className="ams-settings-form">
                  <div className="ams-settings-panel-title"><div><h2>Personal profile</h2><p>Your account details shown across Apni Motion Studio.</p></div><UserRound size={20} /></div>
                  <div className="ams-settings-form-grid">
                    <label className="full">Display name<input value={profile.displayName} onChange={(event) => changeProfile("displayName", event.target.value)} placeholder="Your name" maxLength={120} required /></label>
                    <label>Email address<input value={user?.email || ""} readOnly disabled /><small>Email is managed by your sign-in provider.</small></label>
                    <label>Phone number<input value={profile.phoneNumber} onChange={(event) => changeProfile("phoneNumber", event.target.value)} placeholder="+91 98765 43210" maxLength={30} /></label>
                    <label className="full">Website<input value={profile.websiteUrl} onChange={(event) => changeProfile("websiteUrl", event.target.value)} placeholder="https://yourwebsite.com" maxLength={500} /></label>
                    <label className="full">Short bio<textarea value={profile.bio} onChange={(event) => changeProfile("bio", event.target.value)} placeholder="Tell us a little about yourself..." rows={4} maxLength={500} /></label>
                  </div>
                  <div className="ams-settings-actions"><span>Changes are saved to your Apni Motion Studio account.</span><button type="submit" disabled={savingProfile}><Save size={15} />{savingProfile ? "Saving..." : "Save Profile"}</button></div>
                </form>
              )}

              {tab === "creator" && (
                <form onSubmit={saveProfile} className="ams-settings-form">
                  <div className="ams-settings-panel-title"><div><h2>Creator profile</h2><p>Help us understand what you create so the workspace can fit your workflow.</p></div><WandSparkles size={20} /></div>
                  <div className="ams-settings-form-grid">
                    <label>What best describes you?<select value={profile.creatorType} onChange={(event) => changeProfile("creatorType", event.target.value)}><option>Content Creator</option><option>Video Editor</option><option>Graphic Designer</option><option>YouTuber</option><option>Social Media Manager</option><option>Marketer</option><option>Business Owner</option><option>Student</option><option>Other</option></select></label>
                    <label>What do you mainly create?<select value={profile.primaryGoal} onChange={(event) => changeProfile("primaryGoal", event.target.value)}><option>Social Media</option><option>YouTube Videos</option><option>Instagram Reels</option><option>Advertisements</option><option>Brand Content</option><option>Presentations</option><option>Personal Designs</option><option>Other</option></select></label>
                    <label>Instagram profile<input value={profile.instagram} onChange={(event) => changeProfile("instagram", event.target.value)} placeholder="https://instagram.com/username" maxLength={300} /></label>
                    <label>YouTube channel<input value={profile.youtube} onChange={(event) => changeProfile("youtube", event.target.value)} placeholder="https://youtube.com/@channel" maxLength={300} /></label>
                    <label className="full">LinkedIn profile<input value={profile.linkedin} onChange={(event) => changeProfile("linkedin", event.target.value)} placeholder="https://linkedin.com/in/username" maxLength={300} /></label>
                  </div>
                  <div className="ams-settings-actions"><span>{settings?.onboardingCompleted ? "Creator profile completed." : "Complete your creator profile to personalize your workspace."}</span><button type="submit" disabled={savingProfile}><Save size={15} />{savingProfile ? "Saving..." : "Save Creator Profile"}</button></div>
                </form>
              )}

              {tab === "preferences" && settings && (
                <form onSubmit={savePreferences} className="ams-settings-form">
                  <div className="ams-settings-panel-title"><div><h2>Workspace preferences</h2><p>Set the defaults for projects you create next.</p></div><Monitor size={20} /></div>
                  <div className="ams-settings-preference-block"><div><strong>Appearance</strong><small>Choose how Apni Motion Studio looks on this device.</small></div><div className="ams-theme-choice"><button type="button" className={theme === "dark" ? "selected" : ""} onClick={() => onThemeChange("dark")}><Moon size={16} /> Dark</button><button type="button" className={theme === "light" ? "selected" : ""} onClick={() => onThemeChange("light")}><Sun size={16} /> Light</button></div></div>
                  <div className="ams-settings-form-grid">
                    <label>Default aspect ratio<select value={settings.defaultAspectRatio} onChange={(event) => selectRatio(event.target.value as UserSettings["defaultAspectRatio"])}><option value="16:9">16:9 — Landscape</option><option value="9:16">9:16 — Vertical</option><option value="1:1">1:1 — Square</option><option value="4:5">4:5 — Portrait</option><option value="4:3">4:3 — Classic</option></select></label>
                    <label>Default resolution<input value={`${settings.defaultWidth} × ${settings.defaultHeight}`} readOnly /></label>
                    <label>Default frame rate<select value={settings.defaultFrameRate} onChange={(event) => setSettings({ ...settings, defaultFrameRate: Number(event.target.value) })}><option value={24}>24 FPS</option><option value={25}>25 FPS</option><option value={30}>30 FPS</option><option value={50}>50 FPS</option><option value={60}>60 FPS</option></select></label>
                  </div>
                  <div className="ams-settings-preference-block"><div><strong>Autosave preference</strong><small>Keep this preference ready for the upcoming editor. It does not enable editor autosave until that feature ships.</small></div><button type="button" className={`ams-toggle ${settings.autosaveEnabled ? "on" : ""}`} aria-pressed={settings.autosaveEnabled} onClick={() => setSettings({ ...settings, autosaveEnabled: !settings.autosaveEnabled })}><span /></button></div>
                  <div className="ams-settings-actions"><span>Preferences are saved to your account.</span><button type="submit" disabled={savingPreferences}><Save size={15} />{savingPreferences ? "Saving..." : "Save Preferences"}</button></div>
                </form>
              )}

              {tab === "security" && (
                <div className="ams-settings-form">
                  <div className="ams-settings-panel-title"><div><h2>Account & session</h2><p>Review the account currently signed in on this browser.</p></div><ShieldCheck size={20} /></div>
                  <div className="ams-session-card"><span className="ams-session-device"><Laptop size={23} /></span><div><strong>Current device</strong><p>{device}</p><small>This is detected from your browser. We do not create a hidden device fingerprint.</small></div><span className="ams-session-active"><i /> Active now</span></div>
                  <div className="ams-session-detail"><span>Signed-in email</span><strong>{user?.email || "Not available"}</strong></div>
                  <div className="ams-session-detail"><span>Authentication</span><strong>Neon Auth</strong></div>
                  <div className="ams-session-detail"><span>Session management</span><strong>Current session</strong></div>
                  <div className="ams-settings-security-note"><ShieldCheck size={17} /><span>For account safety, password changes and other sign-in methods are managed by your authentication provider.</span></div>
                  <div className="ams-settings-actions"><span>Signing out ends this browser session.</span><button type="button" className="danger" onClick={onLogout}><LogOut size={15} /> Sign Out</button></div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

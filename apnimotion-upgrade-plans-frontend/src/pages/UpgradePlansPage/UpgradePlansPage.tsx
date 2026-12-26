import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CircleAlert,
  Cloud,
  Crown,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { plansApi, type SubscriptionPlan } from "../../services/plansApi";
import "./UpgradePlansPage.css";

type Props = {
  onBack: () => void;
};

function formatPrice(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatStorage(value: string | null) {
  if (!value) return null;
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return null;
  const units = ["B", "KB", "MB", "GB", "TB"];
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  const index = Math.min(4, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toFixed(1)} ${units[index]}`;
}

function getFeatures(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export default function UpgradePlansPage({ onBack }: Props) {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const items = await plansApi.list();
      setPlans(items);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load plans.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  return (
    <section className="ams-upgrade-page" aria-labelledby="ams-upgrade-title">
      <button className="ams-upgrade-back" type="button" onClick={onBack}>
        <ArrowLeft size={16} /> Back to workspace
      </button>

      <div className="ams-upgrade-hero">
        <span className="ams-upgrade-eyebrow"><Sparkles size={14} /> APNI MOTION STUDIO PLANS</span>
        <h1 id="ams-upgrade-title">Make more room for your creativity.</h1>
        <p>Choose an annual plan for the next stage of your creative workflow. Plan details are managed by Apni Motion Studio.</p>
        <div className="ams-upgrade-trust-row">
          <span><ShieldCheck size={15} /> Clear annual pricing</span>
          <span><Cloud size={15} /> Cloud features planned by tier</span>
        </div>
      </div>

      {loading ? (
        <div className="ams-plans-state"><RefreshCw size={19} className="ams-plans-spin" /><strong>Loading available plans...</strong><span>Fetching current prices from your workspace service.</span></div>
      ) : error ? (
        <div className="ams-plans-state ams-plans-error">
          <CircleAlert size={22} />
          <strong>Plans could not be loaded</strong>
          <span>{error}</span>
          <button type="button" onClick={() => void loadPlans()}><RefreshCw size={14} /> Try again</button>
        </div>
      ) : plans.length === 0 ? (
        <div className="ams-plans-state"><Cloud size={22} /><strong>No active plans right now</strong><span>Please check again later.</span></div>
      ) : (
        <div className="ams-plan-grid">
          {plans.map((plan, index) => {
            const features = getFeatures(plan.features);
            const storage = formatStorage(plan.storageLimitBytes);
            return (
              <article className={`ams-plan-card ${index === 0 ? "ams-plan-card-first" : ""}`} key={plan.code}>
                <div className="ams-plan-card-top">
                  <span className="ams-plan-icon"><Crown size={19} /></span>
                  <span className="ams-plan-period">ANNUAL PLAN</span>
                </div>
                <h2>{plan.name}</h2>
                <p className="ams-plan-description">{plan.description || "Annual subscription plan."}</p>
                <div className="ams-plan-price"><strong>{formatPrice(plan.priceInr)}</strong><span>/ year</span></div>
                <div className="ams-plan-divider" />
                <div className="ams-plan-includes-title">PLAN DETAILS</div>
                {features.length > 0 || storage ? (
                  <ul className="ams-plan-features">
                    {storage && <li><Check size={15} /> {storage} storage</li>}
                    {features.map((feature) => <li key={feature}><Check size={15} /> {feature}</li>)}
                  </ul>
                ) : (
                  <div className="ams-plan-pending-details">Plan benefits and storage allowance will be added here.</div>
                )}
                <button type="button" className="ams-plan-choose" disabled>
                  Checkout coming soon <ArrowUpRight size={15} />
                </button>
              </article>
            );
          })}
        </div>
      )}

      <div className="ams-upgrade-note">
        <span className="ams-upgrade-note-icon"><ShieldCheck size={17} /></span>
        <div>
          <strong>Payments are not enabled yet</strong>
          <p>You can review the plans and prices here. No plan will be purchased or activated until secure checkout is connected.</p>
        </div>
      </div>

      <footer className="ams-upgrade-footer">
        <span>Prices are shown in Indian Rupees (INR).</span>
        <span>Plan prices and availability are loaded from the Apni Motion Studio database.</span>
      </footer>
    </section>
  );
}

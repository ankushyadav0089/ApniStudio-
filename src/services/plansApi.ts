const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "https://apnimotionstudiobackend.onrender.com/api"
).replace(/\/+$/, "");

export type SubscriptionPlan = {
  code: string;
  name: string;
  description: string;
  priceInr: number;
  billingPeriod: "yearly";
  features: unknown;
  storageLimitBytes: string | null;
  isActive: boolean;
  displayOrder: number;
};

type PlansResponse = {
  success: boolean;
  message?: string;
  plans?: SubscriptionPlan[];
};

export const plansApi = {
  async list(): Promise<SubscriptionPlan[]> {
    const response = await fetch(`${API_BASE_URL}/plans`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    const result = (await response.json().catch(() => null)) as PlansResponse | null;

    if (!response.ok || !result?.success || !Array.isArray(result.plans)) {
      throw new Error(result?.message || `Could not load plans (${response.status})`);
    }

    return result.plans;
  },
};

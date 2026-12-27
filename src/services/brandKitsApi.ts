import { authClient } from "./authClient";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "https://apnimotionstudiobackend.onrender.com/api"
).replace(/\/+$/, "");

export type BrandColors = {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  text: string;
};

export type BrandFonts = {
  heading: string;
  body: string;
  accent: string;
};

export type BrandKit = {
  id: string;
  name: string;
  brandName: string;
  tagline: string;
  websiteUrl: string;
  description: string;
  logoUrl: string;
  colors: BrandColors;
  fonts: BrandFonts;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

export type BrandKitPayload = Omit<BrandKit, "id" | "createdAt" | "updatedAt">;

type ApiResponse<T> = { success: boolean; message?: string } & T;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const sessionResult = await authClient.getSession();
  const token = sessionResult.data?.session?.token;
  if (!token) throw new Error("Your session has expired. Please log in again.");

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
    credentials: "include",
  });

  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.message || `Request failed with status ${response.status}`);
  return result as T;
}

export const brandKitsApi = {
  async list(): Promise<BrandKit[]> {
    const result = await request<ApiResponse<{ brandKits: BrandKit[] }>>("/brand-kits");
    return result.brandKits;
  },
  async create(payload: BrandKitPayload): Promise<BrandKit> {
    const result = await request<ApiResponse<{ brandKit: BrandKit }>>("/brand-kits", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return result.brandKit;
  },
  async update(id: string, payload: Partial<BrandKitPayload>): Promise<BrandKit> {
    const result = await request<ApiResponse<{ brandKit: BrandKit }>>(`/brand-kits/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    return result.brandKit;
  },
  async duplicate(id: string): Promise<BrandKit> {
    const result = await request<ApiResponse<{ brandKit: BrandKit }>>(`/brand-kits/${encodeURIComponent(id)}/duplicate`, {
      method: "POST",
    });
    return result.brandKit;
  },
  async delete(id: string): Promise<void> {
    await request<ApiResponse<Record<string, never>>>(`/brand-kits/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
};

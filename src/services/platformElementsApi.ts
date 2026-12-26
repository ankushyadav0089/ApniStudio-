import { authClient } from "./authClient";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "https://apnimotionstudiobackend.onrender.com/api"
).replace(/\/+$/, "");

export type PlatformLibraryCategory = {
  categoryKey: string;
  name: string;
  description: string;
  iconKey: string;
  sortOrder: number;
  renderStrategy: string;
  publishedCount: number;
};

export type PlatformLibraryAsset = {
  id: string;
  role: string;
  resourceType: "image" | "video" | "raw";
  format: string;
  bytes: number;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  url: string;
};

export type PlatformLibraryElement = {
  id: string;
  elementKey: string;
  name: string;
  description: string;
  category: { key: string; name: string; renderStrategy?: string };
  subcategory?: { id: string; key: string; name: string } | null;
  isFeatured: boolean;
  versionNumber: number;
  minPlanRequired: "basic" | "gold" | "pro" | "emerald";
  isLocked: boolean;
  userTier: "basic" | "gold" | "pro" | "emerald";
  sourceMethod: "upload" | "code" | "embed" | "url" | "visual";
  sourceConfig: Record<string, unknown>;
  editSchema: { version?: number; properties?: Array<Record<string, unknown>> };
  defaultProps: Record<string, unknown>;
  assets: PlatformLibraryAsset[];
  tags?: string[];
};

type ApiEnvelope<T> = {
  success: boolean;
  message?: string;
  data: T;
};

async function request<T>(path: string): Promise<T> {
  const sessionResult = await authClient.getSession();
  const token = sessionResult.data?.session?.token;
  if (!token) throw new Error("Your session has expired. Please log in again.");

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
    credentials: "include",
  });
  const result = await response.json().catch(() => null) as ApiEnvelope<T> | null;
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || `Element library request failed (${response.status}).`);
  }
  return result.data;
}

export const platformElementsApi = {
  async categories(): Promise<PlatformLibraryCategory[]> {
    const result = await request<{ items: PlatformLibraryCategory[] }>("/elements/categories");
    return result.items ?? [];
  },

  async list(options: {
    categoryKey?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  } = {}): Promise<{ items: PlatformLibraryElement[]; total: number; page: number; pageSize: number; totalPages: number }> {
    const params = new URLSearchParams();
    if (options.categoryKey) params.set("categoryKey", options.categoryKey);
    if (options.search?.trim()) params.set("search", options.search.trim());
    params.set("page", String(options.page ?? 1));
    params.set("pageSize", String(options.pageSize ?? 60));
    return request(`/elements?${params.toString()}`);
  },

  async get(elementId: string): Promise<PlatformLibraryElement> {
    return request<PlatformLibraryElement>(`/elements/${encodeURIComponent(elementId)}`);
  },
};

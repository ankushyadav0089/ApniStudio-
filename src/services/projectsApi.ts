import { authClient } from "./authClient";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "https://apnimotionstudiobackend.onrender.com/api"
).replace(/\/+$/, "");

export type StudioProject = {
  id: string;
  name: string;
  aspectRatio: string;
  width: number;
  height: number;
  frameRate: number;
  projectType?: "video" | "design" | "gif";
  formatCode?: string;
  documentVersion?: number;
  status: string;
  thumbnailUrl?: string | null;
  editorState?: Record<string, unknown>;
  lastOpenedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

type ProjectPayload = {
  name: string;
  aspectRatio: string;
  width: number;
  height: number;
  frameRate: number;
  projectType: "video" | "design" | "gif";
  formatCode: string;
};

type ApiResponse<T> = {
  success: boolean;
  message?: string;
} & T;


const DEVICE_STORAGE_KEY = "apni-motion.device-installation-id.v1";
const DEVICE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const registeredDeviceTokens = new Set<string>();
const pendingDeviceRegistrations = new Map<string, Promise<void>>();

function getOrCreateBrowserDeviceId(): string | null {
  try {
    const existing = window.localStorage.getItem(DEVICE_STORAGE_KEY);
    if (existing && DEVICE_ID_PATTERN.test(existing)) return existing;
    if (!globalThis.crypto?.randomUUID) return null;
    const created = globalThis.crypto.randomUUID();
    window.localStorage.setItem(DEVICE_STORAGE_KEY, created);
    return created;
  } catch {
    return null;
  }
}

async function registerBrowserDevice(token: string): Promise<void> {
  if (registeredDeviceTokens.has(token)) return;
  const existingRequest = pendingDeviceRegistrations.get(token);
  if (existingRequest) return existingRequest;

  const deviceId = getOrCreateBrowserDeviceId();
  if (!deviceId) return;

  const registration = fetch(`${API_BASE_URL}/devices/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-Device-ID": deviceId,
    },
    body: JSON.stringify({ deviceLabel: "Browser installation" }),
    credentials: "include",
  })
    .then((response) => {
      if (!response.ok) throw new Error(`Device registration failed (${response.status})`);
      registeredDeviceTokens.add(token);
    })
    .catch(() => {
      // Device analytics must never block the editor if tracking is temporarily unavailable.
    })
    .finally(() => {
      pendingDeviceRegistrations.delete(token);
    });

  pendingDeviceRegistrations.set(token, registration);
  await registration;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const sessionResult = await authClient.getSession();
  const token = sessionResult.data?.session?.token;

  if (!token) {
    throw new Error("Your session has expired. Please log in again.");
  }

  await registerBrowserDevice(token);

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

  if (!response.ok) {
    throw new Error(
      result?.message || `Request failed with status ${response.status}`,
    );
  }

  return result as T;
}

export const projectsApi = {
  async list(search = ""): Promise<StudioProject[]> {
    const query = search
      ? `?search=${encodeURIComponent(search)}`
      : "";

    const result = await request<ApiResponse<{ projects: StudioProject[] }>>(
      `/projects${query}`,
    );

    return result.projects;
  },

  async create(payload: ProjectPayload): Promise<StudioProject> {
    const result = await request<ApiResponse<{ project: StudioProject }>>(
      "/projects",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );

    return result.project;
  },

  async get(id: string): Promise<StudioProject> {
    const result = await request<ApiResponse<{ project: StudioProject }>>(
      `/projects/${encodeURIComponent(id)}`,
    );

    return result.project;
  },

  async update(
    id: string,
    payload: Partial<ProjectPayload> & {
      editorState?: Record<string, unknown>;
    },
  ): Promise<StudioProject> {
    const result = await request<ApiResponse<{ project: StudioProject }>>(
      `/projects/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );

    return result.project;
  },

  async delete(id: string): Promise<void> {
    await request<ApiResponse<Record<string, never>>>(
      `/projects/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
  },
};

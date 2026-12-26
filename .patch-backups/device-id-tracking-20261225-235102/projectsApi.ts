import { authClient } from "./authClient";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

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

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const sessionResult = await authClient.getSession();
  const token = sessionResult.data?.session?.token;

  if (!token) {
    throw new Error("Your session has expired. Please log in again.");
  }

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

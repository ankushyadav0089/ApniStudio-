import { authClient } from "./authClient";
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "https://apnimotionstudiobackend.onrender.com/api"
).replace(/\/+$/, "");

export type UserSettings = {
  ownerId: string;
  displayName: string;
  phoneNumber: string;
  creatorType: string;
  primaryGoal: string;
  bio: string;
  websiteUrl: string;
  socialLinks: Record<string, string>;
  avatarUrl: string;
  onboardingCompleted: boolean;
  theme: "dark" | "light";
  defaultAspectRatio: "16:9" | "9:16" | "1:1" | "4:5" | "4:3";
  defaultWidth: number;
  defaultHeight: number;
  defaultFrameRate: number;
  autosaveEnabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProfilePayload = Partial<Pick<UserSettings,
  "displayName" | "phoneNumber" | "creatorType" | "primaryGoal" | "bio" |
  "websiteUrl" | "socialLinks" | "avatarUrl" | "onboardingCompleted"
>>;

export type PreferencesPayload = Partial<Pick<UserSettings,
  "theme" | "defaultAspectRatio" | "defaultWidth" | "defaultHeight" |
  "defaultFrameRate" | "autosaveEnabled"
>>;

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
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || `Request failed with status ${response.status}`);
  }
  return result as T;
}

export const settingsApi = {
  async get(): Promise<UserSettings> {
    const result = await request<ApiResponse<{ settings: UserSettings }>>("/settings");
    return result.settings;
  },
  async updateProfile(payload: ProfilePayload): Promise<UserSettings> {
    const result = await request<ApiResponse<{ settings: UserSettings }>>("/settings/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    return result.settings;
  },
  async updatePreferences(payload: PreferencesPayload): Promise<UserSettings> {
    const result = await request<ApiResponse<{ settings: UserSettings }>>("/settings/preferences", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    return result.settings;
  },
};

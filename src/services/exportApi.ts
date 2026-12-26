import { authClient } from "./authClient";
import type { DesignExportOptions } from "../features/editor/export/types";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "https://apnimotionstudiobackend.onrender.com/api"
).replace(/\/+$/, "");

type ExportApiOptions = Pick<DesignExportOptions, "format" | "scale" | "quality">;

type ApiError = { success?: boolean; message?: string; code?: string };

async function getAccessToken(): Promise<string> {
  const sessionResult = await authClient.getSession();
  const token = sessionResult.data?.session?.token;
  if (!token) throw new Error("Your session has expired. Please log in again.");
  return token;
}

/**
 * Sends a self-contained, already asset-inlined artboard document to the
 * authenticated backend Chromium renderer. It sends no Cloudinary public IDs
 * or arbitrary asset URLs.
 */
export const exportApi = {
  async renderMarkup(projectId: string, markup: string, options: ExportApiOptions): Promise<Blob> {
    if (!projectId.trim()) throw new Error("A saved project is required for server-side export.");
    if (!markup.trim()) throw new Error("The artboard render document is empty.");

    const sessionToken = await getAccessToken();
    const query = new URLSearchParams({
      format: options.format,
      scale: String(options.scale),
      quality: String(Math.max(50, Math.min(100, Math.round((options.quality ?? 0.92) * 100)))),
    });

    const response = await fetch(
      `${API_BASE_URL}/exports/${encodeURIComponent(projectId)}/render?${query.toString()}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          "Content-Type": "text/html;charset=utf-8",
          Accept: "image/png,image/jpeg,image/webp",
        },
        credentials: "include",
        cache: "no-store",
        body: markup,
      },
    );

    if (!response.ok) {
      const payload = await response.json().catch(() => null) as ApiError | null;
      throw new Error(payload?.message || `Backend export failed (${response.status}).`);
    }

    const blob = await response.blob();
    if (!blob.size || !blob.type.startsWith("image/")) {
      throw new Error("Backend renderer returned an invalid image file.");
    }
    return blob;
  },
};

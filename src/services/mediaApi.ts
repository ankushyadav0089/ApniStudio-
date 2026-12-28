import { authClient } from "./authClient";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "https://apnimotionstudiobackend.onrender.com/api"
).replace(/\/+$/, "");

export type StudioMediaAsset = {
  id: string;
  originalFilename: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
  url: string;
  createdAt: string;
};

type ApiEnvelope<T> = { success: boolean; message?: string } & T;
type SignedUpload = {
  cloudName: string;
  apiKey: string;
  uploadUrl: string;
  timestamp: number;
  publicId: string;
  assetFolder: string;
  deliveryType: "authenticated";
  overwrite: boolean;
  signature: string;
};
type CloudinaryUploadResult = {
  asset_id: string;
  public_id: string;
  resource_type: string;
  type: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
  version: number;
};

async function getAccessToken(): Promise<string> {
  const sessionResult = await authClient.getSession();
  const token = sessionResult.data?.session?.token;
  if (!token) throw new Error("Your session has expired. Please log in again.");
  return token;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
    credentials: "include",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.message || `Request failed (${response.status})`);
  }
  return result as T;
}

export type MediaUploadStage = "preparing" | "uploading" | "saving";
export type MediaUploadTransferProgress = {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
};

function uploadToCloudinary(
  signed: SignedUpload,
  file: File,
  onProgress?: (percent: number) => void,
  onTransferProgress?: (progress: MediaUploadTransferProgress) => void,
): Promise<CloudinaryUploadResult> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", file);
    form.append("api_key", signed.apiKey);
    form.append("timestamp", String(signed.timestamp));
    form.append("public_id", signed.publicId);
    form.append("asset_folder", signed.assetFolder);
    form.append("type", signed.deliveryType);
    form.append("overwrite", String(signed.overwrite));
    form.append("signature", signed.signature);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", signed.uploadUrl);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress?.(percent);
        onTransferProgress?.({
          percent,
          loadedBytes: event.loaded,
          totalBytes: event.total,
        });
      }
    };
    xhr.onerror = () => reject(new Error("Network error while uploading to Cloudinary."));
    xhr.onabort = () => reject(new Error("Image upload was cancelled."));
    xhr.onload = () => {
      let payload: CloudinaryUploadResult & { error?: { message?: string } };
      try {
        payload = JSON.parse(xhr.responseText) as CloudinaryUploadResult & { error?: { message?: string } };
      } catch {
        reject(new Error("Cloudinary returned an unreadable upload response."));
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300 || payload.error) {
        reject(new Error(payload.error?.message || `Cloudinary upload failed (${xhr.status}).`));
        return;
      }
      resolve(payload);
    };
    xhr.send(form);
  });
}

export const mediaApi = {
  async list(): Promise<StudioMediaAsset[]> {
    const result = await request<ApiEnvelope<{ assets: StudioMediaAsset[] }>>("/media");
    return result.assets;
  },

  async uploadImage(
    file: File,
    onProgress?: (percent: number) => void,
    onStage?: (stage: MediaUploadStage) => void,
    onTransferProgress?: (progress: MediaUploadTransferProgress) => void,
  ): Promise<StudioMediaAsset> {
    onStage?.("preparing");
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
    if (!allowedTypes.includes(file.type)) {
      throw new Error("Use JPG, PNG, WebP, GIF or AVIF images.");
    }
    if (file.size <= 0 || file.size > 15 * 1024 * 1024) {
      throw new Error("Each image must be smaller than 15 MB.");
    }

    const signed = await request<ApiEnvelope<{ upload: SignedUpload }>>("/media/sign-upload", {
      method: "POST",
      body: JSON.stringify({ fileName: file.name, mimeType: file.type, sizeBytes: file.size }),
    });

    onStage?.("uploading");
    const uploaded = await uploadToCloudinary(signed.upload, file, onProgress, onTransferProgress);
    onStage?.("saving");
    const completed = await request<ApiEnvelope<{ asset: StudioMediaAsset }>>("/media/complete", {
      method: "POST",
      body: JSON.stringify({
        assetId: uploaded.asset_id,
        publicId: uploaded.public_id,
        originalFilename: file.name,
      }),
    });
    onProgress?.(100);
    return completed.asset;
  },

  async exportImageBlob(id: string): Promise<Blob> {
    const token = await getAccessToken();
    const response = await fetch(`${API_BASE_URL}/media/${encodeURIComponent(id)}/export`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "image/*",
      },
      credentials: "include",
      cache: "no-store",
    });

    if (!response.ok) {
      const result = await response.json().catch(() => null);
      throw new Error(result?.message || `Could not load this Studio Media asset for export (${response.status}).`);
    }

    const blob = await response.blob();
    if (!blob.size || !blob.type.startsWith("image/")) {
      throw new Error("Studio Media returned an invalid image file for PNG export.");
    }
    return blob;
  },

  async delete(id: string): Promise<void> {
    await request<ApiEnvelope<Record<string, never>>>(`/media/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
};

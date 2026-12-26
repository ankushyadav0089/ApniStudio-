export type StoredUserFont = {
  id: string;
  family: string;
  fileName: string;
  mimeType: string;
  size: number;
  addedAt: number;
  blob: Blob;
};

const DB_NAME = "apni-motion-studio-fonts";
const DB_VERSION = 1;
const STORE_NAME = "user-fonts";

function openFontDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser does not support local font storage."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open font storage."));
  });
}

export async function listStoredFonts(): Promise<StoredUserFont[]> {
  const database = await openFontDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve((request.result as StoredUserFont[]).sort((a, b) => b.addedAt - a.addedAt));
      request.onerror = () => reject(request.error ?? new Error("Could not read your local fonts."));
    });
  } finally {
    database.close();
  }
}

export async function saveStoredFont(font: StoredUserFont): Promise<void> {
  const database = await openFontDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, "readwrite").objectStore(STORE_NAME).put(font);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("Could not save this font."));
    });
  } finally {
    database.close();
  }
}

export async function deleteStoredFont(id: string): Promise<void> {
  const database = await openFontDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, "readwrite").objectStore(STORE_NAME).delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error("Could not delete this font."));
    });
  } finally {
    database.close();
  }
}

export async function activateStoredFont(font: StoredUserFont): Promise<void> {
  if (typeof document === "undefined" || typeof FontFace === "undefined") return;

  let alreadyLoaded = false;
  document.fonts.forEach((candidate) => {
    if (candidate.family.replace(/"/g, "") === font.family) alreadyLoaded = true;
  });
  if (alreadyLoaded) return;

  const objectUrl = URL.createObjectURL(font.blob);
  try {
    const face = new FontFace(font.family, `url("${objectUrl}")`);
    await face.load();
    (document.fonts as unknown as { add: (fontFace: FontFace) => void }).add(face);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function createFontFamilyName(fileName: string): string {
  const baseName = fileName.replace(/\.(ttf|otf|woff2?|)$/i, "").replace(/[_-]+/g, " ").trim();
  const safeName = baseName.replace(/[^a-zA-Z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  return `My Font ${safeName || "Custom"}`;
}

export function isSupportedFontFile(file: File): boolean {
  return /\.(ttf|otf|woff|woff2)$/i.test(file.name);
}

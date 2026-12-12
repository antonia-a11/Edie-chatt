// The person's own photo as the app background, picked from their
// gallery in Settings. The photo bytes live in IndexedDB on this
// device only (localStorage is too small for photos) and are shown
// through an object URL; nothing is uploaded anywhere.

import { materializePickedFile } from "./pickedFile";

const DB_NAME = "ediechatt-custom-bg";
const STORE = "bg";
const BLOB_KEY = "photo";
export const CUSTOM_BG_THEME_ID = "custom-photo";
export const CUSTOM_BG_MAX_BYTES = 25 * 1024 * 1024;

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          req.result.createObjectStore(STORE);
        } catch {
          // store already exists
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

let urlCache: string | null = null;

function dropUrlCache() {
  if (urlCache) {
    try {
      URL.revokeObjectURL(urlCache);
    } catch {
      // ignore
    }
    urlCache = null;
  }
}

/** Saves the picked gallery photo. False when it cannot be stored. */
export async function saveCustomBgPhoto(file: File): Promise<boolean> {
  if (!file.type.startsWith("image/") || file.size > CUSTOM_BG_MAX_BYTES) {
    return false;
  }
  // Copy the gallery pick into memory first (see pickedFile.ts):
  // storing the raw pick would read it later, after its Android
  // permission grant may already be gone.
  let safeFile: File;
  try {
    safeFile = await materializePickedFile(file);
  } catch {
    return false;
  }
  const db = await openDb();
  if (!db) return false;
  const ok = await new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(safeFile, BLOB_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
  try {
    db.close();
  } catch {
    // ignore
  }
  if (ok) dropUrlCache();
  return ok;
}

/** Object URL of the saved background photo, or null when none. */
export async function getCustomBgUrl(): Promise<string | null> {
  if (urlCache) return urlCache;
  const db = await openDb();
  if (!db) return null;
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(BLOB_KEY);
      req.onsuccess = () =>
        resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  try {
    db.close();
  } catch {
    // ignore
  }
  if (!blob) return null;
  try {
    urlCache = URL.createObjectURL(blob);
  } catch {
    return null;
  }
  return urlCache;
}

/** Removes the saved background photo from this device. */
export async function deleteCustomBgPhoto(): Promise<void> {
  dropUrlCache();
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(BLOB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
  try {
    db.close();
  } catch {
    // ignore
  }
}

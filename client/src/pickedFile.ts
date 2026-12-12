// Reading a file picked from the phone's gallery.
//
// On Android (Chrome, Samsung Internet, the installed PWA) a picked
// File is often not a real file on disk but a temporary permission
// grant to a content URI (gallery, Google Photos, a file manager).
// That grant can be revoked the moment the <input type="file"> is
// cleared (e.target.value = "") or after a delay, and the next read
// then fails with NotReadableError: "The requested file could not be
// read, typically due to permission problems that have occurred after
// a reference to a file was acquired." That is exactly the red error
// seen in the chat when sending a photo/video from the gallery.
//
// The fix: read the bytes into memory IMMEDIATELY, synchronously
// starting the read inside the change handler — before clearing the
// input and before any await/timer — and work with the in-memory
// copy from then on. Callers must therefore call
// materializePickedFile() first thing and only clear the input after
// it has resolved.
//
// One read path is not always enough on a real phone:
// - a cloud-only photo/video (Google Photos) is downloaded on first
//   access; that first read can fail while the download runs, and a
//   retry a moment later succeeds;
// - some gallery apps honour streaming or small slice reads but not
//   one whole-file read of a big video (and vice versa);
// - a read can also come back truncated, which must not be sent.
// So materializePickedFile tries several read paths and retries the
// whole sequence with short waits before giving up.

import { bytesToBase64 } from "./sdk-client";

const SLICE_BYTES = 1024 * 1024;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readViaFileReader(file: File): Promise<Uint8Array> {
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new Error("read failed"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsArrayBuffer(file);
  });
  return new Uint8Array(buffer);
}

async function readViaObjectUrl(file: File): Promise<Uint8Array> {
  const url = URL.createObjectURL(file);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("read failed");
    return new Uint8Array(await res.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function readViaStream(file: File): Promise<Uint8Array> {
  if (typeof file.stream !== "function") throw new Error("no stream");
  const reader = file.stream().getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function readViaSlices(file: File): Promise<Uint8Array> {
  const out = new Uint8Array(file.size);
  let offset = 0;
  while (offset < file.size) {
    const end = Math.min(offset + SLICE_BYTES, file.size);
    const part = new Uint8Array(await file.slice(offset, end).arrayBuffer());
    if (part.byteLength === 0) throw new Error("read failed");
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

type ReadPath = (file: File) => Promise<Uint8Array>;

/**
 * Copies a picked gallery file into memory and returns the copy.
 * The first read starts synchronously when this is called, so call
 * it straight from the input's change handler, before clearing the
 * input or awaiting anything else.
 */
export async function materializePickedFile(file: File): Promise<File> {
  const rounds: { paths: ReadPath[]; waitBeforeMs: number }[] = [
    {
      paths: [
        async (f) => new Uint8Array(await f.arrayBuffer()),
        readViaStream,
        readViaSlices,
        readViaFileReader,
        readViaObjectUrl,
      ],
      waitBeforeMs: 0,
    },
    // A cloud file may still be downloading after the first round.
    {
      paths: [readViaStream, readViaSlices, async (f) => new Uint8Array(await f.arrayBuffer())],
      waitBeforeMs: 700,
    },
    {
      paths: [readViaSlices, readViaStream, readViaFileReader],
      waitBeforeMs: 1800,
    },
  ];
  let lastError: unknown = new Error("read failed");
  for (const round of rounds) {
    if (round.waitBeforeMs > 0) await sleep(round.waitBeforeMs);
    for (const read of round.paths) {
      try {
        const bytes = await read(file);
        // A truncated copy must never be sent as if it were whole.
        if (file.size > 0 && bytes.byteLength !== file.size) {
          throw new Error("read failed");
        }
        return new File([bytes], file.name, {
          type: file.type,
          lastModified: file.lastModified,
        });
      } catch (e) {
        lastError = e;
      }
    }
  }
  throw lastError;
}

/**
 * Base64 of an in-memory blob, encoded in small chunks. Encoding a
 * whole 15 MB video in one FileReader data URL keeps several full
 * copies in memory at once, which can get the page killed on a
 * low-memory phone mid-send; chunking keeps only one small piece
 * plus the growing result string.
 */
export async function blobToBase64(blob: Blob): Promise<string> {
  const CHUNK = 3 * 16384; // multiple of 3: no padding mid-string
  let out = "";
  for (let offset = 0; offset < blob.size; offset += CHUNK) {
    const part = new Uint8Array(
      await blob.slice(offset, offset + CHUNK).arrayBuffer(),
    );
    out += bytesToBase64(part);
  }
  return out;
}

/** True for the browser's "file could not be read" permission error. */
export function isUnreadableFileError(e: unknown): boolean {
  if (e instanceof DOMException && e.name === "NotReadableError") {
    return true;
  }
  const message = e instanceof Error ? e.message : "";
  return /could not be read|nepodarilo prečítať|nepodařilo přečíst|nicht gelesen/i.test(
    message,
  );
}

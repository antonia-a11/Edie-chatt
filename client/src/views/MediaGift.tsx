import { useRef, useState } from "react";
import { Play, RotateCcw } from "lucide-react";
import { fileToBase64 } from "../sdk-client";
import { useSettings } from "../settings";
import { materializePickedFile } from "../pickedFile";

// Own-media gifts: a video gift NEVER plays longer than 5 seconds —
// however long the original video is, playback stops at 5 s. The same
// limit the server advertises in getShop (mediaGifts.videoMaxSeconds).
export const MEDIA_VIDEO_MAX_SECONDS = 5;

export type MediaGiftKind = "photo" | "video";

export interface PreparedMedia {
  dataBase64: string;
  mimeType: string;
}

// Prepares a picked photo gift: downscales to at most 1600 px on the
// long edge and re-encodes as JPEG so the upload stays within the
// server's 4 MB limit. Falls back to the raw file when canvas work is
// unavailable (e.g. a WebP the canvas cannot read).
async function preparePhotoGift(
  file: File,
): Promise<PreparedMedia> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("load failed"));
      el.src = url;
    });
    const max = 1600;
    const scale = Math.min(
      1,
      max / Math.max(img.naturalWidth, img.naturalHeight),
    );
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) throw new Error("no canvas");
    ctx2d.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.88),
    );
    if (!blob) throw new Error("no blob");
    return await fileToBase64(blob);
  } catch {
    return await fileToBase64(file);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Reads a picked gallery file into the base64 payload payMediaGift
// expects. Videos are sent as-is (the server caps them at 15 MB);
// photos are downscaled first.
export async function prepareMediaGift(
  file: File,
  kind: MediaGiftKind,
): Promise<PreparedMedia> {
  // Copy the gallery pick into memory first (see pickedFile.ts):
  // on Android its permission grant can be revoked before the read.
  const safeFile = await materializePickedFile(file);
  if (kind === "photo") return preparePhotoGift(safeFile);
  return await fileToBase64(safeFile);
}

/**
 * Player for a video gift: plays at most MEDIA_VIDEO_MAX_SECONDS
 * seconds and then stops — a longer original video is cut off at 5 s.
 * After the 5 seconds the viewer can replay, again only 5 s.
 */
export function VideoGiftPlayer({ src }: { src: string }) {
  const { tu } = useSettings();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);

  const stopAtLimit = () => {
    const v = videoRef.current;
    if (v && v.currentTime >= MEDIA_VIDEO_MAX_SECONDS) {
      v.pause();
      try {
        v.currentTime = MEDIA_VIDEO_MAX_SECONDS;
      } catch {
        // seeking is best-effort; the pause above is what matters
      }
      setPlaying(false);
      setFinished(true);
    }
  };

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) {
      v.pause();
      setPlaying(false);
      return;
    }
    if (finished || v.currentTime >= MEDIA_VIDEO_MAX_SECONDS) {
      try {
        v.currentTime = 0;
      } catch {
        // ignore — playback still restarts from the limit point guard
      }
      setFinished(false);
    }
    void v.play().catch(() => setPlaying(false));
  };

  return (
    <div className="relative overflow-hidden bg-black">
      <video
        ref={videoRef}
        src={src}
        className="max-h-80 w-full object-contain"
        playsInline
        preload="metadata"
        aria-label={tu("mgAria")}
        onTimeUpdate={stopAtLimit}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setFinished(true);
        }}
        onClick={toggle}
      />
      <span className="absolute right-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-black text-white">
        {tu("mgOnlyBadge", { sec: MEDIA_VIDEO_MAX_SECONDS })}
      </span>
      {!playing && (
        <button
          type="button"
          onClick={toggle}
          aria-label={finished ? tu("mgReplayAria") : tu("mgPlayAria")}
          className="absolute inset-0 flex items-center justify-center bg-black/25"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-black shadow-lg">
            {finished ? <RotateCcw size={24} /> : <Play size={26} />}
          </span>
        </button>
      )}
      {finished && (
        <p className="absolute inset-x-0 bottom-0 bg-black/65 px-3 py-1.5 text-center text-[11px] font-bold text-white">
          {tu("mgPlayedNote", { sec: MEDIA_VIDEO_MAX_SECONDS })}
        </p>
      )}
    </div>
  );
}

import { useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, Globe, Lock, Pencil, Trash2, X } from "lucide-react";
import { fileToBase64 } from "../sdk-client";
import { api } from "../api";
import { materializePickedFile } from "../pickedFile";
import type { CurrentUser } from "../lib";
import { useSettings } from "../settings";
import { Avatar, PresenceBadge } from "./ChatList";
import { ProfileEditModal } from "./Friends";
import { profileSummary } from "../profileInfo";
import { AgeBadge } from "./Terms";

// Downscales a picked photo to at most 512×512 and re-encodes it as
// JPEG, so the upload stays small and the stored profile photo loads
// fast everywhere it is shown.
async function preparePhoto(
  file: File,
): Promise<{ dataBase64: string; mimeType: string }> {
  // Copy the gallery pick into memory before anything else: on
  // Android its permission grant can be revoked (see pickedFile.ts).
  const safeFile = await materializePickedFile(file);
  const url = URL.createObjectURL(safeFile);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("load failed"));
      el.src = url;
    });
    const max = 512;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) throw new Error("no canvas");
    ctx2d.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob) throw new Error("no blob");
    return await fileToBase64(blob);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * My profile: the signed-in user's big avatar, name and e-mail, plus
 * the profile-photo controls — add / change a photo from the phone's
 * gallery and remove it again. The photo is saved on the server and
 * shown to everyone in Edie chatt wherever this user's avatar appears.
 */
export function ProfilePanel({
  token,
  user,
  open,
  onClose,
}: {
  token: string;
  user: CurrentUser;
  open: boolean;
  onClose: () => void;
}) {
  const { t, tu, setTermsOpen } = useSettings();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  const refreshProfile = () => {
    queryClient.invalidateQueries({ queryKey: ["me"] });
    queryClient.invalidateQueries({ queryKey: ["contacts"] });
    queryClient.invalidateQueries({ queryKey: ["people-all"] });
    queryClient.invalidateQueries({ queryKey: ["people"] });
    queryClient.invalidateQueries({ queryKey: ["friendRequests"] });
    queryClient.invalidateQueries({ queryKey: ["calls"] });
  };

  const savePhoto = useMutation({
    mutationFn: async (input: { dataBase64: string; mimeType: string }) =>
      await api.setProfilePhoto({
        token,
        dataBase64: input.dataBase64,
        mimeType: input.mimeType as "image/jpeg" | "image/png" | "image/webp",
      }),
    onSuccess: () => {
      setNotice(t("photoSaved"));
      refreshProfile();
    },
    onError: (e) => setError(e.message),
  });

  const removePhoto = useMutation({
    mutationFn: async () => await api.removeProfilePhoto({ token }),
    onSuccess: () => {
      setNotice(t("photoRemoved"));
      refreshProfile();
    },
    onError: (e) => setError(e.message),
  });

  // Private / public account switch: the choice is saved on the
  // server at once and the refreshed profile (the ["me"] query)
  // shows the new state everywhere.
  const setPrivacy = useMutation({
    mutationFn: async (isPrivate: boolean) =>
      await api.setAccountPrivacy({ token, isPrivate }),
    onSuccess: () => {
      setError("");
      setNotice(t("privacySaved"));
      refreshProfile();
    },
    onError: (e) => setError(e.message),
  });

  if (!open) return null;

  const busy = savePhoto.isPending || removePhoto.isPending;

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setError("");
    setNotice("");
    if (!file.type.startsWith("image/")) {
      input.value = "";
      setError(t("photoPickError"));
      return;
    }
    try {
      // The input is cleared only after the photo has been read
      // into memory — clearing it first revokes the gallery
      // permission on Android and the read fails.
      const prepared = await preparePhoto(file);
      savePhoto.mutate(prepared);
    } catch {
      setError(t("photoPickError"));
    } finally {
      input.value = "";
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("profile")}
      onClick={onClose}
    >
      <div
        className="glass max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl p-5 shadow-xl pb-safe sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 text-lg font-black text-[var(--text)]">
            {t("profile")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
          >
            <X size={19} />
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center text-center">
          <div className="relative">
            <Avatar
              name={user.name}
              color={user.color}
              size={112}
              photoUrl={user.photoUrl}
              online={user.online}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              aria-label={user.photoUrl ? t("changePhoto") : t("addPhoto")}
              className="absolute -bottom-1 -right-1 flex h-11 w-11 items-center justify-center rounded-full text-white shadow-md disabled:opacity-60"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              <Camera size={20} />
            </button>
          </div>
          <p className="mt-3 text-xl font-black text-[var(--text)]">
            {user.name}
          </p>
          <div className="mt-1">
            <PresenceBadge online={user.online} />
          </div>
          <p className="mt-2 max-w-xs text-sm font-semibold text-[var(--dim)]">
            {t("photoHint")}
          </p>
          <div className="mt-4 w-full rounded-2xl bg-[var(--surface-alt)] px-4 py-3 text-left">
            <p className="flex items-center gap-2">
              <AgeBadge />
              <span className="text-sm font-extrabold text-[var(--text)]">
                {t("age18Only")}
              </span>
            </p>
            {user.dateOfBirth && (
              <p className="mt-1.5 text-sm font-semibold text-[var(--dim)]">
                {t("ageDobInProfile")}:{" "}
                <span className="font-bold text-[var(--text)]">
                  {new Date(`${user.dateOfBirth}T00:00:00`).toLocaleDateString(
                    "sk-SK",
                  )}
                </span>
              </p>
            )}
            <p className="mt-1 text-sm font-semibold text-green-700 dark:text-green-400">
              {t("ageConfirmedNote")}
              {user.termsVersion ? ` (${user.termsVersion})` : ""}
            </p>
            <button
              type="button"
              onClick={() => setTermsOpen(true)}
              className="mt-2 font-extrabold text-[var(--accent)] underline"
            >
              {t("viewTerms")}
            </button>
          </div>

          {/* The personal profile filled in after registering:
              marital status, education, children, age, country —
              shown to other people, editable here. */}
          <div className="mt-3 w-full rounded-2xl bg-[var(--surface-alt)] px-4 py-3 text-left">
            <p className="font-extrabold text-[var(--text)]">
              {tu("profileSetupTitle")}
            </p>
            <p className="mt-1 text-sm font-semibold leading-snug text-[var(--dim)]">
              {profileSummary(tu, user)}
            </p>
            <button
              type="button"
              onClick={() => setEditProfileOpen(true)}
              aria-label={tu("editProfile")}
              className="mt-2.5 flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-extrabold text-white shadow"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              <Pencil size={15} />
              {tu("editProfile")}
            </button>
          </div>

          {/* Private / public account: one switch, saved on the
              server the moment it is tapped. Private = only my
              contacts can see and find me; public = everyone can. */}
          <div className="mt-3 w-full rounded-2xl bg-[var(--surface-alt)] px-4 py-3 text-left">
            <div className="flex items-center gap-3">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                style={{
                  background:
                    "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                }}
              >
                {user.isPrivate ? <Lock size={18} /> : <Globe size={18} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-extrabold text-[var(--text)]">
                  {t("accountPrivacy")}
                </span>
                <span className="block text-sm font-semibold text-[var(--dim)]">
                  {user.isPrivate ? t("privateAccount") : t("publicAccount")}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={user.isPrivate}
                aria-label={t("accountPrivacy")}
                disabled={setPrivacy.isPending}
                onClick={() => {
                  setError("");
                  setNotice("");
                  setPrivacy.mutate(!user.isPrivate);
                }}
                className="relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-60"
                style={{
                  background: user.isPrivate
                    ? "linear-gradient(135deg,var(--accent),var(--accent-deep))"
                    : "color-mix(in srgb, var(--dim) 45%, transparent)",
                }}
              >
                <span
                  aria-hidden="true"
                  className="absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all"
                  style={{ left: user.isPrivate ? 26 : 4 }}
                />
              </button>
            </div>
            <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
              {user.isPrivate
                ? t("privateAccountHint")
                : t("publicAccountHint")}
            </p>
          </div>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label={user.photoUrl ? t("changePhoto") : t("addPhoto")}
          onChange={onPick}
        />

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-full py-3 font-extrabold text-white shadow-md disabled:opacity-60"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            <Camera size={19} />
            {savePhoto.isPending
              ? t("photoSaving")
              : user.photoUrl
                ? t("changePhoto")
                : t("addPhoto")}
          </button>
          {user.photoUrl && (
            <button
              type="button"
              onClick={() => {
                setError("");
                setNotice("");
                removePhoto.mutate();
              }}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-red-300 py-2.5 font-extrabold text-red-500 disabled:opacity-60 dark:border-red-800"
            >
              <Trash2 size={17} />
              {t("removePhoto")}
            </button>
          )}
        </div>

        {notice && (
          <p className="mt-3 text-center text-sm font-extrabold text-green-600 dark:text-green-400">
            {notice}
          </p>
        )}
        {error && (
          <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-center text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}
      </div>
      <ProfileEditModal
        token={token}
        user={user}
        open={editProfileOpen}
        onClose={() => setEditProfileOpen(false)}
      />
    </div>
  );
}

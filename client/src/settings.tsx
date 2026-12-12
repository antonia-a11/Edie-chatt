import {
createContext,
useContext,
useEffect,
useMemo,
useRef,
useState,
type ChangeEvent,
type CSSProperties,
type ReactNode,
} from "react";
import { Bell, BellRing, Check, Download, Globe, ImagePlus, MapPin, Palette, Play, Search, Smartphone, Square, Trash, Upload, X } from "lucide-react";
import {
disablePush,
ensurePushSubscription,
getPushState,
lastPushErrorDetail,
notificationPermission,
pushToken,
sendTestPush,
watchNotificationPermission,
} from "./push";
import {
CUSTOM_RINGTONE_MAX_BYTES,
DEFAULT_RINGTONE_ID,
RINGTONES,
RINGTONE_CUSTOM_ID,
deleteCustomRingtone,
loadCustomRingtoneName,
loadRingtoneId,
playRingtonePreview,
saveCustomRingtone,
saveRingtoneId,
} from "./sound";
import { useInstallState } from "./install";
import {
CUSTOM_BG_THEME_ID,
deleteCustomBgPhoto,
getCustomBgUrl,
saveCustomBgPhoto,
} from "./customBg";
import { translateUi, type UKey, type UVars } from "./i18n-ui";
import { setUiLang } from "./lib";
import {
BG_THEMES,
COUNTRIES,
LANGUAGES,
bgThemeById,
detectBrowserLanguage,
translate,
type BgTheme,
type DetectedLocale,
type TKey,
} from "./i18n";

const LANG_KEY = "edie-chat-lang";
const LANG_AUTO_KEY = "edie-chat-lang-auto";
const BG_KEY = "edie-chat-bg";

function load(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function loadStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage unavailable — keep in memory only
  }
}

interface SettingsValue {
  lang: string;
  setLang: (code: string) => void;
  /** True when the language follows the detected country automatically. */
  langAuto: boolean;
  setLangAuto: (v: boolean) => void;
  /** What the device reports right now (language, country, time zone). */
  detected: DetectedLocale;
  /** Apply the detected language once, without turning auto back on. */
  applyDetectedLang: () => void;
  theme: BgTheme;
  themeId: string;
  setThemeId: (id: string) => void;
  /** Object URL of the person's own gallery photo background, if set. */
  customBgUrl: string | null;
  /** Saves a gallery photo as the background and applies it at once. */
  setCustomBgPhoto: (file: File) => Promise<boolean>;
  /** Removes the own photo and falls back to the default background. */
  removeCustomBgPhoto: () => Promise<void>;
  t: (key: TKey) => string;
  /** Translator for the chat / calls / rooms / gifts / hotel / shop /
   *  security UI strings (i18n-ui), with {placeholder} substitution. */
  tu: (key: UKey, vars?: UVars) => string;
  /** Inline style that applies the chosen background (and dark-neon text). */
  bgStyle: CSSProperties;
  open: boolean;
  setOpen: (v: boolean) => void;
  langOpen: boolean;
  setLangOpen: (v: boolean) => void;
  /** The global 18+ terms panel (opened from the auth screen, the age
   *  gate, the header, the profile, gifts and payouts). */
  termsOpen: boolean;
  setTermsOpen: (v: boolean) => void;
}

const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  // Detected once per mount from the device itself (locale + time zone).
  const [detected] = useState<DetectedLocale>(() => detectBrowserLanguage());
  const [langAuto, setLangAutoState] = useState<boolean>(() => {
    const stored = loadStored(LANG_AUTO_KEY);
    if (stored != null) return stored === "1";
    // No stored preference yet: a person who already picked a language
    // by hand keeps it (auto off); everyone else gets automatic on, so
    // a first open in any country lands in that country's language.
    return loadStored(LANG_KEY) == null;
  });
  const [lang, setLangState] = useState<string>(() => {
    const storedAuto = loadStored(LANG_AUTO_KEY);
    const autoOn = storedAuto != null ? storedAuto === "1" : loadStored(LANG_KEY) == null;
    if (autoOn) return detected.lang;
    return load(LANG_KEY, detected.lang);
  });
  const [themeId, setThemeIdState] = useState<string>(() =>
    load(BG_KEY, "default"),
  );
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  // When automatic is on, the language follows the detected country —
  // re-checked on every open of the app (this provider mounts then).
  useEffect(() => {
    if (langAuto && detected.lang !== lang) {
      save(LANG_KEY, detected.lang);
      setLangState(detected.lang);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [langAuto, detected.lang]);

  // The own-photo background lives in IndexedDB: load its object URL
  // once on open so a chosen photo is back right away.
  useEffect(() => {
    let alive = true;
    void getCustomBgUrl().then((url) => {
      if (alive && url) setCustomBgUrl(url);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Mirror the language into lib's formatting helpers during render,
  // before any child formats a date or amount: doing it in an effect
  // left every formatted date in the PREVIOUS language until the
  // next navigation re-rendered the view.
  setUiLang(lang);

  // Keep the document language in step for screen readers / browsers.
  useEffect(() => {
    try {
      document.documentElement.lang = lang;
    } catch {
      // no document (SSR/tests) — nothing to set
    }
  }, [lang]);

  const value = useMemo<SettingsValue>(() => {
    const theme = bgThemeById(themeId);
    const bgStyle: CSSProperties = {};
    if (themeId === CUSTOM_BG_THEME_ID && customBgUrl) {
      // The person's own gallery photo covers the whole app.
      const s = bgStyle as Record<string, string>;
      s["--app-background"] =
        `url("${customBgUrl}") center / cover no-repeat`;
      // The photo must stay visible, not covered: the glass panels
      // (greeting, search, recent chats, header…) go mostly
      // see-through with only a light blur, so the picture shows
      // through them, and the small surface-alt buttons turn
      // translucent too. Text stays dark on the light veil, so it
      // remains readable over the photo in light and dark mode
      // alike. Only this background changes — the built-in themes
      // keep their opaque panels.
      s["--glass-surface-pct"] = "35%";
      s["--glass-blur"] = "3px";
      s["--surface"] = "#ffffff";
      s["--surface-alt"] = "rgba(255, 255, 255, 0.45)";
      s["--text"] = "#12142a";
      s["--dim"] = "#333a58";
      s["--border"] = "rgba(255, 255, 255, 0.6)";
    } else if (theme.css) {
      (bgStyle as Record<string, string>)["--app-background"] = theme.css;
    }
    if (theme.dark) {
      const s = bgStyle as Record<string, string>;
      s["--text"] = "#f5f2ff";
      s["--dim"] = "#c9bdf5";
      s["--surface"] = "#261a47";
      s["--surface-alt"] = "#37255f";
      s["--border"] = "#4c3a7d";
    }
    return {
      lang,
      setLang: (code: string) => {
        // A manual pick is a deliberate choice: it turns automatic off
        // so the app never fights the person over their language.
        save(LANG_AUTO_KEY, "0");
        setLangAutoState(false);
        save(LANG_KEY, code);
        setLangState(code);
      },
      langAuto,
      setLangAuto: (v: boolean) => {
        save(LANG_AUTO_KEY, v ? "1" : "0");
        setLangAutoState(v);
        if (v) {
          save(LANG_KEY, detected.lang);
          setLangState(detected.lang);
        }
      },
      detected,
      applyDetectedLang: () => {
        save(LANG_KEY, detected.lang);
        setLangState(detected.lang);
      },
      theme,
      themeId,
      setThemeId: (id: string) => {
        save(BG_KEY, id);
        setThemeIdState(id);
      },
      customBgUrl,
      setCustomBgPhoto: async (file: File) => {
        const ok = await saveCustomBgPhoto(file);
        if (!ok) return false;
        const url = await getCustomBgUrl();
        setCustomBgUrl(url);
        save(BG_KEY, CUSTOM_BG_THEME_ID);
        setThemeIdState(CUSTOM_BG_THEME_ID);
        return true;
      },
      removeCustomBgPhoto: async () => {
        await deleteCustomBgPhoto();
        setCustomBgUrl(null);
        if (themeId === CUSTOM_BG_THEME_ID) {
          save(BG_KEY, "default");
          setThemeIdState("default");
        }
      },
      t: (key: TKey) => translate(lang, key),
      tu: (key: UKey, vars?: UVars) => translateUi(lang, key, vars),
      bgStyle,
      open,
      setOpen,
      langOpen,
      setLangOpen,
      termsOpen,
      setTermsOpen,
    };
  }, [lang, langAuto, detected, themeId, customBgUrl, open, langOpen, termsOpen]);

  return (
    <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
  );
}

export function useSettings(): SettingsValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings outside SettingsProvider");
  return ctx;
}

export function SettingsButton({
  compact = false,
  labelled = false,
}: {
  compact?: boolean;
  // Icon over its written name, always visible on the phone — the
  // owner asked that every top icon carry its label.
  labelled?: boolean;
}) {
  const { t, setOpen } = useSettings();
  if (labelled) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("settings")}
        className="header-neon-gold lux-icon-btn flex min-h-[50px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl bg-[var(--surface-alt)] px-0.5 py-1 font-extrabold"
      >
        <Palette size={19} className="shrink-0" />
        <span className="whitespace-nowrap text-center text-[8px] leading-[1.1] tracking-[-0.02em]">
          {t("settings")}
        </span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={t("settings")}
      className="header-neon-gold flex h-11 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3.5 font-bold"
    >
      <Palette size={18} />
      {!compact && <span className="hidden sm:inline">{t("settings")}</span>}
    </button>
  );
}

/**
 * The ONE button for all foreign languages. Every language lives behind
 * this single button — tapping it opens the language picker with all
 * 40 European languages and nothing else.
 */
export function LanguageButton({
  compact = false,
  labelled = false,
}: {
  compact?: boolean;
  labelled?: boolean;
}) {
  const { t, lang, setLangOpen } = useSettings();
  const current = LANGUAGES.find((l) => l.code === lang);
  if (labelled) {
    // "Jazyk / Language" written in full under the globe, on two
    // lines when the column is narrow — never cut with "…".
    return (
      <button
        type="button"
        onClick={() => setLangOpen(true)}
        aria-label={t("language")}
        className="header-neon-gold lux-icon-btn flex min-h-[50px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl bg-[var(--surface-alt)] px-0.5 py-1 font-extrabold"
      >
        <Globe size={19} className="shrink-0" />
        <span className="whitespace-nowrap text-center text-[8px] leading-[1.1] tracking-[-0.02em]">
          {t("languageShort")}
        </span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setLangOpen(true)}
      aria-label={t("language")}
      className="header-neon-gold flex h-11 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3.5 font-bold"
    >
      <Globe size={18} />
      {!compact && (
        <span className="hidden max-w-28 truncate sm:inline">
          {current?.native ?? t("language")}
        </span>
      )}
    </button>
  );
}

/** Background picker only — languages moved to their own button/panel. */
export function SettingsPanel() {
  const {
    open,
    setOpen,
    t,
    tu,
    lang,
    themeId,
    setThemeId,
    customBgUrl,
    setCustomBgPhoto,
    removeCustomBgPhoto,
  } = useSettings();
  const [bgError, setBgError] = useState("");
  const bgFileRef = useRef<HTMLInputElement>(null);
  const onBgFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setBgError("");
    try {
      // Clear the input only after the photo is read into memory:
      // clearing it first revokes the gallery permission on Android
      // and the read fails (see pickedFile.ts).
      const ok = await setCustomBgPhoto(file);
      if (!ok) setBgError(tu("customBgError"));
    } finally {
      input.value = "";
    }
  };
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("settings")}
      onClick={() => setOpen(false)}
    >
      <div
        className="glass flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] shadow-2xl sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-4">
          <Palette size={20} className="text-[var(--accent)]" />
          <h2 className="flex-1 text-lg font-black text-[var(--text)]">
            {t("settings")}
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t("close")}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 pb-safe">
          <h3 className="flex items-center gap-2 font-extrabold text-[var(--text)]">
            <Palette size={17} /> {t("background")}
          </h3>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {BG_THEMES.map((th) => {
              const active = th.id === themeId;
              const label = lang === "sk" ? th.nameSk : th.nameEn;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setThemeId(th.id)}
                  aria-label={`${t("background")}: ${label}`}
                  aria-pressed={active}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 p-2 ${
                    active
                      ? "border-[var(--accent)] bg-[var(--surface)]"
                      : "border-transparent bg-[var(--surface-alt)]"
                  }`}
                >
                  <span
                    className="relative block h-12 w-full overflow-hidden rounded-xl shadow-inner"
                    style={{ background: th.preview }}
                  >
                    {active && (
                      <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-black shadow">
                        <Check size={13} strokeWidth={3} />
                      </span>
                    )}
                  </span>
                  <span className="text-center text-xs font-bold leading-tight text-[var(--text)]">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Own photo from the gallery as the app background. */}
          <h3 className="mt-6 flex items-center gap-2 font-extrabold text-[var(--text)]">
            <ImagePlus size={17} /> {tu("customBgTitle")}
          </h3>
          <p className="mt-1 text-sm text-[var(--dim)]">{tu("customBgText")}</p>
          {customBgUrl && (
            <button
              type="button"
              onClick={() => setThemeId(CUSTOM_BG_THEME_ID)}
              aria-label={tu("customBgTitle")}
              aria-pressed={themeId === CUSTOM_BG_THEME_ID}
              className={`relative mt-3 block h-28 w-full overflow-hidden rounded-2xl border-2 ${
                themeId === CUSTOM_BG_THEME_ID
                  ? "border-[var(--accent)]"
                  : "border-transparent"
              }`}
            >
              <img
                src={customBgUrl}
                alt={tu("customBgTitle")}
                className="h-full w-full object-cover"
              />
              {themeId === CUSTOM_BG_THEME_ID && (
                <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white text-black shadow">
                  <Check size={14} strokeWidth={3} />
                </span>
              )}
            </button>
          )}
          <input
            ref={bgFileRef}
            type="file"
            accept="image/*"
            aria-label={tu("customBgPick")}
            className="hidden"
            onChange={(e) => void onBgFile(e)}
          />
          <button
            type="button"
            onClick={() => bgFileRef.current?.click()}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full py-2.5 font-extrabold text-white"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            <ImagePlus size={18} /> {tu("customBgPick")}
          </button>
          {customBgUrl && (
            <button
              type="button"
              onClick={() => void removeCustomBgPhoto()}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border)] py-2.5 font-bold text-red-500"
            >
              <Trash size={17} /> {tu("customBgRemove")}
            </button>
          )}
          {bgError && (
            <p className="mt-2 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
              {bgError}
            </p>
          )}

          <RingtoneSection />

          <PushSection />

          <InstallAppSection />
        </div>
      </div>
    </div>
  );
}

/**
 * Ringtone picker for incoming (video) calls, inside the settings
 * panel: the preset rings from sound.ts — each row selectable, each
 * with a play/stop preview — plus the person's own sound picked from
 * the phone's gallery/files, stored on the device (IndexedDB) and
 * looped when a call comes in. startRingtone() reads the saved choice
 * at the moment a call actually rings, so no context wiring is needed.
 */
function RingtoneSection() {
  const { t, lang } = useSettings();
  const [selected, setSelected] = useState<string>(() => loadRingtoneId());
  const [customName, setCustomName] = useState<string | null>(() =>
    loadCustomRingtoneName(),
  );
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const stopRef = useRef<(() => void) | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const stopPreview = () => {
    stopRef.current?.();
    stopRef.current = null;
    setPreviewing(null);
  };

  // Never leave a preview ringing after the panel closes.
  useEffect(() => stopPreview, []);

  const togglePreview = (id: string) => {
    if (previewing === id) {
      stopPreview();
      return;
    }
    stopPreview();
    stopRef.current = playRingtonePreview(id);
    setPreviewing(id);
  };

  const pick = (id: string) => {
    saveRingtoneId(id);
    setSelected(id);
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setError("");
    if (file.size > CUSTOM_RINGTONE_MAX_BYTES) {
      input.value = "";
      setError(t("ringtoneTooBig"));
      return;
    }
    void (async () => {
      try {
        // Clear the input only after the sound is read into memory:
        // clearing it first revokes the gallery permission on
        // Android and the read fails (see pickedFile.ts).
        const ok = await saveCustomRingtone(file);
        if (!ok) {
          setError(t("ringtoneSaveError"));
          return;
        }
        setCustomName(file.name);
        pick(RINGTONE_CUSTOM_ID);
      } finally {
        input.value = "";
      }
    })();
  };

  const removeCustom = () => {
    if (previewing === RINGTONE_CUSTOM_ID) stopPreview();
    void deleteCustomRingtone();
    setCustomName(null);
    if (selected === RINGTONE_CUSTOM_ID) pick(DEFAULT_RINGTONE_ID);
  };

  const renderRow = (id: string, name: string) => {
    const active = selected === id;
    const playing = previewing === id;
    return (
      <div
        key={id}
        className={`flex items-center gap-2 rounded-2xl px-3.5 py-2.5 ${
          active
            ? "bg-[var(--surface)] shadow-sm ring-2 ring-[var(--accent)]"
            : "bg-[var(--surface-alt)]"
        }`}
      >
        <button
          type="button"
          onClick={() => pick(id)}
          aria-label={`${t("ringtone")}: ${name}`}
          aria-pressed={active}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span className="min-w-0 flex-1 truncate font-bold text-[var(--text)]">
            {name}
          </span>
          {active && (
            <Check size={18} className="shrink-0 text-[var(--accent)]" />
          )}
        </button>
        <button
          type="button"
          onClick={() => togglePreview(id)}
          aria-label={playing ? t("ringtoneStopPreview") : t("ringtonePreview")}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--accent)] shadow-sm"
        >
          {playing ? <Square size={15} /> : <Play size={17} />}
        </button>
        {id === RINGTONE_CUSTOM_ID && (
          <button
            type="button"
            onClick={removeCustom}
            aria-label={t("ringtoneRemove")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-red-500 shadow-sm"
          >
            <Trash size={17} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="mt-6 border-t border-[var(--border)] pt-4">
      <h3 className="flex items-center gap-2 font-extrabold text-[var(--text)]">
        <BellRing size={17} /> {t("ringtone")}
      </h3>
      <p className="mt-2 text-sm font-semibold leading-relaxed text-[var(--dim)]">
        {t("ringtoneHint")}
      </p>
      <div className="mt-3 flex flex-col gap-1.5">
        {RINGTONES.map((r) =>
          renderRow(r.id, lang === "sk" ? r.nameSk : r.nameEn),
        )}
        {customName &&
          renderRow(
            RINGTONE_CUSTOM_ID,
            `${t("ringtoneCustom")} — ${customName}`,
          )}
      </div>
      <p className="mt-3 text-sm font-semibold leading-relaxed text-[var(--dim)]">
        {t("ringtoneCustomHint")}
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        aria-label={t("ringtoneUpload")}
        className="hidden"
        onChange={onFile}
      />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 font-extrabold text-white shadow"
        style={{
          background:
            "linear-gradient(135deg,var(--accent),var(--accent-deep))",
        }}
      >
        <Upload size={18} />
        {t("ringtoneUpload")}
      </button>
      {error && (
        <p className="mt-3 rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}


/** Push error text with where it stopped, when known — a screenshot
 *  of the failure then says why, instead of a bare "nefunguje". */
function pushErrorText(t: (key: TKey) => string): string {
  const detail = lastPushErrorDetail();
  return detail ? `${t("pushError")} (${detail})` : t("pushError");
}

/**
 * The blocked-notifications box. Once notifications were blocked,
 * the browser NEVER asks again — tapping "Zapnúť" cannot bring the
 * permission window back, and a button that silently does nothing
 * is exactly what the owner reported ("Nereaguje"). So when blocked,
 * the app says so plainly, gives the exact steps in the phone
 * settings, and the button becomes "check again" — which visibly
 * answers every tap, and returning from the settings is noticed
 * automatically (usePushReturnCheck) and finishes the job itself.
 */
function PushDeniedSteps() {
  const { t } = useSettings();
  return (
    <div className="mt-3 rounded-2xl bg-red-50 px-3.5 py-3 text-sm font-semibold leading-relaxed text-red-600 dark:bg-red-950 dark:text-red-300">
      <p className="font-bold">{t("pushDenied")}</p>
      <p className="mt-2 whitespace-pre-line">{t("pushDeniedSteps")}</p>
    </div>
  );
}

/** Re-check push whenever the person comes back to Ediechatt (from
 *  the phone settings where they just allowed notifications) or the
 *  permission itself changes. */
function usePushReturnCheck(onReturn: () => void) {
  const ref = useRef(onReturn);
  ref.current = onReturn;
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") ref.current();
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    const unwatch = watchNotificationPermission(() => ref.current());
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      unwatch();
    };
  }, []);
}

/**
 * Push upozornenia na hovory (Web Push) in the settings panel: the
 * switch that makes this phone ring for a call even when Ediechatt
 * is closed or the phone is locked. Turning it on asks for the
 * notification permission (a real tap, as browsers require) and
 * subscribes the phone on the server; "Vyskúšať" sends a test push
 * so the person can see it arrive. When the phone/browser cannot do
 * push (inside Muse's frame, iPhone Safari without the home-screen
 * app), the section says so plainly instead of promising a ring.
 * The panel lives outside App's state, so the session token is read
 * from the same localStorage key App keeps it in (push.ts).
 */
function PushSection() {
  const { t } = useSettings();
  const [state, setState] = useState<{
    supported: boolean;
    permission: NotificationPermission | "unsupported";
    subscribed: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const refresh = async (): Promise<{
    permission: NotificationPermission | "unsupported";
    status: string;
  }> => {
    // Show the real state first — never leave the button dead while
    // a server save is still running.
    const current = await getPushState();
    setState(current);
    // A browser subscription alone does not prove the SERVER has
    // this phone saved for the signed-in account (the save could
    // have failed, or the row belongs to the previous account on
    // this phone). When permission is granted, re-save — idempotent
    // — so "zapnuté ✓" here really means the server will push to
    // this phone.
    if (current.supported && current.permission === "granted") {
      const status = await ensurePushSubscription(pushToken(), {
        requestPermission: false,
      }).catch(() => "error" as const);
      if (status === "subscribed") setState(await getPushState());
      return { permission: current.permission, status };
    }
    return { permission: current.permission, status: current.permission };
  };
  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Back from the phone settings after allowing notifications:
  // notice it and finish turning push on without another hunt.
  usePushReturnCheck(() => {
    if (busy) return;
    const perm = notificationPermission();
    if (perm !== state?.permission || (perm === "granted" && !state?.subscribed)) {
      void refresh();
    }
  });

  const enable = async () => {
    setBusy(true);
    setNote("");
    setError("");
    try {
      if (notificationPermission() === "denied") {
        // Blocked: the browser will not ask again, so this tap is a
        // re-check — and it must visibly answer either way.
        const checked = await refresh();
        const now = notificationPermission();
        if (now === "denied") {
          setError(t("pushStillDenied"));
          return;
        }
        if (now === "granted") {
          if (checked.status === "subscribed") {
            setNote(t("pushOnNote"));
          } else {
            setError(pushErrorText(t));
          }
          return;
        }
        // "default" again: fall through and ask below.
      }
      const status = await ensurePushSubscription(pushToken(), {
        requestPermission: true,
      });
      if (status === "subscribed") {
        setNote(t("pushOnNote"));
      } else if (status === "denied") {
        setError(t("pushStillDenied"));
      } else if (status === "default") {
        setError(t("pushDismissed"));
      } else if (status === "unsupported") {
        setError(t("pushUnsupported"));
      } else {
        setError(pushErrorText(t));
      }
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const disable = async () => {
    setBusy(true);
    setNote("");
    setError("");
    try {
      await disablePush(pushToken());
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const test = async () => {
    setBusy(true);
    setNote("");
    setError("");
    try {
      const result = await sendTestPush();
      if (result.sent > 0) {
        setNote(t("pushTestOk"));
      } else {
        setError(pushTestFailText(t, result.failures));
      }
    } catch {
      setError(t("pushTestFail"));
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const on = state?.subscribed === true && state.permission === "granted";
  const denied = state?.permission === "denied";
  const enableLabel = busy
    ? denied
      ? t("pushChecking")
      : t("pushEnabling")
    : state == null
      ? t("pushChecking")
      : denied
        ? t("pushRecheck")
        : t("pushEnable");

  return (
    <div className="mt-6 border-t border-[var(--border)] pt-4">
      <h3 className="flex items-center gap-2 font-extrabold text-[var(--text)]">
        <Bell size={17} /> {t("pushTitle")}
      </h3>
      <p className="mt-2 text-sm font-semibold leading-relaxed text-[var(--dim)]">
        {t("pushHint")}
      </p>
      {state && !state.supported ? (
        <p className="mt-3 rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3 text-sm font-bold leading-relaxed text-[var(--text)]">
          {t("pushUnsupported")}
        </p>
      ) : on ? (
        <>
          <p className="mt-3 flex items-start gap-2 rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3 text-sm font-bold leading-relaxed text-[var(--text)]">
            <Check size={17} className="mt-0.5 shrink-0 text-green-600" />
            <span>{t("pushOnNote")}</span>
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void test()}
            aria-label={busy ? t("pushChecking") : t("pushTest")}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 font-extrabold text-white shadow disabled:opacity-60"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            <BellRing size={18} />
            {busy ? t("pushChecking") : t("pushTest")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void disable()}
            aria-label={t("pushDisable")}
            className="mt-2 w-full text-center text-sm font-extrabold text-red-500 underline disabled:opacity-60"
          >
            {t("pushDisable")}
          </button>
        </>
      ) : (
        <>
          {denied && <PushDeniedSteps />}
          <button
            type="button"
            disabled={busy || state == null}
            onClick={() => void enable()}
            aria-label={enableLabel}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 font-extrabold text-white shadow disabled:opacity-60"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            <Bell size={18} />
            {enableLabel}
          </button>
        </>
      )}
      {note && (
        <p className="mt-3 rounded-2xl bg-green-50 px-3.5 py-2.5 text-sm font-semibold text-green-700 dark:bg-green-950 dark:text-green-300">
          {note}
        </p>
      )}
      {error && (
        <p className="mt-3 rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

/** Test-push failure text with the push service's answer, when it
 *  gave one (403/410/…), so a failed test is diagnosable instead of
 *  a bare "nefunguje". 0 means the push service was never reached. */
function pushTestFailText(
  t: (key: TKey) => string,
  failures: number[] | undefined,
): string {
  const code = failures?.find((f) => f > 0);
  return code ? `${t("pushTestFail")} (${code})` : t("pushTestFail");
}

/**
 * The banner on Domov: until call notifications are on for THIS
 * phone, it says plainly at the top of the home screen that the
 * phone will not ring while Ediechatt is closed, with the one
 * button that turns them on (and, right after, a test button so
 * the person can see it work). This replaces both the unexplained
 * permission prompt on the first tap and hunting for the switch in
 * Settings — the two ways enabling push failed on a real phone.
 * Hidden where push cannot work at all (inside Muse's frame,
 * iPhone Safari without the home-screen app) and once push is on
 * and saved on the server for the signed-in account.
 */
export function PushBanner({ token }: { token: string }) {
  const { t } = useSettings();
  const [visible, setVisible] = useState(false);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const state = await getPushState();
      if (cancelled || !state.supported) return;
      if (state.permission === "granted" && state.subscribed) {
        // Browser says subscribed — make sure the server row for
        // the signed-in account exists too, then stay hidden.
        const status = await ensurePushSubscription(token, {
          requestPermission: false,
        }).catch(() => "error" as const);
        if (!cancelled && status !== "subscribed") {
          setVisible(true);
          setError(pushErrorText(t));
        }
        return;
      }
      if (cancelled) return;
      setDenied(state.permission === "denied");
      setVisible(true);
    })();
    return () => {
      cancelled = true;
    };
    // t is stable enough for the one error string above; re-running
    // on language change would re-check push for no reason.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // The person went to the phone settings, allowed notifications
  // there and came back: notice it and finish turning push on by
  // itself — no second hunt for the button.
  const returnCheck = async (): Promise<string> => {
    if (!visible || done || busy) return "skipped";
    const perm = notificationPermission();
    if (perm === "granted") {
      const status = await ensurePushSubscription(token, {
        requestPermission: false,
      }).catch(() => "error" as const);
      if (status === "subscribed") {
        setDenied(false);
        setDone(true);
        setNote(t("pushOnNote"));
        setError("");
      } else {
        setError(pushErrorText(t));
      }
      return status;
    } else if (perm === "default" && denied) {
      setDenied(false);
      setError("");
    } else if (perm === "denied" && !denied) {
      setDenied(true);
    }
    return perm;
  };
  usePushReturnCheck(() => void returnCheck());

  if (!visible) return null;

  const enable = async () => {
    setBusy(true);
    setNote("");
    setError("");
    try {
      if (notificationPermission() === "denied") {
        // Blocked in the phone settings: the browser never asks
        // again, so this tap re-checks — and visibly answers.
        await returnCheck();
        const now = notificationPermission();
        if (now === "denied") {
          setDenied(true);
          setError(t("pushStillDenied"));
          return;
        }
        // Granted: returnCheck already finished (done + note) or
        // showed the error — either way the tap visibly answered.
        if (now === "granted") return;
        // "default" again: fall through and ask below, in this tap.
      }
      const status = await ensurePushSubscription(token, {
        requestPermission: true,
      });
      if (status === "subscribed") {
        setDenied(false);
        setDone(true);
        setNote(t("pushOnNote"));
      } else if (status === "denied") {
        setDenied(true);
        setError(t("pushStillDenied"));
      } else if (status === "default") {
        setError(t("pushDismissed"));
      } else if (status === "unsupported") {
        setError(t("pushUnsupported"));
      } else {
        setError(pushErrorText(t));
      }
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setNote("");
    setError("");
    try {
      const result = await sendTestPush();
      if (result.sent > 0) {
        setNote(t("pushTestOk"));
      } else {
        setError(pushTestFailText(t, result.failures));
      }
    } catch {
      setError(t("pushTestFail"));
    } finally {
      setBusy(false);
    }
  };

  const enableLabel = busy
    ? denied
      ? t("pushChecking")
      : t("pushEnabling")
    : denied
      ? t("pushRecheck")
      : t("pushEnable");

  return (
    <section
      aria-label={t("pushTitle")}
      className="rounded-3xl p-4 shadow"
      style={{
        background:
          "linear-gradient(160deg,#16386b 0%,#0f2a52 55%,#0a1c3a 100%)",
        border: "1px solid rgba(255,210,63,0.65)",
        boxShadow:
          "inset 0 1px 0 rgba(255,255,255,0.35), 0 12px 32px rgba(0,0,0,0.35), 0 0 24px rgba(255,190,0,0.22)",
      }}
    >
      <div className="flex items-start gap-2.5">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#4a3200]"
          style={{
            background:
              "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)",
          }}
        >
          <BellRing size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-black leading-tight text-white">
            {done ? t("pushTitle") : t("pushBannerTitle")}
          </h2>
          {!done && (
            <p className="mt-1 text-sm font-semibold leading-relaxed text-white/85">
              {t("pushBannerText")}
            </p>
          )}
        </div>
        {done && (
          <button
            type="button"
            onClick={() => setVisible(false)}
            aria-label={t("close")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <X size={17} />
          </button>
        )}
      </div>
      {denied && !done && <PushDeniedSteps />}
      {note && (
        <p className="mt-3 rounded-2xl bg-green-50 px-3.5 py-2.5 text-sm font-semibold text-green-700">
          {note}
        </p>
      )}
      {error && (
        <p className="mt-3 rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold leading-relaxed text-red-600">
          {error}
        </p>
      )}
      {done ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void test()}
          aria-label={busy ? t("pushChecking") : t("pushTest")}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 font-extrabold text-white shadow disabled:opacity-60"
          style={{
            background:
              "linear-gradient(135deg,var(--accent),var(--accent-deep))",
          }}
        >
          <BellRing size={18} />
          {busy ? t("pushChecking") : t("pushTest")}
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void enable()}
          aria-label={enableLabel}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 text-base font-black text-white shadow disabled:opacity-60"
          style={{
            background:
              "linear-gradient(135deg,#ff2a4d,#ff0033 45%,#d6002b)",
            border: "2px solid #ffd700",
            boxShadow:
              "0 10px 24px rgba(120,0,20,0.45), 0 0 18px rgba(255,0,51,0.55)",
          }}
        >
          <Bell size={19} />
          {enableLabel}
        </button>
      )}
    </section>
  );
}

/**
 * "Add to home screen" section of the settings panel: explains that
 * Ediechatt can sit on the phone's home screen with a normal-size app
 * icon and open full-screen like a store app (e.g. TikTok). Exactly
 * ONE way to add it is shown at a time — the one-tap install button
 * when the browser offers it (Android Chrome), otherwise the manual
 * steps for Chrome and Safari (inside Muse's frame the browser
 * cannot install the page; it has to be open directly in the phone's
 * browser). Showing both at once let people add Ediechatt twice —
 * the installed app plus a browser shortcut — so two icons appeared
 * on the home screen; the owner reported that, and the section now
 * also says how to remove the extra icon.
 */
function InstallAppSection() {
  const { t } = useSettings();
  const { installed, canPrompt, promptInstall, clearInstalledHint } =
    useInstallState();

  return (
    <div className="mt-6 border-t border-[var(--border)] pt-4">
      <h3 className="flex items-center gap-2 font-extrabold text-[var(--text)]">
        <Smartphone size={17} /> {t("installApp")}
      </h3>
      <p className="mt-2 text-sm font-semibold leading-relaxed text-[var(--dim)]">
        {t("installAppText")}
      </p>
      {installed ? (
        <>
          <p className="mt-3 flex items-start gap-2 rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3 text-sm font-bold leading-relaxed text-[var(--text)]">
            <Check size={17} className="mt-0.5 shrink-0 text-green-600" />
            <span>{t("installInstalled")}</span>
          </p>
          <p className="mt-3 text-sm font-semibold leading-relaxed text-[var(--dim)]">
            {t("installDuplicateHint")}
          </p>
          <button
            type="button"
            onClick={clearInstalledHint}
            className="mt-2 text-sm font-extrabold text-[var(--accent)] underline"
          >
            {t("installAddAgain")}
          </button>
        </>
      ) : (
        <>
          <p className="mt-3 text-sm font-bold leading-relaxed text-[var(--text)]">
            {t("installOnceNote")}
          </p>
          {canPrompt ? (
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 font-extrabold text-white shadow"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              <Download size={18} />
              {t("installBtn")}
            </button>
          ) : (
            <p className="mt-3 text-sm font-semibold leading-relaxed text-[var(--dim)]">
              {t("installSteps")}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** Language picker — opened only by the single LanguageButton. */
export function LanguagePanel() {
  const {
    langOpen,
    setLangOpen,
    t,
    lang,
    setLang,
    langAuto,
    setLangAuto,
    detected,
    applyDetectedLang,
  } = useSettings();
  const [query, setQuery] = useState("");
  if (!langOpen) return null;

  const detectedLangDef = LANGUAGES.find((l) => l.code === detected.lang);
  const detectedCountryName = detected.countryDef
    ? lang === "sk"
      ? detected.countryDef.nameSk
      : detected.countryDef.nameEn
    : null;
  const detectedSignals = [
    detected.locale,
    detected.timezone,
  ]
    .filter(Boolean)
    .join(" · " );

  const q = query.trim().toLowerCase();
  const langs = q
    ? LANGUAGES.filter(
        (l) =>
          l.native.toLowerCase().includes(q) ||
          l.english.toLowerCase().includes(q) ||
          l.code.includes(q) ||
          COUNTRIES.some(
            (c) =>
              c.lang === l.code &&
              (c.nameSk.toLowerCase().includes(q) ||
                c.nameEn.toLowerCase().includes(q) ||
                c.code.toLowerCase() === q),
          ),
      )
    : LANGUAGES;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("language")}
      onClick={() => setLangOpen(false)}
    >
      <div
        className="glass flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] shadow-2xl sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-4">
          <Globe size={20} className="text-[var(--accent)]" />
          <h2 className="flex-1 text-lg font-black text-[var(--text)]">
            {t("language")}
          </h2>
          <button
            type="button"
            onClick={() => setLangOpen(false)}
            aria-label={t("close")}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 pb-safe">
          {/* Automatic language by country */}
          <div className="rounded-3xl bg-[var(--surface-alt)] p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--accent)]">
                <MapPin size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-extrabold leading-tight text-[var(--text)]">
                  {t("autoLanguage")}
                </p>
                <p className="mt-0.5 text-xs font-bold leading-tight text-[var(--dim)]">
                  {langAuto ? t("autoOn") : t("autoOff")}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={langAuto}
                aria-label={t("autoLanguage")}
                onClick={() => setLangAuto(!langAuto)}
                className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${
                  langAuto ? "bg-[var(--accent)]" : "bg-[var(--border)]"
                }`}
              >
                <span
                  className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${
                    langAuto ? "left-7" : "left-1"
                  }`}
                />
              </button>
            </div>
            <p className="mt-3 text-sm font-semibold leading-relaxed text-[var(--dim)]">
              {t("autoLanguageHint")}
            </p>
            <div className="mt-3 rounded-2xl bg-[var(--surface)] px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">
                <Globe size={13} /> {t("autoDetected")}
              </p>
              <p className="mt-1 font-bold leading-snug text-[var(--text)]">
                {detectedCountryName
                  ? `${detectedCountryName} — `
                  : ""}
                {detectedLangDef?.native ?? detected.lang}
                {detectedLangDef ? ` (${detectedLangDef.english})` : ""}
              </p>
              {detectedSignals && (
                <p className="mt-0.5 break-words text-xs font-semibold text-[var(--dim)]">
                  {detectedSignals}
                </p>
              )}
              {!langAuto && detected.lang !== lang && (
                <button
                  type="button"
                  onClick={applyDetectedLang}
                  className="mt-2.5 w-full rounded-full px-4 py-2.5 text-sm font-extrabold text-white"
                  style={{
                    background:
                      "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                  }}
                >
                  {t("autoApplyDetected")}: {detectedLangDef?.native ?? detected.lang}
                </button>
              )}
            </div>
            {!langAuto && (
              <p className="mt-2.5 text-xs font-semibold leading-relaxed text-[var(--dim)]">
                {t("autoManualNote")}
              </p>
            )}
          </div>

          <div className="relative mt-4">
            <Search
              size={17}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("searchLanguage")}
              aria-label={t("searchLanguage")}
              className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-10 pr-4 text-sm font-semibold text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
            />
          </div>
          <div className="mt-3 flex flex-col gap-1 pb-2">
            {langs.map((l) => {
              const active = l.code === lang;
              const countries = COUNTRIES.filter((c) => c.lang === l.code)
                .map((c) => (lang === "sk" ? c.nameSk : c.nameEn))
                .join(", ");
              return (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => {
                    setLang(l.code);
                    setLangOpen(false);
                  }}
                  aria-label={`${t("language")}: ${l.native}`}
                  aria-pressed={active}
                  className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left ${
                    active
                      ? "bg-[var(--surface)] shadow-sm ring-2 ring-[var(--accent)]"
                      : "bg-[var(--surface-alt)]"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold leading-tight text-[var(--text)]">
                      {l.native}
                    </span>
                    <span className="block text-xs font-semibold leading-tight text-[var(--dim)]">
                      {l.english}
                      {countries ? ` · ${countries}` : ""}
                    </span>
                  </span>
                  {active && (
                    <Check size={18} className="shrink-0 text-[var(--accent)]" />
                  )}
                </button>
              );
            })}
            {langs.length === 0 && (
              <p className="py-3 text-center text-sm font-semibold text-[var(--dim)]">
                {t("searchLanguage")}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

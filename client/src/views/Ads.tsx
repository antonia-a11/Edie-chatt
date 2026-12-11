import { useState } from "react";
import {
  Megaphone,
  X,
  ChevronDown,
  MessagesSquare,
  Gift,
  LogIn,
  Check,
  Info,
} from "lucide-react";
import { useSettings } from "../settings";

/**
 * Reklamný priestor Edie chatt.
 *
 * Reserved, clearly labelled ad slots — ready for real partner ads.
 * No fake advertiser is shown: while a slot is empty it displays the
 * honest placeholder "Tu môže byť vaša reklama" with a working
 * "Chcem inzerovať" action that opens the info panel explaining every
 * placement, format and how advertising is approved by the owner.
 * Each slot is tucked away behind a small "REKLAMA" button and only
 * expands when tapped; the X button folds it back into that button.
 */

/** The small button an ad slot hides behind until it is tapped open. */
function AdToggleButton({ onOpen }: { onOpen: () => void }) {
  const { t } = useSettings();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t("adLabel")}
      aria-expanded={false}
      className="ad-slot glass inline-flex items-center gap-1.5 rounded-full py-1.5 pl-3 pr-2.5 text-[11px] font-black tracking-[0.12em] text-[var(--text)] shadow-sm"
    >
      <Megaphone size={13} className="text-amber-500" />
      {t("adLabel")}
      <ChevronDown size={13} className="text-[var(--dim)]" />
    </button>
  );
}

export function AdBanner({ compact = false }: { compact?: boolean }) {
  const { t } = useSettings();
  const [open, setOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  if (!open) {
    return (
      <div className="flex">
        <AdToggleButton onOpen={() => setOpen(true)} />
      </div>
    );
  }

  return (
    <>
      <section
        aria-label={t("adLabel")}
        className="ad-slot glass relative overflow-hidden rounded-3xl shadow-sm"
      >
        <span className="absolute right-3 top-2.5 text-[10px] font-black tracking-[0.14em] text-[var(--dim)]">
          {t("adLabel")}
        </span>
        <div className={`flex items-center gap-3 ${compact ? "px-3.5 py-3 pr-9" : "px-4 py-3.5 pr-10"}`}>
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
            style={{
              background: "linear-gradient(135deg,#f59e0b,#f97316 55%,#ec4899)",
            }}
          >
            <Megaphone size={21} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-black leading-tight text-[var(--text)]">
              {t("adHeadline")}
            </span>
            <span className="mt-0.5 block text-[13px] font-semibold leading-snug text-[var(--dim)]">
              {t("adText")}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            className="shrink-0 rounded-full bg-amber-500 px-3.5 py-2 text-sm font-extrabold text-white shadow-sm"
          >
            {t("adCta")}
          </button>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={t("adHide")}
          className="absolute right-1.5 top-6 flex h-8 w-8 items-center justify-center rounded-full text-[var(--dim)]"
        >
          <X size={15} />
        </button>
      </section>
      {infoOpen && <AdInfoPanel onClose={() => setInfoOpen(false)} />}
    </>
  );
}

export function AdCard() {
  const { t, tu } = useSettings();
  const [open, setOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  if (!open) {
    return (
      <div className="mt-3 flex">
        <AdToggleButton onOpen={() => setOpen(true)} />
      </div>
    );
  }

  return (
    <>
      <section
        aria-label={t("adLabel")}
        className="ad-slot glass relative mt-3 overflow-hidden rounded-3xl p-4 shadow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-[0.14em] text-[var(--dim)]">
            <Megaphone size={12} />
            {t("adLabel")}
          </span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t("adHide")}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)]"
          >
            <X size={15} />
          </button>
        </div>

        <div
          aria-hidden="true"
          className="mt-3 flex h-28 items-center justify-center rounded-2xl border-2 border-dashed border-amber-400/50"
          style={{
            background:
              "linear-gradient(135deg, rgba(245,158,11,0.14), rgba(236,72,153,0.12))",
          }}
        >
          <span className="flex flex-col items-center gap-1 px-4 text-center">
            <Megaphone size={26} className="text-amber-500" />
            <span className="text-sm font-black text-[var(--text)]">
              {t("adHeadline")}
            </span>
            <span className="text-xs font-semibold text-[var(--dim)]">
              {tu("adFormatLine")}
            </span>
          </span>
        </div>

        <p className="mt-3 text-sm font-semibold leading-snug text-[var(--dim)]">
          {t("adCardText")}
        </p>
        <button
          type="button"
          onClick={() => setInfoOpen(true)}
          className="mt-3 w-full rounded-full py-2.5 font-extrabold text-white shadow-sm"
          style={{
            background: "linear-gradient(135deg,#f59e0b,#f97316 55%,#ec4899)",
          }}
        >
          {t("adCta")}
        </button>
      </section>
      {infoOpen && <AdInfoPanel onClose={() => setInfoOpen(false)} />}
    </>
  );
}

function AdInfoPanel({ onClose }: { onClose: () => void }) {
  const { t } = useSettings();
  const placements = [
    { icon: MessagesSquare, text: t("adPlacementChats") },
    { icon: Gift, text: t("adPlacementGifts") },
    { icon: LogIn, text: t("adPlacementLogin") },
  ];
  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("adInfoTitle")}
      onClick={onClose}
    >
      <div
        className="glass max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] p-5 shadow-2xl pb-safe sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white"
            style={{
              background: "linear-gradient(135deg,#f59e0b,#f97316 55%,#ec4899)",
            }}
          >
            <Megaphone size={21} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-black leading-tight text-[var(--text)]">
              {t("adInfoTitle")}
            </h2>
            <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
              {t("adLabel")} · Edie chatt
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
          >
            <X size={19} />
          </button>
        </div>

        <p className="mt-4 text-sm font-semibold leading-relaxed text-[var(--text)]">
          {t("adInfoText")}
        </p>

        <h3 className="mt-4 font-extrabold text-[var(--text)]">
          {t("adPlacementsTitle")}
        </h3>
        <ul className="mt-2 flex flex-col gap-2">
          {placements.map((p) => (
            <li
              key={p.text}
              className="flex items-start gap-2.5 rounded-2xl bg-[var(--surface-alt)] px-3.5 py-2.5"
            >
              <p.icon size={17} className="mt-0.5 shrink-0 text-amber-600" />
              <span className="text-sm font-semibold text-[var(--text)]">
                {p.text}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-4 rounded-2xl bg-amber-500/10 px-3.5 py-3">
          <p className="flex items-start gap-2 text-sm font-semibold leading-relaxed text-[var(--text)]">
            <Info size={16} className="mt-0.5 shrink-0 text-amber-600" />
            <span>{t("adInfoNote")}</span>
          </p>
          <p className="mt-2 flex items-start gap-2 text-sm font-semibold leading-relaxed text-[var(--text)]">
            <Check size={16} className="mt-0.5 shrink-0 text-green-600" />
            <span>{t("adInfoFormat")}</span>
          </p>
        </div>

        <p className="mt-4 text-sm font-semibold leading-relaxed text-[var(--dim)]">
          {t("adInfoContact")}
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-full py-3 font-extrabold text-white"
          style={{
            background: "linear-gradient(135deg,#f59e0b,#f97316 55%,#ec4899)",
          }}
        >
          {t("close")}
        </button>
      </div>
    </div>
  );
}

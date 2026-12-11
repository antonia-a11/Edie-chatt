import { useRef, useState } from "react";
import { Check, Copy, Mail, Phone, Send, X } from "lucide-react";
import { useSettings } from "../settings";

const SEND_GRADIENT = "linear-gradient(135deg,#16a34a,#0d9488)";

type Channel = "sms" | "email";

/**
 * Front-screen invite: one small button that sends the Edie chatt invitation
 * to another person. Tapping it opens a panel with two channels: by phone
 * number (SMS) and by e-mail. The send buttons open the phone's own app
 * via an `sms:` / `mailto:` link in a NEW browsing context
 * (`window.open`): a plain in-page anchor navigates the artifact's own
 * sandboxed iframe, which silently swallows the hand-off — the app never
 * opens and the invite "can't be sent". The panel stays open after the
 * tap and offers a copy-the-text fallback, so the invitation can always
 * be delivered even when the device blocks the hand-off. Nothing is sent
 * from a server.
 *
 * The invitation carries NO tappable link, deliberately: Edie chatt has
 * no public web address (it lives inside Muse and reaches another
 * person only when the owner shares it from Muse, which the shell
 * owns — the app cannot read or mint that address). An earlier version
 * just said "open Edie chatt", so the e-mail arrived "without a link"
 * and the recipient was stuck. The text now walks the recipient step by
 * step into Edie chatt through Muse, and the panel tells the sender the
 * Edie chatt share in Muse is still needed for the person to open it.
 */
export function InviteBySms({ fromName }: { fromName?: string }) {
  const { t, tu } = useSettings();
  const [open, setOpen] = useState(false);
  const [channel, setChannel] = useState<Channel>("sms");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cleaned = phone.replace(/[\s()-]/g, "");
  const phoneValid = /^\+?\d{9,15}$/.test(cleaned);
  const trimmedEmail = email.trim();
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);

  // Step-by-step invitation: there is no link to Edie chatt the message
  // could carry (see the component comment), so the text itself has to
  // get the person there — open Muse, open Edie chatt in it, register
  // under their name, then find the sender by name.
  const body = [
    tu("invMsg1"),
    tu("invMsg2"),
    tu("invMsg3"),
    tu("invMsg4"),
    tu("invMsg5"),
    fromName ? tu("invMsg6Name", { name: fromName }) : tu("invMsg6"),
    tu("invMsg7"),
  ].join("\n");

  // `?&body=` is the form both iOS and Android Messages accept.
  const smsHref = `sms:${cleaned}?&body=${encodeURIComponent(body)}`;
  const mailHref = `mailto:${encodeURIComponent(trimmedEmail)}?subject=${encodeURIComponent(
    t("inviteEmailSubject"),
  )}&body=${encodeURIComponent(body)}`;

  const switchChannel = (next: Channel) => {
    setChannel(next);
    setError("");
    setSent(false);
    setCopied(false);
  };

  const handleSend = () => {
    if (channel === "sms") {
      if (!cleaned) {
        setError(t("invitePhoneEmpty"));
        return;
      }
      if (!phoneValid) {
        setError(t("invitePhoneError"));
        return;
      }
    } else {
      if (!trimmedEmail) {
        setError(t("inviteEmailEmpty"));
        return;
      }
      if (!emailValid) {
        setError(t("inviteEmailError"));
        return;
      }
    }
    setError("");
    // Open the hand-off in a new browsing context so the shell can pass
    // it to the Messages / Mail app; an in-iframe navigation to `sms:` or
    // `mailto:` is dropped by the sandbox. The panel deliberately stays
    // open: if the hand-off was blocked anyway, the copy fallback below
    // still lets the person send the invitation by hand.
    try {
      window.open(channel === "sms" ? smsHref : mailHref, "_blank");
    } catch {
      // hand-off blocked — the copy fallback below is the way out
    }
    setSent(true);
  };

  const handleCopy = async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(body);
      ok = true;
    } catch {
      // Clipboard API unavailable (permissions/sandbox): select-and-copy
      // through a temporary textarea instead.
      try {
        const ta = document.createElement("textarea");
        ta.value = body;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2500);
    }
  };

  const close = () => {
    setOpen(false);
    setError("");
    setSent(false);
    setCopied(false);
  };

  const isSms = channel === "sms";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("inviteSms")}
        title={t("inviteSub")}
        className="lux-tile inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full py-1.5 pl-2.5 pr-3 text-white"
        style={{ background: SEND_GRADIENT }}
      >
        <Send size={16} />
        <span className="text-[13px] font-extrabold leading-tight">
          {t("inviteShort")}
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={isSms ? t("inviteSmsTitle") : t("inviteEmailTitle")}
          onClick={close}
        >
          <div
            className="glass max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl p-4 shadow-xl pb-safe sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center gap-2">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                style={{ background: SEND_GRADIENT }}
              >
                <Send size={20} />
              </span>
              <h2 className="min-w-0 flex-1 text-lg font-black text-[var(--text)]">
                {isSms ? t("inviteSmsTitle") : t("inviteEmailTitle")}
              </h2>
              <button
                type="button"
                onClick={close}
                aria-label={t("close")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={19} />
              </button>
            </div>

            <div
              className="mt-2 grid grid-cols-2 gap-1 rounded-full bg-[var(--surface-alt)] p-1"
              role="tablist"
              aria-label={isSms ? t("inviteSmsTitle") : t("inviteEmailTitle")}
            >
              <button
                type="button"
                role="tab"
                aria-selected={isSms}
                onClick={() => switchChannel("sms")}
                className={`flex items-center justify-center gap-2 rounded-full py-2.5 font-extrabold ${
                  isSms
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                    : "text-[var(--dim)]"
                }`}
              >
                <Phone size={18} />
                {t("invitePhoneLabel")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={!isSms}
                onClick={() => switchChannel("email")}
                className={`flex items-center justify-center gap-2 rounded-full py-2.5 font-extrabold ${
                  !isSms
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                    : "text-[var(--dim)]"
                }`}
              >
                <Mail size={18} />
                {t("inviteEmailLabel")}
              </button>
            </div>

            <p className="mt-3 text-sm font-semibold text-[var(--dim)]">
              {isSms ? t("inviteSmsText") : t("inviteEmailText")}
            </p>

            {isSms ? (
              <>
                <label
                  htmlFor="invite-phone"
                  className="mt-4 block text-sm font-bold text-[var(--text)]"
                >
                  {t("invitePhoneLabel")}
                </label>
                <input
                  id="invite-phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setError("");
                    setSent(false);
                  }}
                  placeholder="+421 900 123 456"
                  autoFocus
                  className="mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
                />
              </>
            ) : (
              <>
                <label
                  htmlFor="invite-email"
                  className="mt-4 block text-sm font-bold text-[var(--text)]"
                >
                  {t("inviteEmailLabel")}
                </label>
                <input
                  id="invite-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                    setSent(false);
                  }}
                  placeholder="jan.novak@example.sk"
                  autoFocus
                  className="mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
                />
              </>
            )}
            {error && (
              <p className="mt-2 text-sm font-semibold text-red-500">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleSend}
              aria-label={isSms ? t("inviteSmsSend") : t("inviteEmailSend")}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-lg font-extrabold text-white shadow-md"
              style={{ background: SEND_GRADIENT }}
            >
              {isSms ? <Send size={20} /> : <Mail size={20} />}
              {isSms ? t("inviteSmsSend") : t("inviteEmailSend")}
            </button>
            <p className="mt-2 text-center text-xs font-semibold text-[var(--dim)]">
              {isSms ? t("inviteSmsNote") : t("inviteEmailNote")}
            </p>
            <p className="mt-3 rounded-2xl bg-[var(--surface-alt)] p-3 text-sm font-semibold leading-relaxed text-[var(--text)]">
              {t("inviteNoLinkHint")}
            </p>

            {sent && (
              <div className="mt-4 rounded-2xl bg-[var(--surface-alt)] p-3">
                <p className="text-sm font-semibold text-[var(--text)]">
                  {isSms ? t("inviteSmsFallback") : t("inviteEmailFallback")}
                </p>
                <p className="mt-2 rounded-xl bg-[var(--surface)] p-3 text-sm font-semibold leading-relaxed text-[var(--text)]">
                  {body}
                </p>
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label={t("inviteCopyText")}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--surface)] py-3 font-extrabold text-[var(--text)] shadow-sm"
                >
                  {copied ? <Check size={19} /> : <Copy size={19} />}
                  {copied ? t("inviteCopied") : t("inviteCopyText")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

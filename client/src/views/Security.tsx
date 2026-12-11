import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
AlertTriangle,
Ban,
BellRing,
Clock3,
CreditCard,
Flag,
KeyRound,
Landmark,
Lock,
LogOut,
MailWarning,
MessageSquareWarning,
ShieldCheck,
Smartphone,
X,
} from "lucide-react";
import { api } from "../api";
import { formatEur, formatFullDate } from "../lib";
import { deviceWord, securityEventLabel } from "../i18n-ui";
import { useSettings } from "../settings";

// ---------------------------------------------------------------------------
// Bezpečnosť a ochrana proti podvodom (Security & fraud protection)
// ---------------------------------------------------------------------------
//
// The Security section: one button in the header (and on the sign-in
// screen) opens a panel that shows, in plain Slovak:
// - how Edie chatt protects the account (the same measures the server
//   actually enforces — terms section 15),
// - how much of today's anti-fraud limits the user has used,
// - the user's own security log (sign-ins, failed attempts, bank
//   account changes, payouts, stopped operations),
// - their signed-in devices with a "sign out everywhere else" button,
// - anti-fraud tips,
// - and, for the founder only, the fraud overview: contacts flagged
//   after repeated reports, currently locked accounts and the latest
//   security events across the app.

function EventRow({
  kind,
  detail,
  createdAt,
  userName,
}: {
  kind: string;
  detail: string;
  createdAt: string;
  userName?: string;
}) {
  const { lang } = useSettings();
  const danger =
    kind === "login_failed" ||
    kind === "login_locked" ||
    kind === "limit_blocked" ||
    kind === "contact_flagged";
  return (
    <li className="flex gap-3 rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3">
      <span
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          danger
            ? "bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-300"
            : "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300"
        }`}
      >
        {danger ? <AlertTriangle size={16} /> : <ShieldCheck size={16} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-extrabold leading-snug text-[var(--text)]">
          {securityEventLabel(lang, kind)}
          {userName ? ` — ${userName}` : ""}
        </span>
        <span className="mt-0.5 block text-sm font-semibold leading-snug text-[var(--dim)]">
          {detail}
        </span>
        <span className="mt-0.5 block text-xs font-semibold text-[var(--dim)]">
          {formatFullDate(createdAt)}
        </span>
      </span>
    </li>
  );
}

function LimitRow({
  label,
  usedText,
  capText,
  ratio,
}: {
  label: string;
  usedText: string;
  capText: string;
  ratio: number;
}) {
  const pct = Math.min(100, Math.max(0, Math.round(ratio * 100)));
  return (
    <li>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-extrabold text-[var(--text)]">
          {label}
        </span>
        <span className="text-sm font-bold text-[var(--dim)]">
          {usedText} / {capText}
        </span>
      </div>
      <div
        className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className={`h-full rounded-full ${
            pct >= 100 ? "bg-red-500" : pct >= 75 ? "bg-amber-500" : "bg-green-500"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </li>
  );
}

function ProtectionRow({
  icon,
  title,
  text,
}: {
  icon: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <li className="flex gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--accent)]">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-extrabold leading-snug text-[var(--text)]">
          {title}
        </span>
        <span className="mt-0.5 block text-sm font-semibold leading-snug text-[var(--dim)]">
          {text}
        </span>
      </span>
    </li>
  );
}

/** Header button + the security panel. Without a token (sign-in
 *  screen) the panel shows only the general protections and tips. */
export function SecurityWidget({
  token,
  labelled = false,
}: {
  token: string;
  // Icon over its written name, always visible on the phone.
  labelled?: boolean;
}) {
  const { t, tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const signedIn = token.length > 0;

  const securityQuery = useQuery({
    queryKey: ["mySecurity", token],
    queryFn: () => api.getMySecurity({ token }),
    enabled: open && signedIn,
  });
  const security = securityQuery.data;
  const isFounder = security?.isFounder ?? false;

  const fraudQuery = useQuery({
    queryKey: ["fraudOverview", token],
    queryFn: () => api.getFraudOverview({ token }),
    enabled: open && signedIn && isFounder,
  });
  const fraud = fraudQuery.data;

  const logoutAll = useMutation({
    mutationFn: async () => await api.logoutAllSessions({ token }),
    onSuccess: (res) => {
      setNotice(
        res.closedCount > 0
          ? tu("secNoticeClosed", { count: res.closedCount })
          : tu("secNoticeNone"),
      );
      queryClient.invalidateQueries({ queryKey: ["mySecurity"] });
    },
    onError: (e) => setNotice(e.message),
  });

  return (
    <>
      {labelled ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t("security")}
          className="header-neon-gold lux-icon-btn flex min-h-[50px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl bg-[var(--surface-alt)] px-0.5 py-1 font-extrabold"
        >
          <ShieldCheck size={19} className="shrink-0" />
          <span className="whitespace-nowrap text-center text-[8px] leading-[1.1] tracking-[-0.02em]">
            {t("security")}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t("security")}
          className="header-neon-gold flex h-11 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3.5 font-bold"
        >
          <ShieldCheck size={18} />
          <span className="hidden sm:inline">{t("security")}</span>
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t("securityTitle")}
          onClick={() => setOpen(false)}
        >
          <div
            className="glass flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] shadow-2xl sm:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-4">
              <ShieldCheck size={20} className="shrink-0 text-green-600" />
              <h2 className="min-w-0 flex-1 text-lg font-black text-[var(--text)]">
                {t("securityTitle")}
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("close")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 pb-safe">
              <h3 className="font-extrabold text-[var(--text)]">
                {tu("secProtectTitle")}
              </h3>
              <ul className="mt-3 flex flex-col gap-3.5">
                <ProtectionRow
                  icon={<KeyRound size={19} />}
                  title={tu("secP1Title")}
                  text={tu("secP1Text")}
                />
                <ProtectionRow
                  icon={<Lock size={19} />}
                  title={tu("secP2Title")}
                  text={tu("secP2Text")}
                />
                <ProtectionRow
                  icon={<Clock3 size={19} />}
                  title={tu("secP3Title")}
                  text={tu("secP3Text")}
                />
                <ProtectionRow
                  icon={<Landmark size={19} />}
                  title={tu("secP4Title")}
                  text={tu("secP4Text")}
                />
                <ProtectionRow
                  icon={<MessageSquareWarning size={19} />}
                  title={tu("secP5Title")}
                  text={tu("secP5Text")}
                />
                <ProtectionRow
                  icon={<Flag size={19} />}
                  title={tu("secP6Title")}
                  text={tu("secP6Text")}
                />
              </ul>

              {signedIn && (
                <>
                  <h3 className="mt-6 font-extrabold text-[var(--text)]">
                    {tu("secLimitsTitle")}
                  </h3>
                  {securityQuery.isPending && (
                    <p className="mt-2 font-bold text-[var(--dim)]">
                      {t("loading")}
                    </p>
                  )}
                  {security && (
                    <ul className="mt-3 flex flex-col gap-3.5">
                      <LimitRow
                        label={tu("secLimitGifts")}
                        usedText={formatEur(security.limits.giftSpentTodayCoins)}
                        capText={formatEur(security.limits.giftDailyCapCoins)}
                        ratio={
                          security.limits.giftSpentTodayCoins /
                          Math.max(1, security.limits.giftDailyCapCoins)
                        }
                      />
                      <LimitRow
                        label={tu("secLimitTopup")}
                        usedText={formatEur(
                          security.limits.topupSpentTodayEurCents,
                        )}
                        capText={formatEur(
                          security.limits.topupDailyCapEurCents,
                        )}
                        ratio={
                          security.limits.topupSpentTodayEurCents /
                          Math.max(1, security.limits.topupDailyCapEurCents)
                        }
                      />
                      <LimitRow
                        label={tu("secLimitConvert")}
                        usedText={formatEur(
                          security.limits.shopConvertedTodayCoins,
                        )}
                        capText={formatEur(
                          security.limits.shopConvertDailyCapCoins,
                        )}
                        ratio={
                          security.limits.shopConvertedTodayCoins /
                          Math.max(1, security.limits.shopConvertDailyCapCoins)
                        }
                      />
                      <LimitRow
                        label={tu("secLimitPayouts")}
                        usedText={`${security.limits.payoutsToday}×`}
                        capText={`${security.limits.payoutDailyMax}×`}
                        ratio={
                          security.limits.payoutsToday /
                          Math.max(1, security.limits.payoutDailyMax)
                        }
                      />
                    </ul>
                  )}

                  <h3 className="mt-6 flex items-center gap-2 font-extrabold text-[var(--text)]">
                    <Smartphone size={17} /> {tu("secDevicesTitle")}
                  </h3>
                  <p className="mt-1.5 text-sm font-semibold leading-relaxed text-[var(--dim)]">
                    {security
                      ? tu("secDevicesText", {
                          count: security.sessionsCount,
                          word: deviceWord(lang, security.sessionsCount),
                        })
                      : t("loading")}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setNotice("");
                      logoutAll.mutate();
                    }}
                    disabled={logoutAll.isPending || !security}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border-2 border-red-300 py-2.5 font-extrabold text-red-500 disabled:opacity-60 dark:border-red-800"
                  >
                    <LogOut size={17} />
                    {tu("secLogoutAllBtn")}
                  </button>
                  {notice && (
                    <p className="mt-2.5 rounded-2xl bg-green-50 px-3 py-2 text-sm font-semibold text-green-700 dark:bg-green-950 dark:text-green-300">
                      {notice}
                    </p>
                  )}

                  <h3 className="mt-6 font-extrabold text-[var(--text)]">
                    {tu("secLogTitle")}
                  </h3>
                  <p className="mt-1.5 text-sm font-semibold leading-relaxed text-[var(--dim)]">
                    {tu("secLogText")}
                  </p>
                  {securityQuery.isPending && (
                    <p className="mt-2 font-bold text-[var(--dim)]">
                      {t("loading")}
                    </p>
                  )}
                  {security && security.events.length === 0 && (
                    <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
                      {tu("secLogEmpty")}
                    </p>
                  )}
                  {security && security.events.length > 0 && (
                    <ul className="mt-3 flex flex-col gap-2">
                      {security.events.map((e) => (
                        <EventRow
                          key={e.id}
                          kind={e.kind}
                          detail={e.detail}
                          createdAt={e.createdAt}
                        />
                      ))}
                    </ul>
                  )}
                </>
              )}

              <h3 className="mt-6 font-extrabold text-[var(--text)]">
                {tu("secTipsTitle")}
              </h3>
              <ul className="mt-3 flex flex-col gap-3.5">
                <ProtectionRow
                  icon={<MailWarning size={19} />}
                  title={tu("secT1Title")}
                  text={tu("secT1Text")}
                />
                <ProtectionRow
                  icon={<CreditCard size={19} />}
                  title={tu("secT2Title")}
                  text={tu("secT2Text")}
                />
                <ProtectionRow
                  icon={<BellRing size={19} />}
                  title={tu("secT3Title")}
                  text={tu("secT3Text")}
                />
                <ProtectionRow
                  icon={<Ban size={19} />}
                  title={tu("secT4Title")}
                  text={tu("secT4Text")}
                />
              </ul>

              {signedIn && isFounder && (
                <>
                  <h3 className="mt-6 font-extrabold text-[var(--text)]">
                    {tu("secOwnerTitle")}
                  </h3>
                  {fraudQuery.isPending && (
                    <p className="mt-2 font-bold text-[var(--dim)]">
                      {t("loading")}
                    </p>
                  )}
                  {fraud && (
                    <>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <div className="rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3">
                          <p className="text-2xl font-black text-[var(--text)]">
                            {fraud.totals.reports}
                          </p>
                          <p className="text-xs font-bold text-[var(--dim)]">
                            {tu("secTotalReports")}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3">
                          <p className="text-2xl font-black text-[var(--text)]">
                            {fraud.totals.flaggedContacts}
                          </p>
                          <p className="text-xs font-bold text-[var(--dim)]">
                            {tu("secTotalFlagged")}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3">
                          <p className="text-2xl font-black text-[var(--text)]">
                            {fraud.totals.failedLogins24h}
                          </p>
                          <p className="text-xs font-bold text-[var(--dim)]">
                            {tu("secTotalFailed")}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3">
                          <p className="text-2xl font-black text-[var(--text)]">
                            {fraud.totals.limitBlocks24h}
                          </p>
                          <p className="text-xs font-bold text-[var(--dim)]">
                            {tu("secTotalBlocked")}
                          </p>
                        </div>
                      </div>

                      {fraud.flaggedContacts.length > 0 && (
                        <>
                          <h4 className="mt-4 font-extrabold text-[var(--text)]">
                            {tu("secFlaggedTitle")}
                          </h4>
                          <ul className="mt-2 flex flex-col gap-2">
                            {fraud.flaggedContacts.map((c) => (
                              <li
                                key={c.contactId}
                                className="flex items-center gap-3 rounded-2xl bg-red-50 px-3.5 py-3 dark:bg-red-950"
                              >
                                <Flag
                                  size={17}
                                  className="shrink-0 text-red-500"
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="block font-extrabold text-[var(--text)]">
                                    {c.contactName}
                                  </span>
                                  <span className="block text-xs font-bold text-[var(--dim)]">
                                    {tu("secFlaggedLine", {
                                      reports: c.reportCount,
                                      reporters: c.reporterCount,
                                    })}
                                  </span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}

                      {fraud.lockedAccounts.length > 0 && (
                        <>
                          <h4 className="mt-4 font-extrabold text-[var(--text)]">
                            {tu("secLockedTitle")}
                          </h4>
                          <ul className="mt-2 flex flex-col gap-2">
                            {fraud.lockedAccounts.map((a) => (
                              <li
                                key={a.email}
                                className="flex items-center gap-3 rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3"
                              >
                                <Lock
                                  size={17}
                                  className="shrink-0 text-[var(--dim)]"
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-extrabold text-[var(--text)]">
                                    {a.email}
                                  </span>
                                  <span className="block text-xs font-bold text-[var(--dim)]">
                                    {tu("secLockedLine", {
                                      failures: a.failures,
                                      date: formatFullDate(a.lockedUntil),
                                    })}
                                  </span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}

                      {fraud.recentEvents.length > 0 && (
                        <>
                          <h4 className="mt-4 font-extrabold text-[var(--text)]">
                            {tu("secRecentTitle")}
                          </h4>
                          <ul className="mt-2 flex flex-col gap-2">
                            {fraud.recentEvents.map((e) => (
                              <EventRow
                                key={e.id}
                                kind={e.kind}
                                detail={e.detail}
                                createdAt={e.createdAt}
                                userName={e.userName}
                              />
                            ))}
                          </ul>
                        </>
                      )}
                    </>
                  )}
                </>
              )}

              <p className="mt-6 text-xs font-semibold leading-relaxed text-[var(--dim)]">
                {tu("secFooterNote")}
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

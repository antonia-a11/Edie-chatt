import { useQuery } from "@tanstack/react-query";
import {
ArrowDownLeft,
ArrowUpRight,
Phone,
PhoneMissed,
Video,
} from "lucide-react";
import { api } from "../api";
import {
formatClock,
formatDuration,
formatFullDate,
type Contact,
} from "../lib";
import { useSettings } from "../settings";
import { Avatar, PresenceBadge } from "./ChatList";

export function CallsView({
  token,
  onCallContact,
}: {
  token: string;
  onCallContact: (contact: Contact, type: "video" | "voice") => void;
}) {
  const { t, tu } = useSettings();
  const calls = useQuery({
    queryKey: ["calls", token],
    queryFn: () => api.listCalls({ token, limit: 50 }),
  });
  const contacts = useQuery({
    queryKey: ["contacts", token],
    queryFn: () => api.listContacts({ token }),
  });

  const contactById = new Map(
    (contacts.data?.contacts ?? []).map((c) => [c.id, c]),
  );

  return (
    <div className="mx-auto w-full max-w-2xl px-3 pb-2 pt-2">
      <h2 className="text-[22px] font-black leading-tight text-[var(--text)]">
        {tu("startCall")}
      </h2>
      {(contacts.data?.contacts ?? []).length === 0 && !contacts.isPending && (
        <p className="mt-2 text-sm text-[var(--dim)]">
          {tu("addContactFirstCalls")}
        </p>
      )}
      <ul className="mt-2">
        {(contacts.data?.contacts ?? []).map((c) => (
          <li
            key={c.id}
            className="glass lux-tile mb-1.5 flex items-center gap-3 rounded-3xl px-3 py-2"
          >
            <Avatar name={c.name} color={c.color} size={40} photoUrl={c.photoUrl} online={c.online} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold text-[var(--text)]">
                {c.name}
              </span>
              <PresenceBadge online={c.online} />
            </span>
            <button
              type="button"
              aria-label={tu("voiceCallAria", { name: c.name })}
              onClick={() => onCallContact(c, "voice")}
              disabled={c.blocked}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--accent)] disabled:opacity-40"
            >
              <Phone size={20} />
            </button>
            <button
              type="button"
              aria-label={tu("videoCallAria", { name: c.name })}
              onClick={() => onCallContact(c, "video")}
              disabled={c.blocked}
              className="flex h-11 w-11 items-center justify-center rounded-full text-white disabled:opacity-40"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              <Video size={20} />
            </button>
          </li>
        ))}
      </ul>

      <h2 className="mt-4 text-lg font-black text-[var(--text)]">
        {tu("callHistory")}
      </h2>
      {calls.isPending && (
        <p className="py-4 text-center text-[var(--dim)]">
          {tu("loadingCalls")}
        </p>
      )}
      {calls.data && calls.data.calls.length === 0 && (
        <p className="py-4 text-center text-sm text-[var(--dim)]">
          {tu("noCallsYet")}
        </p>
      )}
      <ul className="mt-2 pb-4">
        {(calls.data?.calls ?? []).map((call) => {
          const contact = contactById.get(call.contactId);
          return (
            <li
              key={call.id}
              className="glass mb-2 flex items-center gap-3 rounded-3xl px-3 py-2.5 shadow-sm"
            >
              <Avatar
                name={call.contactName}
                color={call.contactColor}
                size={40}
                photoUrl={call.contactPhotoUrl}
                online={contact ? contact.online : undefined}
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 font-bold text-[var(--text)]">
                  <span className="truncate">{call.contactName}</span>
                  {call.direction === "outgoing" && (
                    <ArrowUpRight size={15} className="shrink-0 text-green-600" />
                  )}
                  {call.direction === "incoming" && (
                    <ArrowDownLeft size={15} className="shrink-0 text-[var(--accent)]" />
                  )}
                  {call.direction === "missed" && (
                    <PhoneMissed size={15} className="shrink-0 text-red-500" />
                  )}
                </span>
                <span className="block text-xs font-semibold text-[var(--dim)]">
                  {call.type === "video" ? t("videoCall") : tu("voiceCallWord")} ·{" "}
                  {formatFullDate(call.createdAt)} ·{" "}
                  {formatClock(call.createdAt)}
                  {call.durationSec > 0
                    ? ` · ${formatDuration(call.durationSec)}`
                    : ""}
                </span>
              </span>
              {contact && (
                <button
                  type="button"
                  aria-label={tu("callAgainAria", { name: call.contactName })}
                  onClick={() => onCallContact(contact, call.type)}
                  disabled={contact.blocked}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--accent)] disabled:opacity-40"
                >
                  {call.type === "video" ? (
                    <Video size={20} />
                  ) : (
                    <Phone size={20} />
                  )}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  ChevronRight,
  Coins,
  Gift,
  MessageCircle,
  Phone,
  Store,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "../api";
import {
  formatFullDate,
  formatListTime,
  type Contact,
  type CurrentUser,
} from "../lib";
import { useSettings } from "../settings";
import { Avatar } from "./ChatList";

export type HomeTarget = "chats" | "calls" | "rooms" | "gifts" | "hotel" | "shop";

/**
 * Domov — the home screen of Edie chatt and the first tab: a greeting
 * with today's date, the wallet balance, a notice about waiting
 * connection requests, quick shortcuts into every section of the app
 * and the most recent chats, which open straight from here.
 */
export function HomeView({
  token,
  user,
  onNavigate,
  onOpenChat,
}: {
  token: string;
  user: CurrentUser;
  onNavigate: (tab: HomeTarget) => void;
  onOpenChat: (contact: Contact) => void;
}) {
  const { t } = useSettings();

  const contactsQuery = useQuery({
    queryKey: ["contacts", token],
    queryFn: () => api.listContacts({ token }),
    refetchInterval: 5000,
  });
  const shopQuery = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
  });
  const requestsQuery = useQuery({
    queryKey: ["friendRequests", token],
    queryFn: () => api.listFriendRequests({ token }),
    refetchInterval: 5000,
  });

  const contacts = contactsQuery.data?.contacts ?? [];
  const recent = contacts.slice(0, 5);
  const balance = shopQuery.data?.balanceCoins;
  const pendingRequests = requestsQuery.data?.requests.length ?? 0;
  const firstName = user.name.trim().split(/\s+/)[0] ?? user.name;

  const shortcuts: {
    tab: HomeTarget;
    icon: ReactNode;
    label: string;
  }[] = [
    { tab: "chats", icon: <MessageCircle size={26} />, label: t("chats") },
    { tab: "calls", icon: <Phone size={26} />, label: t("calls") },
    { tab: "rooms", icon: <Users size={26} />, label: t("rooms") },
    { tab: "gifts", icon: <Gift size={26} />, label: t("gifts") },
    { tab: "hotel", icon: <Building2 size={26} />, label: t("hotel") },
    { tab: "shop", icon: <Store size={26} />, label: t("shop") },
  ];

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-4">
      {/* Greeting */}
      <section className="glass rounded-3xl p-5 shadow-sm">
        <p className="text-sm font-bold capitalize text-[var(--dim)]">
          {formatFullDate(new Date().toISOString())}
        </p>
        <h1 className="mt-1 text-2xl font-black leading-tight text-[var(--text)]">
          {t("homeHello")}, {firstName}!
        </h1>
        <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
          {t("homeSub")}
        </p>
      </section>

      {/* Wallet */}
      <section
        className="rounded-3xl p-5 text-white shadow-md"
        style={{
          background: "linear-gradient(135deg,var(--accent),var(--accent-deep))",
        }}
      >
        <div className="flex items-center gap-2 text-sm font-bold text-white/85">
          <Coins size={18} />
          {t("homeWallet")}
        </div>
        <p className="mt-1 text-3xl font-black leading-tight">
          {balance != null ? balance.toLocaleString() : "…"}{" "}
          <span className="text-lg font-extrabold text-white/85">
            {t("homeCoins")}
          </span>
        </p>
        <button
          type="button"
          onClick={() => onNavigate("gifts")}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-4 py-2 text-sm font-extrabold text-[#4a3200] shadow"
        >
          <Gift size={17} />
          {t("homeToGifts")}
        </button>
      </section>

      {/* Waiting connection requests */}
      {pendingRequests > 0 && (
        <button
          type="button"
          onClick={() => onNavigate("chats")}
          className="glass flex w-full items-center gap-3 rounded-3xl p-4 text-left shadow-sm"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
            <UserPlus size={21} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-extrabold text-[var(--text)]">
              {t("homeRequests")}
            </span>
            <span className="block text-sm font-semibold text-[var(--dim)]">
              {pendingRequests} ×
            </span>
          </span>
          <ChevronRight size={20} className="shrink-0 text-[var(--dim)]" />
        </button>
      )}

      {/* Quick shortcuts to every section */}
      <section>
        <h2 className="mb-2 px-1 text-base font-black text-[var(--text)]">
          {t("homeQuickTitle")}
        </h2>
        <div className="grid grid-cols-3 gap-3">
          {shortcuts.map((s) => (
            <button
              key={s.tab}
              type="button"
              onClick={() => onNavigate(s.tab)}
              aria-label={s.label}
              className="glass flex flex-col items-center gap-1.5 rounded-3xl px-2 py-4 shadow-sm"
            >
              <span className="text-[var(--accent)]">{s.icon}</span>
              <span className="text-sm font-extrabold text-[var(--text)]">
                {s.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Recent chats */}
      <section>
        <h2 className="mb-2 px-1 text-base font-black text-[var(--text)]">
          {t("homeRecentTitle")}
        </h2>
        {contactsQuery.isPending ? (
          <p className="glass rounded-3xl p-4 text-center font-bold text-[var(--dim)]">
            {t("loading")}
          </p>
        ) : recent.length === 0 ? (
          <div className="glass rounded-3xl p-4 text-center shadow-sm">
            <p className="font-extrabold text-[var(--text)]">
              {t("homeNoChats")}
            </p>
            <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
              {t("homeNoChatsText")}
            </p>
            <button
              type="button"
              onClick={() => onNavigate("chats")}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-extrabold text-white shadow"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              <MessageCircle size={17} />
              {t("homeGoChats")}
            </button>
          </div>
        ) : (
          <ul className="glass space-y-1 rounded-3xl p-2 shadow-sm">
            {recent.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onOpenChat(c)}
                  aria-label={`${c.name}`}
                  className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left"
                >
                  <Avatar
                    name={c.name}
                    color={c.color}
                    size={46}
                    photoUrl={c.photoUrl}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold text-[var(--text)]">
                      {c.name}
                    </span>
                    <span className="block truncate text-sm font-semibold text-[var(--dim)]">
                      {c.lastMessage ?? ""}
                    </span>
                  </span>
                  {c.lastMessageAt && (
                    <span className="shrink-0 text-xs font-bold text-[var(--dim)]">
                      {formatListTime(c.lastMessageAt)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

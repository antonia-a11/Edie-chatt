import {
useEffect,
useRef,
useState,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import {
ArrowLeft,
Check,
ChevronRight,
Clock,
MessageCircle,
Search,
UserPlus,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import {
formatFullDate,
formatListTime,
type Contact,
type CurrentUser,
type Person,
} from "../lib";
import { useSettings } from "../settings";
import { Avatar, PresenceBadge } from "./ChatList";

const FIELDS = actionFields<typeof Actions>();

export type HomeTarget = "chats" | "calls" | "rooms" | "gifts" | "hotel" | "shop";

/**
 * Domov — the home screen of Edie chatt and the first tab: a greeting
 * with today's date, a notice about waiting
 * connection requests and the most recent chats, which open
 * straight from here. The sections (Chaty, Hovory, Miestnosť,
 * Darčeky, Hotel, Obchod) have no tiles here — they live only
 * in the Menu panel. The
 * virtual ATM stands here only as the small floating button (see
 * App), not as a large tile.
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
  const { t, tu, bgStyle } = useSettings();
  const queryClient = useQueryClient();
  const [findName, setFindName] = useState("");
  const [findError, setFindError] = useState("");
  const findInputRef = useRef<HTMLInputElement | null>(null);

  // „Vyhľadať" opens its own full-screen search page (the pattern
  // WhatsApp and Telegram use): tapping the field on Domov opens a
  // stable overlay whose real input sits at the very top of the
  // screen and the results scroll underneath it. The earlier
  // approach — pinning the in-page section over the keyboard with
  // visual-viewport math and focus/blur timers — broke on a real
  // phone: the layout jump on focus could drop the keyboard and the
  // field with it, so typing never really started. Here nothing
  // moves after the input is focused: the overlay is already in
  // place, the keyboard slides up below it, and the field and the
  // typed text stay at the top, always visible.
  const [findOpen, setFindOpen] = useState(false);

  // Focus the overlay's input once it is mounted, so the keyboard
  // opens straight away. The overlay layout does not change when
  // that happens — that is the whole point of the separate page.
  useEffect(() => {
    if (!findOpen) return;
    const id = window.setTimeout(() => findInputRef.current?.focus(), 80);
    return () => window.clearTimeout(id);
  }, [findOpen]);

  const closeFind = () => {
    findInputRef.current?.blur();
    setFindOpen(false);
  };

  // „Vyhľadať" — find a person by name among everyone registered in
  // Edie chatt, right here on the front page.
  const typedName = findName.trim();
  const findQuery = useQuery({
    queryKey: ["people", token, typedName],
    queryFn: () => api.searchPeople({ token, query: typedName }),
    enabled: typedName.length >= 1,
  });
  const foundPeople: Person[] =
    typedName.length >= 1 ? (findQuery.data?.people ?? []) : [];

  const openFoundChat = (contact: {
    id: number;
    name: string;
    color: string;
    photoUrl?: string | null;
    online?: boolean;
  }) => {
    const existing = (contactsQuery.data?.contacts ?? []).find(
      (c) => c.id === contact.id,
    );
    setFindOpen(false);
    onOpenChat(
      existing ?? {
        id: contact.id,
        name: contact.name,
        color: contact.color,
        photoUrl: contact.photoUrl ?? null,
        lastMessage: null,
        lastMessageAt: null,
        blocked: false,
        online: contact.online ?? false,
      },
    );
  };

  // Send the found person a connection request. When they had already
  // sent one back, the server connects the two at once and the chat
  // opens right away.
  const sendRequest = useMutation({
    mutationFn: async (userId: number) =>
      await api.sendFriendRequest({ token, userId }),
    onSuccess: (res, userId) => {
      setFindError("");
      queryClient.invalidateQueries({ queryKey: ["people"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      if (res.status === "friends" && res.contactId != null) {
        const p = foundPeople.find((x) => x.id === userId);
        openFoundChat({
          id: res.contactId,
          name: p?.name ?? "",
          color: p?.color ?? "blue",
          photoUrl: p?.photoUrl ?? null,
          online: p?.online ?? false,
        });
      }
    },
    onError: (e) => setFindError(e.message),
  });

  // Accept a request the found person already sent me.
  const respondRequest = useMutation({
    mutationFn: async (input: { requestId: number; accept: boolean }) =>
      await api.respondFriendRequest({
        token,
        requestId: input.requestId,
        accept: input.accept,
      }),
    onSuccess: (res, input) => {
      setFindError("");
      queryClient.invalidateQueries({ queryKey: ["people"] });
      queryClient.invalidateQueries({ queryKey: ["friendRequests"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      if (input.accept && res.contact) {
        openFoundChat(res.contact);
      }
    },
    onError: (e) => setFindError(e.message),
  });

  // One tap on a found person does the right next step: open the chat
  // when already connected, accept their request when they asked, send
  // a request when not connected yet.
  const pickFound = (p: Person) => {
    if (p.relation === "friends") {
      if (p.contactId != null) {
        openFoundChat({
          id: p.contactId,
          name: p.name,
          color: p.color,
          photoUrl: p.photoUrl,
          online: p.online,
        });
      }
      return;
    }
    if (p.relation === "request_received") {
      if (p.requestId != null) {
        respondRequest.mutate({ requestId: p.requestId, accept: true });
      }
      return;
    }
    if (p.relation === "none") {
      sendRequest.mutate(p.id);
    }
  };

  const contactsQuery = useQuery({
    queryKey: ["contacts", token],
    queryFn: () => api.listContacts({ token }),
    refetchInterval: 5000,
  });
  const requestsQuery = useQuery({
    queryKey: ["friendRequests", token],
    queryFn: () => api.listFriendRequests({ token }),
    refetchInterval: 5000,
  });

  const contacts = contactsQuery.data?.contacts ?? [];
  // Two recent chats on Domov keep the whole home screen visible
  // at once; every chat stands in Chaty.
  const recent = contacts.slice(0, 2);
  const pendingRequests = requestsQuery.data?.requests.length ?? 0;
  const firstName = user.name.trim().split(/\s+/)[0] ?? user.name;


  return (
    <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col gap-2.5 px-3 py-2.5">
      {/* Greeting */}
      <section className="glass lux-tile rounded-3xl px-4 py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <h1 className="text-[22px] font-black leading-tight text-[var(--text)]">
            {t("homeHello")}, {firstName}!
          </h1>
          <p className="text-xs font-bold capitalize text-[var(--dim)]">
            {formatFullDate(new Date().toISOString())}
          </p>
        </div>
        <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--dim)]">
          {t("homeSub")}
        </p>
      </section>

      {/* Vyhľadať — find a person by name among everyone in Edie
          chatt. The field here is the door into the full-screen
          search page rendered at the end of this view: tapping it
          opens that page, whose real input sits at the very top of
          the screen, above the phone keyboard. */}
      <section
        aria-label={tu("findPerson")}
        className="glass lux-tile flex flex-col items-stretch gap-2 rounded-3xl px-3.5 py-2.5"
      >
        <h2 className="flex items-center gap-1.5 text-base font-black text-[var(--text)]">
          <Search size={19} className="shrink-0 text-[var(--accent)]" />
          <span className="whitespace-nowrap">{tu("findPerson")}</span>
        </h2>
        <button
          type="button"
          onClick={() => setFindOpen(true)}
          aria-label={tu("findPerson")}
          className="glass search-neon-gold flex w-full min-w-0 items-center gap-2 overflow-hidden rounded-full py-2.5 pl-3.5 pr-3 text-left"
        >
          <Search size={17} className="shrink-0 text-[var(--dim)]" />
          <span
            className={`min-w-0 flex-1 truncate text-[15px] font-bold ${
              findName.trim() ? "text-[var(--text)]" : "text-[var(--dim)]"
            }`}
          >
            {findName.trim() ? findName : tu("findPersonPh")}
          </span>
        </button>
      </section>

      {/* Waiting connection requests */}
      {pendingRequests > 0 && (
        <button
          type="button"
          onClick={() => onNavigate("chats")}
          className="glass lux-tile flex w-full items-center gap-3 rounded-3xl px-3.5 py-2.5 text-left"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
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

      {/* Recent chats */}
      <section>
        <h2 className="mb-1.5 px-1 text-sm font-black text-[var(--text)]">
          {t("homeRecentTitle")}
        </h2>
        {contactsQuery.isPending ? (
          <p className="glass lux-tile rounded-3xl p-3 text-center font-bold text-[var(--dim)]">
            {t("loading")}
          </p>
        ) : recent.length === 0 ? (
          <div className="glass lux-tile rounded-3xl px-4 py-3 text-center">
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
          <ul className="glass lux-tile space-y-0.5 rounded-3xl p-1.5">
            {recent.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onOpenChat(c)}
                  aria-label={`${c.name}`}
                  className="flex w-full items-center gap-3 rounded-2xl px-2 py-1.5 text-left"
                >
                  <Avatar
                    name={c.name}
                    color={c.color}
                    size={42}
                    photoUrl={c.photoUrl}
                    online={c.online}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span className="truncate font-extrabold text-[var(--text)]">
                        {c.name}
                      </span>
                      <PresenceBadge online={c.online} />
                    </span>
                    <span className="block break-words text-sm font-semibold leading-tight text-[var(--dim)]">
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

      {/* The full-screen „Vyhľadať" page: its own stable overlay,
          opened by the field in the section above. It is portalled
          to the document body, out of the scrolling page column, so
          nothing about the page underneath can clip or shift it.
          The real input sits at the very top of the screen and never
          moves again — the phone keyboard opens underneath it, so
          the field and everything typed into it stay visible the
          whole time, and the results scroll in the space below. */}
      {findOpen &&
        createPortal(
          <div
            className="app-bg fixed inset-0 z-[80] flex flex-col"
            style={bgStyle}
            role="dialog"
            aria-modal="true"
            aria-label={tu("findPerson")}
          >
          <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col px-4 pb-4 pt-safe">
            <div className="glass search-neon-gold mt-3 flex items-center gap-1.5 rounded-full py-1.5 pl-1.5 pr-2 shadow-md">
              <button
                type="button"
                onClick={closeFind}
                aria-label={tu("back")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--accent)]"
              >
                <ArrowLeft size={22} />
              </button>
              <input
                {...FIELDS.searchPeople.query}
                ref={findInputRef}
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                autoFocus
                value={findName}
                onChange={(e) => {
                  setFindName(e.target.value);
                  setFindError("");
                }}
                placeholder={tu("findPersonPh")}
                aria-label={tu("findPerson")}
                className="min-w-0 flex-1 bg-transparent py-2 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)]"
              />
              {/* No custom clear button: type="search" brings the
                  browser's own ✕ inside the field, and a second one
                  beside it only confused. The text can also be
                  deleted as usual, and Back leaves the search. */}
            </div>

            <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
              {typedName.length === 0 && (
                <p className="glass rounded-3xl p-4 text-center text-sm font-semibold text-[var(--dim)] shadow-sm">
                  {tu("findPersonText")}
                </p>
              )}

              {typedName.length >= 1 && findQuery.isPending && (
                <p className="glass rounded-3xl p-4 text-center font-bold text-[var(--dim)] shadow-sm">
                  {tu("loadingPeople")}
                </p>
              )}

              {typedName.length >= 1 && findQuery.isError && (
                <div className="glass rounded-3xl p-4 text-center shadow-sm">
                  <p className="font-semibold text-red-500">
                    {tu("searchError")}
                  </p>
                  <button
                    type="button"
                    onClick={() => findQuery.refetch()}
                    className="mt-3 rounded-full px-5 py-2.5 font-extrabold text-white shadow"
                    style={{
                      background:
                        "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                    }}
                  >
                    {tu("tryAgain")}
                  </button>
                </div>
              )}

              {typedName.length >= 1 &&
                !findQuery.isPending &&
                !findQuery.isError && (
                  <>
                    {foundPeople.length > 0 ? (
                      <>
                        <p className="px-1 text-sm font-extrabold text-[var(--dim)]">
                          {tu("foundLabel")}
                        </p>
                        <ul className="mt-2 flex flex-col gap-2">
                          {foundPeople.map((p) => {
                            const waiting = p.relation === "request_sent";
                            return (
                              <li key={p.id}>
                                <div className="glass flex w-full items-center gap-3 rounded-3xl px-3 py-3 shadow-sm">
                                  <Avatar
                                    name={p.name}
                                    color={p.color}
                                    size={52}
                                    photoUrl={p.photoUrl}
                                    online={p.online}
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-lg font-bold text-[var(--text)]">
                                      {p.name}
                                    </span>
                                    <PresenceBadge online={p.online} />
                                    {p.relation === "request_received" && (
                                      <span className="block text-sm font-semibold text-[var(--dim)]">
                                        {tu("sentYouRequest")}
                                      </span>
                                    )}
                                    {waiting && (
                                      <span className="block text-sm font-semibold text-[var(--dim)]">
                                        {tu("yourRequestWaiting")}
                                      </span>
                                    )}
                                  </span>
                                  {waiting ? (
                                    <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2.5 font-extrabold text-[var(--dim)]">
                                      <Clock size={16} />
                                      {tu("sentPill")}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={
                                        sendRequest.isPending ||
                                        respondRequest.isPending
                                      }
                                      onClick={() => pickFound(p)}
                                      aria-label={
                                        p.relation === "friends"
                                          ? tu("openChatAria", { name: p.name })
                                          : p.relation === "request_received"
                                            ? tu("acceptRequestAria", {
                                                name: p.name,
                                              })
                                            : tu("sendRequestAria", {
                                                name: p.name,
                                              })
                                      }
                                      className="flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2.5 font-extrabold text-white disabled:opacity-60"
                                      style={{
                                        background:
                                          "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                                      }}
                                    >
                                      {p.relation === "request_received" && (
                                        <Check size={16} />
                                      )}
                                      {p.relation === "friends"
                                        ? tu("chatVerb")
                                        : p.relation === "request_received"
                                          ? tu("acceptVerb")
                                          : tu("sendRequestVerb")}
                                    </button>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </>
                    ) : (
                      <p className="glass rounded-3xl p-4 text-center text-sm font-semibold text-[var(--dim)] shadow-sm">
                        {tu("notHereYet", { name: typedName })}
                      </p>
                    )}
                  </>
                )}

              {findError && (
                <p className="mt-2 rounded-3xl bg-red-50 px-4 py-3 text-center text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                  {findError}
                </p>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
Ban,
Check,
EyeOff,
Flag,
Landmark,
MessageCircle,
Search,
Trash2,
UserPlus,
Video,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import {
avatarGradient,
formatListTime,
initials,
type Contact,
type Person,
} from "../lib";
import { useSettings } from "../settings";
import { profileSummary } from "../profileInfo";
import { AdCard } from "./Ads";

const FIELDS = actionFields<typeof Actions>();

export function Avatar({
  name,
  color,
  size = 52,
  photoUrl,
  online,
}: {
  name: string;
  color: string;
  size?: number;
  // The person's real profile photo when they have added one; without
  // it the initial letters on their gradient colour are shown.
  photoUrl?: string | null;
  // Presence, when the caller knows it: true draws a green dot on the
  // avatar's corner, false a grey one. Left undefined where the
  // person's presence is not known (rooms, gifts…) — no dot then.
  online?: boolean;
}) {
  const inner = photoUrl ? (
    <img
      src={photoUrl}
      alt=""
      aria-hidden="true"
      className="shrink-0 rounded-full object-cover shadow-sm"
      style={{ width: size, height: size }}
    />
  ) : (
    <div
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full font-extrabold text-white shadow-sm"
      style={{
        width: size,
        height: size,
        background: avatarGradient(color),
        fontSize: size * 0.38,
      }}
    >
      {initials(name)}
    </div>
  );
  if (online === undefined) return inner;
  const dot = Math.max(11, Math.round(size * 0.3));
  return (
    <span className="relative inline-flex shrink-0">
      {inner}
      <span
        aria-hidden="true"
        className="absolute bottom-0 right-0 rounded-full"
        style={{
          width: dot,
          height: dot,
          background: online ? "#22c55e" : "#9aa1bd",
          border: "2px solid #ffffff",
          boxShadow: "0 0 0 1px rgba(20,24,60,0.12)",
        }}
      />
    </span>
  );
}

/**
 * The online / offline state shown with every profile: a green dot
 * and "Online" while the person is in Edie chatt, a grey dot and
 * "Offline" when they are not.
 */
export function PresenceBadge({ online }: { online: boolean }) {
  const { tu } = useSettings();
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-extrabold ${
        online
          ? "text-green-600 dark:text-green-400"
          : "text-[var(--dim)]"
      }`}
    >
      <span
        aria-hidden="true"
        className="h-2.5 w-2.5 shrink-0 rounded-full"
        style={{ background: online ? "#22c55e" : "#9aa1bd" }}
      />
      {online ? tu("onlineNow") : tu("offlineNow")}
    </span>
  );
}

export function ChatList({
  token,
  onOpen,
  onVideoCall,
  onOpenReceiptChat,
}: {
  token: string;
  onOpen: (contact: Contact) => void;
  onVideoCall?: (contact: Contact) => void;
  // Opens the private "Ediechatt Bankomat" chat where the ATM sends
  // its printed statements as messages.
  onOpenReceiptChat?: () => void;
}) {
  const { t, tu } = useSettings();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [nameError, setNameError] = useState("");
  const [profilePerson, setProfilePerson] = useState<Person | null>(null);
  const [profileAction, setProfileAction] = useState<
    "block" | "restrict" | "report" | "remove" | null
  >(null);
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");
  const [introFor, setIntroFor] = useState<number | null>(null);
  const [introDraft, setIntroDraft] = useState("");
  const [introError, setIntroError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<Contact | null>(null);
  const [deleteError, setDeleteError] = useState("");

  const contactsQuery = useQuery({
    queryKey: ["contacts", token],
    queryFn: () => api.listContacts({ token }),
    refetchInterval: 5000,
  });

  // All people in Edie chatt — shown right away, no typing needed.
  const allPeopleQuery = useQuery({
    queryKey: ["people-all", token],
    queryFn: () => api.listPeople({ token }),
    enabled: adding,
  });

  // When the person types a name, search by that name instead.
  const typed = newName.trim();
  const searchPeopleQuery = useQuery({
    queryKey: ["people", token, typed],
    queryFn: () => api.searchPeople({ token, query: typed }),
    enabled: adding && typed.length >= 1,
  });

  const isSearching = typed.length >= 1;
  const people: Person[] = isSearching
    ? (searchPeopleQuery.data?.people ?? [])
    : (allPeopleQuery.data?.people ?? []);
  const peopleLoading = isSearching
    ? searchPeopleQuery.isPending
    : allPeopleQuery.isPending;

  // Connection requests waiting for my answer — polled, so a new
  // request shows up here on its own.
  const requestsQuery = useQuery({
    queryKey: ["friendRequests", token],
    queryFn: () => api.listFriendRequests({ token }),
    refetchInterval: 5000,
  });
  const incomingRequests = requestsQuery.data?.requests ?? [];

  const openChatWith = (contact: {
    id: number;
    name: string;
    color: string;
    photoUrl?: string | null;
    online?: boolean;
  }) => {
    const existing = (contactsQuery.data?.contacts ?? []).find(
      (c) => c.id === contact.id,
    );
    onOpen(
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

  // Adding a person, step 2: send them a request. When they had
  // already sent one back, the server accepts theirs instead and the
  // two are connected at once — then the chat opens right away.
  const sendRequest = useMutation({
    mutationFn: async (userId: number) =>
      await api.sendFriendRequest({ token, userId }),
    onSuccess: (res, userId) => {
      queryClient.invalidateQueries({ queryKey: ["people-all"] });
      queryClient.invalidateQueries({ queryKey: ["people"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      if (res.status === "friends" && res.contactId != null) {
        const p = people.find((x) => x.id === userId);
        setAdding(false);
        setNewName("");
        setNameError("");
        openChatWith({
          id: res.contactId,
          name: p?.name ?? "",
          color: p?.color ?? "blue",
          photoUrl: p?.photoUrl ?? null,
          online: p?.online ?? false,
        });
      }
    },
    onError: (e) => setNameError(e.message),
  });

  // Writing one of the 3 introductory messages that go with my
  // pending request; the person reads them with the request and on
  // acceptance they land in the new chat.
  const sendIntro = useMutation({
    mutationFn: async (input: { userId: number; body: string }) =>
      await api.sendRequestMessage({
        token,
        userId: input.userId,
        body: input.body,
      }),
    onSuccess: () => {
      setIntroDraft("");
      setIntroError("");
      queryClient.invalidateQueries({ queryKey: ["people-all"] });
      queryClient.invalidateQueries({ queryKey: ["people"] });
    },
    onError: (e) => setIntroError(e.message),
  });

  // Profile buttons: Zablokovať / Obmedziť / Odstrániť profil.
  const moderate = useMutation({
    mutationFn: async (input: {
      userId: number;
      action: "block" | "unblock" | "restrict" | "unrestrict" | "remove";
    }) =>
      await api.moderateProfile({
        token,
        userId: input.userId,
        action: input.action,
      }),
    onSuccess: (_res, input) => {
      setProfileAction(null);
      setProfileError("");
      setProfileNotice(tu("moderationDone"));
      queryClient.invalidateQueries({ queryKey: ["people-all"] });
      queryClient.invalidateQueries({ queryKey: ["people"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["friendRequests"] });
      if (input.action === "remove" || input.action === "block") {
        setProfilePerson(null);
      }
    },
    onError: (e) => setProfileError(e.message),
  });
  const reportProfile = useMutation({
    mutationFn: async (input: {
      userId: number;
      reason: "spam" | "harassment" | "scam" | "inappropriate" | "other";
    }) =>
      await api.reportUser({
        token,
        userId: input.userId,
        reason: input.reason,
      }),
    onSuccess: () => {
      setProfileAction(null);
      setProfileError("");
      setProfileNotice(tu("reportSent"));
    },
    onError: (e) => setProfileError(e.message),
  });

  // Answering a request: accepting creates the contact and opens the
  // chat with that person right away.
  const respondRequest = useMutation({
    mutationFn: async (input: { requestId: number; accept: boolean }) =>
      await api.respondFriendRequest({
        token,
        requestId: input.requestId,
        accept: input.accept,
      }),
    onSuccess: (res, input) => {
      queryClient.invalidateQueries({ queryKey: ["friendRequests"] });
      queryClient.invalidateQueries({ queryKey: ["people-all"] });
      queryClient.invalidateQueries({ queryKey: ["people"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      if (input.accept && res.contact) {
        setAdding(false);
        openChatWith(res.contact);
      }
    },
  });

  const addContact = useMutation({
    mutationFn: async (name: string) => await api.addContact({ token, name }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      setAdding(false);
      setNewName("");
      setNameError("");
      onOpen({
        id: res.contact.id,
        name: res.contact.name,
        color: res.contact.color,
        photoUrl: res.contact.photoUrl,
        lastMessage: null,
        lastMessageAt: null,
        blocked: false,
        online: false,
      });
    },
    onError: (e) => setNameError(e.message),
  });

  const deleteContact = useMutation({
    mutationFn: async (contactId: number) =>
      await api.deleteContact({ token, contactId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["calls"] });
      setConfirmDelete(null);
      setDeleteError("");
    },
    // The failure is shown inside the confirmation dialog itself,
    // in the app's language — never as a bare English toast.
    onError: (e) => setDeleteError(e.message),
  });

  // Contacts this user has blocked — listed at the bottom with an
  // unblock button each.
  const blockedQuery = useQuery({
    queryKey: ["blocked", token],
    queryFn: () => api.listBlocked({ token }),
  });
  const blockedList = blockedQuery.data?.blocked ?? [];

  const unblock = useMutation({
    mutationFn: async (contactId: number) =>
      await api.unblockContact({ token, contactId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["blocked"] });
    },
  });

  const contacts = (contactsQuery.data?.contacts ?? []).filter((c) =>
    c.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  // The ATM's own chat, standing in the chat list like a person:
  // after every ATM transaction the printed statement lands here as
  // a message. The preview is the newest statement.
  const receiptsPreviewQuery = useQuery({
    queryKey: ["atm-receipts-preview", token],
    queryFn: () => api.listAtmReceipts({ token, limit: 1 }),
    refetchInterval: 5000,
    enabled: onOpenReceiptChat != null,
  });
  const latestReceipt = receiptsPreviewQuery.data?.receipts[0] ?? null;
  const showReceiptChat =
    onOpenReceiptChat != null &&
    (!search.trim() ||
      "ediechatt bankomat výpis vypis".includes(
        search.trim().toLowerCase(),
      ));

  // One tap on a person does the right next step of the simple flow:
  // open the chat when already connected, send a request when not,
  // accept their request when they already asked. A request that is
  // still waiting does nothing — its pill says so.
  const pickPerson = (p: Person) => {
    if (p.relation === "friends") {
      if (p.contactId != null) {
        setAdding(false);
        setNewName("");
        setNameError("");
        openChatWith({
          id: p.contactId,
          name: p.name,
          color: p.color,
          photoUrl: p.photoUrl,
          online: p.online,
        });
      } else {
        sendRequest.mutate(p.id);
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

  const closeAdding = () => {
    setAdding(false);
    setNewName("");
    setNameError("");
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-3 pb-2">
      <div className="flex items-center justify-between gap-2 pt-2">
        <h2 className="text-[22px] font-black leading-tight text-[var(--text)]">
          {t("chats")}
        </h2>
        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            aria-label={tu("addPerson")}
            className="lux-tile inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full py-1.5 pl-2.5 pr-3.5 text-white"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            <UserPlus size={16} />
            <span className="text-sm font-extrabold leading-tight">
              {tu("addPerson")}
            </span>
          </button>
        )}
      </div>

      {/* Search my chats */}
      <div className="pt-2">
        <label className="relative block">
          <span className="sr-only">{tu("searchChats")}</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]"
            size={18}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tu("searchChatsPh")}
            className="glass search-neon-gold w-full rounded-full py-2 pl-10 pr-4 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)]"
          />
        </label>
      </div>

      {adding && (
        <section
          className="glass lux-tile mt-2.5 rounded-3xl p-3.5"
          aria-label={tu("addPerson")}
        >
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-black text-[var(--text)]">
                {tu("whoAdd")}
              </h2>
              <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
                {tu("whoAddText")}
              </p>
            </div>
            <button
              type="button"
              onClick={closeAdding}
              aria-label={tu("closeAdding")}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
            >
              <X size={20} />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!typed) {
                setNameError(tu("typeNameFirst"));
                return;
              }
              // Vyhľadať: search registered people by this name.
              setNameError("");
              void searchPeopleQuery.refetch();
            }}
          >
            <label
              htmlFor="new-contact-name"
              className="mt-3 block text-sm font-bold text-[var(--text)]"
            >
              {tu("orTypeName")}
            </label>
            <span className="mt-1.5 flex gap-2">
              <input
                id="new-contact-name"
                {...FIELDS.addContact.name}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={tu("nameExamplePh")}
                autoFocus
                className="min-w-0 flex-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                aria-label={tu("searchVerb")}
                className="flex shrink-0 items-center gap-1.5 rounded-2xl px-4 py-3 font-extrabold text-white"
                style={{
                  background:
                    "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                }}
              >
                <Search size={18} />
                {tu("searchVerb")}
              </button>
            </span>
          </form>

          {nameError && (
            <p className="mt-2 text-sm font-semibold text-red-500">
              {nameError}
            </p>
          )}

          <div className="mt-3">
            {peopleLoading && (
              <p className="py-4 text-center font-bold text-[var(--dim)]">
                {tu("loadingPeople")}
              </p>
            )}

            {!peopleLoading && people.length > 0 && (
              <>
                <p className="text-sm font-extrabold text-[var(--dim)]">
                  {isSearching ? tu("foundLabel") : tu("peopleInApp")}
                </p>
                <ul className="mt-2 flex flex-col gap-2">
                  {people.map((p) => {
                    const waiting = p.relation === "request_sent";
                    return (
                      <li key={p.id}>
                        <div className="flex w-full items-center gap-3 rounded-3xl bg-[var(--surface-alt)] px-3 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setProfilePerson(p);
                              setProfileAction(null);
                              setProfileNotice("");
                              setProfileError("");
                            }}
                            aria-label={`${tu("profileOf", { name: p.name })}`}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                          <Avatar name={p.name} color={p.color} size={52} photoUrl={p.photoUrl} online={p.online} />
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
                          </button>
                          {waiting ? (
                            <button
                              type="button"
                              onClick={() => {
                                setIntroFor(
                                  introFor === p.id ? null : p.id,
                                );
                                setIntroDraft("");
                                setIntroError("");
                              }}
                              aria-label={`${tu("writeMessageVerb")}: ${p.name}`}
                              aria-expanded={introFor === p.id}
                              className="flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2.5 font-extrabold text-white"
                              style={{
                                background:
                                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                              }}
                            >
                              <MessageCircle size={16} />
                              {tu("writeMessageVerb")} (
                              {p.requestMessages.length}/3)
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={
                                sendRequest.isPending ||
                                respondRequest.isPending
                              }
                              onClick={() => pickPerson(p)}
                              aria-label={
                                p.relation === "friends"
                                  ? tu("openChatAria", { name: p.name })
                                  : p.relation === "request_received"
                                    ? tu("acceptRequestAria", { name: p.name })
                                    : tu("sendRequestAria", { name: p.name })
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
                        {waiting && introFor === p.id && (
                          <div className="mt-2 rounded-3xl bg-[var(--surface)] p-3">
                            <p className="text-sm font-semibold text-[var(--dim)]">
                              {tu("introText")}
                            </p>
                            <p className="mt-1 text-sm font-extrabold text-[var(--text)]">
                              {tu("introCount", {
                                sent: p.requestMessages.length,
                              })}
                            </p>
                            {p.requestMessages.map((body, i) => (
                              <p
                                key={i}
                                className="mt-2 rounded-2xl bg-[var(--surface-alt)] px-3 py-2 font-semibold text-[var(--text)]"
                              >
                                {body}
                              </p>
                            ))}
                            {p.requestMessages.length >= 3 ? (
                              <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
                                {tu("introDone")}
                              </p>
                            ) : (
                              <form
                                className="mt-2 flex gap-2"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  if (!introDraft.trim()) {
                                    setIntroError(tu("writeMessageFirst"));
                                    return;
                                  }
                                  sendIntro.mutate({
                                    userId: p.id,
                                    body: introDraft.trim(),
                                  });
                                }}
                              >
                                <label className="min-w-0 flex-1">
                                  <span className="sr-only">
                                    {tu("writeMessageVerb")}
                                  </span>
                                  <input
                                    value={introDraft}
                                    onChange={(e) =>
                                      setIntroDraft(e.target.value)
                                    }
                                    placeholder={tu("introPh")}
                                    {...FIELDS.sendRequestMessage.body}
                                    className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2.5 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
                                  />
                                </label>
                                <button
                                  type="submit"
                                  disabled={sendIntro.isPending}
                                  className="shrink-0 rounded-2xl px-4 py-2.5 font-extrabold text-white disabled:opacity-60"
                                  style={{
                                    background:
                                      "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                                  }}
                                >
                                  {tu("introSend")}
                                </button>
                              </form>
                            )}
                            {introError && (
                              <p className="mt-2 text-sm font-semibold text-red-500">
                                {introError}
                              </p>
                            )}
                          </div>
                        )}
                        {p.relation === "request_received" &&
                          p.requestMessages.length > 0 && (
                            <div className="mt-2 rounded-3xl bg-[var(--surface)] p-3">
                              {p.requestMessages.map((body, i) => (
                                <p
                                  key={i}
                                  className="mt-1 rounded-2xl bg-[var(--surface-alt)] px-3 py-2 font-semibold text-[var(--text)] first:mt-0"
                                >
                                  {body}
                                </p>
                              ))}
                            </div>
                          )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {!peopleLoading && people.length === 0 && !isSearching && (
              <p className="py-2 text-center text-sm font-semibold text-[var(--dim)]">
                {tu("noOneElse")}
              </p>
            )}

            {/* Person not found by name: one clear button with their name */}
            {!peopleLoading && isSearching && people.length === 0 && (
              <div className="py-1 text-center">
                <p className="text-sm font-semibold text-[var(--dim)]">
                  {tu("notHereYet", { name: typed })}
                </p>
                <button
                  type="button"
                  disabled={addContact.isPending}
                  onClick={() => addContact.mutate(typed)}
                  className="mt-3 w-full rounded-full py-3.5 text-lg font-extrabold text-white disabled:opacity-60"
                  style={{
                    background:
                      "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                  }}
                >
                  {addContact.isPending
                    ? tu("addingPill")
                    : tu("addTyped", { name: typed })}
                </button>
                <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
                  {tu("registerNote")}
                </p>
              </div>
            )}

            {/* Typed name with matches: still offer adding exactly that name
                only when it is not already in the list */}
            {!peopleLoading &&
              isSearching &&
              people.length > 0 &&
              !people.some(
                (p) => p.name.toLowerCase() === typed.toLowerCase(),
              ) && (
                <button
                  type="button"
                  disabled={addContact.isPending}
                  onClick={() => addContact.mutate(typed)}
                  className="mt-3 w-full rounded-full border-2 border-[var(--accent)] py-3 font-extrabold text-[var(--accent)] disabled:opacity-60"
                >
                  {tu("addTypedExact", { name: typed })}
                </button>
              )}
          </div>
        </section>
      )}

      {profilePerson && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={tu("profileOf", { name: profilePerson.name })}
          onClick={() => setProfilePerson(null)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-3xl bg-[var(--surface)] p-5 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center">
              <Avatar
                name={profilePerson.name}
                color={profilePerson.color}
                size={110}
                photoUrl={profilePerson.photoUrl}
                online={profilePerson.online}
              />
            </div>
            <p className="mt-3 break-words text-2xl font-black text-[var(--text)]">
              {profilePerson.name}
            </p>
            <PresenceBadge online={profilePerson.online} />
            {profileSummary(tu, profilePerson) && (
              <p className="mt-1.5 text-sm font-bold leading-snug text-[var(--text)]">
                {profileSummary(tu, profilePerson)}
              </p>
            )}
            <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
              {profilePerson.relation === "friends"
                ? tu("alreadyFriends")
                : profilePerson.relation === "request_sent"
                  ? tu("yourRequestWaiting")
                  : profilePerson.relation === "request_received"
                    ? tu("sentYouRequest")
                    : tu("profileHint")}
            </p>
            {profilePerson.requestMessages.length > 0 && (
              <div className="mt-3 text-left">
                {profilePerson.requestMessages.map((body, i) => (
                  <p
                    key={i}
                    className="mt-1 rounded-2xl bg-[var(--surface-alt)] px-3 py-2 font-semibold text-[var(--text)] first:mt-0"
                  >
                    {body}
                  </p>
                ))}
              </div>
            )}
            {profilePerson.relation === "none" && (
              <button
                type="button"
                disabled={sendRequest.isPending}
                onClick={() => {
                  sendRequest.mutate(profilePerson.id);
                  setProfilePerson(null);
                  setIntroFor(profilePerson.id);
                }}
                aria-label={tu("sendRequestAria", {
                  name: profilePerson.name,
                })}
                className="mt-4 w-full rounded-full py-3.5 text-lg font-extrabold text-white disabled:opacity-60"
                style={{
                  background:
                    "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                }}
              >
                {tu("sendRequestVerb")}
              </button>
            )}
            {profilePerson.relation === "request_sent" && (
              <button
                type="button"
                onClick={() => {
                  setIntroFor(profilePerson.id);
                  setProfilePerson(null);
                }}
                className="mt-4 w-full rounded-full py-3.5 text-lg font-extrabold text-white"
                style={{
                  background:
                    "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                }}
              >
                {tu("writeMessageVerb")} (
                {profilePerson.requestMessages.length}/3)
              </button>
            )}
            {profilePerson.relation === "request_received" &&
              profilePerson.requestId != null && (
                <button
                  type="button"
                  disabled={respondRequest.isPending}
                  onClick={() => {
                    respondRequest.mutate({
                      requestId: profilePerson.requestId ?? 0,
                      accept: true,
                    });
                    setProfilePerson(null);
                  }}
                  className="mt-4 w-full rounded-full py-3.5 text-lg font-extrabold text-white disabled:opacity-60"
                  style={{
                    background:
                      "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                  }}
                >
                  {tu("acceptVerb")}
                </button>
              )}
            {profilePerson.relation === "friends" && (
              <button
                type="button"
                onClick={() => {
                  const person = profilePerson;
                  setProfilePerson(null);
                  pickPerson(person);
                }}
                className="mt-4 w-full rounded-full py-3.5 text-lg font-extrabold text-white"
                style={{
                  background:
                    "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                }}
              >
                {tu("chatVerb")}
              </button>
            )}
            {/* Every profile: Zablokovať, Obmedziť, Nahlásiť,
                Odstrániť profil. */}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={moderate.isPending}
                onClick={() =>
                  profilePerson.blockedByMe
                    ? moderate.mutate({
                        userId: profilePerson.id,
                        action: "unblock",
                      })
                    : setProfileAction("block")
                }
                aria-label={`${profilePerson.blockedByMe ? tu("unblockVerb2") : tu("blockVerb")}: ${profilePerson.name}`}
                className="flex items-center justify-center gap-1.5 rounded-full bg-red-50 py-2.5 font-extrabold text-red-600 disabled:opacity-60 dark:bg-red-950 dark:text-red-300"
              >
                <Ban size={17} />
                {profilePerson.blockedByMe
                  ? tu("unblockVerb2")
                  : tu("blockVerb")}
              </button>
              <button
                type="button"
                disabled={moderate.isPending}
                onClick={() =>
                  profilePerson.restrictedByMe
                    ? moderate.mutate({
                        userId: profilePerson.id,
                        action: "unrestrict",
                      })
                    : setProfileAction("restrict")
                }
                aria-label={`${profilePerson.restrictedByMe ? tu("unrestrictVerb") : tu("restrictVerb")}: ${profilePerson.name}`}
                className="flex items-center justify-center gap-1.5 rounded-full bg-[var(--surface-alt)] py-2.5 font-extrabold text-[var(--text)] disabled:opacity-60"
              >
                <EyeOff size={17} />
                {profilePerson.restrictedByMe
                  ? tu("unrestrictVerb")
                  : tu("restrictVerb")}
              </button>
              <button
                type="button"
                onClick={() => setProfileAction("report")}
                aria-label={`${tu("reportVerb")}: ${profilePerson.name}`}
                className="flex items-center justify-center gap-1.5 rounded-full bg-[var(--surface-alt)] py-2.5 font-extrabold text-[var(--text)]"
              >
                <Flag size={17} />
                {tu("reportVerb")}
              </button>
              <button
                type="button"
                disabled={moderate.isPending}
                onClick={() => setProfileAction("remove")}
                aria-label={`${tu("removeProfileVerb")}: ${profilePerson.name}`}
                className="flex items-center justify-center gap-1.5 rounded-full bg-red-50 py-2.5 font-extrabold text-red-600 disabled:opacity-60 dark:bg-red-950 dark:text-red-300"
              >
                <Trash2 size={17} />
                {tu("removeProfileVerb")}
              </button>
            </div>
            {profileAction === "report" && (
              <div className="mt-3 text-left">
                <p className="text-sm font-semibold text-[var(--dim)]">
                  {tu("reportProfileText")}
                </p>
                <div className="mt-2 flex flex-col gap-1.5">
                  {(
                    [
                      ["spam", tu("reasonSpam")],
                      ["harassment", tu("reasonHarassment")],
                      ["scam", tu("reasonScam")],
                      ["inappropriate", tu("reasonInappropriate")],
                      ["other", tu("reasonOther")],
                    ] as const
                  ).map(([reason, label]) => (
                    <button
                      key={reason}
                      type="button"
                      disabled={reportProfile.isPending}
                      onClick={() =>
                        reportProfile.mutate({
                          userId: profilePerson.id,
                          reason,
                        })
                      }
                      className="rounded-2xl bg-[var(--surface-alt)] px-3 py-2.5 text-left font-bold text-[var(--text)] disabled:opacity-60"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {(profileAction === "block" ||
              profileAction === "restrict" ||
              profileAction === "remove") && (
              <div className="mt-3">
                <p className="text-sm font-semibold text-[var(--dim)]">
                  {profileAction === "block"
                    ? tu("blockProfileText")
                    : profileAction === "restrict"
                      ? tu("restrictProfileText")
                      : tu("removeProfileText")}
                </p>
                <button
                  type="button"
                  disabled={moderate.isPending}
                  onClick={() =>
                    moderate.mutate({
                      userId: profilePerson.id,
                      action: profileAction,
                    })
                  }
                  className="mt-2 w-full rounded-full bg-red-500 py-3 font-extrabold text-white disabled:opacity-60"
                >
                  {profileAction === "block"
                    ? tu("blockVerb")
                    : profileAction === "restrict"
                      ? tu("restrictVerb")
                      : tu("removeProfileVerb")}
                </button>
              </div>
            )}
            {profileNotice && (
              <p className="mt-3 rounded-2xl bg-[var(--surface-alt)] px-3 py-2 text-sm font-bold text-[var(--text)]">
                {profileNotice}
              </p>
            )}
            {profileError && (
              <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                {profileError}
              </p>
            )}
            <button
              type="button"
              onClick={() => setProfilePerson(null)}
              className="mt-2 w-full rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
            >
              {tu("cancel")}
            </button>
          </div>
        </div>
      )}

      {incomingRequests.length > 0 && (
        <section
          className="glass lux-tile mt-2.5 rounded-3xl p-3.5"
          aria-label={tu("requestsAria")}
        >
          <h2 className="text-lg font-black text-[var(--text)]">
            {tu("newRequests", { count: incomingRequests.length })}
          </h2>
          <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
            {tu("requestsText")}
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {incomingRequests.map((r) => (
              <li
                key={r.id}
                className="rounded-3xl bg-[var(--surface-alt)] px-3 py-3"
              >
                <div className="flex items-center gap-3">
                <Avatar
                  name={r.requesterName}
                  color={r.requesterColor}
                  size={48}
                  photoUrl={r.requesterPhotoUrl}
                  online={r.requesterOnline}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold text-[var(--text)]">
                    {r.requesterName}
                  </span>
                  <PresenceBadge online={r.requesterOnline} />
                  <span className="block text-sm font-semibold text-[var(--dim)]">
                    {tu("sentRequestToYou")}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={respondRequest.isPending}
                  onClick={() =>
                    respondRequest.mutate({ requestId: r.id, accept: true })
                  }
                  aria-label={tu("acceptRequestAria", { name: r.requesterName })}
                  className="flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2.5 font-extrabold text-white disabled:opacity-60"
                  style={{
                    background:
                      "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                  }}
                >
                  <Check size={16} />
                  {tu("acceptVerb")}
                </button>
                <button
                  type="button"
                  disabled={respondRequest.isPending}
                  onClick={() =>
                    respondRequest.mutate({ requestId: r.id, accept: false })
                  }
                  aria-label={tu("declineRequestAria", { name: r.requesterName })}
                  className="shrink-0 rounded-full border-2 border-[var(--border)] px-3.5 py-2 font-extrabold text-[var(--text)] disabled:opacity-60"
                >
                  {tu("declineVerb")}
                </button>
                </div>
                {r.messages.length > 0 && (
                  <div className="mt-2">
                    {r.messages.map((body, i) => (
                      <p
                        key={i}
                        className="mt-1 rounded-2xl bg-[var(--surface)] px-3 py-2 font-semibold text-[var(--text)] first:mt-0"
                      >
                        {body}
                      </p>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {showReceiptChat && (
        <div className="glass lux-tile mb-1.5 mt-2.5 flex items-center rounded-3xl px-3">
          <button
            type="button"
            onClick={onOpenReceiptChat}
            className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left"
            aria-label={tu("atmReceiptChatName")}
          >
            <span
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-[#ffd23f] shadow-sm"
              style={{
                background: "linear-gradient(135deg,#16386b,#0f2a52)",
              }}
              aria-hidden
            >
              <Landmark size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate font-bold text-[var(--text)]">
                  {tu("atmReceiptChatName")}
                </span>
                <span className="shrink-0 text-xs font-semibold text-[var(--dim)]">
                  {formatListTime(latestReceipt?.createdAt ?? null)}
                </span>
              </span>
              <span className="block break-words text-sm leading-tight text-[var(--dim)]">
                {latestReceipt
                  ? `${latestReceipt.title} · ${latestReceipt.number}`
                  : tu("atmReceiptChatEmptyPreview")}
              </span>
            </span>
          </button>
        </div>
      )}

      <AdCard />

      {contactsQuery.isPending && (
        <p className="py-16 text-center text-[var(--dim)]">{tu("loadingChats")}</p>
      )}
      {contactsQuery.error && (
        <p className="py-16 text-center font-semibold text-red-500">
          {tu("chatsLoadError")}
        </p>
      )}
      {contactsQuery.data && contacts.length === 0 && !showReceiptChat && (
        <div className="py-14 text-center">
          <MessageCircle
            className="mx-auto text-[var(--dim)]"
            size={44}
            strokeWidth={1.5}
          />
          <p className="mt-3 text-lg font-bold text-[var(--text)]">
            {search.trim()
              ? tu("noChatFound")
              : tu("noChatsYet")}
          </p>
          <p className="mx-auto mt-1 max-w-xs text-sm text-[var(--dim)]">
            {search.trim()
              ? tu("tryOtherName")
              : tu("emptyChatsHint")}
          </p>
          {!search.trim() && !adding && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-full py-2 pl-3 pr-4 text-white shadow-sm"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              <UserPlus size={16} />
              <span className="text-sm font-extrabold leading-tight">
                {tu("addPersonFirst")}
              </span>
            </button>
          )}
        </div>
      )}

      <ul className="mt-2">
        {contacts.map((c) => (
          <li
            key={c.id}
            className="glass lux-tile mb-1.5 flex items-center rounded-3xl px-3"
          >
            <button
              type="button"
              onClick={() => onOpen(c)}
              className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left"
              aria-label={tu("openChatAria", { name: c.name })}
            >
              <Avatar name={c.name} color={c.color} size={44} photoUrl={c.photoUrl} online={c.online} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="break-words font-bold leading-tight text-[var(--text)]">
                      {c.name}
                    </span>
                    <PresenceBadge online={c.online} />
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-[var(--dim)]">
                    {formatListTime(c.lastMessageAt)}
                  </span>
                </span>
                <span className="block break-words text-sm leading-tight text-[var(--dim)]">
                  {c.lastMessage ?? tu("noMessagesFirst")}
                </span>
                {c.blocked && (
                  <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-extrabold text-red-600 dark:bg-red-950 dark:text-red-300">
                    <Ban size={11} />
                    {tu("blockedBadge")}
                  </span>
                )}
              </span>
            </button>
            {onVideoCall && !c.blocked && (
              <button
                type="button"
                aria-label={tu("videoCallAria", { name: c.name })}
                onClick={() => onVideoCall(c)}
                className="ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-md"
                style={{
                  background:
                    "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                }}
              >
                <Video size={20} />
              </button>
            )}
            <button
              type="button"
              aria-label={tu("deleteContactAria", { name: c.name })}
              onClick={() => {
                setDeleteError("");
                setConfirmDelete(c);
              }}
              className="ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--dim)]"
            >
              <Trash2 size={18} />
            </button>
          </li>
        ))}
      </ul>

      {blockedList.length > 0 && (
        <section className="mt-5 pb-2" aria-label={tu("blockedContacts")}>
          <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[var(--text)]">
            <Ban size={15} className="text-red-500" />
            {tu("blockedContacts")}
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-[var(--dim)]">
            {tu("blockedContactsText")}
          </p>
          <ul className="mt-2">
            {blockedList.map((b) => (
              <li
                key={b.contactId}
                className="glass mb-2 flex items-center gap-3 rounded-3xl px-3 py-2.5 shadow-sm"
              >
                <Avatar name={b.name} color={b.color} size={40} photoUrl={b.photoUrl} />
                <span className="min-w-0 flex-1 truncate font-bold text-[var(--text)]">
                  {b.name}
                </span>
                <button
                  type="button"
                  disabled={unblock.isPending}
                  onClick={() => unblock.mutate(b.contactId)}
                  aria-label={tu("unblockAria", { name: b.name })}
                  className="shrink-0 rounded-full border-2 border-[var(--accent)] px-3.5 py-1.5 text-sm font-extrabold text-[var(--accent)] disabled:opacity-60"
                >
                  {tu("unblockVerb")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={tu("deleteContactTitle")}
        >
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-5 pb-safe shadow-xl">
            <p className="font-extrabold text-[var(--text)]">
              {tu("deleteContactQ", { name: confirmDelete.name })}
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {tu("deleteContactText")}
            </p>
            {deleteError && (
              <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                {deleteError}
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="flex-1 rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
              >
                {tu("cancel")}
              </button>
              <button
                type="button"
                disabled={deleteContact.isPending}
                onClick={() => deleteContact.mutate(confirmDelete.id)}
                className="flex-1 rounded-full bg-red-500 py-2.5 font-extrabold text-white disabled:opacity-60"
              >
                {tu("delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

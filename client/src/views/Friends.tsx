import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
Check,
Clock,
MessageCircle,
Pencil,
Phone,
Search,
UserPlus,
Video,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import type { Contact, CurrentUser, Friend, Person } from "../lib";
import {
EDUCATION_OPTIONS,
MARITAL_OPTIONS,
profileSummary,
type Education,
type MaritalStatus,
} from "../profileInfo";
import { useSettings } from "../settings";
import { Avatar, PresenceBadge } from "./ChatList";
import { LiveNowSection } from "./Live";

const FIELDS = actionFields<typeof Actions>();

// Country suggestions for the free-text country field — typing any
// other country works too.
const COUNTRY_SUGGESTIONS = [
  "Slovensko",
  "Česko",
  "Nemecko",
  "Rakúsko",
  "Poľsko",
  "Maďarsko",
  "Ukrajina",
  "Chorvátsko",
  "Slovinsko",
  "Rumunsko",
  "Bulharsko",
  "Taliansko",
  "Francúzsko",
  "Španielsko",
  "Holandsko",
  "Belgicko",
  "Švajčiarsko",
  "Veľká Británia",
  "Írsko",
  "USA",
  "Kanada",
];

function ageFromDateOfBirth(dob: string | null): string {
  if (!dob) return "";
  const born = new Date(`${dob}T00:00:00`);
  if (Number.isNaN(born.getTime())) return "";
  const now = new Date();
  let age = now.getFullYear() - born.getFullYear();
  const beforeBirthday =
    now.getMonth() < born.getMonth() ||
    (now.getMonth() === born.getMonth() && now.getDate() < born.getDate());
  if (beforeBirthday) age -= 1;
  return age >= 18 && age <= 120 ? String(age) : "";
}

function OptionChips<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: { value: T; text: string }[];
  value: T | null;
  onPick: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-black text-[var(--text)]">{label}</legend>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((o) => {
          const selected = value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={selected}
              aria-label={`${label}: ${o.text}`}
              onClick={() => onPick(o.value)}
              className={`rounded-full px-3.5 py-2 text-sm font-extrabold ${
                selected
                  ? "text-white shadow"
                  : "bg-[var(--surface-alt)] text-[var(--text)]"
              }`}
              style={
                selected
                  ? {
                      background:
                        "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                    }
                  : undefined
              }
            >
              {o.text}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * The personal-profile form: marital status (single / married /
 * widowed / divorced / in a relationship), education, children,
 * age and country. Shown right after registration — the person
 * fills it in and only then enters the friends room — and again
 * from "Upraviť profil" whenever they want to change it.
 */
export function ProfileForm({
  token,
  user,
  submitLabel,
  onSaved,
}: {
  token: string;
  user: CurrentUser;
  submitLabel: string;
  onSaved: () => void;
}) {
  const { tu } = useSettings();
  const queryClient = useQueryClient();
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus | null>(
    user.maritalStatus,
  );
  const [education, setEducation] = useState<Education | null>(user.education);
  const [hasChildren, setHasChildren] = useState<boolean | null>(
    user.hasChildren,
  );
  const [age, setAge] = useState<string>(
    user.age != null ? String(user.age) : ageFromDateOfBirth(user.dateOfBirth),
  );
  const [country, setCountry] = useState<string>(user.country ?? "");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: async (input: {
      maritalStatus: MaritalStatus;
      education: Education;
      hasChildren: boolean;
      age: number;
      country: string;
    }) => await api.saveProfile({ token, ...input }),
    onSuccess: () => {
      setError("");
      queryClient.invalidateQueries({ queryKey: ["me"] });
      queryClient.invalidateQueries({ queryKey: ["friends"] });
      queryClient.invalidateQueries({ queryKey: ["people"] });
      queryClient.invalidateQueries({ queryKey: ["people-all"] });
      queryClient.invalidateQueries({ queryKey: ["friendRequests"] });
      onSaved();
    },
    onError: (e) => setError(e.message),
  });

  const submit = () => {
    const ageNumber = Number(age);
    if (
      maritalStatus == null ||
      education == null ||
      hasChildren == null ||
      age.trim() === "" ||
      country.trim() === ""
    ) {
      setError(tu("profileFillAll"));
      return;
    }
    if (!Number.isInteger(ageNumber) || ageNumber < 18 || ageNumber > 120) {
      setError(tu("ageInvalid"));
      return;
    }
    setError("");
    save.mutate({
      maritalStatus,
      education,
      hasChildren,
      age: ageNumber,
      country: country.trim(),
    });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <OptionChips
        label={tu("maritalStatus")}
        options={MARITAL_OPTIONS.map((o) => ({
          value: o.value,
          text: tu(o.key),
        }))}
        value={maritalStatus}
        onPick={setMaritalStatus}
      />
      <OptionChips
        label={tu("education")}
        options={EDUCATION_OPTIONS.map((o) => ({
          value: o.value,
          text: tu(o.key),
        }))}
        value={education}
        onPick={setEducation}
      />
      <OptionChips
        label={tu("childrenQ")}
        options={[
          { value: "yes", text: tu("childrenMineYes") },
          { value: "no", text: tu("childrenMineNo") },
        ]}
        value={hasChildren == null ? null : hasChildren ? "yes" : "no"}
        onPick={(v) => setHasChildren(v === "yes")}
      />
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-black text-[var(--text)]">
            {tu("ageLabel")}
          </span>
          <input
            {...FIELDS.saveProfile.age}
            value={age}
            onChange={(e) => setAge(e.target.value)}
            placeholder={tu("agePh")}
            aria-label={tu("ageLabel")}
            className="mt-1.5 w-full rounded-2xl bg-[var(--surface-alt)] px-3.5 py-2.5 text-base font-bold text-[var(--text)] outline-none placeholder:font-semibold placeholder:text-[var(--dim)]"
          />
        </label>
        <label className="block">
          <span className="text-sm font-black text-[var(--text)]">
            {tu("countryLabel")}
          </span>
          <input
            {...FIELDS.saveProfile.country}
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder={tu("countryPh")}
            aria-label={tu("countryLabel")}
            list="ediechatt-countries"
            autoComplete="country-name"
            className="mt-1.5 w-full rounded-2xl bg-[var(--surface-alt)] px-3.5 py-2.5 text-base font-bold text-[var(--text)] outline-none placeholder:font-semibold placeholder:text-[var(--dim)]"
          />
          <datalist id="ediechatt-countries">
            {COUNTRY_SUGGESTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
      </div>
      <p className="text-sm font-semibold text-[var(--dim)]">
        {tu("profilePublicNote")}
      </p>
      {error && (
        <p className="rounded-2xl bg-red-50 px-3 py-2 text-center text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={save.isPending}
        className="w-full rounded-full py-3.5 font-black text-white shadow-md disabled:opacity-60"
        style={{
          background:
            "linear-gradient(135deg,var(--accent),var(--accent-deep))",
        }}
      >
        {save.isPending ? tu("profileSaving") : submitLabel}
      </button>
    </form>
  );
}

/**
 * The full-screen profile setup shown immediately after registering
 * (and to older accounts that have no profile yet): fill in the
 * profile, save, and the app takes the person straight into the
 * friends room.
 */
export function ProfileSetupScreen({
  token,
  user,
  onDone,
}: {
  token: string;
  user: CurrentUser;
  onDone: () => void;
}) {
  const { tu } = useSettings();
  return (
    <div className="mx-auto w-full max-w-md px-4 pb-6 pt-3">
      <section className="glass lux-tile rounded-3xl px-4 py-4">
        <div className="flex items-center gap-3">
          <Avatar
            name={user.name}
            color={user.color}
            size={56}
            photoUrl={user.photoUrl}
            online={user.online}
          />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-black leading-tight text-[var(--text)]">
              {tu("profileSetupTitle")}
            </h1>
            <p className="truncate font-bold text-[var(--dim)]">{user.name}</p>
          </div>
        </div>
        <p className="mt-2 text-sm font-semibold leading-snug text-[var(--dim)]">
          {tu("profileSetupSub")}
        </p>
        <div className="mt-4">
          <ProfileForm
            token={token}
            user={user}
            submitLabel={tu("profileSaveEnter")}
            onSaved={onDone}
          />
        </div>
      </section>
    </div>
  );
}

/** Editing the same profile later, as a panel over the app. */
export function ProfileEditModal({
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
  const { t, tu } = useSettings();
  const [saved, setSaved] = useState(false);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[72] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={tu("editProfile")}
      onClick={onClose}
    >
      <div
        className="glass max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl p-5 shadow-xl pb-safe sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center gap-2">
          <h2 className="min-w-0 flex-1 text-lg font-black text-[var(--text)]">
            {tu("editProfile")}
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
        <ProfileForm
          token={token}
          user={user}
          submitLabel={tu("profileSave")}
          onSaved={() => {
            setSaved(true);
            window.setTimeout(() => {
              setSaved(false);
              onClose();
            }, 700);
          }}
        />
        {saved && (
          <p className="mt-3 text-center text-sm font-extrabold text-green-600 dark:text-green-400">
            {tu("profileSaved")}
          </p>
        )}
      </div>
    </div>
  );
}

function contactOf(p: Person | Friend): Contact | null {
  if (p.contactId == null) return null;
  return {
    id: p.contactId,
    name: p.name,
    color: p.color,
    photoUrl: p.photoUrl,
    lastMessage: null,
    lastMessageAt: null,
    blocked: false,
    online: p.online,
  };
}

function PersonCard({
  name,
  color,
  photoUrl,
  online,
  summary,
  note,
  onOpenProfile,
  children,
}: {
  name: string;
  color: string;
  photoUrl: string | null;
  online: boolean;
  summary: string;
  note?: string;
  // Tapping the person's picture or name pops their profile up
  // automatically, with Pridať priateľa / Chatovať / Zavolať /
  // Videohovor inside.
  onOpenProfile?: () => void;
  children: ReactNode;
}) {
  const { tu } = useSettings();
  return (
    <li className="glass lux-tile rounded-3xl px-3.5 py-3">
      <button
        type="button"
        onClick={onOpenProfile}
        disabled={!onOpenProfile}
        aria-label={tu("profileOfAria", { name })}
        className="flex w-full items-center gap-3 text-left disabled:cursor-default"
      >
        <Avatar name={name} color={color} size={52} photoUrl={photoUrl} online={online} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-black leading-tight text-[var(--text)]">
            {name}
          </span>
          <PresenceBadge online={online} />
          {summary && (
            <span className="block text-sm font-semibold leading-snug text-[var(--dim)]">
              {summary}
            </span>
          )}
          {note && (
            <span className="block text-sm font-semibold text-[var(--dim)]">
              {note}
            </span>
          )}
        </span>
      </button>
      <div className="mt-2.5 flex flex-wrap gap-2">{children}</div>
    </li>
  );
}

const primaryBtn =
  "flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2.5 font-extrabold text-white disabled:opacity-60";
const primaryStyle = {
  background: "linear-gradient(135deg,var(--accent),var(--accent-deep))",
} as const;

/**
 * Miestnosť priateľov — the friends room the person enters
 * automatically after filling in their profile, and the main screen
 * after signing in, like Messenger: my profile on top, friend
 * requests waiting for my answer, my friends with who is online
 * (chat and video call one tap away), and the search to find more
 * friends and send them requests.
 */
export function FriendsRoom({
  token,
  user,
  onOpenChat,
  onVideoCall,
  onVoiceCall,
}: {
  token: string;
  user: CurrentUser;
  onOpenChat: (contact: Contact) => void;
  onVideoCall: (contact: Contact) => void;
  onVoiceCall: (contact: Contact) => void;
}) {
  const { t, tu } = useSettings();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  // The person whose profile popped up after tapping their picture.
  const [profile, setProfile] = useState<Person | null>(null);

  const friendsQuery = useQuery({
    queryKey: ["friends", token],
    queryFn: () => api.listFriends({ token }),
    refetchInterval: 5000,
  });
  const requestsQuery = useQuery({
    queryKey: ["friendRequests", token],
    queryFn: () => api.listFriendRequests({ token }),
    refetchInterval: 5000,
  });
  const typed = search.trim();
  const searchQuery = useQuery({
    queryKey: ["people", token, typed],
    queryFn: () => api.searchPeople({ token, query: typed }),
    enabled: typed.length >= 1,
  });
  // People to add, shown while the person has no friends yet, so the
  // room is never a dead end for a brand-new account.
  const peopleQuery = useQuery({
    queryKey: ["people-all", token],
    queryFn: () => api.listPeople({ token }),
    enabled: typed.length === 0,
    refetchInterval: 10000,
  });

  const refreshPeople = () => {
    queryClient.invalidateQueries({ queryKey: ["friends"] });
    queryClient.invalidateQueries({ queryKey: ["people"] });
    queryClient.invalidateQueries({ queryKey: ["people-all"] });
    queryClient.invalidateQueries({ queryKey: ["friendRequests"] });
    queryClient.invalidateQueries({ queryKey: ["contacts"] });
  };

  const sendRequest = useMutation({
    mutationFn: async (userId: number) =>
      await api.sendFriendRequest({ token, userId }),
    onSuccess: (res, userId) => {
      setError("");
      refreshPeople();
      // They had already sent a request back: the two are friends
      // at once and the chat opens right away.
      if (res.status === "friends" && res.contactId != null) {
        const pool = [
          ...(searchQuery.data?.people ?? []),
          ...(peopleQuery.data?.people ?? []),
        ];
        const p = pool.find((x) => x.id === userId);
        if (p) {
          const contact = contactOf({ ...p, contactId: res.contactId });
          if (contact) onOpenChat(contact);
        }
      }
    },
    onError: (e) => setError(e.message),
  });

  const respondRequest = useMutation({
    mutationFn: async (input: { requestId: number; accept: boolean }) =>
      await api.respondFriendRequest({
        token,
        requestId: input.requestId,
        accept: input.accept,
      }),
    onSuccess: (res, input) => {
      setError("");
      refreshPeople();
      if (input.accept && res.contact) {
        onOpenChat({
          id: res.contact.id,
          name: res.contact.name,
          color: res.contact.color,
          photoUrl: res.contact.photoUrl,
          lastMessage: null,
          lastMessageAt: null,
          blocked: false,
          online: false,
        });
      }
    },
    onError: (e) => setError(e.message),
  });

  const friends = friendsQuery.data?.friends ?? [];
  const onlineFriends = friends.filter((f) => f.online);
  const offlineFriends = friends.filter((f) => !f.online);
  const requests = requestsQuery.data?.requests ?? [];
  const found = typed.length >= 1 ? (searchQuery.data?.people ?? []) : [];
  const suggestions = (peopleQuery.data?.people ?? []).filter(
    (p) => p.relation === "none" || p.relation === "request_sent",
  );
  const busy = sendRequest.isPending || respondRequest.isPending;

  const friendButtons = (p: Person | Friend) => {
    const contact = contactOf(p);
    return (
      <>
        <button
          type="button"
          disabled={contact == null}
          onClick={() => contact && onOpenChat(contact)}
          aria-label={tu("openChatAria", { name: p.name })}
          className={primaryBtn}
          style={primaryStyle}
        >
          <MessageCircle size={17} />
          {tu("chatVerb")}
        </button>
        <button
          type="button"
          disabled={contact == null}
          onClick={() => contact && onVideoCall(contact)}
          aria-label={tu("videoCallAria", { name: p.name })}
          className={primaryBtn}
          style={{
            background: "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)",
            color: "#4a3200",
          }}
        >
          <Video size={17} />
          {t("videoCall")}
        </button>
      </>
    );
  };

  const personButtons = (p: Person) => {
    if (p.relation === "friends") return friendButtons(p);
    if (p.relation === "request_sent") {
      return (
        <span className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2.5 font-extrabold text-[var(--dim)]">
          <Clock size={16} />
          {tu("sentPill")} · {tu("yourRequestWaiting")}
        </span>
      );
    }
    if (p.relation === "request_received" && p.requestId != null) {
      const requestId = p.requestId;
      return (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => respondRequest.mutate({ requestId, accept: true })}
            aria-label={tu("acceptRequestAria", { name: p.name })}
            className={primaryBtn}
            style={primaryStyle}
          >
            <Check size={17} />
            {tu("acceptVerb")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => respondRequest.mutate({ requestId, accept: false })}
            aria-label={tu("declineRequestAria", { name: p.name })}
            className="flex flex-1 items-center justify-center rounded-full bg-[var(--surface-alt)] px-4 py-2.5 font-extrabold text-[var(--text)] disabled:opacity-60"
          >
            {tu("declineVerb")}
          </button>
        </>
      );
    }
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => sendRequest.mutate(p.id)}
        aria-label={tu("sendRequestAria", { name: p.name })}
        className={primaryBtn}
        style={primaryStyle}
      >
        <UserPlus size={17} />
        {tu("addFriendVerb")}
      </button>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-2.5 px-3 py-2.5">
      {/* The room itself */}
      <section className="glass lux-tile rounded-3xl px-4 py-3">
        <h1 className="text-[22px] font-black leading-tight text-[var(--text)]">
          {tu("friendsRoomTitle")}
        </h1>
        <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--dim)]">
          {tu("friendsRoomSub")}
        </p>
        <div className="mt-3 flex items-center gap-3">
          <Avatar
            name={user.name}
            color={user.color}
            size={52}
            photoUrl={user.photoUrl}
            online={user.online}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-black text-[var(--text)]">
              {user.name}
            </span>
            <PresenceBadge online={user.online} />
            {profileSummary(tu, user) && (
              <span className="block text-sm font-semibold leading-snug text-[var(--dim)]">
                {profileSummary(tu, user)}
              </span>
            )}
          </span>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            aria-label={tu("editProfile")}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3.5 py-2.5 text-sm font-extrabold text-[var(--text)]"
          >
            <Pencil size={15} />
            {tu("editProfile")}
          </button>
        </div>
      </section>

      {/* Search for friends and send requests, right in the room. */}
      <section aria-label={tu("findPerson")} className="glass lux-tile rounded-3xl px-3.5 py-2.5">
        <div className="glass search-neon-gold flex items-center gap-2 rounded-full py-1 pl-3.5 pr-2">
          <Search size={17} className="shrink-0 text-[var(--dim)]" />
          <input
            {...FIELDS.searchPeople.query}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setError("");
            }}
            placeholder={tu("searchFriendsPh")}
            aria-label={tu("searchFriendsPh")}
            className="min-w-0 flex-1 bg-transparent py-2 text-base font-bold text-[var(--text)] outline-none placeholder:font-semibold placeholder:text-[var(--dim)]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label={t("close")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
            >
              <X size={16} />
            </button>
          )}
        </div>
        {typed.length >= 1 && (
          <div className="mt-2.5">
            {searchQuery.isPending ? (
              <p className="py-3 text-center font-bold text-[var(--dim)]">
                {tu("loadingPeople")}
              </p>
            ) : searchQuery.isError ? (
              <div className="py-2 text-center">
                <p className="font-semibold text-red-500">{tu("searchError")}</p>
                <button
                  type="button"
                  onClick={() => searchQuery.refetch()}
                  className="mt-2 rounded-full px-5 py-2.5 font-extrabold text-white shadow"
                  style={primaryStyle}
                >
                  {tu("tryAgain")}
                </button>
              </div>
            ) : found.length === 0 ? (
              <p className="py-3 text-center text-sm font-semibold text-[var(--dim)]">
                {tu("notHereYet", { name: typed })}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {found.map((p) => (
                  <PersonCard
                    key={p.id}
                    onOpenProfile={() => setProfile(p)}
                    name={p.name}
                    color={p.color}
                    photoUrl={p.photoUrl}
                    online={p.online}
                    summary={profileSummary(tu, p)}
                    note={
                      p.relation === "request_received"
                        ? tu("sentYouRequest")
                        : p.relation === "friends"
                          ? tu("alreadyFriends")
                          : undefined
                    }
                  >
                    {personButtons(p)}
                  </PersonCard>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Live broadcasts: video calls switched to live stand here,
          in the one room, for everyone to watch. */}
      <LiveNowSection token={token} user={user} />

      {error && (
        <p className="rounded-3xl bg-red-50 px-4 py-3 text-center text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}

      {/* Requests waiting for my answer. */}
      {requests.length > 0 && (
        <section>
          <h2 className="mb-1.5 px-1 text-sm font-black text-[var(--text)]">
            {tu("requestsForYou")} ({requests.length})
          </h2>
          <ul className="flex flex-col gap-2">
            {requests.map((r) => (
              <PersonCard
                key={r.id}
                onOpenProfile={() =>
                  setProfile({
                    id: r.requesterUserId,
                    name: r.requesterName,
                    color: r.requesterColor,
                    photoUrl: r.requesterPhotoUrl,
                    online: r.requesterOnline,
                    maritalStatus: r.requesterMaritalStatus,
                    education: r.requesterEducation,
                    hasChildren: r.requesterHasChildren,
                    age: r.requesterAge,
                    country: r.requesterCountry,
                    contactId: null,
                    relation: "request_received",
                    requestId: r.id,
                    requestMessages: r.messages,
                    blockedByMe: false,
                    restrictedByMe: false,
                  })
                }
                name={r.requesterName}
                color={r.requesterColor}
                photoUrl={r.requesterPhotoUrl}
                online={r.requesterOnline}
                summary={profileSummary(tu, {
                  maritalStatus: r.requesterMaritalStatus,
                  education: r.requesterEducation,
                  hasChildren: r.requesterHasChildren,
                  age: r.requesterAge,
                  country: r.requesterCountry,
                })}
                note={
                  r.messages.length > 0
                    ? r.messages.join(" · ")
                    : tu("sentYouRequest")
                }
              >
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    respondRequest.mutate({ requestId: r.id, accept: true })
                  }
                  aria-label={tu("acceptRequestAria", { name: r.requesterName })}
                  className={primaryBtn}
                  style={primaryStyle}
                >
                  <Check size={17} />
                  {tu("acceptVerb")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    respondRequest.mutate({ requestId: r.id, accept: false })
                  }
                  aria-label={tu("declineRequestAria", { name: r.requesterName })}
                  className="flex flex-1 items-center justify-center rounded-full bg-[var(--surface-alt)] px-4 py-2.5 font-extrabold text-[var(--text)] disabled:opacity-60"
                >
                  {tu("declineVerb")}
                </button>
              </PersonCard>
            ))}
          </ul>
        </section>
      )}

      {/* My friends: online first, then offline. */}
      {friendsQuery.isPending ? (
        <p className="glass lux-tile rounded-3xl p-3 text-center font-bold text-[var(--dim)]">
          {t("loading")}
        </p>
      ) : friends.length === 0 ? (
        <>
          <section className="glass lux-tile rounded-3xl px-4 py-3 text-center">
            <p className="font-extrabold text-[var(--text)]">
              {tu("noFriendsYet")}
            </p>
            <p className="mt-1 text-sm font-semibold leading-snug text-[var(--dim)]">
              {tu("noFriendsYetText")}
            </p>
          </section>
          {suggestions.length > 0 && (
            <section>
              <h2 className="mb-1.5 px-1 text-sm font-black text-[var(--text)]">
                {tu("peopleToAdd")}
              </h2>
              <ul className="flex flex-col gap-2">
                {suggestions.map((p) => (
                  <PersonCard
                    key={p.id}
                    onOpenProfile={() => setProfile(p)}
                    name={p.name}
                    color={p.color}
                    photoUrl={p.photoUrl}
                    online={p.online}
                    summary={profileSummary(tu, p)}
                  >
                    {personButtons(p)}
                  </PersonCard>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <>
          {onlineFriends.length > 0 && (
            <section>
              <h2 className="mb-1.5 px-1 text-sm font-black text-[var(--text)]">
                {tu("friendsOnlineTitle", { count: onlineFriends.length })}
              </h2>
              <ul className="flex flex-col gap-2">
                {onlineFriends.map((f) => (
                  <PersonCard
                    key={f.id}
                    onOpenProfile={() => setProfile(f)}
                    name={f.name}
                    color={f.color}
                    photoUrl={f.photoUrl}
                    online={f.online}
                    summary={profileSummary(tu, f)}
                  >
                    {friendButtons(f)}
                  </PersonCard>
                ))}
              </ul>
            </section>
          )}
          {offlineFriends.length > 0 && (
            <section>
              <h2 className="mb-1.5 px-1 text-sm font-black text-[var(--text)]">
                {tu("friendsOfflineTitle", { count: offlineFriends.length })}
              </h2>
              <ul className="flex flex-col gap-2">
                {offlineFriends.map((f) => (
                  <PersonCard
                    key={f.id}
                    onOpenProfile={() => setProfile(f)}
                    name={f.name}
                    color={f.color}
                    photoUrl={f.photoUrl}
                    online={f.online}
                    summary={profileSummary(tu, f)}
                  >
                    {friendButtons(f)}
                  </PersonCard>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {profile && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={tu("profileOfAria", { name: profile.name })}
          onClick={() => setProfile(null)}
        >
          <div
            className="glass lux-tile w-full max-w-sm rounded-3xl px-5 pb-5 pt-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setProfile(null)}
                aria-label={t("close")}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={17} />
              </button>
            </div>
            <div className="flex justify-center">
              <Avatar
                name={profile.name}
                color={profile.color}
                size={96}
                photoUrl={profile.photoUrl}
                online={profile.online}
              />
            </div>
            <p className="mt-3 text-2xl font-black leading-tight text-[var(--text)]">
              {profile.name}
            </p>
            <div className="mt-1 flex justify-center">
              <PresenceBadge online={profile.online} />
            </div>
            {profileSummary(tu, profile) && (
              <p className="mt-1.5 text-sm font-semibold leading-snug text-[var(--dim)]">
                {profileSummary(tu, profile)}
              </p>
            )}
            <div className="mt-4 flex flex-col gap-2">
              {profile.relation !== "friends" && (
                <div className="flex">{personButtons(profile)}</div>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={contactOf(profile) == null}
                  onClick={() => {
                    const c = contactOf(profile);
                    if (c) {
                      setProfile(null);
                      onOpenChat(c);
                    }
                  }}
                  aria-label={tu("openChatAria", { name: profile.name })}
                  className={primaryBtn}
                  style={primaryStyle}
                >
                  <MessageCircle size={17} />
                  {tu("chatVerb")}
                </button>
                <button
                  type="button"
                  disabled={contactOf(profile) == null}
                  onClick={() => {
                    const c = contactOf(profile);
                    if (c) {
                      setProfile(null);
                      onVoiceCall(c);
                    }
                  }}
                  aria-label={tu("voiceCallAria", { name: profile.name })}
                  className={primaryBtn}
                  style={{ background: "linear-gradient(135deg,#22c55e,#15803d)" }}
                >
                  <Phone size={17} />
                  {tu("callVerb")}
                </button>
                <button
                  type="button"
                  disabled={contactOf(profile) == null}
                  onClick={() => {
                    const c = contactOf(profile);
                    if (c) {
                      setProfile(null);
                      onVideoCall(c);
                    }
                  }}
                  aria-label={tu("videoCallAria", { name: profile.name })}
                  className={primaryBtn}
                  style={{
                    background:
                      "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)",
                    color: "#4a3200",
                  }}
                >
                  <Video size={17} />
                  {t("videoCall")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ProfileEditModal
        token={token}
        user={user}
        open={editOpen}
        onClose={() => setEditOpen(false)}
      />
    </div>
  );
}

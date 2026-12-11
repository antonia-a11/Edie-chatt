import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
Building2,
Gift,
Home as HomeIcon,
LogOut,
MessageCircle,
Phone,
Store,
Users,
Video,
X,
} from "lucide-react";
import { SafeAreaTopScrim } from "./sdk-client";
import { api } from "./api";
import { armCallNotificationPermission } from "./callAlert";
import type { Contact, CurrentUser, Room } from "./lib";
import { Avatar, ChatList } from "./views/ChatList";
import { HomeView } from "./views/Home";
import { Conversation } from "./views/Conversation";
import { CallsView } from "./views/Calls";
import { GiftsView } from "./views/Gifts";
import { RoomsView } from "./views/Rooms";
import { RoomConversation } from "./views/RoomConversation";
import { HotelRoomView, HotelView } from "./views/Hotel";
import { ShopView } from "./views/Shop";
import {
CallScreen,
GroupCallInviteOverlay,
IncomingCallOverlay,
} from "./views/CallScreen";
import { AuthScreen } from "./views/Auth";
import { SplashScreen } from "./views/Splash";
import { AgeBadge, AgeGate, TermsButton, TermsPanel } from "./views/Terms";
import { InviteBySms } from "./views/Invite";
import { ProfilePanel } from "./views/Profile";
import { AdBanner } from "./views/Ads";
import { SecurityWidget } from "./views/Security";
import { TypingCat } from "./views/TypingCat";
import {
LanguageButton,
LanguagePanel,
SettingsButton,
SettingsPanel,
SettingsProvider,
useSettings,
} from "./settings";

const TOKEN_KEY = "messenger-aplikacia-token";

type Tab = "home" | "chats" | "calls" | "rooms" | "gifts" | "hotel" | "shop";

interface ActiveCall {
  contact: Contact;
  type: "video" | "voice";
  // Set when this call is an answered incoming call: the server call
  // session and the caller's WebRTC offer.
  incoming?: { sessionId: number; offerSdp: string };
  // Set when this call is a running call the user was invited to and
  // accepted: they join it as an added participant.
  groupJoin?: { sessionId: number };
}

function loadToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function App() {
  return (
    <SettingsProvider>
      <AppInner />
      <SplashScreen />
    </SettingsProvider>
  );
}

function AppInner() {
  const { t, bgStyle } = useSettings();
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string>(loadToken);
  const [tab, setTab] = useState<Tab>("home");
  const [openContact, setOpenContact] = useState<Contact | null>(null);
  const [openRoom, setOpenRoom] = useState<Room | null>(null);
  const [openHotelRoom, setOpenHotelRoom] = useState<number | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [videoPickerOpen, setVideoPickerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const meQuery = useQuery({
    queryKey: ["me", token],
    queryFn: () => api.me({ token }),
    enabled: token.length > 0,
  });
  const user: CurrentUser | null = meQuery.data?.user ?? null;

  // Background call alerts need the notification permission, which a
  // browser only accepts from a real tap: arm a one-time ask on the
  // first tap after signing in (see callAlert.ts). Without it, a call
  // still rings in-app; with it, the phone also shows the call while
  // Ediechatt is in the background.
  useEffect(() => {
    if (user) armCallNotificationPermission();
  }, [user]);

  // Contacts for the top video-call button's picker. Shares the
  // ["contacts", token] cache with the chat list and calls tab; only
  // fetched once the picker is opened.
  const videoContactsQuery = useQuery({
    queryKey: ["contacts", token],
    queryFn: () => api.listContacts({ token }),
    enabled: token.length > 0 && videoPickerOpen,
  });

  // Real incoming 1:1 calls: while signed in and not already in a call,
  // poll for a ringing call session addressed to me and ring it. The
  // interval keeps running while the app is in the background
  // (refetchIntervalInBackground), so a call is picked up — and rings,
  // vibrates and notifies — even when Ediechatt is not in front.
  const incomingQuery = useQuery({
    queryKey: ["incomingCall", token],
    queryFn: () => api.getIncomingCall({ token }),
    enabled: token.length > 0 && activeCall == null,
    refetchInterval: 2500,
    refetchIntervalInBackground: true,
  });
  const incomingCall = activeCall == null ? (incomingQuery.data?.call ?? null) : null;

  // Invitations to join a call that is already running: while signed
  // in and not in a call myself, poll for an invite addressed to me.
  // The invited person joins ONLY by accepting the overlay — there is
  // no other way into somebody else's call. A ringing 1:1 call takes
  // precedence over an invite when both arrive at once.
  const callInviteQuery = useQuery({
    queryKey: ["callInvite", token],
    queryFn: () => api.getCallInvite({ token }),
    enabled: token.length > 0 && activeCall == null,
    refetchInterval: 2500,
    refetchIntervalInBackground: true,
  });
  const callInvite =
    activeCall == null && incomingCall == null
      ? (callInviteQuery.data?.invite ?? null)
      : null;

  // Connection requests waiting for my answer — drives the badge on
  // the Chats tab so a new request is never missed. The chat list reads
  // the same query key, so the badge and the list always agree.
  const friendRequestsQuery = useQuery({
    queryKey: ["friendRequests", token],
    queryFn: () => api.listFriendRequests({ token }),
    enabled: token.length > 0 && user != null,
    refetchInterval: 5000,
  });
  const pendingRequestCount =
    friendRequestsQuery.data?.requests.length ?? 0;

  const logout = useMutation({
    mutationFn: async () => await api.logout({ token }),
    onSettled: () => {
      try {
        localStorage.removeItem(TOKEN_KEY);
      } catch {
        // storage unavailable — the in-memory reset below still signs out
      }
      setToken("");
      setOpenContact(null);
      setOpenRoom(null);
      setOpenHotelRoom(null);
      setActiveCall(null);
      setVideoPickerOpen(false);
      setProfileOpen(false);
      setTab("home");
      queryClient.clear();
    },
  });

  const handleSignedIn = (newToken: string, _u: CurrentUser) => {
    try {
      localStorage.setItem(TOKEN_KEY, newToken);
    } catch {
      // keep the session in memory only
    }
    queryClient.clear();
    setToken(newToken);
    setTab("home");
    setOpenContact(null);
    setOpenRoom(null);
    setOpenHotelRoom(null);
  };

  const openChatById = (contactId: number) => {
    const list = queryClient.getQueryData<{
      contacts: Contact[];
    }>(["contacts", token]);
    const found = list?.contacts.find((c) => c.id === contactId);
    if (found) {
      setOpenContact(found);
      setTab("chats");
    }
  };

  // Signed out (or session still loading with no token): auth screen.
  if (!token) {
    return (
      <div className="app-bg flex min-h-dvh flex-col" style={bgStyle}>
        <SafeAreaTopScrim backgroundColor="transparent" />
        <div className="mx-auto flex w-full max-w-md justify-end gap-2 px-4 pt-3">
          <TermsButton compact />
          <SecurityWidget token="" />
          <LanguageButton />
          <SettingsButton />
        </div>
        <div className="mx-auto w-full max-w-md px-4 pt-3">
          <InviteBySms />
        </div>
        <div className="mx-auto w-full max-w-md px-4 pt-3">
          <AdBanner compact />
        </div>
        <AuthScreen onSignedIn={handleSignedIn} />
        <SettingsPanel />
        <LanguagePanel />
        <TermsPanel />
      </div>
    );
  }

  if (meQuery.isPending) {
    return (
      <div
        className="app-bg flex min-h-dvh items-center justify-center"
        style={bgStyle}
      >
        <p className="font-bold text-[var(--dim)]">{t("loading")}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="app-bg min-h-dvh" style={bgStyle}>
        <SafeAreaTopScrim backgroundColor="transparent" />
        <div className="mx-auto max-w-md px-4 pt-16 text-center">
          <p className="font-bold text-[var(--text)]">{t("sessionExpired")}</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {t("sessionExpiredText")}
          </p>
          <button
            type="button"
            onClick={() => {
              try {
                localStorage.removeItem(TOKEN_KEY);
              } catch {
                // ignore
              }
              setToken("");
            }}
            className="mt-4 rounded-full px-6 py-2.5 font-extrabold text-white"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            {t("goToLogin")}
          </button>
        </div>
        <SettingsPanel />
        <LanguagePanel />
        <TermsPanel />
      </div>
    );
  }

  // Global 18+ gate: Edie chatt is adults-only in full. A signed-in
  // user without a confirmed 18+ status and accepted current terms
  // (accounts created before the 18+ terms, or a new terms version)
  // cannot use any part of the app until they confirm here; the server
  // locks every paid function for them as well.
  if (user.needsAdultConfirmation) {
    return (
      <div className="app-bg flex min-h-dvh flex-col" style={bgStyle}>
        <SafeAreaTopScrim backgroundColor="transparent" />
        <div className="mx-auto flex w-full max-w-md justify-end gap-2 px-4 pt-3">
          <TermsButton compact />
          <SecurityWidget token={token} />
          <LanguageButton />
          <SettingsButton />
        </div>
        <div className="mt-2 flex justify-center">
          <TypingCat size={84} />
        </div>
        <AgeGate
          token={token}
          user={user}
          onLogout={() => logout.mutate()}
        />
        <SettingsPanel />
        <LanguagePanel />
        <TermsPanel />
      </div>
    );
  }

  const inConversation = openContact != null && tab === "chats";
  const inRoom = openRoom != null && tab === "rooms";
  const inHotelRoom = openHotelRoom != null && tab === "hotel";
  const fullScreen = inConversation || inRoom || inHotelRoom;

  return (
    <div
      className={`app-bg flex flex-col ${
        fullScreen ? "h-dvh" : "min-h-dvh"
      }`}
      style={bgStyle}
    >
      {!fullScreen && (
        <header className="glass sticky top-0 z-30 shadow-sm pt-safe">
          <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-center gap-2 px-4 pt-2 sm:gap-3">
            <TypingCat size={52} />
            <button
              type="button"
              onClick={() => setVideoPickerOpen(true)}
              aria-label={t("videoCall")}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 font-extrabold text-[#4a3200] shadow-[0_0_14px_rgba(255,190,0,0.55)]"
              style={{
                background:
                  "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)",
              }}
            >
              <Video size={19} />
              <span className="hidden sm:inline">{t("videoCall")}</span>
            </button>
            <TermsButton compact />
            <SecurityWidget token={token} />
            <LanguageButton />
            <SettingsButton />
            <button
              type="button"
              onClick={() => logout.mutate()}
              disabled={logout.isPending}
              aria-label={t("logout")}
              className="header-neon-gold flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3.5 font-bold disabled:opacity-60"
            >
              <LogOut size={18} />
              <span className="hidden sm:inline">{t("logout")}</span>
            </button>
          </div>
          <div className="mx-auto flex w-full max-w-2xl items-center gap-2 px-4 pb-2.5 pt-1 sm:gap-3">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              aria-label={t("profile")}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <Avatar
                name={user.name}
                color={user.color}
                size={40}
                photoUrl={user.photoUrl}
              />
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="min-w-0 truncate font-extrabold leading-tight text-[var(--text)]">
                    {user.name}
                  </span>
                  <AgeBadge />
                </span>
              </span>
            </button>
          </div>
        </header>
      )}

      {!fullScreen && (
        <div className="mx-auto w-full max-w-2xl px-4 pt-3">
          <InviteBySms fromName={user.name} />
        </div>
      )}

      <main
        className={`min-h-0 w-full flex-1 ${
          fullScreen ? "overflow-hidden" : "overflow-y-auto"
        }`}
      >
        {inConversation && openContact ? (
          <div className="h-full">
            <Conversation
              token={token}
              user={user}
              contact={openContact}
              onBack={() => setOpenContact(null)}
              onCall={(type) => setActiveCall({ contact: openContact, type })}
            />
          </div>
        ) : inRoom && openRoom ? (
          <div className="h-full">
            <RoomConversation
              token={token}
              user={user}
              room={openRoom}
              onBack={() => setOpenRoom(null)}
            />
          </div>
        ) : inHotelRoom && openHotelRoom != null ? (
          <div className="h-full">
            <HotelRoomView
              token={token}
              user={user}
              roomNumber={openHotelRoom}
              onBack={() => setOpenHotelRoom(null)}
            />
          </div>
        ) : (
          <>
            {tab === "home" && (
              <HomeView
                token={token}
                user={user}
                onNavigate={(target) => setTab(target)}
                onOpenChat={(contact) => {
                  setOpenContact(contact);
                  setTab("chats");
                }}
              />
            )}
            {tab === "chats" && (
              <ChatList
                token={token}
                onOpen={setOpenContact}
                onVideoCall={(contact) =>
                  setActiveCall({ contact, type: "video" })
                }
              />
            )}
            {tab === "calls" && (
              <CallsView
                token={token}
                onCallContact={(contact, type) =>
                  setActiveCall({ contact, type })
                }
              />
            )}
            {tab === "rooms" && (
              <RoomsView token={token} onOpen={setOpenRoom} />
            )}
            {tab === "gifts" && (
              <GiftsView token={token} onSendToChat={openChatById} />
            )}
            {tab === "hotel" && (
              <HotelView token={token} onOpenRoom={setOpenHotelRoom} />
            )}
            {tab === "shop" && <ShopView token={token} />}
          </>
        )}
      </main>

      {!fullScreen && (
        <nav
          className="glass sticky bottom-0 z-30 shadow-[0_-2px_14px_rgba(20,24,60,0.08)] pb-host-safe"
          aria-label={t("mainNav")}
        >
          <div className="mx-auto grid w-full max-w-2xl grid-cols-7">
            <TabButton
              active={tab === "home"}
              onClick={() => setTab("home")}
              icon={<HomeIcon size={24} />}
              label={t("home")}
            />
            <TabButton
              active={tab === "chats"}
              onClick={() => setTab("chats")}
              icon={<MessageCircle size={24} />}
              label={t("chats")}
              badge={pendingRequestCount}
            />
            <TabButton
              active={tab === "calls"}
              onClick={() => setTab("calls")}
              icon={<Phone size={24} />}
              label={t("calls")}
            />
            <TabButton
              active={tab === "rooms"}
              onClick={() => setTab("rooms")}
              icon={<Users size={24} />}
              label={t("rooms")}
            />
            <TabButton
              active={tab === "gifts"}
              onClick={() => setTab("gifts")}
              icon={<Gift size={24} />}
              label={t("gifts")}
              giftAccent
            />
            <TabButton
              active={tab === "hotel"}
              onClick={() => setTab("hotel")}
              icon={<Building2 size={24} />}
              label={t("hotel")}
            />
            <TabButton
              active={tab === "shop"}
              onClick={() => setTab("shop")}
              icon={<Store size={24} />}
              label={t("shop")}
            />
          </div>
        </nav>
      )}

      <SettingsPanel />
      <LanguagePanel />
      <TermsPanel />
      <ProfilePanel
        token={token}
        user={user}
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
      />

      {videoPickerOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t("videoCall")}
          onClick={() => setVideoPickerOpen(false)}
        >
          <div
            className="glass max-h-[80dvh] w-full max-w-md overflow-y-auto rounded-t-3xl p-4 shadow-xl pb-safe sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center gap-2">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full text-white"
                style={{
                  background:
                    "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                }}
              >
                <Video size={20} />
              </span>
              <h2 className="min-w-0 flex-1 text-lg font-black text-[var(--text)]">
                {t("videoCallPick")}
              </h2>
              <button
                type="button"
                onClick={() => setVideoPickerOpen(false)}
                aria-label={t("close")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={19} />
              </button>
            </div>
            {videoContactsQuery.isPending && (
              <p className="py-6 text-center font-bold text-[var(--dim)]">
                {t("loading")}
              </p>
            )}
            {videoContactsQuery.data &&
              videoContactsQuery.data.contacts.length === 0 && (
                <p className="py-6 text-center text-sm font-semibold text-[var(--dim)]">
                  {t("videoCallNoContacts")}
                </p>
              )}
            <ul>
              {(videoContactsQuery.data?.contacts ?? []).map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    disabled={c.blocked}
                    onClick={() => {
                      setVideoPickerOpen(false);
                      setActiveCall({ contact: c, type: "video" });
                    }}
                    aria-label={`${t("videoCall")}: ${c.name}`}
                    className="mb-2 flex w-full items-center gap-3 rounded-3xl bg-[var(--surface-alt)] px-3 py-2.5 text-left disabled:opacity-50"
                  >
                    <Avatar
                      name={c.name}
                      color={c.color}
                      size={44}
                      photoUrl={c.photoUrl}
                    />
                    <span className="min-w-0 flex-1 truncate font-bold text-[var(--text)]">
                      {c.name}
                    </span>
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white"
                      style={{
                        background:
                          "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                      }}
                    >
                      <Video size={20} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {incomingCall && (
        <IncomingCallOverlay
          token={token}
          call={incomingCall}
          onAccept={(contact) =>
            setActiveCall({
              contact,
              type: incomingCall.type,
              incoming: {
                sessionId: incomingCall.sessionId,
                offerSdp: incomingCall.offerSdp,
              },
            })
          }
          onDismiss={() =>
            queryClient.invalidateQueries({ queryKey: ["incomingCall"] })
          }
        />
      )}

      {callInvite && (
        <GroupCallInviteOverlay
          token={token}
          invite={callInvite}
          onAccept={() =>
            setActiveCall({
              contact: {
                id: -1,
                name: callInvite.inviterName,
                color: callInvite.inviterColor,
                photoUrl: callInvite.inviterPhotoUrl,
                lastMessage: null,
                lastMessageAt: null,
                blocked: false,
              },
              type: callInvite.type,
              groupJoin: { sessionId: callInvite.sessionId },
            })
          }
          onDismiss={() =>
            queryClient.invalidateQueries({ queryKey: ["callInvite"] })
          }
        />
      )}

      {activeCall && (
        <CallScreen
          token={token}
          contact={activeCall.contact}
          type={activeCall.type}
          incoming={activeCall.incoming}
          groupJoin={activeCall.groupJoin}
          onClose={() => {
            setActiveCall(null);
            queryClient.invalidateQueries({ queryKey: ["incomingCall"] });
            queryClient.invalidateQueries({ queryKey: ["callInvite"] });
          }}
        />
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
  badge = 0,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  giftAccent?: boolean;
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className="tab-neon-gold flex flex-col items-center gap-0.5 py-2"
    >
      <span className="relative">
        {icon}
        {badge > 0 && (
          <span className="absolute -right-2.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-black leading-none text-white">
            {badge}
          </span>
        )}
      </span>
      <span className="text-xs font-extrabold">{label}</span>
    </button>
  );
}

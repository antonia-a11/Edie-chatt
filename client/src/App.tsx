import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
Building2,
Clock,
Gift,
HeartHandshake,
Landmark,
Menu as MenuIcon,
Home as HomeIcon,
LogOut,
MessageCircle,
Phone,
Store,
Video,
X,
} from "lucide-react";
import { SafeAreaTopScrim } from "./sdk-client";
import { api } from "./api";
import { armCallNotificationPermission } from "./callAlert";
import { ensurePushSubscription, removePushFromServer } from "./push";
import type { Contact, CurrentUser } from "./lib";
import { Avatar, ChatList, PresenceBadge } from "./views/ChatList";
import { HomeView } from "./views/Home";
import { FriendsRoom, ProfileSetupScreen } from "./views/Friends";
import { Conversation } from "./views/Conversation";
import { CallsView } from "./views/Calls";
import { GiftsView } from "./views/Gifts";
import { HotelRoomView, HotelView } from "./views/Hotel";
import { ShopView } from "./views/Shop";
import {
CallScreen,
GroupCallInviteOverlay,
IncomingCallOverlay,
} from "./views/CallScreen";
import { AuthScreen } from "./views/Auth";
import {
AtmScreen,
type AtmHotelIntent,
type AtmOpenSection,
} from "./views/Atm";
import { AtmReceiptChat } from "./views/AtmReceipts";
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
PushBanner,
SettingsButton,
SettingsPanel,
SettingsProvider,
useSettings,
} from "./settings";

const TOKEN_KEY = "messenger-aplikacia-token";

type Tab =
  | "friends"
  | "home"
  | "chats"
  | "calls"
  | "gifts"
  | "hotel"
  | "shop";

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
  const { t, tu, bgStyle } = useSettings();
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string>(loadToken);
  const [tab, setTab] = useState<Tab>("friends");
  const [openContact, setOpenContact] = useState<Contact | null>(null);
  // The private "Ediechatt Bankomat" chat: the ATM sends its printed
  // statements there as messages after every transaction.
  const [receiptChatOpen, setReceiptChatOpen] = useState(false);
  const [openHotelRoom, setOpenHotelRoom] = useState<number | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [videoPickerOpen, setVideoPickerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  // The one-time notice that messages, photos and videos are deleted
  // automatically after 24 hours (owner's instruction, 12 Dec 2026):
  // it appears only once, with a read-confirmation button, and as
  // soon as the person confirms it, it disappears from the display
  // and never appears again for their account (the confirmation is
  // saved on the server). deleteNoticeHidden hides it the instant
  // the button is tapped, before the save even returns.
  const [deleteNoticeHidden, setDeleteNoticeHidden] = useState(false);
  const [deleteNoticeError, setDeleteNoticeError] = useState("");
  // The virtual ATM, opened from the Menu and the Bankomat buttons.
  // Its setup (consent, bank account, PIN) runs inside the machine
  // the first time it is opened — right after registering, the
  // person first fills in their profile and enters the friends
  // room, so the ATM setup no longer jumps in before that.
  const [atmOpen, setAtmOpen] = useState(false);
  // Where the machine lands after the PIN. The Bankomat button next
  // to every gift (and at the hotel and shopping payments) opens it
  // through the ediechatt-open-atm event, straight on Nákup: coins
  // are bought in the ATM first, then spent. The tile on Domov and
  // in the gallery opens the menu.
  const [atmSection, setAtmSection] = useState<AtmOpenSection>("menu");
  // A hotel room waiting to be paid in the ATM (opened from its rent
  // dialog) and, once paid, the room whose code the hotel must show.
  const [atmHotelIntent, setAtmHotelIntent] = useState<AtmHotelIntent | null>(
    null,
  );
  const [paidHotelRoom, setPaidHotelRoom] = useState<{
    roomNumber: number;
    code: string;
    endsAt: string;
  } | null>(null);
  useEffect(() => {
    const onOpenAtm = (e: Event) => {
      const detail = (
        e as CustomEvent<{ section?: AtmOpenSection; hotel?: AtmHotelIntent }>
      ).detail;
      setAtmSection(detail?.section ?? "buy");
      setAtmHotelIntent(detail?.hotel ?? null);
      setAtmOpen(true);
    };
    window.addEventListener("ediechatt-open-atm", onOpenAtm);
    return () => window.removeEventListener("ediechatt-open-atm", onOpenAtm);
  }, []);
  const openAtmMenu = () => {
    setAtmSection("menu");
    setAtmHotelIntent(null);
    setAtmOpen(true);
  };

  const meQuery = useQuery({
    queryKey: ["me", token],
    queryFn: () => api.me({ token }),
    enabled: token.length > 0,
  });
  const user: CurrentUser | null = meQuery.data?.user ?? null;

  // Background call alerts need the notification permission. It is
  // asked for by the banner on Domov (PushBanner), which explains
  // first that the phone will not ring while Ediechatt is closed —
  // never by an unexplained system prompt on a random tap, which
  // gets dismissed or blocked. When permission is already granted
  // on this phone, re-ensure the Web Push subscription on every
  // sign-in, so it always belongs to whoever is signed in here and
  // a call rings as a system notification even when Ediechatt is
  // fully closed or the phone is locked.
  useEffect(() => {
    if (user && token) {
      armCallNotificationPermission(() => {
        void ensurePushSubscription(token, { requestPermission: false });
      });
    }
  }, [user, token]);

  // Tapping the push notification focuses Ediechatt and the service
  // worker tells us: check for the ringing call at once instead of
  // waiting for the next poll, so Prijať is on screen immediately.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (
        (event.data as { type?: string } | null)?.type ===
        "ediechatt-push-click"
      ) {
        void queryClient.invalidateQueries({ queryKey: ["incomingCall"] });
        void queryClient.invalidateQueries({ queryKey: ["callInvite"] });
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () =>
      navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [queryClient]);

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
    refetchInterval: 1500,
    refetchIntervalInBackground: true,
    // A ringing call is never served from cache: coming back to the
    // app or regaining connection checks at once, not on a timer.
    staleTime: 0,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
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
    refetchInterval: 1500,
    refetchIntervalInBackground: true,
    staleTime: 0,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
  });
  const callInvite =
    activeCall == null && incomingCall == null
      ? (callInviteQuery.data?.invite ?? null)
      : null;

  // Connection requests waiting for my answer — drives the badge on
  // the Menu button (and on Chaty inside the Menu panel) so a new
  // request is never missed. The chat list reads the same query key,
  // so the badge and the list always agree.
  const friendRequestsQuery = useQuery({
    queryKey: ["friendRequests", token],
    queryFn: () => api.listFriendRequests({ token }),
    enabled: token.length > 0 && user != null,
    refetchInterval: 5000,
  });
  const pendingRequestCount =
    friendRequestsQuery.data?.requests.length ?? 0;

  const logout = useMutation({
    mutationFn: async () => {
      // This phone stops ringing for the account being signed out.
      await removePushFromServer(token);
      return await api.logout({ token });
    },
    onSettled: () => {
      try {
        localStorage.removeItem(TOKEN_KEY);
      } catch {
        // storage unavailable — the in-memory reset below still signs out
      }
      setToken("");
      setOpenContact(null);
      setReceiptChatOpen(false);
      setOpenHotelRoom(null);
      setActiveCall(null);
      setVideoPickerOpen(false);
      setProfileOpen(false);
      setAtmOpen(false);
      setAtmHotelIntent(null);
      setPaidHotelRoom(null);
      setDeleteNoticeHidden(false);
      setDeleteNoticeError("");
      setTab("friends");
      queryClient.clear();
    },
  });

  // Confirming the one-time 24-hour-deletion notice: the notice is
  // hidden from the display immediately on the tap (see the button
  // below); this saves the read-confirmation on the account so the
  // notice never appears again. If saving fails, the notice comes
  // back with the error, so the confirmation is never silently lost.
  const confirmDeleteNotice = useMutation({
    mutationFn: () => api.confirmDeleteNotice({ token }),
    onSuccess: (data) => {
      queryClient.setQueryData(["me", token], { user: data.user });
    },
    onError: (error) => {
      setDeleteNoticeHidden(false);
      setDeleteNoticeError(
        error instanceof Error ? error.message : String(error),
      );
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
    // Signing in lands in the friends room (miestnosť priateľov),
    // like Messenger. A brand-new account first fills in its
    // profile (the profile gate below) and then enters the room
    // automatically.
    setTab("friends");
    setOpenContact(null);
    setReceiptChatOpen(false);
    setOpenHotelRoom(null);
    setDeleteNoticeHidden(false);
    setDeleteNoticeError("");
  };

  const openChatById = (contactId: number) => {
    const list = queryClient.getQueryData<{
      contacts: Contact[];
    }>(["contacts", token]);
    const found = list?.contacts.find((c) => c.id === contactId);
    if (found) {
      setOpenContact(found);
      setReceiptChatOpen(false);
      setTab("chats");
    }
  };

  // Signed out (or session still loading with no token): auth screen.
  if (!token) {
    return (
      <div className="app-bg app-min-screen flex flex-col" style={bgStyle}>
        <SafeAreaTopScrim backgroundColor="transparent" />
        <div className="mx-auto grid w-full max-w-md grid-cols-4 gap-1.5 px-4 pt-3">
          <TermsButton labelled />
          <SecurityWidget token="" labelled />
          <LanguageButton labelled />
          <SettingsButton labelled />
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
        className="app-bg app-min-screen flex items-center justify-center"
        style={bgStyle}
      >
        <p className="font-bold text-[var(--dim)]">{t("loading")}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="app-bg app-min-screen" style={bgStyle}>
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

  // The call layers — ringing overlay, call invitation and the call
  // screen itself — stand above the main screen and the profile
  // form. A phone left sitting on the profile form used to stay
  // silent when somebody called: the poll found the ringing call,
  // but the overlay was only rendered in the main screen below
  // that form, so it never appeared and never rang. The ringing
  // overlay also stands above the 18+ terms gate: after every terms
  // version bump the second phone sits on that gate, and a call that
  // does not ring there reads as "volanie nefunguje" even though the
  // caller is ringing — the phone must ring first, terms after.
  const callLayers = (
    <>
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
                online: true,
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
    </>
  );

  // Global 18+ gate: Edie chatt is adults-only in full. A signed-in
  // user without a confirmed 18+ status and accepted current terms
  // (accounts created before the 18+ terms, or a new terms version)
  // cannot use any part of the app until they confirm here; the server
  // locks every paid function for them as well.
  if (user.needsAdultConfirmation) {
    return (
      <div className="app-bg app-min-screen flex flex-col" style={bgStyle}>
        <SafeAreaTopScrim backgroundColor="transparent" />
        <div className="mx-auto grid w-full max-w-md grid-cols-4 gap-1.5 px-4 pt-3">
          <TermsButton labelled />
          <SecurityWidget token={token} labelled />
          <LanguageButton labelled />
          <SettingsButton labelled />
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
        {callLayers}
      </div>
    );
  }

  // Personal-profile gate: right after registering (and for older
  // accounts that have no profile yet) the person first sets up
  // their own profile — single / married / widowed, education,
  // children, age, country. Only after saving it do they enter the
  // friends room, where they can search for friends, send friend
  // requests and chat and video-call the friends who are online.
  if (!user.profileCompleted) {
    return (
      <div className="app-bg app-min-screen flex flex-col" style={bgStyle}>
        <SafeAreaTopScrim backgroundColor="transparent" />
        <div className="mx-auto grid w-full max-w-md grid-cols-4 gap-1.5 px-4 pt-3">
          <TermsButton labelled />
          <SecurityWidget token={token} labelled />
          <LanguageButton labelled />
          <SettingsButton labelled />
        </div>
        <div className="mt-2 flex justify-center">
          <TypingCat size={84} />
        </div>
        <ProfileSetupScreen
          token={token}
          user={user}
          onDone={() => setTab("friends")}
        />
        <SettingsPanel />
        <LanguagePanel />
        <TermsPanel />
        {callLayers}
      </div>
    );
  }

  const inReceiptChat = receiptChatOpen && tab === "chats";
  const inConversation = openContact != null && tab === "chats";
  const inHotelRoom = openHotelRoom != null && tab === "hotel";
  const fullScreen =
    inConversation || inReceiptChat || inHotelRoom;
  // Tapping any section — Chaty, Hovory, Darčeky, Hotel
  // or Obchod — opens it on the whole screen: the top header and
  // the invite button step aside (they live on Domov) so the
  // section fills the phone from top to bottom and nothing has to
  // be hunted for by scrolling. Only the Menu button stays in the
  // bottom bar, so the person can still reach everything.
  const tabFullScreen = tab !== "home" && tab !== "friends" && !fullScreen;
  const hideChrome = fullScreen || tabFullScreen;
  // Whenever the app header steps aside (a full-screen section, an
  // open chat, room or hotel room), <main> takes the top safe-area
  // padding itself — without it the view's own header (back arrow,
  // avatar and call icons) slides
  // under the shell's top edge and is clipped half-hidden.

  return (
    <div className="app-bg app-screen flex flex-col" style={bgStyle}>
      {!hideChrome && (
        <header className="glass lux-bar sticky top-0 z-30 pt-safe">
          <div className="mx-auto w-full max-w-2xl px-3 pb-2 pt-1.5">
            <div className="flex items-center gap-2">
              <TypingCat size={38} />
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                aria-label={t("profile")}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <Avatar
                  name={user.name}
                  color={user.color}
                  size={36}
                  photoUrl={user.photoUrl}
                  online={user.online}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="break-words font-extrabold leading-tight text-[var(--text)]">
                      {user.name}
                    </span>
                    <AgeBadge />
                  </span>
                  <PresenceBadge online={user.online} />
                </span>
              </button>
              <InviteBySms fromName={user.name} />
            </div>
            {/* Every top icon carries its written name underneath,
                in full — nobody has to guess what a picture means. */}
            <div className="mt-1.5 grid grid-cols-6 gap-1.5">
              <button
                type="button"
                onClick={() => setVideoPickerOpen(true)}
                aria-label={t("videoCall")}
                className="lux-icon-btn flex min-h-[50px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-1 font-extrabold text-[#4a3200] shadow-[0_0_14px_rgba(255,190,0,0.55)]"
                style={{
                  background:
                    "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)",
                }}
              >
                <Video size={19} className="shrink-0" />
                <span className="whitespace-nowrap text-center text-[8px] leading-[1.1] tracking-[-0.02em]">
                  {t("videoCall")}
                </span>
              </button>
              <TermsButton labelled />
              <SecurityWidget token={token} labelled />
              <LanguageButton labelled />
              <SettingsButton labelled />
              <button
                type="button"
                onClick={() => logout.mutate()}
                disabled={logout.isPending}
                aria-label={t("logout")}
                className="header-neon-gold lux-icon-btn flex min-h-[50px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl bg-[var(--surface-alt)] px-0.5 py-1 font-extrabold disabled:opacity-60"
              >
                <LogOut size={19} className="shrink-0" />
                <span className="whitespace-nowrap text-center text-[8px] leading-[1.1] tracking-[-0.02em]">
                  {t("logout")}
                </span>
              </button>
            </div>
          </div>
        </header>
      )}

      <main
        className={`min-h-0 w-full flex-1 overscroll-contain ${
          fullScreen ? "overflow-hidden" : "overflow-y-auto"
        } ${hideChrome ? "pt-safe" : ""}`}
      >
        {inReceiptChat ? (
          <div className="h-full">
            <AtmReceiptChat
              token={token}
              user={user}
              onBack={() => setReceiptChatOpen(false)}
            />
          </div>
        ) : inConversation && openContact ? (
          <div className="h-full">
            <Conversation
              token={token}
              user={user}
              contact={openContact}
              onBack={() => setOpenContact(null)}
              onCall={(type) => setActiveCall({ contact: openContact, type })}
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
            {tab === "friends" && (
              <>
                <div className="mx-auto w-full max-w-2xl px-3 pt-2.5 empty:hidden">
                  <PushBanner token={token} />
                </div>
                <FriendsRoom
                  token={token}
                  user={user}
                  onOpenChat={(contact) => {
                    setOpenContact(contact);
                    setReceiptChatOpen(false);
                    setTab("chats");
                  }}
                  onVideoCall={(contact) =>
                    setActiveCall({ contact, type: "video" })
                  }
                  onVoiceCall={(contact) =>
                    setActiveCall({ contact, type: "voice" })
                  }
                />
              </>
            )}
            {tab === "home" && (
              <>
                {/* Until call notifications are on for THIS phone,
                    Domov says so plainly at the top with the one
                    button that turns them on — the switch buried
                    in Settings was too easy to miss, and without
                    it the phone stays silent while Ediechatt is
                    closed. The banner hides itself once push is
                    on (and where push cannot work at all). */}
                <div className="mx-auto w-full max-w-2xl px-3 pt-2.5 empty:hidden">
                  <PushBanner token={token} />
                </div>
                <HomeView
                token={token}
                user={user}
                onNavigate={(target) => setTab(target)}
                  onOpenChat={(contact) => {
                    setOpenContact(contact);
                    setReceiptChatOpen(false);
                    setTab("chats");
                  }}
                />
              </>
            )}
            {tab === "chats" && (
              <ChatList
                token={token}
                onOpen={(contact) => {
                  setReceiptChatOpen(false);
                  setOpenContact(contact);
                }}
                onOpenReceiptChat={() => {
                  setOpenContact(null);
                  setReceiptChatOpen(true);
                }}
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
            {tab === "gifts" && (
              <GiftsView
                token={token}
                onSendToChat={openChatById}
                onOpenAtm={openAtmMenu}
              />
            )}
            {tab === "hotel" && (
              <HotelView
                token={token}
                onOpenRoom={setOpenHotelRoom}
                paidRoom={paidHotelRoom}
                onPaidRoomClear={() => setPaidHotelRoom(null)}
              />
            )}
            {tab === "shop" && <ShopView token={token} />}
          </>
        )}
      </main>

      {/* The bottom holds ONLY the Menu button: Domov, Chaty,
          Hovory, Priatelia, Darčeky, Hotel, Obchod, Videohovor and
          Bankomat all live inside the Menu panel, so they no longer
          stand at the bottom as well. One tap on Menu opens the
          panel and the person picks the section there. There is NO
          bar behind the button — no glass, no white band, nothing
          that could cover the tiles or reappear while scrolling:
          the gold button stands directly on the app background,
          exactly as tall as the button itself. */}
      <nav
        className="relative z-30 shrink-0 bg-transparent"
        aria-label={t("mainNav")}
      >
        <div className="mx-auto flex w-full max-w-2xl justify-center px-3 py-1.5">
          <button
            type="button"
            aria-label="Menu"
            onClick={() => setMenuOpen(true)}
            className="relative flex h-11 items-center gap-2 rounded-full pl-5 pr-6 font-black text-white"
            style={{
              background:
                "linear-gradient(135deg,#ff2a4d,#ff0033 45%,#d6002b)",
              border: "2px solid #ffd700",
              boxShadow:
                "inset 0 1px 0 rgba(255,255,255,0.55), 0 10px 24px rgba(120,0,20,0.45), 0 0 18px rgba(255,0,51,0.75), 0 0 22px rgba(255,215,0,0.85), 0 0 6px rgba(255,215,0,0.9)",
            }}
          >
            <MenuIcon size={20} className="shrink-0" />
            <span className="text-base leading-none">Menu</span>
            {pendingRequestCount > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-black leading-none text-white">
                {pendingRequestCount}
              </span>
            )}
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div
          className="fixed inset-0 z-[68] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-[28px] p-4 pb-safe shadow-2xl"
            style={{
              background:
                "linear-gradient(160deg,#16386b 0%,#0f2a52 55%,#0a1c3a 100%)",
              border: "1px solid rgba(255,210,63,0.65)",
              boxShadow:
                "inset 0 1px 0 rgba(255,255,255,0.35), 0 24px 60px rgba(0,0,0,0.55), 0 0 32px rgba(255,190,0,0.28)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center gap-2">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#4a3200]"
                style={{
                  background:
                    "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)",
                }}
              >
                <MenuIcon size={20} />
              </span>
              <h2 className="min-w-0 flex-1 text-xl font-black text-white">
                Menu
              </h2>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label={t("close")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
              >
                <X size={19} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { tab: "home", icon: <HomeIcon size={26} />, label: t("home") },
                  { tab: "friends", icon: <HeartHandshake size={26} />, label: tu("friendsTab"), badge: pendingRequestCount },
                  { tab: "chats", icon: <MessageCircle size={26} />, label: t("chats"), badge: pendingRequestCount },
                  { tab: "calls", icon: <Phone size={26} />, label: t("calls") },
                  { tab: "gifts", icon: <Gift size={26} />, label: t("gifts") },
                  { tab: "hotel", icon: <Building2 size={26} />, label: t("hotel") },
                  { tab: "shop", icon: <Store size={26} />, label: t("shop") },
                ] as { tab: Tab; icon: ReactNode; label: string; badge?: number }[]
              ).map((item) => (
                <button
                  key={item.tab}
                  type="button"
                  aria-label={item.label}
                  onClick={() => {
                    setMenuOpen(false);
                    setOpenContact(null);
                    setReceiptChatOpen(false);
                    setOpenHotelRoom(null);
                    setTab(item.tab);
                  }}
                  className="relative flex flex-col items-center gap-1.5 rounded-3xl bg-white/10 px-1 py-3.5 text-[#ffd23f]"
                  style={{
                    border: "1px solid rgba(255,210,63,0.4)",
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.25)",
                  }}
                >
                  {(item.badge ?? 0) > 0 && (
                    <span className="absolute right-2 top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-black leading-none text-white">
                      {item.badge}
                    </span>
                  )}
                  {item.icon}
                  <span className="whitespace-nowrap text-[13px] font-extrabold leading-tight text-white">
                    {item.label}
                  </span>
                </button>
              ))}
              <button
                type="button"
                aria-label={t("videoCall")}
                onClick={() => {
                  setMenuOpen(false);
                  setVideoPickerOpen(true);
                }}
                className="flex flex-col items-center gap-1.5 rounded-3xl bg-white/10 px-1 py-3.5 text-[#ffd23f]"
                style={{
                  border: "1px solid rgba(255,210,63,0.4)",
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.25)",
                }}
              >
                <Video size={26} />
                <span className="whitespace-nowrap text-[13px] font-extrabold leading-tight text-white">
                  {t("videoCall")}
                </span>
              </button>
              <button
                type="button"
                aria-label={tu("atmTileTitle")}
                onClick={() => {
                  setMenuOpen(false);
                  openAtmMenu();
                }}
                className="flex flex-col items-center gap-1.5 rounded-3xl bg-white/10 px-1 py-3.5 text-[#ffd23f]"
                style={{
                  border: "1px solid rgba(255,210,63,0.4)",
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.25)",
                }}
              >
                <Landmark size={26} />
                <span className="whitespace-nowrap text-[13px] font-extrabold leading-tight text-white">
                  {tu("atmHomeBtn")}
                </span>
              </button>
            </div>
          </div>
        </div>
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
                      online={c.online}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-[var(--text)]">
                        {c.name}
                      </span>
                      <PresenceBadge online={c.online} />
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

      {atmOpen && (
        <AtmScreen
          token={token}
          userName={user.name}
          initialSection={atmSection}
          hotelIntent={atmHotelIntent}
          onHotelPaid={(roomNumber, code, endsAt) => {
            // The room payment in the ATM is finished: move the
            // person to the hotel and show them the room code there.
            setAtmOpen(false);
            setAtmHotelIntent(null);
            setOpenHotelRoom(null);
            setTab("hotel");
            setPaidHotelRoom({ roomNumber, code, endsAt });
            queryClient.invalidateQueries({ queryKey: ["hotel"] });
            queryClient.invalidateQueries({ queryKey: ["shop"] });
          }}
          onClose={() => {
            setAtmOpen(false);
            setAtmHotelIntent(null);
            // Coins bought in the ATM must show at once wherever the
            // user was paying — the gift sheet, the hotel, the shop.
            queryClient.invalidateQueries({ queryKey: ["shop"] });
            queryClient.invalidateQueries({ queryKey: ["hotel"] });
          }}
          onOpenGifts={() => {
            setAtmOpen(false);
            setTab("gifts");
          }}
          onOpenReceiptChat={() => {
            setAtmOpen(false);
            setOpenContact(null);
            setTab("chats");
            setReceiptChatOpen(true);
          }}
        />
      )}

      {/* One-time notice (owner's instruction, 12 Dec 2026): messages,
          photos and videos in Ediechatt are deleted automatically
          after 24 hours. It appears only once — there is no close
          cross and tapping outside does nothing; the only way past
          it is the read-confirmation button, and the moment the
          person taps it the notice disappears from the display and
          never appears again for their account. A ringing or running
          call steps in front of it, so a call is never missed
          because of the notice. */}
      {!user.deleteNoticeConfirmed &&
        !deleteNoticeHidden &&
        !activeCall &&
        !incomingCall &&
        !callInvite && (
          <div
            className="fixed inset-0 z-[65] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
            role="alertdialog"
            aria-modal="true"
            aria-label={tu("deleteNoticeTitle")}
          >
            <div
              className="w-full max-w-md rounded-[28px] p-5 pb-safe shadow-2xl"
              style={{
                background:
                  "linear-gradient(160deg,#16386b 0%,#0f2a52 55%,#0a1c3a 100%)",
                border: "1px solid rgba(255,210,63,0.65)",
                boxShadow:
                  "inset 0 1px 0 rgba(255,255,255,0.35), 0 24px 60px rgba(0,0,0,0.55), 0 0 32px rgba(255,190,0,0.28)",
              }}
            >
              <div className="mb-3 flex items-center gap-3">
                <span
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[#4a3200]"
                  style={{
                    background:
                      "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)",
                  }}
                >
                  <Clock size={26} />
                </span>
                <h2 className="min-w-0 flex-1 text-xl font-black leading-tight text-white">
                  {tu("deleteNoticeTitle")}
                </h2>
              </div>
              <p className="text-base font-semibold leading-relaxed text-white/90">
                {tu("chatAutoDeleteNote")}
              </p>
              {deleteNoticeError && (
                <p className="mt-3 rounded-2xl bg-red-500/20 px-3 py-2 text-sm font-bold text-red-100">
                  {deleteNoticeError}
                </p>
              )}
              <button
                type="button"
                aria-label={tu("deleteNoticeConfirmBtn")}
                onClick={() => {
                  // Gone from the display the instant it is confirmed;
                  // the mutation only records the confirmation.
                  setDeleteNoticeError("");
                  setDeleteNoticeHidden(true);
                  confirmDeleteNotice.mutate();
                }}
                className="mt-5 flex min-h-[56px] w-full items-center justify-center rounded-full px-5 py-3 text-center text-base font-black leading-tight text-[#4a3200]"
                style={{
                  background:
                    "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)",
                  boxShadow:
                    "inset 0 1px 0 rgba(255,255,255,0.65), 0 10px 24px rgba(120,80,0,0.45), 0 0 18px rgba(255,190,0,0.55)",
                }}
              >
                {tu("deleteNoticeConfirmBtn")}
              </button>
            </div>
          </div>
        )}

      {callLayers}
    </div>
  );
}

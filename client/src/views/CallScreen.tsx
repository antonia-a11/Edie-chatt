import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowLeft,
Check,
Diamond,
Gift,
Menu as MenuIcon,
Mic,
MicOff,
Phone,
PhoneOff,
Radio,
RefreshCcw,
Send,
Swords,
UserPlus,
Users,
Video,
VideoOff,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import {
GiftTileVisual,
banknoteDims,
banknoteImage,
formatBrilianty,
formatCallTimer,
formatEur,
type CallInvite,
type CallParticipant,
type Contact,
type GiftDef,
type IncomingCall,
type LiveBroadcast,
type LiveComment,
type LiveGiftEvent,
type LiveParticipant,
type LiveProposal,
type SentCallInvite,
} from "../lib";
import {
giftNameFor,
localeOf,
} from "../i18n-ui";
import { useSettings } from "../settings";
import { Avatar } from "./ChatList";
import {
DuelStartIntro,
DuelWinnerFireworks,
LiveCommentsAndLikes,
LiveDuelStrip,
useLiveLikes,
} from "./Live";
import { LivePeerManager } from "../livePeer";
import { GiftActionRow, GiftPayStep } from "./Gifts";
import {
GiftEffect,
LiveGiftEffect,
useLiveGiftQueue,
} from "./GiftEffect";
import { startRingtone } from "../sound";
import { startRingingAlert } from "../callAlert";

const FIELDS = actionFields<typeof Actions>();

type CallPhase = "ringing" | "connecting" | "live" | "ended";
type EndReason = "declined" | "noanswer" | "ended" | "error" | null;

interface MediaState {
  video: boolean;
  audio: boolean;
}

// Public STUN servers: they let the two peers find a direct path
// through their home routers, so the WebRTC media flows peer-to-peer.
const ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
    ],
  },
];

// How long the caller waits for an answer before giving up (the server
// marks the call missed at 60 s; the caller hangs up a little earlier).
const RING_GIVE_UP_MS = 45_000;

// One mesh peer connection of the group expansion (a person added to
// the call by invitation), mirroring the room group call's shape.
interface GroupPeerConn {
  pc: RTCPeerConnection;
  pendingIce: string[];
  remoteSet: boolean;
}

function GroupPeerVideo({
  stream,
  tick,
  label,
}: {
  stream: MediaStream | null;
  tick: number;
  label: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream;
  }, [stream, tick]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      aria-label={label}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

/**
 * The gift section of a 1:1 call: the full gift catalog — only the
 * Ediechatt banknote gifts with real photos — rendered inside the
 * call screen, so the two people on the call can send each other
 * gifts live, TikTok-style, without leaving the call.
 *
 * Everything is paid through the ATM: Kúpiť / Poslať / Bankomat
 * buttons stand right next to every gift, and tapping a gift opens
 * its sheet in the panel with the big Poslať button always visible.
 * Poslať pays from the ATM balance and sends in one go through the
 * existing sendGift action; when coins are missing, the Bankomat
 * button opens the machine on Nákup to buy them first (the call
 * keeps running underneath). The gift lands in the chat and the
 * full-screen gift effect plays over the call for both sides.
 */

function CallGiftCatalog({
  token,
  contact,
  live,
  onSent,
}: {
  token: string;
  contact: Contact;
  // While the call is live, the gift goes through sendLiveGift to
  // the other broadcaster instead of into the chat: everyone in
  // the live sees the full-screen gift effect, the recipient gets
  // brilianty and a running duel counts it into the score, exactly
  // like a viewer's gift. Null in a private call.
  live: { liveId: number; recipientUserId: number } | null;
  onSent?: (gift: GiftDef, liveEvent?: LiveGiftEvent) => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [chosenGift, setChosenGift] = useState<GiftDef | null>(null);
  const shop = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
  });

  const sendGift = useMutation({
    mutationFn: async (
      gift: GiftDef,
    ): Promise<{ liveEvent?: LiveGiftEvent }> => {
      if (live) {
        const res = await api.sendLiveGift({
          token,
          liveId: live.liveId,
          recipientUserId: live.recipientUserId,
          giftId: gift.id,
        });
        return { liveEvent: res.gift };
      }
      await api.sendGift({ token, contactId: contact.id, giftId: gift.id });
      return {};
    },
    onSuccess: (data, gift) => {
      if (!data.liveEvent) {
        queryClient.invalidateQueries({ queryKey: ["messages"] });
        queryClient.invalidateQueries({ queryKey: ["contacts"] });
      }
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      setError("");
      setChosenGift(null);
      onSent?.(gift, data.liveEvent);
    },
    onError: (e) => setError(e.message),
  });

  const balance = shop.data?.balanceCoins ?? 0;
  const fees = shop.data?.fees;
  // The full price of a gift in coins, mirroring FeeBreakdown: the
  // buyer pays the gift's price alone — a banknote's face value —
  // with nothing added on top (the
  // founder's flat 3.50 EUR share comes out of the gift's price, and
  // totalFeeCoins is 0).
  const totalFor = (g: GiftDef): number =>
    g.eurCents != null || g.ownerShareEurCents != null || !fees
      ? g.coins
      : g.coins + fees.totalFeeCoins;

  const pickGift = (g: GiftDef) => {
    setError("");
    setChosenGift(g);
  };

  const backToCatalog = () => {
    setError("");
    setChosenGift(null);
  };

  // "Poslať" on a gift card sends at once when the ATM balance covers
  // the gift; otherwise it opens the sheet with the Bankomat purchase.
  const sendOrBuy = (g: GiftDef) => {
    if (balance >= totalFor(g)) {
      setError("");
      sendGift.mutate(g);
    } else {
      pickGift(g);
    }
  };

  // ---- Sheet for the chosen gift: big Poslať button always visible ----
  if (chosenGift) {
    const gName = giftNameFor(lang, chosenGift.id, chosenGift.name);
    const img = banknoteImage(chosenGift.id);
    const total = totalFor(chosenGift);
    return (
      <div>
        <button
          type="button"
          onClick={backToCatalog}
          aria-label={tu("back")}
          className="flex items-center gap-1.5 font-extrabold text-[var(--accent)]"
        >
          <ArrowLeft size={18} /> {tu("back")}
        </button>

        <div className="mt-3 flex flex-col items-center text-center">
          {img ? (
            <img
              src={img}
              alt={tu("banknoteAlt", { name: gName })}
              className="h-20 w-40 rounded-xl object-cover shadow"
              loading="lazy"
              draggable={false}
            />
          ) : (
            <span
              className="flex h-20 w-20 items-center justify-center rounded-3xl"
              style={{ background: chosenGift.bg, color: chosenGift.color }}
            >
              <GiftTileVisual giftId={chosenGift.id} icon={chosenGift.icon} size={44} />
            </span>
          )}
          <p className="mt-2 text-lg font-black text-[var(--text)]">{gName}</p>
        </div>

        {error && (
          <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="mt-3">
          <GiftPayStep
            gift={chosenGift}
            fees={fees}
            balance={balance}
            onSend={() => sendGift.mutate(chosenGift)}
            sendPending={sendGift.isPending}
            sendLabel={tu("sendGiftToNameBtn", { name: contact.name })}
            sendAria={tu("sendGiftInCallAria", { name: gName, coins: total })}
          />
        </div>
      </div>
    );
  }

  // ---- The catalog: one tap on a gift opens its sheet ----
  return (
    <div>
      <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
        {tu("giftFeeNote", { balance: shop.data?.balanceCoins ?? "…" })}
      </p>
      {error && (
        <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}
      {/* All gifts in TikTok-style compact tiles, five in a row —
          only the Ediechatt banknotes, each with Kúpiť / Poslať /
          Bankomat buttons right under it. One tap on a tile opens
          that gift's sheet with the big Poslať button. */}
      <div className="mt-4 grid grid-cols-5 gap-2">
        {(shop.data?.gifts ?? [])
          .filter((g) => g.eurCents != null)
          .map((g, i) => {
            const img = banknoteImage(g.id);
            const gName = giftNameFor(lang, g.id, g.name);
            return (
              <div key={g.id} className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => pickGift(g)}
                aria-label={tu("buyGiftInCallAria", { name: gName, coins: g.coins })}
                className="gift-card-fx gift-neon-gold gift-tile-move flex flex-col items-center rounded-xl p-0.5 text-center"
                style={{
                  background: g.bg,
                  color: g.color,
                  animationDelay: `${(i % 5) * 0.35}s`,
                }}
              >
                <span className="gift-icon-bob flex w-full items-center justify-center py-0">
                  {img && (
                    <img
                      src={img}
                      alt={tu("banknoteAlt", { name: gName })}
                      width={banknoteDims(g.id)?.w}
                      height={banknoteDims(g.id)?.h}
                      className="mx-auto h-auto w-full rounded-md shadow"
                      loading="lazy"
                      draggable={false}
                    />
                  )}
                </span>
                <span className="mt-px block w-full truncate text-[9px] font-extrabold leading-tight text-[var(--text)]">
                  {gName}
                </span>
                <span className="mt-0.5 inline-block rounded-full px-1.5 py-px text-[11px] font-black leading-tight text-[#4a3200] shadow-[0_0_8px_rgba(255,190,0,0.7)]" style={{ background: "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)" }}>
                  {formatEur(g.coins)}
                </span>
                <span className="block text-[8px] font-bold leading-tight text-[var(--dim)]">
                  {g.coins.toLocaleString(localeOf(lang))} {tu("coinsWord")}
                </span>
              </button>
              <GiftActionRow
                gift={g}
                small
                onSelect={() => pickGift(g)}
                onBuy={() => pickGift(g)}
                onSend={() => sendOrBuy(g)}
              />
              </div>
            );
          })}
      </div>
      {shop.isPending && (
        <p className="py-8 text-center text-[var(--dim)]">
          {tu("loadingGifts")}
        </p>
      )}
    </div>
  );
}

/**
 * The full-screen ringing overlay shown to the callee when a real 1:1
 * call arrives (App polls getIncomingCall while signed in). Accepting
 * hands the session to CallScreen, which answers the WebRTC offer;
 * declining — or the caller giving up first — logs a missed call in
 * the callee's history.
 */
export function IncomingCallOverlay({
  token,
  call,
  onAccept,
  onDismiss,
}: {
  token: string;
  call: IncomingCall;
  onAccept: (contact: Contact) => void;
  onDismiss: () => void;
}) {
  const { tu } = useSettings();
  const queryClient = useQueryClient();
  const loggedRef = useRef(false);
  const goneRef = useRef(false);

  // Ringtone + the full ringing alert while the call rings:
  // repeating vibration, a screen wake lock, and — while Ediechatt is
  // in the background — a system notification with the caller's name
  // that brings the app (and this overlay) to the front on tap.
  useEffect(() => {
    const stop = startRingtone();
    const alert = startRingingAlert({
      title: call.callerName,
      body: call.type === "video" ? tu("incomingVideo") : tu("incomingVoice"),
      tag: `edie-incoming-call-${call.sessionId}`,
    });
    return () => {
      stop();
      alert.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call.sessionId]);

  const logMissed = () => {
    if (loggedRef.current || call.callerContactId == null) return;
    loggedRef.current = true;
    void api
      .logCall({
        token,
        contactId: call.callerContactId,
        type: call.type,
        direction: "missed",
        durationSec: 0,
      })
      .then(() => queryClient.invalidateQueries({ queryKey: ["calls"] }))
      .catch(() => {});
  };

  // Watch the session: when the caller hangs up or the ring times out
  // before an answer, the overlay goes away and the call is missed.
  useEffect(() => {
    let stopped = false;
    const id = setInterval(() => {
      void (async () => {
        try {
          const res = await api.pollCallSession({
            token,
            sessionId: call.sessionId,
            afterSignalId: 0,
          });
          if (stopped || goneRef.current) return;
          if (
            res.status === "cancelled" ||
            res.status === "missed" ||
            res.status === "ended"
          ) {
            goneRef.current = true;
            logMissed();
            onDismiss();
          }
        } catch {
          // transient — the next tick retries
        }
      })();
    }, 1500);
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call.sessionId]);

  const decline = useMutation({
    mutationFn: async () =>
      await api.declineCall({ token, sessionId: call.sessionId }),
    onSettled: () => {
      goneRef.current = true;
      logMissed();
      onDismiss();
    },
  });

  const callerContact: Contact = {
    id: call.callerContactId ?? -1,
    name: call.callerName,
    color: call.callerColor,
    photoUrl: call.callerPhotoUrl,
    lastMessage: null,
    lastMessageAt: null,
    blocked: false,
    // The caller is ringing right now, so they are online by definition.
    online: true,
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex flex-col text-white"
      style={{
        background:
          "linear-gradient(160deg,#141A33 0%,#1D1440 55%,#33102E 100%)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label={tu("incomingAria", {
        type:
          call.type === "video"
            ? tu("incomingTypeVideo")
            : tu("incomingTypeVoice"),
        name: call.callerName,
      })}
    >
      <div className="flex flex-1 flex-col items-center justify-center px-6 pt-safe">
        <div className="relative flex items-center justify-center">
          <span className="call-pulse-ring absolute h-28 w-28 rounded-full bg-white/25" />
          <span
            className="call-pulse-ring absolute h-28 w-28 rounded-full bg-white/15"
            style={{ animationDelay: "0.55s" }}
          />
          <Avatar name={call.callerName} color={call.callerColor} size={112} photoUrl={call.callerPhotoUrl} />
        </div>
        <p className="mt-5 text-2xl font-black">{call.callerName}</p>
        <p className="mt-1 font-semibold text-white/70">
          {call.type === "video" ? tu("incomingVideo") : tu("incomingVoice")}
        </p>
      </div>
      <div className="flex items-center justify-center gap-14 px-6 pb-host-safe">
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => decline.mutate()}
            disabled={decline.isPending}
            aria-label={tu("declineCallAria", { name: call.callerName })}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500 text-white shadow-lg disabled:opacity-60"
          >
            <PhoneOff size={28} />
          </button>
          <span className="text-sm font-bold text-white/80">{tu("declineWord")}</span>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              goneRef.current = true;
              onAccept(callerContact);
            }}
            aria-label={tu("acceptCallAria", { name: call.callerName })}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-green-500 text-white shadow-lg"
          >
            {call.type === "video" ? <Video size={28} /> : <Phone size={28} />}
          </button>
          <span className="text-sm font-bold text-white/80">{tu("acceptWord")}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * The full-screen overlay shown when someone invites the signed-in
 * user to join a call that is already running (App polls
 * getCallInvite). The person joins ONLY by accepting here — there is
 * no other way into the call. Accepting hands the session to
 * CallScreen in group-join mode; declining ends the invitation.
 */
export function GroupCallInviteOverlay({
  token,
  invite,
  onAccept,
  onDismiss,
}: {
  token: string;
  invite: CallInvite;
  onAccept: () => void;
  onDismiss: () => void;
}) {
  const { tu } = useSettings();
  const goneRef = useRef(false);

  useEffect(() => {
    const stop = startRingtone();
    const alert = startRingingAlert({
      title: invite.inviterName,
      body: tu("groupInviteTitle"),
      tag: `edie-call-invite-${invite.inviteId}`,
    });
    return () => {
      stop();
      alert.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invite.inviteId]);

  // Watch the invitation: when it expires, is cancelled (the call
  // ended) or was answered elsewhere, the overlay goes away.
  useEffect(() => {
    let stopped = false;
    const id = setInterval(() => {
      void (async () => {
        try {
          const res = await api.getCallInvite({ token });
          if (stopped || goneRef.current) return;
          if (!res.invite || res.invite.inviteId !== invite.inviteId) {
            goneRef.current = true;
            onDismiss();
          }
        } catch {
          // transient — the next tick retries
        }
      })();
    }, 2000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invite.inviteId]);

  const respond = useMutation({
    mutationFn: async (accept: boolean) =>
      await api.respondCallInvite({ token, inviteId: invite.inviteId, accept }),
    onSuccess: (_data, accept) => {
      goneRef.current = true;
      if (accept) onAccept();
      else onDismiss();
    },
    onError: () => {
      goneRef.current = true;
      onDismiss();
    },
  });

  const people = [invite.callerName, invite.calleeName]
    .filter((n) => n !== invite.inviterName)
    .concat(invite.inviterName)
    .filter((n, i, a) => a.indexOf(n) === i)
    .join(" a ");

  return (
    <div
      className="fixed inset-0 z-[95] flex flex-col text-white"
      style={{
        background:
          "linear-gradient(160deg,#141A33 0%,#1D1440 55%,#33102E 100%)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label={tu("groupInviteAria", { name: invite.inviterName })}
    >
      <div className="flex flex-1 flex-col items-center justify-center px-6 pt-safe">
        <div className="relative flex items-center justify-center">
          <span className="call-pulse-ring absolute h-28 w-28 rounded-full bg-white/25" />
          <span
            className="call-pulse-ring absolute h-28 w-28 rounded-full bg-white/15"
            style={{ animationDelay: "0.55s" }}
          />
          <Avatar
            name={invite.inviterName}
            color={invite.inviterColor}
            size={112}
            photoUrl={invite.inviterPhotoUrl}
          />
        </div>
        <p className="mt-5 text-2xl font-black">{invite.inviterName}</p>
        <p className="mt-1 font-semibold text-white/70">
          {tu("groupInviteTitle")}
        </p>
        <p className="mt-3 max-w-sm text-center font-semibold text-white/85">
          {tu("groupInviteText", { inviter: invite.inviterName, people })}
        </p>
      </div>
      <div className="flex items-center justify-center gap-14 px-6 pb-host-safe">
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => respond.mutate(false)}
            disabled={respond.isPending}
            aria-label={tu("declineInviteAria", { name: invite.inviterName })}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500 text-white shadow-lg disabled:opacity-60"
          >
            <PhoneOff size={28} />
          </button>
          <span className="text-sm font-bold text-white/80">{tu("declineWord")}</span>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => respond.mutate(true)}
            disabled={respond.isPending}
            aria-label={tu("acceptInviteAria", { name: invite.inviterName })}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-green-500 text-white shadow-lg disabled:opacity-60"
          >
            {invite.type === "video" ? <Video size={28} /> : <Phone size={28} />}
          </button>
          <span className="text-sm font-bold text-white/80">{tu("acceptWord")}</span>
        </div>
      </div>
    </div>
  );
}

export function CallScreen({
  token,
  contact,
  type,
  incoming,
  groupJoin,
  onClose,
}: {
  token: string;
  contact: Contact;
  type: "video" | "voice";
  // Set when this screen answers a call that rang in: the session id
  // and the caller's WebRTC offer SDP. Absent for an outgoing call.
  incoming?: { sessionId: number; offerSdp: string };
  // Set when this screen joins a running call the user was invited to
  // (and accepted): the session id of that call. The user is then an
  // added participant connected by the group mesh, not a 1:1 party.
  groupJoin?: { sessionId: number };
  onClose: () => void;
}) {
  const { tu, t, lang } = useSettings();
  const queryClient = useQueryClient();
  const isIncoming = incoming != null;
  const isGroupJoin = groupJoin != null;
  const [phase, setPhase] = useState<CallPhase>(
    isIncoming || isGroupJoin ? "connecting" : "ringing",
  );
  const [endReason, setEndReason] = useState<EndReason>(null);
  const [endError, setEndError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(type === "voice");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [mediaError, setMediaError] = useState("");
  const [mediaNote, setMediaNote] = useState("");
  const [media, setMedia] = useState<MediaState>({ video: false, audio: false });
  const [sessionId, setSessionId] = useState<number | null>(
    incoming?.sessionId ?? groupJoin?.sessionId ?? null,
  );
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [remoteTick, setRemoteTick] = useState(0);
  const [localTick, setLocalTick] = useState(0);

  // ---- Adding people (invite-only group expansion) -------------------
  const [addPeopleOpen, setAddPeopleOpen] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [inviteSentName, setInviteSentName] = useState("");
  const [groupParticipants, setGroupParticipants] = useState<
    CallParticipant[]
  >([]);
  const [groupInvites, setGroupInvites] = useState<SentCallInvite[]>([]);
  const [groupRemoteTick, setGroupRemoteTick] = useState(0);
  const groupPeersRef = useRef(new Map<number, GroupPeerConn>());
  const groupRemoteStreamsRef = useRef(new Map<number, MediaStream>());
  const groupParticipantsRef = useRef<CallParticipant[]>([]);
  const groupLastSignalIdRef = useRef(0);
  const myGroupIdRef = useRef<number | null>(null);
  const groupPairRef = useRef<{ callerId: number; calleeId: number } | null>(
    null,
  );
  const groupJoinedRef = useRef(false);

  // ---- Live broadcast ("Prepnúť videohovor na live") ------------------
  // During the video call the two of us can agree to switch it to
  // a public live broadcast: one proposes it, the other accepts,
  // and only then do other people watch both of us from the
  // friends room (the one room of Ediechatt), write comments, send
  // banknote gifts and join the window (okienko) as guests. Either
  // of us can switch back to the private video call at any time
  // ("Prepnúť späť na videohovor").
  const [liveBroadcast, setLiveBroadcast] = useState<LiveBroadcast | null>(
    null,
  );
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveError, setLiveError] = useState("");
  // Duel inside the live broadcast: the picker with the four time
  // limits (5, 10, 15, 20 minutes) the two of us agree between
  // ourselves — what sets Ediechatt duels apart from the others.
  // The proposal to switch this call to live: it starts only when
  // both of us agree — one proposes, the other accepts.
  const [liveProposal, setLiveProposal] = useState<LiveProposal | null>(null);
  // True when I am the one who called first: I send the live
  // consent request and, after the other confirms, switch the
  // video call to live beside my profile.
  const [isCaller, setIsCaller] = useState(false);
  // My own user id, told by the server on every live poll. The
  // contact id this screen holds is a contacts-table row id, NOT a
  // user id — deriving "which side of the proposal am I on" from it
  // compared two different id spaces, so the consent request the
  // caller sent never appeared to the other person.
  const [myUserId, setMyUserId] = useState<number | null>(null);
  const [liveCommentDraft, setLiveCommentDraft] = useState("");
  const [liveCommentBusy, setLiveCommentBusy] = useState(false);
  // Clean live screen: right after the other person consents and
  // the call switches to live — and again the moment a duel
  // starts — the display stays empty with only the two
  // broadcasters side by side in the top half, like a TikTok
  // battle, and the chat in the bottom half. The
  // big red live card, both profiles and the big Darčeky /
  // Pozvať priateľa / Prepnúť späť / Duel buttons are gone from
  // the live screen for good — they never come back over the
  // picture. Only the chat comments and one slim row at the
  // bottom stay: write a comment, send it, and ONE Menu button.
  // Darčeky, Pozvať priateľa, Prepnúť späť na videohovor, Duel
  // and the call controls all live inside that Menu, like in the
  // rest of Ediechatt — none of them stands on the live screen.
  const [liveMenuOpen, setLiveMenuOpen] = useState(false);
  const [duelPickerOpen, setDuelPickerOpen] = useState(false);
  const [duelBusy, setDuelBusy] = useState(false);
  const [liveParticipants, setLiveParticipants] = useState<LiveParticipant[]>(
    [],
  );
  const [liveComments, setLiveComments] = useState<LiveComment[]>([]);
  // Likes in the bottom half, under our two pictures: people tap
  // the heart there, beside the comments, and the hearts float
  // up on both broadcasters' screens and every viewer's.
  const liveLikes = useLiveLikes({
    token,
    ownUserId: myUserId,
    onError: setLiveError,
  });
  // Live gifts waiting for their full-screen moment (see
  // LiveGiftEffect): every gift sent in this broadcast plays over
  // the whole screen for both broadcasters, one after another,
  // like the lion in a TikTok live.
  const liveGifts = useLiveGiftQueue();
  const [, setLiveStreamTick] = useState(0);
  const liveIdRef = useRef<number | null>(null);
  const liveStreamsRef = useRef(new Map<number, MediaStream>());
  const liveAfterSignalIdRef = useRef(0);
  const liveAfterCommentIdRef = useRef(0);
  const liveAfterGiftIdRef = useRef(0);
  const prevLiveIdRef = useRef<number | null>(null);
  const prevDuelActiveIdRef = useRef<number | null>(null);
  const livePeersRef = useRef<LivePeerManager | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const sessionIdRef = useRef<number | null>(
    incoming?.sessionId ?? groupJoin?.sessionId ?? null,
  );
  const pendingIceRef = useRef<string[]>([]);
  const lastSignalIdRef = useRef(0);
  const answerAppliedRef = useRef(false);
  const sessionStartedRef = useRef(false);
  const setupRef = useRef(false);
  const endedRef = useRef(false);
  const loggedRef = useRef(false);
  const secondsRef = useRef(0);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const facingRef = useRef(facing);
  facingRef.current = facing;

  // Messenger layout: with two people the other person's picture
  // fills the whole screen and my own picture is the small window at
  // the top. Once an invited person accepts and joins, there are
  // three or more of us and the stage becomes an equal grid instead.
  const isGroupLayout = groupParticipants.length > 2;
  const myGroupId = myGroupIdRef.current;
  const pair = groupPairRef.current;
  // The participant at the other end of the original 1:1 connection
  // (their picture comes through the legacy peer connection, everyone
  // added later comes through the group mesh).
  const legacyPeerId =
    myGroupId != null && pair != null
      ? myGroupId === pair.callerId
        ? pair.calleeId
        : myGroupId === pair.calleeId
          ? pair.callerId
          : null
      : null;
  const otherParticipants = groupParticipants.filter(
    (p) => p.userId !== myGroupId,
  );

  // The remote picture is the main stage once the peer's video track
  // arrives; until then the local camera fills the stage as before.
  const showRemoteVideo =
    type === "video" && hasRemoteVideo && !isGroupLayout;
  const localStageVideo =
    type === "video" &&
    media.video &&
    !cameraOff &&
    !showRemoteVideo &&
    !isGroupLayout;
  const anyStageVideo = showRemoteVideo || localStageVideo;
  // The compact top chip (name + timer) is shown over the full-screen
  // picture and over the group grid alike.
  const stageChip = anyStageVideo || isGroupLayout;

  const logCall = useMutation({
    mutationFn: async (durationSec: number) =>
      await api.logCall({
        token,
        contactId: contact.id,
        type,
        direction: isIncoming ? "incoming" : "outgoing",
        durationSec,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["calls"] }),
  });

  // ---------------------------------------------------------------------
  // Group mesh: one peer connection per pair that involves an added
  // participant (the original caller↔callee pair keeps the legacy
  // connection above). Same pattern as the room group call: the lower
  // user id of each pair offers, so every pair connects exactly once.
  // ---------------------------------------------------------------------
  const sendGroupSignal = (
    toUserId: number,
    kind: "offer" | "answer" | "ice",
    payload: string,
  ) => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    void api
      .sendGroupCallSignal({ token, sessionId: sid, toUserId, kind, payload })
      .catch(() => {});
  };

  const closeGroupPeer = (userId: number) => {
    const entry = groupPeersRef.current.get(userId);
    if (entry) {
      try {
        entry.pc.close();
      } catch {
        // already closed
      }
      groupPeersRef.current.delete(userId);
    }
    groupRemoteStreamsRef.current.delete(userId);
    setGroupRemoteTick((n) => n + 1);
  };

  const createGroupPeer = (peer: CallParticipant): GroupPeerConn => {
    const existing = groupPeersRef.current.get(peer.userId);
    if (existing) return existing;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const entry: GroupPeerConn = { pc, pendingIce: [], remoteSet: false };
    groupPeersRef.current.set(peer.userId, entry);
    const stream = streamRef.current;
    if (stream && stream.getTracks().length > 0) {
      stream.getTracks().forEach((tr) => pc.addTrack(tr, stream));
    } else {
      pc.addTransceiver("audio", { direction: "recvonly" });
      if (type === "video") {
        pc.addTransceiver("video", { direction: "recvonly" });
      }
    }
    pc.ontrack = (ev) => {
      const rs =
        groupRemoteStreamsRef.current.get(peer.userId) ?? new MediaStream();
      groupRemoteStreamsRef.current.set(peer.userId, rs);
      if (!rs.getTracks().includes(ev.track)) rs.addTrack(ev.track);
      setGroupRemoteTick((n) => n + 1);
      if (isGroupJoin) setPhase("live");
    };
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendGroupSignal(
          peer.userId,
          "ice",
          JSON.stringify(ev.candidate.toJSON()),
        );
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected" && isGroupJoin) {
        setPhase("live");
      }
      if (pc.connectionState === "failed") {
        setMediaNote(tu("connFailedNote"));
      }
    };
    return entry;
  };

  const flushGroupIce = async (entry: GroupPeerConn) => {
    const queued = entry.pendingIce;
    entry.pendingIce = [];
    for (const payload of queued) {
      try {
        await entry.pc.addIceCandidate(
          JSON.parse(payload) as RTCIceCandidateInit,
        );
      } catch {
        // a stale candidate is harmless
      }
    }
  };

  const startGroupOffer = async (peer: CallParticipant) => {
    const entry = createGroupPeer(peer);
    if (entry.pc.signalingState !== "stable" || entry.remoteSet) return;
    try {
      const offer = await entry.pc.createOffer();
      await entry.pc.setLocalDescription(offer);
      sendGroupSignal(peer.userId, "offer", offer.sdp ?? "");
    } catch {
      // the poll keeps running; a later tick retries while stable
    }
  };

  const handleGroupSignal = async (sig: {
    fromUserId: number;
    kind: "offer" | "answer" | "ice";
    payload: string;
  }) => {
    if (endedRef.current) return;
    const peerInfo = groupParticipantsRef.current.find(
      (p) => p.userId === sig.fromUserId,
    ) ?? {
      userId: sig.fromUserId,
      userName: tu("participantFallback"),
      color: "blue",
      photoUrl: null,
    };
    if (sig.kind === "ice") {
      const entry = groupPeersRef.current.get(sig.fromUserId);
      if (entry && entry.remoteSet) {
        try {
          await entry.pc.addIceCandidate(
            JSON.parse(sig.payload) as RTCIceCandidateInit,
          );
        } catch {
          // ignore a stale candidate
        }
      } else if (entry) {
        entry.pendingIce.push(sig.payload);
      }
      return;
    }
    if (sig.kind === "offer") {
      if (groupPeersRef.current.has(sig.fromUserId)) {
        closeGroupPeer(sig.fromUserId);
      }
      const entry = createGroupPeer(peerInfo);
      try {
        await entry.pc.setRemoteDescription({
          type: "offer",
          sdp: sig.payload,
        });
        entry.remoteSet = true;
        await flushGroupIce(entry);
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        sendGroupSignal(sig.fromUserId, "answer", answer.sdp ?? "");
      } catch {
        // transient — the other side re-offers on their next retry
      }
      return;
    }
    const entry = groupPeersRef.current.get(sig.fromUserId);
    if (!entry || entry.remoteSet) return;
    try {
      await entry.pc.setRemoteDescription({
        type: "answer",
        sdp: sig.payload,
      });
      entry.remoteSet = true;
      await flushGroupIce(entry);
    } catch {
      // ignore — a duplicate or stale answer
    }
  };

  // Join the group layer of this call and keep polling it: presence,
  // invitation statuses and mesh signals. Runs for the original pair
  // (so they can invite and see guests arrive) and for an accepted
  // guest (their only way in). The original pair's own media keeps
  // flowing over the legacy connection; this layer only adds people.
  useEffect(() => {
    if (!sessionId) return;
    let stopped = false;
    const isOriginalPair = (a: number, b: number) => {
      const pr = groupPairRef.current;
      if (!pr) return false;
      return (
        (a === pr.callerId && b === pr.calleeId) ||
        (a === pr.calleeId && b === pr.callerId)
      );
    };
    const tick = async () => {
      if (stopped || endedRef.current) return;
      try {
        const res = await api.pollGroupCall({
          token,
          sessionId,
          afterSignalId: groupLastSignalIdRef.current,
        });
        if (stopped || endedRef.current) return;
        groupParticipantsRef.current = res.participants;
        setGroupParticipants(res.participants);
        setGroupInvites(res.invites);
        for (const sig of res.signals) {
          groupLastSignalIdRef.current = Math.max(
            groupLastSignalIdRef.current,
            sig.id,
          );
          await handleGroupSignal(sig);
        }
        if (
          res.status === "ended" ||
          res.status === "cancelled" ||
          res.status === "declined" ||
          res.status === "missed"
        ) {
          finishRef.current("ended", false);
          return;
        }
        const myId = myGroupIdRef.current;
        if (myId == null) return;
        const presentIds = new Set(res.participants.map((p) => p.userId));
        for (const userId of Array.from(groupPeersRef.current.keys())) {
          if (!presentIds.has(userId)) closeGroupPeer(userId);
        }
        for (const p of res.participants) {
          if (p.userId === myId) continue;
          if (isOriginalPair(myId, p.userId)) continue;
          if (!groupPeersRef.current.has(p.userId) && myId < p.userId) {
            void startGroupOffer(p);
          }
        }
      } catch {
        // transient — the next tick retries; for a guest whose invite
        // was not accepted the server refuses and no mesh ever forms,
        // which is exactly the invite-only rule.
      }
    };
    const start = async () => {
      try {
        const res = await api.joinGroupCall({ token, sessionId });
        if (stopped) return;
        myGroupIdRef.current = res.myUserId;
        groupPairRef.current = {
          callerId: res.callerUserId,
          calleeId: res.calleeUserId,
        };
        groupParticipantsRef.current = res.participants;
        setGroupParticipants(res.participants);
        groupJoinedRef.current = true;
        if (isGroupJoin) sessionStartedRef.current = true;
      } catch {
        // not a participant (yet) — polling below still retries the
        // read-only parts through pollGroupCall's own access check.
      }
      void tick();
    };
    void start();
    const id = setInterval(() => void tick(), 1000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  // ---------------------------------------------------------------------
  // Media acquisition. A combined request fails as a whole when either
  // device is blocked or missing, which used to kill the picture too —
  // so fall back step by step: video+audio, then video only, then audio
  // only. The call goes on with whatever the device offers.
  // ---------------------------------------------------------------------
  const acquireMedia = async (
    facingMode: "user" | "environment",
  ): Promise<MediaStream | null> => {
    setMediaError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaError(tu("mediaNoSupport"));
      return null;
    }
    const videoConstraint =
      type === "video" ? { facingMode: facingMode } : false;
    const attempts: MediaStreamConstraints[] =
      type === "video"
        ? [
            { video: videoConstraint, audio: true },
            { video: videoConstraint, audio: false },
            { video: false, audio: true },
          ]
        : [{ video: false, audio: true }];
    let lastError: unknown = null;
    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        stream.getAudioTracks().forEach((t) => {
          t.enabled = !mutedRef.current;
        });
        streamRef.current = stream;
        setMedia({
          video: stream.getVideoTracks().length > 0,
          audio: stream.getAudioTracks().length > 0,
        });
        setLocalTick((n) => n + 1);
        if (type === "video" && stream.getVideoTracks().length === 0) {
          setMediaNote(tu("cameraOnlyNote"));
        } else if (stream.getAudioTracks().length === 0) {
          setMediaNote(tu("micOnlyNote"));
        }
        return stream;
      } catch (e) {
        lastError = e;
      }
    }
    const denied =
      lastError instanceof DOMException &&
      (lastError.name === "NotAllowedError" ||
        lastError.name === "SecurityError");
    setMediaError(
      denied
        ? type === "video"
          ? tu("mediaBlockedVideo")
          : tu("mediaBlockedAudio")
        : type === "video"
          ? tu("mediaUnavailVideo")
          : tu("mediaUnavailAudio"),
    );
    return null;
  };

  // ---------------------------------------------------------------------
  // Live broadcast: publish my camera to every viewer and guest,
  // receive the guests in the window, and read the comments and
  // gifts people send. Polling getLiveForSession is the publisher
  // heartbeat and keeps both of us seeing the same LIVE state,
  // whoever pressed the button.
  // ---------------------------------------------------------------------
  const getLivePeers = (): LivePeerManager => {
    if (!livePeersRef.current) {
      livePeersRef.current = new LivePeerManager({
        sendSignal: (toUserId, kind, payload) => {
          const liveId = liveIdRef.current;
          if (!liveId) return;
          void api
            .sendLiveSignal({ token, liveId, toUserId, kind, payload })
            .catch(() => {});
        },
        onStream: (userId, stream) => {
          if (stream) liveStreamsRef.current.set(userId, stream);
          else liveStreamsRef.current.delete(userId);
          setLiveStreamTick((n) => n + 1);
        },
        getLocalStream: () => streamRef.current,
        shouldPublish: () => true,
      });
    }
    return livePeersRef.current;
  };

  useEffect(() => {
    if (!sessionId || type !== "video" || isGroupJoin) return;
    let stopped = false;
    const tick = async () => {
      if (stopped || endedRef.current) return;
      try {
        const state = await api.getLiveForSession({ token, sessionId });
        if (stopped || endedRef.current) return;
        setLiveProposal(state.proposal);
        setIsCaller(state.isCaller);
        setMyUserId(state.myUserId);
        if (!state.live) {
          if (liveIdRef.current != null) {
            liveIdRef.current = null;
            setLiveBroadcast(null);
            setLiveParticipants([]);
            liveLikes.reset(null);
            getLivePeers().closeAll();
          }
          return;
        }
        const live = state.live;
        if (liveIdRef.current !== live.id) {
          liveIdRef.current = live.id;
          liveAfterSignalIdRef.current = 0;
          liveAfterCommentIdRef.current = 0;
          liveAfterGiftIdRef.current = 0;
          setLiveComments([]);
          liveLikes.reset(live.id);
        }
        setLiveBroadcast(live);
        const res = await api.pollLiveBroadcast({
          token,
          liveId: live.id,
          afterSignalId: liveAfterSignalIdRef.current,
          afterCommentId: liveAfterCommentIdRef.current,
          afterLikeId: liveLikes.afterLikeId(),
          afterGiftId: liveAfterGiftIdRef.current,
        });
        if (stopped || endedRef.current) return;
        if (res.status === "ended") {
          liveIdRef.current = null;
          setLiveBroadcast(null);
          setLiveParticipants([]);
          liveLikes.reset(null);
          getLivePeers().closeAll();
          return;
        }
        setLiveParticipants(res.participants);
        liveLikes.receive(res.likes, res.likeCount);
        setLiveBroadcast((prev) =>
          prev
            ? { ...prev, viewerCount: res.viewerCount, duel: res.duel }
            : prev,
        );
        if (res.comments.length > 0) {
          liveAfterCommentIdRef.current = Math.max(
            liveAfterCommentIdRef.current,
            ...res.comments.map((c) => c.id),
          );
          setLiveComments((prev) => {
            const seen = new Set(prev.map((c) => c.id));
            return [
              ...prev,
              ...res.comments.filter((c) => !seen.has(c.id)),
            ].slice(-50);
          });
        }
        if (res.gifts.length > 0) {
          liveAfterGiftIdRef.current = Math.max(
            liveAfterGiftIdRef.current,
            ...res.gifts.map((g) => g.id),
          );
          // Every gift gets its full-screen effect, in order —
          // none is dropped because another arrived with it.
          liveGifts.enqueue(res.gifts);
        }
        const peers = getLivePeers();
        const roleOf = new Map(res.participants.map((p) => [p.userId, p.role]));
        for (const sig of res.signals) {
          liveAfterSignalIdRef.current = Math.max(
            liveAfterSignalIdRef.current,
            sig.id,
          );
          // Offers only come from guests joining the window; a plain
          // viewer's offer is never legitimate.
          if (sig.kind === "offer" && roleOf.get(sig.fromUserId) !== "guest") {
            continue;
          }
          await peers.handleSignal(sig);
        }
        // Publish to every viewer and guest; drop people who left.
        const keep = new Set<number>();
        for (const p of res.participants) {
          if (p.role === "viewer" || p.role === "guest") {
            keep.add(p.userId);
            void peers.connectTo(p.userId);
          }
        }
        peers.retainOnly(keep);
      } catch {
        // transient — the next tick retries
      }
    };
    void tick();
    const id = setInterval(() => void tick(), 1500);
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, type, isGroupJoin]);

  // Propose switching to live: the broadcast starts only when the
  // other person agrees, so this just sends the proposal and both
  // of us see it waiting for the answer.
  const switchToLive = async () => {
    const sid = sessionIdRef.current;
    if (!sid || liveBusy) return;
    setLiveBusy(true);
    setLiveError("");
    try {
      const res = await api.proposeLiveBroadcast({ token, sessionId: sid });
      setLiveProposal(res.proposal);
    } catch (e) {
      setLiveError(e instanceof Error ? e.message : tu("liveEnded"));
    } finally {
      setLiveBusy(false);
    }
  };

  const respondLive = async (accept: boolean) => {
    if (!liveProposal || liveBusy) return;
    setLiveBusy(true);
    setLiveError("");
    try {
      const res = await api.respondLiveBroadcast({
        token,
        proposalId: liveProposal.id,
        accept,
      });
      setLiveProposal(res.proposal);
      if (res.live) {
        liveIdRef.current = res.live.id;
        setLiveBroadcast(res.live);
        queryClient.invalidateQueries({ queryKey: ["liveBroadcasts"] });
      }
    } catch (e) {
      setLiveError(e instanceof Error ? e.message : tu("liveEnded"));
    } finally {
      setLiveBusy(false);
    }
  };

  const cancelLiveProposal = async () => {
    if (!liveProposal || liveBusy) return;
    setLiveBusy(true);
    setLiveError("");
    try {
      const res = await api.cancelLiveProposal({
        token,
        proposalId: liveProposal.id,
      });
      setLiveProposal(res.proposal);
    } catch (e) {
      setLiveError(e instanceof Error ? e.message : tu("liveEnded"));
    } finally {
      setLiveBusy(false);
    }
  };

  // The other person confirmed the consent: now I, the caller,
  // switch the video call to live beside my profile.
  const startConsentedLive = async () => {
    if (!liveProposal || liveBusy) return;
    setLiveBusy(true);
    setLiveError("");
    try {
      const res = await api.startConsentedLiveBroadcast({
        token,
        proposalId: liveProposal.id,
      });
      setLiveProposal(res.proposal);
      liveIdRef.current = res.live.id;
      setLiveBroadcast(res.live);
      queryClient.invalidateQueries({ queryKey: ["liveBroadcasts"] });
    } catch (e) {
      setLiveError(e instanceof Error ? e.message : tu("liveEnded"));
    } finally {
      setLiveBusy(false);
    }
  };

  // Back to the private video call: the broadcast ends for every
  // viewer and the call goes on between the two of us only.
  const switchBackToCall = async () => {
    const liveId = liveIdRef.current;
    if (!liveId || liveBusy) return;
    setLiveBusy(true);
    setLiveError("");
    try {
      await api.stopLiveBroadcast({ token, liveId });
      liveIdRef.current = null;
      setLiveBroadcast(null);
      setLiveParticipants([]);
      setLiveComments([]);
      liveLikes.reset(null);
      getLivePeers().closeAll();
      queryClient.invalidateQueries({ queryKey: ["liveBroadcasts"] });
    } catch (e) {
      setLiveError(e instanceof Error ? e.message : tu("liveEnded"));
    } finally {
      setLiveBusy(false);
    }
  };

  // The chat transfers into the live broadcast with both whole
  // profiles and the gift section: the two people in the call write
  // in the same live chat the viewers write in.
  const sendLiveChatComment = async () => {
    const liveId = liveIdRef.current;
    const body = liveCommentDraft.trim();
    if (!liveId || !body || liveCommentBusy) return;
    setLiveCommentBusy(true);
    setLiveError("");
    try {
      const res = await api.sendLiveComment({ token, liveId, body });
      setLiveCommentDraft("");
      liveAfterCommentIdRef.current = Math.max(
        liveAfterCommentIdRef.current,
        res.comment.id,
      );
      setLiveComments((prev) =>
        prev.some((c) => c.id === res.comment.id)
          ? prev
          : [...prev, res.comment].slice(-50),
      );
    } catch (e) {
      setLiveError(e instanceof Error ? e.message : tu("liveEnded"));
    } finally {
      setLiveCommentBusy(false);
    }
  };

  // ---- Duel inside the live broadcast --------------------------------
  // The two of us agree the time limit between ourselves — 5, 10, 15
  // or 20 minutes. One proposes, the other accepts or declines, and
  // only then does the duel start; viewers' gifts are the score.
  const applyDuel = (duel: NonNullable<LiveBroadcast["duel"]>) => {
    setLiveBroadcast((prev) => (prev ? { ...prev, duel } : prev));
  };
  const proposeDuel = async (durationMinutes: 5 | 10 | 15 | 20) => {
    const liveId = liveIdRef.current;
    if (!liveId || duelBusy) return;
    setDuelBusy(true);
    setLiveError("");
    try {
      const res = await api.proposeLiveDuel({
        token,
        liveId,
        durationMinutes,
      });
      applyDuel(res.duel);
      setDuelPickerOpen(false);
    } catch (e) {
      setLiveError(e instanceof Error ? e.message : tu("liveEnded"));
    } finally {
      setDuelBusy(false);
    }
  };
  const respondDuel = async (accept: boolean) => {
    const duel = liveBroadcast?.duel;
    if (!duel || duelBusy) return;
    setDuelBusy(true);
    setLiveError("");
    try {
      const res = await api.respondLiveDuel({
        token,
        duelId: duel.id,
        accept,
      });
      applyDuel(res.duel);
    } catch (e) {
      setLiveError(e instanceof Error ? e.message : tu("liveEnded"));
    } finally {
      setDuelBusy(false);
    }
  };
  const cancelDuel = async () => {
    const duel = liveBroadcast?.duel;
    if (!duel || duelBusy) return;
    setDuelBusy(true);
    setLiveError("");
    try {
      const res = await api.cancelLiveDuel({ token, duelId: duel.id });
      applyDuel(res.duel);
    } catch (e) {
      setLiveError(e instanceof Error ? e.message : tu("liveEnded"));
    } finally {
      setDuelBusy(false);
    }
  };
  const endDuel = async () => {
    const duel = liveBroadcast?.duel;
    if (!duel || duelBusy) return;
    setDuelBusy(true);
    setLiveError("");
    try {
      const res = await api.endLiveDuel({ token, duelId: duel.id });
      applyDuel(res.duel);
      setDuelPickerOpen(false);
    } catch (e) {
      setLiveError(e instanceof Error ? e.message : tu("liveEnded"));
    } finally {
      setDuelBusy(false);
    }
  };

  // Swap a stream's tracks into a live peer connection. The sender
  // is found through its transceiver, so a connection that started
  // without camera/microphone (sendrecv transceiver, no track yet)
  // takes the late track by replaceTrack — no renegotiation, the
  // call simply gains picture/voice when the device arrives.
  const swapStreamIntoPc = async (
    stream: MediaStream,
    pc: RTCPeerConnection,
  ) => {
    for (const track of stream.getTracks()) {
      const sender =
        pc
          .getTransceivers()
          .find((tr) => tr.receiver.track.kind === track.kind)?.sender ??
        pc.getSenders().find((sd) => sd.track?.kind === track.kind);
      if (sender) {
        try {
          await sender.replaceTrack(track);
        } catch {
          // keep the old track; the preview still shows the new stream
        }
      } else {
        try {
          pc.addTrack(track, stream);
        } catch {
          // connection already closed
        }
      }
    }
  };

  // Re-acquire the devices after a failure and swap the tracks into the
  // live peer connection, without ending the call.
  const retryMedia = async () => {
    const stream = await acquireMedia(facingRef.current);
    if (!stream) return;
    if (pcRef.current) await swapStreamIntoPc(stream, pcRef.current);
    for (const entry of groupPeersRef.current.values()) {
      await swapStreamIntoPc(stream, entry.pc);
    }
  };

  // ---------------------------------------------------------------------
  // Call finish: shared by the hang-up button, the remote side ending
  // the call and the ring timeout. Logs the call exactly once.
  // ---------------------------------------------------------------------
  const finish = (reason: EndReason, notifyServer: boolean) => {
    if (endedRef.current) return;
    endedRef.current = true;
    livePeersRef.current?.closeAll();
    liveIdRef.current = null;
    if (notifyServer && sessionIdRef.current) {
      void api
        .endCallSession({ token, sessionId: sessionIdRef.current })
        .catch(() => {});
    }
    if (!loggedRef.current && sessionStartedRef.current && contact.id > 0) {
      loggedRef.current = true;
      logCall.mutate(secondsRef.current);
    }
    setEndReason(reason);
    setPhase("ended");
    if (reason !== "error") {
      setTimeout(onClose, reason === "ended" ? 900 : 1700);
    }
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const failSetup = (message: string) => {
    setEndError(message);
    finishRef.current("error", false);
  };

  // ---------------------------------------------------------------------
  // Setup: local media, the WebRTC peer connection, and the signaling
  // handshake — the caller creates an offer and opens a ringing session
  // on the server; the callee applies the stored offer and answers it.
  // ---------------------------------------------------------------------
  useEffect(() => {
    if (setupRef.current) return;
    setupRef.current = true;
    let cancelled = false;

    const flushIce = (sid: number) => {
      const pending = pendingIceRef.current;
      pendingIceRef.current = [];
      for (const payload of pending) {
        void api
          .sendCallSignal({ token, sessionId: sid, payload })
          .catch(() => {});
      }
    };

    const setup = async () => {
      // Ring first, camera second: waiting for getUserMedia before
      // startCall meant the other phone never rang while this phone
      // sat on a permission prompt (or a busy camera) — "chat
      // funguje, volanie nezvoní". The devices get a short head
      // start; past it the call rings/answers without them and the
      // tracks are swapped in the moment they arrive.
      let mediaSettled = false;
      const mediaPromise = acquireMedia(facingRef.current).then((st) => {
        mediaSettled = true;
        return st;
      });
      const stream = await Promise.race([
        mediaPromise,
        new Promise<null>((resolve) =>
          window.setTimeout(() => resolve(null), 4000),
        ),
      ]);
      if (cancelled) {
        stream?.getTracks().forEach((t) => t.stop());
        void mediaPromise.then((late) =>
          late?.getTracks().forEach((t) => t.stop()),
        );
        return;
      }
      if (!mediaSettled) {
        void mediaPromise.then(async (late) => {
          if (!late) return;
          if (cancelled || endedRef.current) {
            late.getTracks().forEach((t) => t.stop());
            return;
          }
          if (pcRef.current) await swapStreamIntoPc(late, pcRef.current);
          for (const entry of groupPeersRef.current.values()) {
            await swapStreamIntoPc(late, entry.pc);
          }
        });
      }
      if (isGroupJoin) {
        // Joining a running call I was invited to: there is no legacy
        // 1:1 connection for me — the group layer (joinGroupCall +
        // mesh polling above) connects me to everyone in the call.
        // My local stream is picked up by the mesh peers as they are
        // created; peers created before the stream arrived get the
        // tracks swapped in by the poll's next offer cycle via
        // createGroupPeer reading streamRef at creation time, and
        // existing peers get them here.
        for (const entry of groupPeersRef.current.values()) {
          if (stream) {
            for (const track of stream.getTracks()) {
              const sender = entry.pc
                .getSenders()
                .find((s) => s.track?.kind === track.kind);
              if (sender) {
                try {
                  await sender.replaceTrack(track);
                } catch {
                  // keep the old track on this connection
                }
              } else {
                try {
                  entry.pc.addTrack(track, stream);
                } catch {
                  // connection already closed
                }
              }
            }
          }
        }
        sessionStartedRef.current = true;
        setPhase("connecting");
        return;
      }
      if (typeof RTCPeerConnection === "undefined") {
        failSetup(tu("browserNoCalls"));
        return;
      }
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcRef.current = pc;
      if (stream) {
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      }
      // A kind with no track yet still gets a sendrecv transceiver:
      // the other person's picture/voice arrives, and when this
      // phone's camera/microphone shows up late (permission granted
      // after the ring started, retry button) its track swaps in
      // by replaceTrack without renegotiating the call.
      const localKinds = new Set(
        stream?.getTracks().map((t) => t.kind) ?? [],
      );
      if (!localKinds.has("audio")) {
        pc.addTransceiver("audio", { direction: "sendrecv" });
      }
      if (type === "video" && !localKinds.has("video")) {
        pc.addTransceiver("video", { direction: "sendrecv" });
      }
      pc.ontrack = (ev) => {
        const rs = remoteStreamRef.current ?? new MediaStream();
        remoteStreamRef.current = rs;
        if (!rs.getTracks().includes(ev.track)) rs.addTrack(ev.track);
        if (ev.track.kind === "video") setHasRemoteVideo(true);
        setRemoteTick((n) => n + 1);
      };
      pc.onicecandidate = (ev) => {
        if (!ev.candidate) return;
        const payload = JSON.stringify(ev.candidate.toJSON());
        const sid = sessionIdRef.current;
        if (sid) {
          void api
            .sendCallSignal({ token, sessionId: sid, payload })
            .catch(() => {});
        } else {
          pendingIceRef.current.push(payload);
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          setPhase("live");
        } else if (pc.connectionState === "failed") {
          setMediaNote(tu("connFailedNote"));
        }
      };
      try {
        if (incoming) {
          await pc.setRemoteDescription({
            type: "offer",
            sdp: incoming.offerSdp,
          });
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (cancelled) return;
          await api.answerCall({
            token,
            sessionId: incoming.sessionId,
            answerSdp: answer.sdp ?? "",
          });
          sessionStartedRef.current = true;
          flushIce(incoming.sessionId);
          setPhase("connecting");
        } else {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          if (cancelled) return;
          const res = await api.startCall({
            token,
            contactId: contact.id,
            type,
            offerSdp: offer.sdp ?? "",
          });
          if (cancelled) return;
          sessionIdRef.current = res.sessionId;
          sessionStartedRef.current = true;
          setSessionId(res.sessionId);
          flushIce(res.sessionId);
          setPhase("ringing");
        }
      } catch (e) {
        if (cancelled) return;
        failSetup(
          e instanceof Error ? e.message : tu("callStartFail"),
        );
      }
    };
    void setup();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Unmount: leave the session on the server and release the devices.
  useEffect(() => {
    return () => {
      if (!endedRef.current && sessionStartedRef.current && sessionIdRef.current) {
        if (isGroupJoin) {
          // A guest leaving must not end the call for the others.
          void api
            .leaveGroupCall({ token, sessionId: sessionIdRef.current })
            .catch(() => {});
        } else {
          void api
            .endCallSession({ token, sessionId: sessionIdRef.current })
            .catch(() => {});
        }
      }
      pcRef.current?.close();
      pcRef.current = null;
      for (const userId of Array.from(groupPeersRef.current.keys())) {
        closeGroupPeer(userId);
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setupRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------------------------------
  // Signaling poll: fetch the answer SDP and the peer's ICE candidates,
  // and watch for the other side ending the call.
  // ---------------------------------------------------------------------
  useEffect(() => {
    if (!sessionId || isGroupJoin) return;
    let stopped = false;
    const startedAt = Date.now();
    const tick = async () => {
      if (stopped || endedRef.current) return;
      if (
        !isIncoming &&
        phaseRef.current === "ringing" &&
        Date.now() - startedAt > RING_GIVE_UP_MS
      ) {
        finishRef.current("noanswer", true);
        return;
      }
      try {
        const res = await api.pollCallSession({
          token,
          sessionId,
          afterSignalId: lastSignalIdRef.current,
        });
        if (stopped || endedRef.current) return;
        const pc = pcRef.current;
        if (res.answerSdp && !answerAppliedRef.current && pc) {
          answerAppliedRef.current = true;
          try {
            await pc.setRemoteDescription({
              type: "answer",
              sdp: res.answerSdp,
            });
            setPhase((p) => (p === "ringing" ? "connecting" : p));
          } catch {
            answerAppliedRef.current = false;
          }
        }
        for (const sig of res.signals) {
          lastSignalIdRef.current = Math.max(lastSignalIdRef.current, sig.id);
          if (pc) {
            try {
              await pc.addIceCandidate(
                JSON.parse(sig.payload) as RTCIceCandidateInit,
              );
            } catch {
              // a stale candidate is harmless — the rest still connect
            }
          }
        }
        if (res.status === "declined") finishRef.current("declined", false);
        else if (res.status === "missed") finishRef.current("noanswer", false);
        else if (res.status === "ended" || res.status === "cancelled") {
          finishRef.current("ended", false);
        }
      } catch {
        // transient — the next tick retries
      }
    };
    const id = setInterval(() => void tick(), 1000);
    void tick();
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  // Attach the streams to their video elements whenever the layout or
  // the streams change (stage vs. picture-in-picture swap included).
  useEffect(() => {
    if (localVideoRef.current && streamRef.current) {
      localVideoRef.current.srcObject = streamRef.current;
    }
  }, [localTick, showRemoteVideo, cameraOff, isGroupLayout]);
  useEffect(() => {
    if (remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
  }, [remoteTick, showRemoteVideo, isGroupLayout]);

  // Call timer, running only while the call is live.
  useEffect(() => {
    if (phase !== "live") return;
    const id = setInterval(() => {
      secondsRef.current += 1;
      setSeconds(secondsRef.current);
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const toggleCamera = () => {
    const next = !cameraOff;
    setCameraOff(next);
    streamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const flipCamera = async () => {
    const next = facing === "user" ? "environment" : "user";
    setFacing(next);
    facingRef.current = next;
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: next },
        audio: false,
      });
      const track = s.getVideoTracks()[0];
      if (!track) return;
      const local = streamRef.current;
      const pc = pcRef.current;
      const sender = pc
        ?.getSenders()
        .find((sd) => sd.track?.kind === "video");
      if (sender) {
        try {
          await sender.replaceTrack(track);
        } catch {
          // keep sending the old camera
        }
      }
      for (const entry of groupPeersRef.current.values()) {
        const gSender = entry.pc
          .getSenders()
          .find((sd) => sd.track?.kind === "video");
        if (gSender) {
          try {
            await gSender.replaceTrack(track);
          } catch {
            // keep sending the old camera on this connection
          }
        }
      }
      await livePeersRef.current?.replaceVideoTrack(track);
      if (local) {
        local.getVideoTracks().forEach((t) => {
          t.stop();
          local.removeTrack(t);
        });
        local.addTrack(track);
        track.enabled = !cameraOff;
        setMedia({ video: true, audio: local.getAudioTracks().length > 0 });
        setLocalTick((n) => n + 1);
      }
    } catch {
      // flipping failed — the current camera keeps running
    }
  };

  const endCall = () => {
    if (endedRef.current) {
      onClose();
      return;
    }
    finish("ended", true);
  };

  const statusText =
    phase === "ended"
      ? endReason === "declined"
        ? tu("statusDeclined")
        : endReason === "noanswer"
          ? tu("statusNoAnswer")
          : endReason === "error"
            ? tu("statusErrorTitle")
            : tu("statusEnded")
      : phase === "ringing"
        ? sessionId
          ? type === "video"
            ? tu("statusRingingVideo")
            : tu("statusRinging")
          : tu("statusDialing")
        : phase === "connecting"
          ? tu("statusConnecting")
          : formatCallTimer(seconds);

  // Gifts live inside the call: the gift panel is part of this screen,
  // and the conversation is polled while the call runs so a gift either
  // person sends mid-call (from here or from the chat) celebrates with
  // the full-screen effect over the call — like gifts in a TikTok live.
  const [giftOpen, setGiftOpen] = useState(false);
  const [sentName, setSentName] = useState("");

  // Contacts for the add-people panel (same cache key as the chat
  // list). Only fetched while the panel is open.
  const inviteContactsQuery = useQuery({
    queryKey: ["contacts", token],
    queryFn: () => api.listContacts({ token }),
    enabled: addPeopleOpen,
  });
  const inviteToCall = useMutation({
    mutationFn: async (c: Contact) =>
      await api.inviteToCall({
        token,
        sessionId: sessionIdRef.current ?? 0,
        contactId: c.id,
      }),
    onSuccess: (_data, c) => {
      setInviteError("");
      setInviteSentName(c.name);
      // Refresh the invite statuses right away (the 1 s group poll
      // keeps them live afterwards).
      queryClient.invalidateQueries({ queryKey: ["contacts", token] });
    },
    onError: (e) => setInviteError(e.message),
  });
  useEffect(() => {
    if (!inviteSentName) return;
    const id = setTimeout(() => setInviteSentName(""), 5000);
    return () => clearTimeout(id);
  }, [inviteSentName]);
  const messagesQuery = useQuery({
    queryKey: ["messages", token, contact.id],
    queryFn: () =>
      api.listMessages({ token, contactId: contact.id, limit: 200 }),
    refetchInterval: 3000,
    enabled: contact.id > 0,
  });
  const shopQuery = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
  });
  const [fxGift, setFxGift] = useState<GiftDef | null>(null);
  const prevMaxIdRef = useRef<number | null>(null);
  useEffect(() => {
    prevMaxIdRef.current = null;
  }, [contact.id]);
  useEffect(() => {
    if (!messagesQuery.data) return;
    const msgs = messagesQuery.data.messages;
    const maxId = msgs.length ? (msgs[msgs.length - 1]?.id ?? 0) : 0;
    if (prevMaxIdRef.current === null) {
      prevMaxIdRef.current = maxId;
      return;
    }
    if (maxId > prevMaxIdRef.current) {
      const fresh = msgs.filter(
        (m) => m.id > (prevMaxIdRef.current ?? 0) && m.kind === "gift",
      );
      prevMaxIdRef.current = maxId;
      const last = fresh[fresh.length - 1];
      if (last) {
        const def = shopQuery.data?.gifts.find((g) => g.id === last.giftId);
        setFxGift(
          def ?? {
            id: last.giftId ?? "darcek",
            name: last.giftName ?? tu("giftWord"),
            icon: last.giftIcon ?? "gift",
            coins: last.giftCoins ?? 0,
            eurCents: null,
            ownerShareEurCents: null,
            color: "#F43F8E",
            bg: "#FDE7F0",
          },
        );
      }
    }
  }, [messagesQuery.data, shopQuery.data]);

  // The duel in this live broadcast, and which side of it I am on:
  // my own user id comes from the server (see myUserId above).
  const duel = liveBroadcast?.duel ?? null;
  const myLiveUserId = myUserId;
  const duelChallengedMe =
    duel?.status === "pending" && duel.opponentUserId === myLiveUserId;
  const duelProposedByMe =
    duel?.status === "pending" && duel.challengerUserId === myLiveUserId;
  // The live proposal, and which side of it I am on. The consent
  // is sent only by the person who called first, so on THIS phone
  // the side is known locally and cannot be confused: the phone
  // the call came in on (isIncoming) is the one that must agree
  // and gets the big "Súhlasím" button, the phone that called out
  // waits for the answer. The server user ids are kept as a second
  // signal, but they no longer decide alone — when they did, the
  // second phone could show the sender's own waiting message
  // ("Poslal si … súhlas") with no "Súhlasím" button at all.
  const myProposalUserId = myUserId;
  const liveChallengedMe =
    !liveBroadcast &&
    liveProposal?.status === "pending" &&
    (isIncoming || liveProposal.partnerUserId === myProposalUserId);
  const liveProposedByMe =
    !liveBroadcast &&
    liveProposal?.status === "pending" &&
    !isIncoming &&
    liveProposal.partnerUserId !== myProposalUserId;
  const liveConsentedForMe =
    !liveBroadcast &&
    liveProposal?.status === "consented" &&
    !isIncoming;
  const liveConsentedByMe =
    !liveBroadcast &&
    liveProposal?.status === "consented" &&
    (isIncoming || liveProposal.partnerUserId === myProposalUserId);
  const liveActionBtn =
    "flex h-11 items-center gap-1.5 rounded-full px-5 font-extrabold shadow-md";
  const callBtnSize = "h-14 w-14";
  const duelActive = duel?.status === "active";
  // The live screen is ALWAYS the clean picture for as long as
  // the broadcast runs, laid out like a TikTok duel: the two
  // broadcasters stand side by side in the TOP HALF of the
  // screen only (never divided over the whole display), the
  // bottom half belongs to the chat, and a duel adds only the
  // slim score strip at the top. Opening the gift section, the duel picker or the invite
  // panel lays that one panel over the picture — the old stack
  // with the big red card, the profiles and the big buttons
  // underneath it is gone and cannot reappear.
  const liveClean = liveBroadcast != null;
  // Side by side in the top half like a TikTok battle for the
  // whole broadcast, even while one camera is off (that quarter
  // then shows the person's avatar): the host on the left, the
  // partner on the right, and while a duel runs the challenger
  // on the left and the opponent on the right, matching the
  // score strip. The bottom half stays free for the chat.
  const liveSplit = liveClean && type === "video" && !isGroupLayout;
  const iAmHost =
    liveBroadcast != null &&
    (myLiveUserId != null
      ? liveBroadcast.hostUserId === myLiveUserId
      : isCaller);
  const localOnLeft =
    duelActive && duel
      ? myLiveUserId != null && duel.challengerUserId === myLiveUserId
      : iAmHost;
  const myLivePerson = liveBroadcast
    ? iAmHost
      ? {
          name: liveBroadcast.hostName,
          color: liveBroadcast.hostColor,
          photoUrl: liveBroadcast.hostPhotoUrl,
        }
      : {
          name: liveBroadcast.partnerName,
          color: liveBroadcast.partnerColor,
          photoUrl: liveBroadcast.partnerPhotoUrl,
        }
    : null;
  // The moment live starts (the other person has consented and the
  // call has switched), the screen clears to just the broadcasters.
  useEffect(() => {
    const id = liveBroadcast?.id ?? null;
    if (id != null && prevLiveIdRef.current !== id) {
      setLiveMenuOpen(false);
    }
    prevLiveIdRef.current = id;
  }, [liveBroadcast?.id]);
  // The same the moment a duel starts.
  useEffect(() => {
    const id = duelActive && duel ? duel.id : null;
    if (id != null && prevDuelActiveIdRef.current !== id) {
      setLiveMenuOpen(false);
    }
    prevDuelActiveIdRef.current = id;
  }, [duelActive, duel]);
  // A duel proposal sent to me closes the Menu by itself, so its
  // Súhlasím / Nesúhlasím pill is never hidden under the panel.
  useEffect(() => {
    if (duelChallengedMe) setLiveMenuOpen(false);
  }, [duelChallengedMe]);
  // A chat gift that arrives during the live does not cover the
  // clean screen with the chat effect; gifts sent in the live
  // itself play their own full-screen LiveGiftEffect instead.
  useEffect(() => {
    if (liveClean && fxGift) setFxGift(null);
  }, [liveClean, fxGift]);
  // Tapping the picture itself closes the Menu, so the screen is
  // empty again with just the broadcasters on it.
  const closeLiveMenuOnTap = (e: { target: EventTarget | null }) => {
    if (!liveBroadcast) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, input, textarea, a")) return;
    setLiveMenuOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-[94] flex flex-col text-white"
      style={{
        background:
          "linear-gradient(160deg,#141A33 0%,#1D1440 55%,#33102E 100%)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label={
        type === "video"
          ? tu("videoCallWithAria", { name: contact.name })
          : tu("voiceCallWithAria", { name: contact.name })
      }
    >
      {/* Main stage — Messenger layout. With two people: the other
          person's live picture fills the WHOLE screen and my own
          picture is the small window at the top. Before their picture
          arrives (and while ringing) my camera fills the stage, and
          with no camera at all the contact's avatar is shown. Once an
          invited person accepts and joins (three or more of us), the
          stage becomes an equal grid where everyone sees everyone. */}
      {/* While live the two broadcasters stand side by side in
          the top half of the stage, TikTok-battle style; the
          bottom half is the chat's, with the duel score strip
          over the top of the picture. */}
      <div
        onClick={closeLiveMenuOnTap}
        className="relative min-h-0 flex-1 overflow-hidden"
      >
        {isGroupLayout && type === "video" ? (
          <div
            className={`absolute inset-0 grid ${
              liveClean ? "gap-px" : "gap-2 p-3 pt-safe"
            } ${
              groupParticipants.length <= 2
                ? "grid-cols-1"
                : groupParticipants.length === 3
                  ? "grid-cols-1 grid-rows-3 sm:grid-cols-2 sm:grid-rows-2"
                  : groupParticipants.length === 4
                    ? "grid-cols-2 grid-rows-2"
                    : "grid-cols-2 sm:grid-cols-3"
            }`}
          >
            {/* My own tile — an equal participant like everyone else. */}
            <div
              className={`relative min-h-0 overflow-hidden bg-black/40 ${
                liveClean ? "" : "rounded-3xl"
              }`}
            >
              {media.video && !cameraOff ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  aria-label={tu("yourCameraAria")}
                  className="absolute inset-0 h-full w-full object-cover"
                  style={
                    facing === "user"
                      ? { transform: "scaleX(-1)" }
                      : undefined
                  }
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                  <p className="flex items-center gap-1.5 font-semibold text-white/60">
                    <VideoOff size={18} /> {tu("cameraOffLabel")}
                  </p>
                </div>
              )}
              {media.video && !cameraOff && !liveClean && (
                <div className="live-video-frame" aria-hidden="true" />
              )}
              {!liveClean && (
                <span className="absolute bottom-2 left-2 rounded-full bg-black/50 px-2.5 py-1 text-xs font-extrabold">
                  {tu("youLabel")}
                  {muted ? tu("micOffSuffix") : ""}
                </span>
              )}
            </div>
            {otherParticipants.map((p) => {
              const isLegacy = p.userId === legacyPeerId;
              const gStream =
                groupRemoteStreamsRef.current.get(p.userId) ?? null;
              const hasVideo =
                isLegacy
                  ? hasRemoteVideo
                  : gStream != null && gStream.getVideoTracks().length > 0;
              return (
                <div
                  key={p.userId}
                  className={`relative min-h-0 overflow-hidden bg-black/40 ${
                    liveClean ? "" : "rounded-3xl"
                  }`}
                >
                  {isLegacy ? (
                    <video
                      ref={remoteVideoRef}
                      autoPlay
                      playsInline
                      aria-label={tu("peerCameraAria", { name: p.userName })}
                      className={
                        hasRemoteVideo
                          ? "absolute inset-0 h-full w-full object-cover"
                          : "pointer-events-none absolute h-px w-px opacity-0"
                      }
                    />
                  ) : gStream ? (
                    <GroupPeerVideo
                      stream={gStream}
                      tick={groupRemoteTick}
                      label={tu("peerCameraAria", { name: p.userName })}
                    />
                  ) : null}
                  {!hasVideo && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                      <Avatar
                        name={p.userName}
                        color={p.color}
                        size={64}
                        photoUrl={p.photoUrl}
                      />
                      <p className="mt-2 font-semibold text-white/60">
                        {tu("connectingWord")}
                      </p>
                    </div>
                  )}
                  {hasVideo && !liveClean && (
                    <div className="live-video-frame" aria-hidden="true" />
                  )}
                  {!liveClean && (
                    <span className="absolute bottom-2 left-2 max-w-[85%] truncate rounded-full bg-black/50 px-2.5 py-1 text-xs font-extrabold">
                      {p.userName}
                    </span>
                  )}
                </div>
              );
            })}
            {/* Hidden audio sink for the legacy peer in a voice-less
                grid edge case is unnecessary: video tiles play audio. */}
          </div>
        ) : (
          <>
        {liveSplit && (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2"
            style={{
              background:
                "radial-gradient(560px 320px at 50% 0%, rgba(255,0,80,0.16), rgba(255,0,80,0) 62%), linear-gradient(180deg, rgba(10,12,34,0.25), rgba(5,6,20,0.72))",
            }}
            aria-hidden="true"
          />
        )}
        {type === "video" && (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            aria-label={tu("peerCameraAria", { name: contact.name })}
            className={
              liveSplit
                ? `absolute top-0 h-1/2 w-1/2 object-cover ${
                    localOnLeft ? "right-0" : "left-0"
                  } ${hasRemoteVideo ? "" : "opacity-0"}`
                : showRemoteVideo
                  ? "absolute inset-0 h-full w-full object-cover"
                  : "pointer-events-none absolute h-px w-px opacity-0"
            }
          />
        )}
        {type === "voice" && (
          // Voice call: the remote stream still needs an element to
          // play its audio through.
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            aria-hidden="true"
            className="pointer-events-none absolute h-px w-px opacity-0"
          />
        )}
        {type === "video" && (
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            aria-label={tu("yourCameraAria")}
            className={
              liveSplit
                ? `absolute top-0 h-1/2 w-1/2 object-cover ${
                    localOnLeft ? "left-0" : "right-0"
                  } ${cameraOff || !media.video ? "opacity-0" : ""}`
                : showRemoteVideo
                  ? `absolute right-3 top-[4.5rem] z-10 h-40 w-28 rounded-3xl border-2 border-[#ffd23f] object-cover shadow-[0_0_16px_rgba(255,210,63,0.65)] ${
                      cameraOff || !media.video ? "hidden" : ""
                    }`
                : `absolute inset-0 h-full w-full object-cover ${
                    cameraOff || !media.video ? "hidden" : ""
                  }`
            }
            style={
              facing === "user" ? { transform: "scaleX(-1)" } : undefined
            }
          />
        )}
        {/* A broadcaster whose camera is off still owns their
            quarter of the live screen: just their avatar and
            name in the middle of it, nothing else. */}
        {liveSplit && !hasRemoteVideo && (
          <div
            className={`absolute top-0 flex h-1/2 w-1/2 flex-col items-center justify-center gap-2 bg-black/35 px-3 text-center ${
              localOnLeft ? "right-0" : "left-0"
            }`}
          >
            <Avatar
              name={contact.name}
              color={contact.color}
              size={72}
              photoUrl={contact.photoUrl}
            />
            <p className="max-w-full truncate font-extrabold">
              {contact.name}
            </p>
          </div>
        )}
        {liveSplit && (cameraOff || !media.video) && myLivePerson && (
          <div
            className={`absolute top-0 flex h-1/2 w-1/2 flex-col items-center justify-center gap-2 bg-black/35 px-3 text-center ${
              localOnLeft ? "left-0" : "right-0"
            }`}
          >
            <Avatar
              name={myLivePerson.name}
              color={myLivePerson.color}
              size={72}
              photoUrl={myLivePerson.photoUrl}
            />
            <p className="max-w-full truncate font-extrabold">
              {myLivePerson.name}
            </p>
          </div>
        )}
        {showRemoteVideo && media.video && !cameraOff && !liveClean && (
          <span className="absolute right-3 top-[14.75rem] z-10 w-28 text-center text-[11px] font-extrabold text-white/85 [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
            {tu("youLabel")}
          </span>
        )}
        {/* Beside my own profile window: the caller sends the live
            consent from here and, once the other person confirms
            it, switches the video call to live from here too. */}
        {type === "video" &&
          !isGroupJoin &&
          phase === "live" &&
          isCaller &&
          !liveBroadcast &&
          liveProposal?.status !== "pending" && (
            <button
              type="button"
              disabled={liveBusy}
              onClick={() =>
                void (liveConsentedForMe
                  ? startConsentedLive()
                  : switchToLive())
              }
              aria-label={
                liveConsentedForMe
                  ? tu("switchToLive")
                  : tu("liveSendConsent")
              }
              className={`absolute right-3 z-20 flex w-28 items-center justify-center gap-1 rounded-full px-2 py-2 text-center text-[13px] font-extrabold leading-tight text-white shadow-lg disabled:opacity-60 ${
                showRemoteVideo ? "top-[16rem]" : "top-20"
              } ${liveConsentedForMe ? "bg-red-600 ring-2 ring-white" : "bg-red-600/90"}`}
            >
              <Radio size={15} className="shrink-0" />
              {liveConsentedForMe
                ? tu("liveSwitchShort")
                : tu("liveSendConsent")}
            </button>
          )}
        {/* Beautiful frame around the live camera picture: shown only
            while a camera is on and broadcasting (the other person's
            picture, or my own before theirs arrives). */}
        {anyStageVideo && !liveClean && (
          <div
            className="live-video-frame live-video-frame-stage"
            aria-hidden="true"
          />
        )}
        {liveSplit && (
          <>
            <div
              className="pointer-events-none absolute left-1/2 top-0 z-[5] h-1/2 w-px bg-white/30"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-x-0 top-1/2 z-[5] h-px bg-white/25"
              aria-hidden="true"
            />
          </>
        )}
        {type === "video" &&
          !liveClean &&
          !cameraOff &&
          !media.video &&
          !mediaError &&
          !showRemoteVideo && (
            // Camera is still starting: dark stage with a hint, so the
            // call never opens on an unexplained empty box.
            <div className="absolute inset-0 flex items-center justify-center bg-black/40">
              <p className="px-6 text-center font-semibold text-white/70">
                {tu("startingCamera")}
              </p>
            </div>
          )}

        {anyStageVideo && !liveClean && (
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-32"
            style={{
              background:
                "linear-gradient(180deg, rgba(5,6,20,0.55), rgba(5,6,20,0))",
            }}
          />
        )}

        {!liveClean && (
        <div className="relative flex h-full flex-col items-center justify-center px-6 pt-safe">
          {stageChip ? (
            <div className="absolute inset-x-0 top-0 flex flex-col items-center px-6 pt-safe">
              <div className="mt-3 flex items-center gap-2.5 rounded-full bg-black/35 py-1.5 pl-1.5 pr-4">
                <Avatar name={contact.name} color={contact.color} size={34} photoUrl={contact.photoUrl} />
                <span className="max-w-44 truncate font-extrabold">
                  {isGroupLayout
                    ? tu("groupCallTitle")
                    : contact.name}
                </span>
                {isGroupLayout && (
                  <span className="flex items-center gap-1 font-semibold text-white/75">
                    <Users size={15} /> {groupParticipants.length}
                  </span>
                )}
                <span className="font-semibold text-white/75">
                  {statusText}
                </span>
              </div>
            </div>
          ) : (
            <>
              <div className="relative flex items-center justify-center">
                {phase === "ringing" && (
                  <>
                    <span className="call-pulse-ring absolute h-28 w-28 rounded-full bg-white/25" />
                    <span
                      className="call-pulse-ring absolute h-28 w-28 rounded-full bg-white/15"
                      style={{ animationDelay: "0.55s" }}
                    />
                  </>
                )}
                <Avatar name={contact.name} color={contact.color} size={112} photoUrl={contact.photoUrl} />
              </div>
              <p className="mt-5 text-2xl font-black">{contact.name}</p>
              <p className="mt-1 font-semibold text-white/70">{statusText}</p>
              {phase === "live" && type === "video" && !hasRemoteVideo && (
                <p className="mt-3 font-semibold text-white/60">
                  {tu("otherCameraOff")}
                </p>
              )}
              {type === "video" && cameraOff && (
                <p className="mt-3 flex items-center gap-1.5 font-semibold text-white/60">
                  <VideoOff size={18} /> {tu("cameraOffLabel")}
                </p>
              )}
            </>
          )}

          {mediaNote && !mediaError && phase !== "ended" && !liveClean && (
            <p
              className={`max-w-sm rounded-2xl px-4 py-2.5 text-center text-sm font-semibold text-amber-200 ${
                stageChip ? "absolute bottom-44 bg-black/45" : "mt-4 bg-white/10"
              }`}
            >
              {mediaNote}
            </p>
          )}
          {mediaError && phase !== "ended" && (
            <div
              className={`max-w-sm rounded-2xl px-4 py-3 text-center ${
                stageChip ? "absolute bottom-44 bg-black/55" : "mt-4 bg-white/10"
              }`}
            >
              <p className="text-sm font-semibold text-amber-200">
                {mediaError}
              </p>
              <button
                type="button"
                onClick={() => void retryMedia()}
                className="mt-2.5 rounded-full bg-white px-5 py-2 font-extrabold text-black"
              >
                {tu("tryAgain")}
              </button>
            </div>
          )}
          {phase === "ended" && endReason === "error" && endError && (
            <div
              className={`max-w-sm rounded-2xl px-4 py-3 text-center ${
                stageChip ? "absolute bottom-44 bg-black/55" : "mt-4 bg-white/10"
              }`}
            >
              <p className="text-sm font-semibold text-amber-200">
                {endError}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2.5 rounded-full bg-white px-5 py-2 font-extrabold text-black"
              >
                {t("close")}
              </button>
            </div>
          )}
        </div>
        )}
        </>
        )}
      </div>

      {/* The clean live screen itself: only the broadcasters stand
          on it. A duel adds the slim TikTok-style score strip at
          the top; chat and gifts stay at the bottom (below). No
          header, red card, profiles or big buttons stand over the
          picture at any point of the broadcast. */}
      {liveClean && duel && (duelActive || duel.status === "finished") && (
        <LiveDuelStrip duel={duel} />
      )}
      {/* In the duel's last second, as the two timer lines meet in
          the middle, the beautiful fireworks explode directly in
          the winner's window — whichever half of the top picture
          is his on this phone. */}
      {liveClean && duel && duelActive && <DuelStartIntro duel={duel} />}
      {liveClean && duel && (duelActive || duel.status === "finished") && (
        <DuelWinnerFireworks
          duel={duel}
          sideForWinner={(winnerUserId) =>
            myLiveUserId != null && winnerUserId === myLiveUserId
              ? localOnLeft
                ? "left"
                : "right"
              : localOnLeft
                ? "right"
                : "left"
          }
        />
      )}

      {/* Choosing the duel time stands at the VERY TOP of the live
          screen, where the countdown will run: one tap on
          5 / 10 / 15 / 20 minút proposes that limit and the other
          person accepts it in their pill — only then does the
          duel start. EITHER of the two broadcasters can propose
          it from here (and from the Menu), not only the person
          who called first. It shows whenever no duel is waiting or
          running (under the winner strip after a finished duel,
          so the next duel can be agreed right away); the rest of
          the clean live screen stays exactly as it was. */}
      {liveClean &&
        duel?.status !== "pending" &&
        duel?.status !== "active" && (
          <div
            className={`absolute inset-x-3 top-safe z-30 flex items-center gap-1.5 rounded-2xl bg-black/55 px-2.5 py-1.5 shadow-xl ${
              duel?.status === "finished" ? "mt-[4.9rem]" : "mt-1.5"
            }`}
            role="group"
            aria-label={tu("duelPickTime")}
          >
            <span className="flex shrink-0 items-center gap-1 text-xs font-black leading-tight text-white">
              <Swords size={15} className="shrink-0 text-amber-300" />
              {tu("duelPickTime")}
            </span>
            {([5, 10, 15, 20] as const).map((minutes) => (
              <button
                key={minutes}
                type="button"
                disabled={duelBusy}
                onClick={() => void proposeDuel(minutes)}
                aria-label={tu("duelProposeAria", { minutes })}
                className="h-9 min-w-0 flex-1 rounded-full bg-amber-400 px-1 text-sm font-black text-black shadow disabled:opacity-60"
              >
                {minutes} min
              </button>
            ))}
          </div>
        )}

      {/* Guests in the window (okienko): a row of small windows
          just under the broadcasters' top half, in the chat half,
          so they never cover the two duel pictures. */}
      {liveBroadcast &&
        liveParticipants.some((p) => p.role === "guest") && (
          <div
            className={`absolute left-3 z-10 flex max-w-[calc(100%-1.5rem)] gap-2 overflow-x-auto ${
              liveSplit
                ? "top-[calc(50%+0.75rem)]"
                : duelActive || duel?.status === "finished"
                  ? "top-[calc(env(safe-area-inset-top,0px)+5.75rem)]"
                  : "top-[calc(env(safe-area-inset-top,0px)+0.75rem)]"
            }`}
          >
            {liveParticipants
              .filter((p) => p.role === "guest")
              .map((p) => {
                const gStream = liveStreamsRef.current.get(p.userId);
                return (
                  <div
                    key={p.userId}
                    className="relative h-20 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-red-500 bg-black shadow-lg"
                  >
                    {gStream ? (
                      <GroupPeerVideo
                        stream={gStream}
                        tick={0}
                        label={tu("peerCameraAria", { name: p.name ?? "" })}
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Avatar
                          name={p.name ?? ""}
                          color={p.color}
                          size={40}
                          photoUrl={p.photoUrl}
                        />
                      </div>
                    )}
                    <span className="absolute bottom-1 left-1 max-w-[90%] truncate rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-extrabold text-white">
                      {p.name}
                    </span>
                  </div>
                );
              })}
          </div>
        )}

      {/* The second half of the screen, under our two pictures:
          people write comments here and send likes with the
          heart, in a duel and in a plain live alike. Guest
          windows stand at the top of this half, so the comments
          start under them. */}
      {liveBroadcast && (
        <LiveCommentsAndLikes
          comments={liveComments}
          likeCount={liveLikes.likeCount}
          hearts={liveLikes.hearts}
          onLike={() => liveLikes.sendLike(liveBroadcast.id)}
          topClass={
            liveSplit &&
            liveParticipants.some((p) => p.role === "guest")
              ? "top-[calc(50%+6rem)]"
              : "top-1/2"
          }
        />
      )}

      {/* A duel proposed to me waits for my answer in one slim
          pill above the chat row — never a card over the picture. */}
      {liveClean && duelChallengedMe && duel && (
        <div className="absolute inset-x-3 top-[calc(50%+0.75rem)] z-30 flex justify-center">
          <div className="flex w-full max-w-md items-center gap-2 rounded-3xl bg-amber-400 px-3 py-2 text-black shadow-xl">
            <Swords size={18} className="shrink-0" />
            <p className="min-w-0 flex-1 text-sm font-extrabold leading-tight">
              {tu("duelChallengeText", {
                name: duel.challengerName,
                minutes: duel.durationMinutes,
              })}
            </p>
            <button
              type="button"
              disabled={duelBusy}
              onClick={() => void respondDuel(true)}
              aria-label={tu("duelAccept")}
              className="h-10 shrink-0 rounded-full bg-green-600 px-4 text-sm font-extrabold text-white shadow disabled:opacity-60"
            >
              {tu("duelAccept")}
            </button>
            <button
              type="button"
              disabled={duelBusy}
              onClick={() => void respondDuel(false)}
              aria-label={tu("declineWord")}
              className="h-10 shrink-0 rounded-full bg-black/15 px-3 text-sm font-extrabold text-black disabled:opacity-60"
            >
              {tu("declineWord")}
            </button>
          </div>
        </div>
      )}
      {liveClean && duelProposedByMe && duel && (
        <div className="absolute inset-x-3 top-[calc(50%+0.75rem)] z-30 flex justify-center">
          <div className="flex max-w-md items-center gap-2 rounded-full bg-black/60 py-1.5 pl-4 pr-1.5 text-white">
            <p className="min-w-0 text-sm font-bold leading-tight">
              {tu("duelWaitingText", {
                minutes: duel.durationMinutes,
                name: duel.opponentName,
              })}
            </p>
            <button
              type="button"
              disabled={duelBusy}
              onClick={() => void cancelDuel()}
              aria-label={tu("duelCancelProposal")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white disabled:opacity-60"
            >
              <X size={17} />
            </button>
          </div>
        </div>
      )}

      {/* An error during live is one small pill above the chat
          row that can be dismissed — the picture stays empty. */}
      {liveClean && liveError && (
        <div className="absolute inset-x-3 top-[calc(50%+0.75rem)] z-30 flex justify-center">
          <div className="flex max-w-md items-center gap-2 rounded-full bg-black/65 py-1.5 pl-4 pr-1.5 text-white">
            <p className="min-w-0 text-sm font-bold leading-tight text-red-200">
              {liveError}
            </p>
            <button
              type="button"
              onClick={() => setLiveError("")}
              aria-label={t("close")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
            >
              <X size={17} />
            </button>
          </div>
        </div>
      )}
      {liveClean && mediaError && phase !== "ended" && (
        <div className="absolute inset-x-3 top-[calc(50%+0.75rem)] z-30 flex justify-center">
          <div className="flex max-w-md items-center gap-2 rounded-3xl bg-black/65 px-4 py-2 text-white">
            <p className="min-w-0 text-sm font-semibold leading-tight text-amber-200">
              {mediaError}
            </p>
            <button
              type="button"
              onClick={() => void retryMedia()}
              className="h-10 shrink-0 rounded-full bg-white px-4 text-sm font-extrabold text-black"
            >
              {tu("tryAgain")}
            </button>
          </div>
        </div>
      )}

      {/* The one Menu of the live screen: Darčeky, Pozvať
          priateľa, Prepnúť späť na videohovor, Duel and the call
          controls all live in here, opened by the single Menu
          button in the bottom row. Nothing of it stands on the
          picture while the Menu is closed. */}
      {liveClean && liveMenuOpen && (
        <div
          className="absolute inset-x-3 bottom-28 z-30 rounded-[28px] p-3 shadow-2xl"
          style={{
            background:
              "linear-gradient(160deg, rgba(22,56,107,0.97) 0%, rgba(15,42,82,0.97) 55%, rgba(10,28,58,0.97) 100%)",
            border: "1px solid rgba(255,210,63,0.65)",
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,0.35), 0 24px 60px rgba(0,0,0,0.55), 0 0 32px rgba(255,190,0,0.28)",
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <div className="mb-2 flex items-center gap-2">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#4a3200]"
              style={{
                background:
                  "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)",
              }}
            >
              <MenuIcon size={18} />
            </span>
            <h2 className="min-w-0 flex-1 text-lg font-black text-white">
              Menu
            </h2>
            <button
              type="button"
              onClick={() => setLiveMenuOpen(false)}
              aria-label={t("close")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
            >
              <X size={19} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2 flex h-12 items-center gap-2 rounded-2xl bg-cyan-400/15 px-3 text-sm font-extrabold text-white">
              <Diamond size={19} className="shrink-0 text-cyan-300" />
              <span className="min-w-0 flex-1 leading-tight">
                {tu("liveBriliantyMenu")}
              </span>
              {shopQuery.data && (
                <span className="shrink-0 tabular-nums text-cyan-200">
                  {tu("duelBrilianty", {
                    count: formatBrilianty(shopQuery.data.balanceCoins),
                  })}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setSentName("");
                setLiveMenuOpen(false);
                setGiftOpen(true);
              }}
              aria-label={tu("openGiftsCallAria", { name: contact.name })}
              className="flex h-12 items-center gap-2 rounded-2xl px-3 text-left text-sm font-extrabold text-white"
              style={{ background: "var(--gift)" }}
            >
              <Gift size={19} className="shrink-0" />
              {tu("hGiftsWord")}
            </button>
            <button
              type="button"
              onClick={() => {
                setInviteError("");
                setLiveMenuOpen(false);
                setAddPeopleOpen(true);
              }}
              aria-label={tu("addPeopleAria")}
              className="flex h-12 items-center gap-2 rounded-2xl bg-white/12 px-3 text-left text-sm font-extrabold text-white"
            >
              <UserPlus size={19} className="shrink-0" />
              {tu("addPeople")}
            </button>
            {duel?.status !== "pending" && (
              <button
                type="button"
                disabled={duelBusy}
                onClick={() => {
                  setLiveMenuOpen(false);
                  if (duelActive) void endDuel();
                  else {
                    setLiveError("");
                    setDuelPickerOpen(true);
                  }
                }}
                aria-label={
                  duelActive
                    ? tu("duelEndEarly")
                    : duel?.status === "finished"
                      ? tu("duelNew")
                      : tu("duelTitle")
                }
                className="flex h-12 items-center gap-2 rounded-2xl bg-amber-400 px-3 text-left text-sm font-extrabold text-black disabled:opacity-60"
              >
                <Swords size={19} className="shrink-0" />
                {duelActive
                  ? tu("duelEndEarly")
                  : duel?.status === "finished"
                    ? tu("duelNew")
                    : tu("duelBtn")}
              </button>
            )}
            {type === "video" && (
              <button
                type="button"
                onClick={() => void flipCamera()}
                aria-label={tu("flipCameraAria")}
                className="flex h-12 items-center gap-2 rounded-2xl bg-white/12 px-3 text-left text-sm font-extrabold text-white"
              >
                <RefreshCcw size={19} className="shrink-0" />
                {tu("flipCameraAria")}
              </button>
            )}
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? tu("muteOnAria") : tu("muteOffAria")}
              aria-pressed={muted}
              className={`flex h-12 items-center gap-2 rounded-2xl px-3 text-left text-sm font-extrabold ${
                muted ? "bg-white text-black" : "bg-white/12 text-white"
              }`}
            >
              {muted ? (
                <MicOff size={19} className="shrink-0" />
              ) : (
                <Mic size={19} className="shrink-0" />
              )}
              {muted ? tu("muteOnAria") : tu("muteOffAria")}
            </button>
            {type === "video" && (
              <button
                type="button"
                onClick={toggleCamera}
                aria-label={
                  cameraOff ? tu("cameraOnAria") : tu("cameraOffAria")
                }
                aria-pressed={cameraOff}
                className={`flex h-12 items-center gap-2 rounded-2xl px-3 text-left text-sm font-extrabold ${
                  cameraOff ? "bg-white text-black" : "bg-white/12 text-white"
                }`}
              >
                {cameraOff ? (
                  <VideoOff size={19} className="shrink-0" />
                ) : (
                  <Video size={19} className="shrink-0" />
                )}
                {cameraOff ? tu("cameraOnAria") : tu("cameraOffAria")}
              </button>
            )}
            <button
              type="button"
              disabled={liveBusy}
              onClick={() => {
                setLiveMenuOpen(false);
                void switchBackToCall();
              }}
              aria-label={tu("switchBackToCall")}
              className="col-span-2 flex h-12 items-center justify-center gap-2 rounded-2xl bg-white px-3 text-sm font-extrabold text-red-700 disabled:opacity-60"
            >
              <Radio size={19} className="shrink-0" />
              {tu("switchBackToCall")}
            </button>
            <button
              type="button"
              onClick={endCall}
              aria-label={tu("endCallAria")}
              className="col-span-2 flex h-12 items-center justify-center gap-2 rounded-2xl bg-red-600 px-3 text-sm font-extrabold text-white"
            >
              <PhoneOff size={19} className="shrink-0" />
              {tu("endCallAria")}
            </button>
          </div>
        </div>
      )}

      {/* Chat and the one Menu button at the bottom of the live
          screen: write a comment, send it, or open the Menu —
          under the broadcasters' top half of the screen. The Menu
          button is a centimetre longer and bigger than a plain
          button, so it is easy to hit with a thumb. */}
      {liveClean && (
        <div
          className="absolute inset-x-0 bottom-0 z-20 flex items-center gap-2 px-3 pt-6 pb-host-safe"
          style={{
            background:
              "linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,0.55))",
          }}
        >
          <input
            {...FIELDS.sendLiveComment.body}
            value={liveCommentDraft}
            onChange={(e) => setLiveCommentDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void sendLiveChatComment();
            }}
            placeholder={tu("liveCommentPh")}
            aria-label={tu("liveCommentPh")}
            className="min-w-0 flex-1 rounded-full bg-black/45 px-4 py-2 font-semibold text-white outline-none placeholder:text-white/70"
          />
          <button
            type="button"
            disabled={!liveCommentDraft.trim() || liveCommentBusy}
            onClick={() => void sendLiveChatComment()}
            aria-label={tu("send")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-600 text-white disabled:opacity-50"
          >
            <Send size={18} />
          </button>
          <button
            type="button"
            onClick={() => setLiveMenuOpen((v) => !v)}
            aria-label="Menu"
            aria-expanded={liveMenuOpen}
            className="flex h-14 min-w-[8.5rem] shrink-0 items-center justify-center gap-2 rounded-full px-5 text-base font-black text-white"
            style={{
              background:
                "linear-gradient(135deg,#ff2a4d,#ff0033 45%,#d6002b)",
              border: "2px solid #ffd700",
              boxShadow:
                "inset 0 1px 0 rgba(255,255,255,0.55), 0 10px 24px rgba(120,0,20,0.45), 0 0 18px rgba(255,0,51,0.75), 0 0 22px rgba(255,215,0,0.85)",
            }}
          >
            <MenuIcon size={20} className="shrink-0" />
            <span className="leading-none">Menu</span>
          </button>
        </div>
      )}

      {/* The live consent on the phone it was sent to: a big card
          in the middle of the screen with a big "Súhlasím" button
          (and "Nesúhlasím" beside it), so the person who was
          called can always see and tap it. It stays until they
          answer or the request expires. */}
      {liveChallengedMe && liveProposal && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-4">
          <div
            role="alertdialog"
            aria-label={tu("liveAccept")}
            className="pointer-events-auto flex w-full max-w-md flex-col items-center gap-3 rounded-3xl bg-red-600 px-5 py-5 text-center text-white shadow-2xl ring-2 ring-white"
          >
            <p className="flex items-center gap-2 text-base font-extrabold leading-snug">
              <Radio size={22} className="shrink-0" />
              {tu("liveChallengeText", { name: liveProposal.proposerName })}
            </p>
            {liveError && (
              <p className="rounded-full bg-black/35 px-4 py-2 text-sm font-bold text-red-100">
                {liveError}
              </p>
            )}
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                disabled={liveBusy}
                onClick={() => void respondLive(true)}
                aria-label={tu("liveAccept")}
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-full bg-white px-6 text-lg font-black text-red-700 shadow disabled:opacity-60"
              >
                <Check size={22} /> {tu("liveAccept")}
              </button>
              <button
                type="button"
                disabled={liveBusy}
                onClick={() => void respondLive(false)}
                aria-label={tu("liveDecline")}
                className="h-14 flex-1 rounded-full bg-black/30 px-6 text-lg font-extrabold text-white disabled:opacity-60"
              >
                {tu("liveDecline")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Controls of the plain video call (never while live — the
          live screen above holds only the broadcasters, the chat
          row and the one Menu button): the gift button row sits
          above the round call buttons. The block is positioned
          (relative z-20) on purpose: with video it overlaps the
          stage (-mt-36), and an unpositioned block would be
          painted UNDER the stage's full-screen video.
          pb-host-safe lifts the whole block clear of the host
          app's bottom bar as well as the device safe area. */}
      {!liveClean && (
      <div
        className={`relative z-20 flex flex-col items-center gap-3 px-6 pt-2 pb-host-safe ${
          anyStageVideo ? "-mt-36" : ""
        }`}
      >
        {sentName && (
          <p className="flex max-w-sm items-center gap-1.5 rounded-full bg-black/55 px-4 py-2 text-center text-sm font-bold text-white">
            <Check size={16} />{" "}
            {tu("giftSentInCall", { gift: sentName, name: contact.name })}
          </p>
        )}
        {inviteSentName && (
          <p className="flex max-w-sm items-center gap-1.5 rounded-full bg-black/55 px-4 py-2 text-center text-sm font-bold text-white">
            <Check size={16} />{" "}
            {tu("inviteSentNote", { name: inviteSentName })}
          </p>
        )}
        {liveError && !liveChallengedMe && (
          <p className="max-w-sm rounded-full bg-black/55 px-4 py-2 text-center text-sm font-bold text-red-200">
            {liveError}
          </p>
        )}
        {/* Agreeing to go live is asked in the overlay card in the
            middle of the screen (above), never buried in this
            controls stack where its buttons could be missed. */}
        {liveProposedByMe && liveProposal && (
          <div className="flex max-w-md flex-wrap items-center justify-center gap-2">
            <p className="rounded-full bg-black/55 px-4 py-2 text-center text-sm font-bold text-white">
              {tu("liveWaitingText", { name: liveProposal.partnerName })}
            </p>
            <button
              type="button"
              disabled={liveBusy}
              onClick={() => void cancelLiveProposal()}
              aria-label={tu("duelCancelProposal")}
              className="h-10 rounded-full bg-white/15 px-4 text-sm font-extrabold text-white disabled:opacity-60"
            >
              {tu("duelCancelProposal")}
            </button>
          </div>
        )}
        {liveConsentedForMe && liveProposal && (
          <div className="flex w-full max-w-md flex-col items-center gap-2 rounded-3xl bg-red-600 px-4 py-3 text-center text-white shadow-xl">
            <p className="flex items-center gap-2 font-extrabold leading-snug">
              <Check size={20} className="shrink-0" />
              {tu("liveConsentedText", { name: liveProposal.partnerName })}
            </p>
            <button
              type="button"
              disabled={liveBusy}
              onClick={() => void startConsentedLive()}
              aria-label={tu("switchToLive")}
              className="flex h-11 items-center gap-1.5 rounded-full bg-white px-5 font-extrabold text-red-700 shadow disabled:opacity-60"
            >
              <Radio size={18} /> {tu("switchToLive")}
            </button>
          </div>
        )}
        {liveConsentedByMe && liveProposal && (
          <p className="flex max-w-md items-center gap-2 rounded-full bg-black/55 px-4 py-2 text-center text-sm font-bold text-white">
            <Check size={16} className="shrink-0" />
            {tu("liveConsentedPartnerText", {
              name: liveProposal.proposerName,
            })}
          </p>
        )}
        {!liveBroadcast &&
          !isCaller &&
          phase === "live" &&
          type === "video" &&
          !isGroupJoin &&
          liveProposal?.status !== "pending" &&
          liveProposal?.status !== "consented" && (
            <p className="max-w-md rounded-full bg-black/55 px-4 py-2 text-center text-sm font-bold text-white">
              {tu("liveCallerSendsNote", { name: contact.name })}
            </p>
          )}
        {!liveBroadcast &&
          liveProposal &&
          (((liveProposal.status === "declined" ||
            liveProposal.status === "expired") &&
            !isIncoming) ||
            (liveProposal.status === "cancelled" &&
              (isIncoming ||
                liveProposal.partnerUserId === myProposalUserId))) && (
            <p className="rounded-full bg-black/55 px-4 py-2 text-center text-sm font-bold text-white">
              {liveProposal.status === "declined"
                ? tu("liveDeclinedNote", { name: liveProposal.partnerName })
                : liveProposal.status === "expired"
                  ? tu("liveExpiredNote")
                  : tu("liveCancelledNote")}
            </p>
          )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {!isGroupJoin && (
            <button
              type="button"
              onClick={() => {
                setSentName("");
                setGiftOpen(true);
              }}
              aria-label={tu("openGiftsCallAria", { name: contact.name })}
              className={`${liveActionBtn} text-white`}
              style={{ background: "var(--gift)" }}
            >
              <Gift size={19} /> {tu("hGiftsWord")}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setInviteError("");
              setAddPeopleOpen(true);
            }}
            aria-label={tu("addPeopleAria")}
            className={`${liveActionBtn} bg-white/15 text-white`}
          >
            <UserPlus size={19} /> {tu("addPeople")}
            {groupParticipants.length > 0 && (
              <span className="rounded-full bg-white/25 px-2 py-0.5 text-xs font-black">
                {groupParticipants.length}
              </span>
            )}
          </button>
          {type === "video" &&
            !isGroupJoin &&
            phase === "live" &&
            isCaller && (
              <button
                type="button"
                disabled={
                  liveBusy || liveProposal?.status === "pending"
                }
                onClick={() =>
                  void (liveConsentedForMe
                    ? startConsentedLive()
                    : switchToLive())
                }
                aria-label={
                  liveConsentedForMe
                    ? tu("switchToLive")
                    : tu("liveSendConsent")
                }
                className={`${liveActionBtn} bg-red-600 text-white disabled:opacity-60`}
              >
                <Radio size={19} />
                {liveBusy
                  ? tu("liveStarting")
                  : liveConsentedForMe
                    ? tu("switchToLive")
                    : tu("liveSendConsent")}
              </button>
            )}
        </div>
        <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? tu("muteOnAria") : tu("muteOffAria")}
          aria-pressed={muted}
          className={`flex ${callBtnSize} items-center justify-center rounded-full ${
            muted ? "bg-white text-black" : "bg-white/15 text-white"
          }`}
        >
          {muted ? <MicOff size={24} /> : <Mic size={24} />}
        </button>
        {type === "video" && (
          <>
            <button
              type="button"
              onClick={toggleCamera}
              aria-label={cameraOff ? tu("cameraOnAria") : tu("cameraOffAria")}
              aria-pressed={cameraOff}
              className={`flex ${callBtnSize} items-center justify-center rounded-full ${
                cameraOff ? "bg-white text-black" : "bg-white/15 text-white"
              }`}
            >
              {cameraOff ? <VideoOff size={24} /> : <Video size={24} />}
            </button>
            <button
              type="button"
              onClick={() => void flipCamera()}
              aria-label={tu("flipCameraAria")}
              className={`flex ${callBtnSize} items-center justify-center rounded-full bg-white/15 text-white`}
            >
              <RefreshCcw size={24} />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={endCall}
          aria-label={tu("endCallAria")}
          className={`flex ${callBtnSize} items-center justify-center rounded-full bg-red-500 text-white shadow-lg`}
        >
          <PhoneOff size={26} />
        </button>
        </div>
      </div>
      )}

      {/* Duel panel: the four time limits the two people in the live
          call agree between themselves — 5, 10, 15 or 20 minutes.
          Picking one only proposes the duel; it starts when the
          other person accepts. */}
      {duelPickerOpen &&
        liveBroadcast &&
        duel?.status !== "pending" &&
        duel?.status !== "active" && (
          <div
            className="absolute inset-x-0 bottom-0 z-20 flex max-h-[78%] flex-col overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-4 pb-host-safe text-[var(--text)] shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label={tu("duelTitle")}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="flex min-w-0 items-center gap-2 text-lg font-extrabold">
                <Swords size={20} className="shrink-0 text-amber-500" />
                <span className="truncate">{tu("duelTitle")}</span>
              </p>
              <button
                type="button"
                aria-label={t("close")}
                onClick={() => setDuelPickerOpen(false)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={20} />
              </button>
            </div>
            <p className="mt-1.5 rounded-2xl bg-amber-400/25 px-3 py-2 text-sm font-extrabold leading-snug">
              {tu("duelUniqueNote")}
            </p>
            <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
              {tu("duelPickText")}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {([5, 10, 15, 20] as const).map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  disabled={duelBusy}
                  onClick={() => void proposeDuel(minutes)}
                  aria-label={tu("duelProposeAria", { minutes })}
                  className="flex flex-col items-center gap-0.5 rounded-3xl bg-amber-400 px-3 py-4 font-black text-black shadow disabled:opacity-60"
                >
                  <span className="text-2xl leading-none">
                    {tu("duelMinutes", { minutes })}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

      {/* Add-people panel: inviting is the ONLY way another person
          gets into this call — the invite rings on their side and
          they join solely when they accept it. The panel lists who
          is in the call now, the live status of every invitation
          sent into it, and the contacts that can still be invited. */}
      {addPeopleOpen && (
        <div
          className="absolute inset-x-0 bottom-0 z-20 flex max-h-[78%] flex-col rounded-t-3xl bg-[var(--surface)] p-4 pb-host-safe text-[var(--text)] shadow-2xl"
          role="dialog"
          aria-modal="true"
          aria-label={tu("addPeopleTitle")}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-2 text-lg font-extrabold">
              <UserPlus size={20} style={{ color: "var(--accent)" }} />
              <span className="truncate">{tu("addPeopleTitle")}</span>
            </p>
            <button
              type="button"
              aria-label={tu("closeAddPeople")}
              onClick={() => setAddPeopleOpen(false)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
            >
              <X size={20} />
            </button>
          </div>
          <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
            {tu("addPeopleSub")}
          </p>
          {inviteError && (
            <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
              {inviteError}
            </p>
          )}
          <div className="mt-2 min-h-0 overflow-y-auto">
            {groupParticipants.length > 0 && (
              <>
                <p className="mt-2 text-sm font-extrabold text-[var(--text)]">
                  {tu("inCallNow", { count: groupParticipants.length })}
                </p>
                <ul className="mt-1.5 flex flex-col gap-1.5">
                  {groupParticipants.map((p) => (
                    <li
                      key={p.userId}
                      className="flex items-center gap-3 rounded-2xl bg-[var(--surface-alt)] px-3 py-2"
                    >
                      <Avatar
                        name={p.userName}
                        color={p.color}
                        size={36}
                        photoUrl={p.photoUrl}
                      />
                      <span className="min-w-0 flex-1 truncate font-bold">
                        {p.userName}
                        {p.userId === myGroupId
                          ? ` (${tu("youLabel")})`
                          : ""}
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-xs font-extrabold text-green-600 dark:text-green-400">
                        <Check size={14} /> {tu("inviteJoined")}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {inviteContactsQuery.isPending && (
              <p className="py-6 text-center font-bold text-[var(--dim)]">
                {tu("loadingPeople")}
              </p>
            )}
            {inviteContactsQuery.data &&
              inviteContactsQuery.data.contacts.length === 0 && (
                <p className="py-6 text-center text-sm font-semibold text-[var(--dim)]">
                  {tu("noContactsToInvite")}
                </p>
              )}
            <ul className="mt-2 flex flex-col gap-1.5">
              {(inviteContactsQuery.data?.contacts ?? []).map((c) => {
                const inCall =
                  c.id === contact.id ||
                  groupParticipants.some((p) => p.userName === c.name);
                const inv = groupInvites.find(
                  (i) => i.inviteeName === c.name,
                );
                const status = inCall
                  ? "joined"
                  : (inv?.status ?? null);
                return (
                  <li
                    key={c.id}
                    className="flex items-center gap-3 rounded-2xl bg-[var(--surface-alt)] px-3 py-2"
                  >
                    <Avatar
                      name={c.name}
                      color={c.color}
                      size={36}
                      photoUrl={c.photoUrl}
                    />
                    <span className="min-w-0 flex-1 truncate font-bold">
                      {c.name}
                    </span>
                    {status === "joined" ? (
                      <span className="shrink-0 text-xs font-extrabold text-[var(--dim)]">
                        {tu("alreadyInCall")}
                      </span>
                    ) : status === "pending" ? (
                      <span className="shrink-0 text-xs font-extrabold text-amber-600 dark:text-amber-400">
                        {tu("inviteWaiting")}
                      </span>
                    ) : status === "declined" ? (
                      <span className="shrink-0 text-xs font-extrabold text-[var(--dim)]">
                        {tu("inviteDeclined")}
                      </span>
                    ) : status === "expired" || status === "cancelled" ? (
                      <span className="shrink-0 text-xs font-extrabold text-[var(--dim)]">
                        {tu("inviteExpired")}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={
                          c.blocked ||
                          inviteToCall.isPending ||
                          sessionId == null
                        }
                        onClick={() => inviteToCall.mutate(c)}
                        aria-label={`${tu("inviteVerb")}: ${c.name}`}
                        className="flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 font-extrabold text-white disabled:opacity-50"
                        style={{
                          background:
                            "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                        }}
                      >
                        <UserPlus size={16} />
                        {inviteToCall.isPending
                          ? tu("invitingVerb")
                          : tu("inviteVerb")}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* The gift section inside the call: a panel over the video with
          the whole catalog. Sending never ends the call — the panel
          closes, a confirmation shows, and the gift effect plays over
          the live picture. */}
      {giftOpen && (
        <div
          className="absolute inset-x-0 bottom-0 z-20 flex max-h-[78%] flex-col rounded-t-3xl bg-[var(--surface)] p-4 pb-host-safe text-[var(--text)] shadow-2xl"
          role="dialog"
          aria-modal="true"
          aria-label={tu("giftsCallTitle", { name: contact.name })}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-2 text-lg font-extrabold">
              <Gift size={20} style={{ color: "var(--gift)" }} />
              <span className="truncate">{tu("hGiftsWord")} — {contact.name}</span>
            </p>
            <button
              type="button"
              aria-label={tu("closeGiftsBackToCall")}
              onClick={() => setGiftOpen(false)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
            >
              <X size={20} />
            </button>
          </div>
          <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
            {tu("giftsCallSub", { name: contact.name })}
          </p>
          <div className="mt-2 min-h-0 overflow-y-auto">
            <CallGiftCatalog
              token={token}
              contact={contact}
              live={
                liveBroadcast
                  ? {
                      liveId: liveBroadcast.id,
                      recipientUserId: iAmHost
                        ? liveBroadcast.partnerUserId
                        : liveBroadcast.hostUserId,
                    }
                  : null
              }
              onSent={(gift, liveEvent) => {
                setGiftOpen(false);
                if (liveEvent) {
                  // My own live gift plays the same full-screen
                  // effect on my screen as on everyone else's; the
                  // queue drops the copy the poll brings back.
                  liveAfterGiftIdRef.current = Math.max(
                    liveAfterGiftIdRef.current,
                    liveEvent.id,
                  );
                  liveGifts.enqueue([liveEvent]);
                } else {
                  setSentName(giftNameFor(lang, gift.id, gift.name));
                }
              }}
            />
          </div>
        </div>
      )}

      {fxGift && !liveClean && (
        <GiftEffect gift={fxGift} onDone={() => setFxGift(null)} />
      )}

      {/* A gift sent in this live broadcast fills the whole
          screen for a few seconds — for me, the other broadcaster
          and every viewer alike — then the clean live screen is
          back. It never blocks taps underneath. */}
      {liveClean && liveGifts.current && (
        <LiveGiftEffect
          key={liveGifts.current.id}
          event={liveGifts.current}
          onDone={liveGifts.done}
        />
      )}
    </div>
  );
}

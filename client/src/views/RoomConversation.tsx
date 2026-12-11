import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowLeft,
Check,
ChevronDown,
Crown,
Eye,
Gift,
Globe,
KeyRound,
Lock,
LogOut,
Mic,
MicOff,
PhoneOff,
RefreshCcw,
SendHorizontal,
Trash2,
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
formatCallTimer,
formatClock,
formatEur,
formatFullDate,
type CurrentUser,
type GiftDef,
type Room,
type RoomCallParticipant,
} from "../lib";
import { GiftTileVisual, banknoteDims, banknoteImage } from "../lib";
import { giftNameFor, localeOf, memberWord } from "../i18n-ui";
import { useSettings } from "../settings";
import { Avatar } from "./ChatList";
import { GiftMessageCard } from "./Conversation";
import { GiftActionRow, GiftPayStep } from "./Gifts";
import { GiftEffect } from "./GiftEffect";

const FIELDS = actionFields<typeof Actions>();

/**
 * The gift catalog for a room: the euro banknote gifts with real photos
 * and the classic icon gifts, each at the uniform 25 EUR price. Every
 * gift carries the Vybrať / Kúpiť / Odoslať buttons like the gallery:
 * Vybrať and Kúpiť open the purchase step (payment first — every
 * payment method always shown — then the send), Odoslať sends at once
 * when the wallet covers the gift and opens the purchase step
 * otherwise. Sending goes through the existing sendRoomGift action;
 * the gift lands in the room chat and the usual full-screen effect
 * plays. Shared by the gift section inside every room, the gift sheet
 * and the gift panel inside the room video call. A visitor who is not
 * a member yet first gets a join prompt, because sending into a room
 * requires membership.
 */
function RoomGiftCatalog({
  token,
  room,
  onSent,
}: {
  token: string;
  room: Room;
  onSent?: (gift: GiftDef) => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [sentName, setSentName] = useState("");
  // The gift opened in the purchase step (Vybrať / Kúpiť on a gift
  // card): payment first, send second — like the gallery.
  const [chosenGift, setChosenGift] = useState<GiftDef | null>(null);
  const shop = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
  });

  const sendGift = useMutation({
    mutationFn: async (gift: GiftDef) =>
      await api.sendRoomGift({ token, roomId: room.id, giftId: gift.id }),
    onSuccess: (_data, gift) => {
      queryClient.invalidateQueries({ queryKey: ["roomMessages"] });
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      setError("");
      setChosenGift(null);
      setSentName(giftNameFor(lang, gift.id, gift.name));
      onSent?.(gift);
    },
    onError: (e) => {
      setSentName("");
      setError(e.message);
    },
  });

  // "Odoslať" on a gift card sends at once when the wallet covers the
  // gift; otherwise it opens the purchase step.
  const sendOrBuy = (g: GiftDef) => {
    if ((shop.data?.balanceCoins ?? 0) >= g.coins) {
      sendGift.mutate(g);
    } else {
      setChosenGift(g);
    }
  };

  const join = useMutation({
    mutationFn: async () => await api.joinRoom({ token, roomId: room.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      queryClient.invalidateQueries({ queryKey: ["roomMessages"] });
      setError("");
    },
    onError: (e) => setError(e.message),
  });

  if (!room.isMember) {
    return (
      <div>
        <p className="text-sm font-semibold text-[var(--text)]">
          {tu("joinToSendGifts")}
        </p>
        {error && (
          <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}
        {room.visibility === "public" && (
          <button
            type="button"
            onClick={() => join.mutate()}
            disabled={join.isPending}
            aria-label={tu("joinRoomGiftsAria")}
            className="mt-3 flex h-11 items-center gap-1.5 rounded-full px-5 font-extrabold text-white shadow-sm disabled:opacity-60"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            <UserPlus size={18} />
            {join.isPending ? tu("joiningVerb") : tu("joinRoomBtn")}
          </button>
        )}
      </div>
    );
  }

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
        {sentName && (
          <p className="mt-3 flex items-center gap-1.5 rounded-2xl bg-green-50 px-3 py-2 text-sm font-bold text-green-700 dark:bg-green-950 dark:text-green-300">
            <Check size={16} /> {tu("giftSentToRoom", { name: sentName })}
          </p>
        )}
        {chosenGift ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setChosenGift(null)}
              aria-label={tu("back")}
              className="flex items-center gap-1.5 font-extrabold text-[var(--accent)]"
            >
              <ArrowLeft size={18} /> {tu("back")}
            </button>
            <div className="mt-3 flex flex-col items-center text-center">
              {banknoteImage(chosenGift.id) ? (
                <img
                  src={banknoteImage(chosenGift.id) ?? ""}
                  alt={tu("banknoteAlt", {
                    name: giftNameFor(lang, chosenGift.id, chosenGift.name),
                  })}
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
              <p className="mt-2 text-lg font-black text-[var(--text)]">
                {giftNameFor(lang, chosenGift.id, chosenGift.name)}
              </p>
            </div>
            <div className="mt-3">
              <GiftPayStep
                token={token}
                gift={chosenGift}
                fees={shop.data?.fees}
                balance={shop.data?.balanceCoins}
                packs={shop.data?.packs ?? []}
                onSend={() => sendGift.mutate(chosenGift)}
                sendPending={sendGift.isPending}
                sendAria={tu("sendGiftAria", {
                  name: giftNameFor(lang, chosenGift.id, chosenGift.name),
                  coins: chosenGift.coins,
                })}
              />
            </div>
          </div>
        ) : (
        <>
        {/* All gifts in TikTok-style compact tiles, five in a row —
            banknotes first, then the classic gifts — each tile with
            the picture, price in euros, coin count and the small
            Vybrať / Kúpiť / Odoslať row. */}
        <div className="mt-4 grid grid-cols-5 gap-2">
          {(shop.data?.gifts ?? [])
            .filter((g) => g.eurCents != null)
            .map((g, i) => {
              const img = banknoteImage(g.id);
              const gName = giftNameFor(lang, g.id, g.name);
              return (
                <div
                  key={g.id}
                  className="gift-card-fx gift-neon-gold gift-tile-move flex flex-col items-center rounded-xl p-0.5 text-center"
                  style={{
                    background: g.bg,
                    color: g.color,
                    animationDelay: `${(i % 5) * 0.35}s`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setChosenGift(g)}
                    aria-label={tu("banknoteCardAria", {
                      name: gName,
                      value: g.eurCents != null ? formatEur(g.eurCents) : "",
                      price: formatEur(g.coins),
                      coins: g.coins.toLocaleString(localeOf(lang)),
                    })}
                    className="block w-full"
                  >
                    <span className="gift-icon-bob flex items-center justify-center py-0">
                      {img && (
                        <img
                          src={img}
                          alt={tu("banknoteAlt", { name: gName })}
                          width={banknoteDims(g.id)?.w}
                          height={banknoteDims(g.id)?.h}
                          className="mx-auto h-auto max-h-[18px] w-full rounded-md object-contain shadow"
                          loading="lazy"
                          draggable={false}
                        />
                      )}
                    </span>
                    <span className="mt-px block truncate text-[9px] font-extrabold leading-tight text-[var(--text)]">
                      {gName}
                    </span>
                    <span className="mt-0.5 inline-block rounded-full px-1.5 py-px text-[11px] font-black leading-tight text-[#4a3200] shadow-[0_0_8px_rgba(255,190,0,0.7)]" style={{ background: "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)" }}>
                      {formatEur(g.coins)}
                    </span>
                    <span className="block text-[8px] font-bold leading-tight text-[var(--dim)]">
                      {g.coins.toLocaleString(localeOf(lang))} {tu("coinsWord")}
                    </span>
                  </button>
                  <div className="mt-0.5 w-full">
                    <GiftActionRow
                      gift={g}
                      small
                      onSelect={() => setChosenGift(g)}
                      onBuy={() => setChosenGift(g)}
                      onSend={() => sendOrBuy(g)}
                    />
                  </div>
                </div>
              );
            })}
        </div>
        <div className="mt-3 grid grid-cols-5 gap-2">
          {(shop.data?.gifts ?? [])
            .filter((g) => g.eurCents == null)
            .map((g, i) => {
              const gName = giftNameFor(lang, g.id, g.name);
              return (
              <div
                key={g.id}
                className="gift-card-fx gift-neon-gold gift-tile-move flex flex-col items-center rounded-xl p-0.5 text-center"
                style={{
                  background: g.bg,
                  color: g.color,
                  animationDelay: `${(i % 5) * 0.35}s`,
                }}
              >
                <button
                  type="button"
                  onClick={() => setChosenGift(g)}
                  aria-label={tu("giftWithFeesAria", {
                    name: gName,
                    coins: g.coins,
                    total: g.coins,
                  })}
                  className="block w-full"
                >
                  <span className="gift-icon-bob flex items-center justify-center py-0">
                    <GiftTileVisual giftId={g.id} icon={g.icon} size={14} />
                  </span>
                  <span className="mt-px block truncate text-[9px] font-extrabold leading-tight text-[var(--text)]">
                    {gName}
                  </span>
                  <span className="block text-[10px] font-black leading-tight text-[var(--text)]">
                    {formatEur(g.coins)}
                  </span>
                  <span className="block text-[8px] font-bold leading-tight text-[var(--dim)]">
                    {g.coins.toLocaleString(localeOf(lang))} {tu("coinsWord")}
                  </span>
                </button>
                <div className="mt-0.5 w-full">
                  <GiftActionRow
                    gift={g}
                    small
                    onSelect={() => setChosenGift(g)}
                    onBuy={() => setChosenGift(g)}
                    onSend={() => sendOrBuy(g)}
                  />
                </div>
              </div>
              );
            })}
        </div>
        {shop.isPending && (
          <p className="py-8 text-center text-[var(--dim)]">
            {tu("loadingGifts")}
          </p>
        )}
        </>
        )}
    </div>
  );
}

function RoomGiftSheet({
  token,
  room,
  onClose,
}: {
  token: string;
  room: Room;
  onClose: () => void;
}) {
  const { tu } = useSettings();
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label={tu("sendGiftToRoom")}
      onClick={onClose}
    >
      <div
        className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-4 pb-safe shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <p className="text-lg font-extrabold text-[var(--text)]">
            {tu("giftToRoomTitle", { name: room.name })}
          </p>
          <button
            type="button"
            aria-label={tu("closeGiftGallery")}
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
          >
            <X size={20} />
          </button>
        </div>
        <RoomGiftCatalog token={token} room={room} onSent={() => onClose()} />
      </div>
    </div>
  );
}

/**
 * The gift section that lives directly inside every room, under the room
 * header: the full gift catalog is right there in the room — no need to
 * leave for the gift gallery — and the same catalog is one tap away
 * during the room video call. Starts open; the header button collapses
 * it to give the messages more room.
 */
function RoomGiftSection({ token, room }: { token: string; room: Room }) {
  const { tu, t } = useSettings();
  const [open, setOpen] = useState(true);
  return (
    <section
      aria-label={tu("giftSectionAria", { name: room.name })}
      className="glass mx-4 mt-3 rounded-3xl p-3 shadow-sm"
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={
          open ? tu("hideGiftSection") : tu("showGiftSection")
        }
        className="flex w-full items-center gap-2.5 text-left"
      >
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
          style={{ background: "var(--gift)" }}
        >
          <Gift size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold leading-tight text-[var(--text)]">
            {t("gifts")}
          </span>
          <span className="block text-xs font-semibold leading-tight text-[var(--dim)]">
            {tu("giftsSectionSub")}
          </span>
        </span>
        <ChevronDown
          size={20}
          className={`shrink-0 text-[var(--dim)] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && (
        <div className="mt-2 max-h-[38vh] overflow-y-auto">
          <RoomGiftCatalog token={token} room={room} />
        </div>
      )}
    </section>
  );
}

/**
 * Group video call for a room — Messenger-style, NOT a broadcast.
 * Everyone who taps the video button joins the SAME call at once as an
 * equal participant: each person has their own camera and microphone,
 * all participants see and hear each other in a grid, and anyone can
 * join or leave at any time — nobody "goes live" alone and nobody
 * waits for somebody else to stop. Media flows peer-to-peer over
 * WebRTC in a mesh (one connection per pair of participants);
 * signaling (offers, answers, ICE candidates) goes through the app's
 * server by polling, the same pattern as the 1:1 calls. The gift panel
 * works during the call exactly like before.
 */
const ROOM_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
    ],
  },
];

interface RoomPeerConn {
  pc: RTCPeerConnection;
  pendingIce: string[];
  remoteSet: boolean;
}

function RoomPeerVideo({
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

function RoomVideoCall({
  token,
  user,
  room,
  onClose,
}: {
  token: string;
  user: CurrentUser;
  room: Room;
  onClose: () => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [callGiftOpen, setCallGiftOpen] = useState(false);
  const [callSentName, setCallSentName] = useState("");
  const [callError, setCallError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [mediaError, setMediaError] = useState("");
  const [mediaNote, setMediaNote] = useState("");
  const [hasVideo, setHasVideo] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [joined, setJoined] = useState(false);
  const [participants, setParticipants] = useState<RoomCallParticipant[]>([]);
  const [remoteTick, setRemoteTick] = useState(0);
  const [localTick, setLocalTick] = useState(0);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const myIdRef = useRef<number | null>(null);
  const peersRef = useRef(new Map<number, RoomPeerConn>());
  const remoteStreamsRef = useRef(new Map<number, MediaStream>());
  const participantsRef = useRef<RoomCallParticipant[]>([]);
  const lastSignalIdRef = useRef(0);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const facingRef = useRef(facing);
  facingRef.current = facing;
  const closedRef = useRef(false);

  const others = participants.filter((p) => p.userId !== user.id);
  const tileCount = 1 + others.length;
  const stageVideo = hasVideo && !cameraOff;

  // ---------------------------------------------------------------------
  // Peer-connection management (mesh: one connection per pair).
  // ---------------------------------------------------------------------
  const sendSignal = (
    toUserId: number,
    kind: "offer" | "answer" | "ice",
    payload: string,
  ) => {
    void api
      .sendRoomCallSignal({ token, roomId: room.id, toUserId, kind, payload })
      .catch(() => {});
  };

  const closePeer = (userId: number) => {
    const entry = peersRef.current.get(userId);
    if (entry) {
      try {
        entry.pc.close();
      } catch {
        // already closed
      }
      peersRef.current.delete(userId);
    }
    remoteStreamsRef.current.delete(userId);
    setRemoteTick((n) => n + 1);
  };

  const createPeer = (peer: RoomCallParticipant): RoomPeerConn => {
    const existing = peersRef.current.get(peer.userId);
    if (existing) return existing;
    const pc = new RTCPeerConnection({ iceServers: ROOM_ICE_SERVERS });
    const entry: RoomPeerConn = { pc, pendingIce: [], remoteSet: false };
    peersRef.current.set(peer.userId, entry);
    const stream = streamRef.current;
    if (stream && stream.getTracks().length > 0) {
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    } else {
      // No camera/microphone on this device: still connect receive-only
      // so the other participants' pictures and voices arrive.
      pc.addTransceiver("audio", { direction: "recvonly" });
      pc.addTransceiver("video", { direction: "recvonly" });
    }
    pc.ontrack = (ev) => {
      const rs =
        remoteStreamsRef.current.get(peer.userId) ?? new MediaStream();
      remoteStreamsRef.current.set(peer.userId, rs);
      if (!rs.getTracks().includes(ev.track)) rs.addTrack(ev.track);
      setRemoteTick((n) => n + 1);
    };
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendSignal(peer.userId, "ice", JSON.stringify(ev.candidate.toJSON()));
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") {
        setMediaNote(tu("connFailOneNote"));
      }
      if (
        pc.connectionState === "closed" ||
        pc.connectionState === "disconnected"
      ) {
        setRemoteTick((n) => n + 1);
      }
    };
    return entry;
  };

  const flushIce = async (entry: RoomPeerConn) => {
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

  const startOffer = async (peer: RoomCallParticipant, force = false) => {
    const entry = createPeer(peer);
    if (entry.pc.signalingState !== "stable") return;
    if (entry.remoteSet && !force) return;
    try {
      const offer = await entry.pc.createOffer();
      await entry.pc.setLocalDescription(offer);
      entry.remoteSet = false;
      sendSignal(peer.userId, "offer", offer.sdp ?? "");
    } catch {
      // the poll keeps running; a later tick retries while stable
    }
  };

  const handleSignal = async (sig: {
    fromUserId: number;
    kind: "offer" | "answer" | "ice";
    payload: string;
  }) => {
    if (closedRef.current) return;
    const peerInfo =
      participantsRef.current.find((p) => p.userId === sig.fromUserId) ??
      ({
        userId: sig.fromUserId,
        userName: tu("participantFallback"),
        color: "blue",
        photoUrl: null,
      } satisfies RoomCallParticipant);
    if (sig.kind === "ice") {
      const entry = peersRef.current.get(sig.fromUserId);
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
      } else {
        // ICE before the offer was processed: keep it on a fresh entry
        // is not possible without a pc; the offer handler flushes what
        // it can and WebRTC usually still connects via later candidates.
      }
      return;
    }
    if (sig.kind === "offer") {
      // A fresh offer means the other side (re)started their side of
      // the connection — rebuild ours so the handshake is clean.
      if (peersRef.current.has(sig.fromUserId)) closePeer(sig.fromUserId);
      const entry = createPeer(peerInfo);
      try {
        await entry.pc.setRemoteDescription({
          type: "offer",
          sdp: sig.payload,
        });
        entry.remoteSet = true;
        await flushIce(entry);
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        sendSignal(sig.fromUserId, "answer", answer.sdp ?? "");
      } catch {
        // transient — the other side re-offers on their next retry
      }
      return;
    }
    // answer
    const entry = peersRef.current.get(sig.fromUserId);
    if (!entry || entry.remoteSet) return;
    try {
      await entry.pc.setRemoteDescription({
        type: "answer",
        sdp: sig.payload,
      });
      entry.remoteSet = true;
      await flushIce(entry);
    } catch {
      // ignore — a duplicate or stale answer
    }
  };

  // ---------------------------------------------------------------------
  // Join, poll (presence + signals + mesh reconciliation), leave.
  // ---------------------------------------------------------------------
  useEffect(() => {
    closedRef.current = false;
    let cancelled = false;
    let pollId: ReturnType<typeof setInterval> | null = null;

    const tick = async () => {
      if (cancelled || closedRef.current) return;
      try {
        const res = await api.pollRoomCall({
          token,
          roomId: room.id,
          afterSignalId: lastSignalIdRef.current,
        });
        if (cancelled || closedRef.current) return;
        participantsRef.current = res.participants;
        setParticipants(res.participants);
        for (const sig of res.signals) {
          lastSignalIdRef.current = Math.max(lastSignalIdRef.current, sig.id);
          await handleSignal(sig);
        }
        const myId = myIdRef.current;
        if (myId == null) return;
        const presentIds = new Set(res.participants.map((p) => p.userId));
        // People who left disappear from the grid right away.
        for (const userId of Array.from(peersRef.current.keys())) {
          if (!presentIds.has(userId)) closePeer(userId);
        }
        // Everyone is equal: the participant with the lower id offers
        // to the higher one, so every pair connects exactly once and
        // nobody waits for a "broadcaster" — whoever joins, the mesh
        // forms around them immediately.
        for (const p of res.participants) {
          if (p.userId === myId) continue;
          if (!peersRef.current.has(p.userId) && myId < p.userId) {
            void startOffer(p);
          }
        }
      } catch (e) {
        // My presence row was cleaned up (e.g. the tab slept longer
        // than the stale window) — rejoin so the mesh reforms.
        if (
          e instanceof Error &&
          e.message.includes("V tomto hovore už nie si")
        ) {
          try {
            const res = await api.joinRoomCall({
              token,
              roomId: room.id,
            });
            if (!cancelled && !closedRef.current) {
              myIdRef.current = res.myUserId;
              participantsRef.current = res.participants;
              setParticipants(res.participants);
            }
          } catch {
            // still transient — the next tick retries
          }
        }
      }
    };

    const start = async () => {
      try {
        const res = await api.joinRoomCall({ token, roomId: room.id });
        if (cancelled) return;
        myIdRef.current = res.myUserId;
        participantsRef.current = res.participants;
        setParticipants(res.participants);
        setJoined(true);
        queryClient.invalidateQueries({ queryKey: ["rooms"] });
        pollId = setInterval(() => void tick(), 1000);
        void tick();
      } catch (e) {
        if (!cancelled) {
          setCallError(
            e instanceof Error ? e.message : tu("joinCallFail"),
          );
        }
      }
    };
    void start();
    const timerId = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      cancelled = true;
      closedRef.current = true;
      clearInterval(timerId);
      if (pollId) clearInterval(pollId);
      for (const userId of Array.from(peersRef.current.keys())) {
        closePeer(userId);
      }
      void api.leaveRoomCall({ token, roomId: room.id }).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.id, token]);

  // ---------------------------------------------------------------------
  // Local media: step-by-step fallback (video+audio, video only, audio
  // only) so a blocked microphone never kills the picture. When the
  // stream (re)arrives, its tracks are swapped into every live peer
  // connection, so joining/retrying never drops the call.
  // ---------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    const applyStream = async (stream: MediaStream) => {
      const old = streamRef.current;
      streamRef.current = stream;
      stream.getAudioTracks().forEach((tr) => {
        tr.enabled = !mutedRef.current;
      });
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      setHasVideo(stream.getVideoTracks().length > 0);
      setLocalTick((n) => n + 1);
      for (const entry of peersRef.current.values()) {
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
        // Adding a track after the first handshake needs a fresh offer
        // from the initiator side of the pair.
        const myId = myIdRef.current;
        if (myId != null && entry.pc.signalingState === "stable") {
          const peerId = Array.from(peersRef.current.entries()).find(
            ([, e]) => e === entry,
          )?.[0];
          if (peerId != null && myId < peerId) {
            const peerInfo = participantsRef.current.find(
              (p) => p.userId === peerId,
            );
            if (peerInfo) void startOffer(peerInfo, true);
          }
        }
      }
      if (old && old !== stream) {
        old.getTracks().forEach((tr) => tr.stop());
      }
    };
    const start = async () => {
      setMediaError("");
      setMediaNote("");
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError(tu("noMediaGroup"));
        return;
      }
      if (typeof RTCPeerConnection === "undefined") {
        setMediaError(tu("hvNoWebRTC"));
        return;
      }
      const attempts: MediaStreamConstraints[] = [
        { video: { facingMode: facing }, audio: true },
        { video: { facingMode: facing }, audio: false },
        { video: false, audio: true },
      ];
      let lastError: unknown = null;
      for (const constraints of attempts) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia(
            constraints,
          );
          if (cancelled) {
            stream.getTracks().forEach((tr) => tr.stop());
            return;
          }
          await applyStream(stream);
          if (stream.getVideoTracks().length === 0) {
            setMediaNote(tu("cameraAudioNoteGroup"));
          } else if (stream.getAudioTracks().length === 0) {
            setMediaNote(tu("micNoteGroup"));
          }
          return;
        } catch (e) {
          lastError = e;
          if (cancelled) return;
        }
      }
      if (cancelled) return;
      const denied =
        lastError instanceof DOMException &&
        (lastError.name === "NotAllowedError" ||
          lastError.name === "SecurityError");
      setMediaError(
        denied ? tu("mediaBlockedGroup") : tu("mediaUnavailGroup"),
      );
    };
    void start();
    return () => {
      cancelled = true;
    };
  }, [facing, retryNonce]);

  // Unmount: release the local devices (peer connections and the
  // server-side leave are handled by the join effect's cleanup).
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (localVideoRef.current && streamRef.current) {
      localVideoRef.current.srcObject = streamRef.current;
    }
  }, [localTick, stageVideo, tileCount]);

  // The "gift sent" note inside the call clears itself after a few seconds.
  useEffect(() => {
    if (!callSentName) return;
    const id = setTimeout(() => setCallSentName(""), 4000);
    return () => clearTimeout(id);
  }, [callSentName]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((tr) => {
      tr.enabled = !next;
    });
  };
  const toggleCamera = () => {
    const next = !cameraOff;
    setCameraOff(next);
    streamRef.current?.getVideoTracks().forEach((tr) => {
      tr.enabled = !next;
    });
  };

  const gridClass =
    tileCount <= 1
      ? "grid-cols-1"
      : tileCount === 2
        ? "grid-cols-1 grid-rows-2 sm:grid-cols-2 sm:grid-rows-1"
        : tileCount <= 4
          ? "grid-cols-2"
          : "grid-cols-2 sm:grid-cols-3";

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col text-white"
      style={{
        background:
          "linear-gradient(160deg,#141A33 0%,#1D1440 55%,#33102E 100%)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label={tu("groupCallAria", { name: room.name })}
    >
      <div className="flex items-center justify-center px-4 pt-safe">
        <div className="mt-3 flex max-w-full items-center gap-2.5 rounded-full bg-black/35 py-1.5 pl-1.5 pr-4">
          <Avatar name={room.name} color={room.color} size={34} />
          <span className="max-w-40 truncate font-extrabold">{room.name}</span>
          <span className="whitespace-nowrap font-semibold text-white/75">
            {participants.length > 0
              ? tu("inCallCount", { count: participants.length })
              : tu("connectingWord")}{" "}
            · {formatCallTimer(seconds)}
          </span>
        </div>
      </div>

      <div className={`grid min-h-0 flex-1 gap-2 p-3 ${gridClass}`}>
        {/* My own tile: I am a participant like everyone else. */}
        <div className="relative min-h-0 overflow-hidden rounded-3xl bg-black/40">
          {stageVideo ? (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              aria-label={tu("yourCameraAria")}
              className="absolute inset-0 h-full w-full object-cover"
              style={facing === "user" ? { transform: "scaleX(-1)" } : undefined}
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              <Avatar
                name={user.name}
                color={user.color}
                size={72}
                photoUrl={user.photoUrl}
              />
              {!hasVideo && !mediaError && (
                <p className="mt-3 font-semibold text-white/60">
                  {tu("startingCamera")}
                </p>
              )}
              {cameraOff && (
                <p className="mt-3 flex items-center gap-1.5 font-semibold text-white/60">
                  <VideoOff size={18} /> {tu("cameraOffLabel")}
                </p>
              )}
            </div>
          )}
          {/* Beautiful frame around my picture while my camera is on
              and broadcasting. */}
          {stageVideo && (
            <div className="live-video-frame" aria-hidden="true" />
          )}
          <span className="absolute bottom-2 left-2 rounded-full bg-black/50 px-2.5 py-1 text-xs font-extrabold">
            {tu("youLabel")}{muted ? tu("micOffSuffix") : ""}
          </span>
        </div>

        {others.map((p) => {
          const stream = remoteStreamsRef.current.get(p.userId) ?? null;
          const hasRemoteVideo =
            stream != null && stream.getVideoTracks().length > 0;
          return (
            <div
              key={p.userId}
              className="relative min-h-0 overflow-hidden rounded-3xl bg-black/40"
            >
              {stream ? (
                <RoomPeerVideo
                  stream={stream}
                  tick={remoteTick}
                  label={tu("peerCameraAria", { name: p.userName })}
                />
              ) : null}
              {!hasRemoteVideo && (
                <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                  <Avatar
                    name={p.userName}
                    color={p.color}
                    size={72}
                    photoUrl={p.photoUrl}
                  />
                  <p className="mt-3 font-semibold text-white/60">
                    {stream ? tu("cameraOffWord") : tu("connectingWord")}
                  </p>
                </div>
              )}
              {/* Beautiful frame around this person's picture while
                  their camera is on and broadcasting. */}
              {hasRemoteVideo && (
                <div className="live-video-frame" aria-hidden="true" />
              )}
              <span className="absolute bottom-2 left-2 max-w-[85%] truncate rounded-full bg-black/50 px-2.5 py-1 text-xs font-extrabold">
                {p.userName}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-3 px-6 pt-1 pb-safe">
        {!joined && !callError && (
          <p className="max-w-sm rounded-2xl bg-black/45 px-4 py-2 text-center text-sm font-semibold text-white/85">
            {tu("joiningGroupCall")}
          </p>
        )}
        {joined && others.length === 0 && (
          <p className="max-w-sm rounded-2xl bg-black/45 px-4 py-2 text-center text-sm font-semibold text-white/85">
            {tu("firstInCallNote")}
          </p>
        )}
        {mediaNote && !mediaError && (
          <p className="max-w-sm rounded-2xl bg-black/45 px-4 py-2.5 text-center text-sm font-semibold text-amber-200">
            {mediaNote}
          </p>
        )}
        {mediaError && (
          <div className="max-w-sm rounded-2xl bg-black/55 px-4 py-3 text-center">
            <p className="text-sm font-semibold text-amber-200">
              {mediaError}
            </p>
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="mt-2.5 rounded-full bg-white px-5 py-2 font-extrabold text-black"
            >
              {tu("tryAgain")}
            </button>
          </div>
        )}
        {callError && (
          <p className="max-w-sm rounded-2xl bg-black/55 px-4 py-2 text-center text-sm font-semibold text-amber-200">
            {callError}
          </p>
        )}
        {callSentName && (
          <p className="flex max-w-sm items-center gap-1.5 rounded-full bg-black/55 px-4 py-2 text-center text-sm font-bold text-white">
            <Check size={16} /> {tu("giftSentToRoom", { name: callSentName })}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setCallGiftOpen(true)}
            aria-label={tu("openGiftsInCallAria")}
            className="flex h-11 items-center gap-1.5 rounded-full px-4 font-extrabold text-white shadow-md"
            style={{ background: "var(--gift)" }}
          >
            <Gift size={19} /> {tu("hGiftsWord")}
          </button>
        </div>
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? tu("muteOnAria") : tu("muteOffAria")}
            aria-pressed={muted}
            className={`flex h-14 w-14 items-center justify-center rounded-full ${
              muted ? "bg-white text-black" : "bg-white/15 text-white"
            }`}
          >
            {muted ? <MicOff size={24} /> : <Mic size={24} />}
          </button>
          <button
            type="button"
            onClick={toggleCamera}
            aria-label={cameraOff ? tu("cameraOnAria") : tu("cameraOffAria")}
            aria-pressed={cameraOff}
            className={`flex h-14 w-14 items-center justify-center rounded-full ${
              cameraOff ? "bg-white text-black" : "bg-white/15 text-white"
            }`}
          >
            {cameraOff ? <VideoOff size={24} /> : <Video size={24} />}
          </button>
          <button
            type="button"
            onClick={() =>
              setFacing((f) => (f === "user" ? "environment" : "user"))
            }
            aria-label={tu("flipCameraAria")}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <RefreshCcw size={24} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={tu("endVideoCallAria")}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-red-500 text-white shadow-lg"
          >
            <PhoneOff size={26} />
          </button>
        </div>
      </div>

      {callGiftOpen && (
        <div
          className="absolute inset-x-0 bottom-0 z-20 flex max-h-[78%] flex-col rounded-t-3xl bg-[var(--surface)] p-4 pb-safe text-[var(--text)] shadow-2xl"
          role="dialog"
          aria-modal="true"
          aria-label={tu("giftsInRoomCallAria")}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-2 text-lg font-extrabold">
              <Gift size={20} style={{ color: "var(--gift)" }} />
              <span className="truncate">{tu("hGiftsWord")} — {room.name}</span>
            </p>
            <button
              type="button"
              aria-label={tu("closeGiftsBackToCall")}
              onClick={() => setCallGiftOpen(false)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
            >
              <X size={20} />
            </button>
          </div>
          <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
            {tu("giftsRoomCallSub")}
          </p>
          <div className="mt-2 min-h-0 overflow-y-auto">
            <RoomGiftCatalog
              token={token}
              room={room}
              onSent={(gift) => {
                setCallGiftOpen(false);
                setCallSentName(giftNameFor(lang, gift.id, gift.name));
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function RoomConversation({
  token,
  user,
  room: roomProp,
  onBack,
}: {
  token: string;
  user: CurrentUser;
  room: Room;
  onBack: () => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const [giftOpen, setGiftOpen] = useState(false);
  const [roomCallOpen, setRoomCallOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Fresh room data (membership, member count, invite code).
  const roomsQuery = useQuery({
    queryKey: ["rooms", token],
    queryFn: () => api.listRooms({ token }),
    refetchInterval: 5000,
  });
  const room =
    roomsQuery.data?.rooms.find((r) => r.id === roomProp.id) ?? roomProp;

  const messagesQuery = useQuery({
    queryKey: ["roomMessages", token, room.id],
    queryFn: () =>
      api.listRoomMessages({ token, roomId: room.id, limit: 200 }),
    refetchInterval: 3000,
  });
  const messages = messagesQuery.data?.messages ?? [];

  const membersQuery = useQuery({
    queryKey: ["roomMembers", token, room.id],
    queryFn: () => api.listRoomMembers({ token, roomId: room.id }),
    enabled: membersOpen,
  });

  const shopQuery = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
  });

  const [fxGift, setFxGift] = useState<GiftDef | null>(null);
  const prevMaxIdRef = useRef<number | null>(null);
  useEffect(() => {
    prevMaxIdRef.current = null;
  }, [room.id]);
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

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, room.id]);

  const join = useMutation({
    mutationFn: async () => await api.joinRoom({ token, roomId: room.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      queryClient.invalidateQueries({ queryKey: ["roomMessages"] });
    },
    onError: (e) => setDraftError(e.message),
  });

  const followRoom = useMutation({
    mutationFn: async () =>
      await api.toggleRoomFollow({ token, roomId: room.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
    },
    onError: (e) => setDraftError(e.message),
  });

  const send = useMutation({
    mutationFn: async (body: string) =>
      await api.sendRoomMessage({ token, roomId: room.id, body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["roomMessages"] });
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      setDraft("");
      setDraftError("");
    },
    onError: (e) => setDraftError(e.message),
  });

  const leaveRoom = useMutation({
    mutationFn: async () => await api.leaveRoom({ token, roomId: room.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      onBack();
    },
  });

  const deleteRoom = useMutation({
    mutationFn: async () => await api.deleteRoom({ token, roomId: room.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      onBack();
    },
  });

  const submit = () => {
    if (!draft.trim()) {
      setDraftError(tu("writeMessageFirst"));
      return;
    }
    send.mutate(draft.trim());
  };

  let lastDay = "";

  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col">
      <header className="glass flex items-center gap-1 px-2 py-2 shadow-sm">
        <button
          type="button"
          aria-label={tu("backToRooms")}
          onClick={onBack}
          className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--accent)]"
        >
          <ArrowLeft size={24} />
        </button>
        <Avatar name={room.name} color={room.color} size={40} />
        <div className="min-w-0 flex-1 pl-2">
          <p className="truncate font-extrabold leading-tight text-[var(--text)]">
            {room.name}
          </p>
          <p className="flex items-center gap-1 truncate text-xs font-semibold leading-tight text-[var(--dim)]">
            {room.visibility === "public" ? (
              <Globe size={11} />
            ) : (
              <Lock size={11} />
            )}
            {room.visibility === "public" ? tu("publicWord") : tu("privateWord")} ·{" "}
            {room.memberCount} {memberWord(lang, room.memberCount)} ·{" "}
            {tu("ownerWord", { name: room.ownerName })}
          </p>
        </div>
        <button
          type="button"
          aria-label={tu("groupVideoCallAria", { name: room.name })}
          onClick={() => setRoomCallOpen(true)}
          className="flex h-11 w-11 items-center justify-center rounded-full text-white shadow-md"
          style={{
            background:
              "linear-gradient(135deg,var(--accent),var(--accent-deep))",
          }}
        >
          <Video size={22} />
        </button>
        <button
          type="button"
          aria-label={tu("roomMembersAria")}
          onClick={() => setMembersOpen(true)}
          className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--accent)]"
        >
          <Users size={22} />
        </button>
      </header>

      <div className="mx-4 mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setGiftOpen(true)}
          aria-label={tu("sendGiftToRoom")}
          className="flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-extrabold text-white shadow-sm"
          style={{ background: "var(--gift)" }}
        >
          <Gift size={17} /> {tu("sendGiftBtn")}
        </button>
        <button
          type="button"
          onClick={() => followRoom.mutate()}
          disabled={followRoom.isPending}
          aria-label={
            room.isFollowing ? tu("unfollowRoomAria") : tu("followRoomAria")
          }
          aria-pressed={room.isFollowing}
          className="flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 text-sm font-extrabold text-[var(--text)] disabled:opacity-60"
        >
          {room.isFollowing ? (
            <Check size={17} style={{ color: "var(--accent)" }} />
          ) : (
            <Eye size={17} style={{ color: "var(--accent)" }} />
          )}
          {room.isFollowing ? tu("followingRoom") : tu("followRoom")} · {room.followerCount}
        </button>
        {room.isMember ? (
          <span className="flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 text-sm font-extrabold text-[var(--dim)]">
            <Check size={17} /> {tu("joinedPill")}
          </span>
        ) : room.visibility === "public" ? (
          <button
            type="button"
            onClick={() => join.mutate()}
            disabled={join.isPending}
            aria-label={tu("joinRoomBtn")}
            className="flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-extrabold text-white shadow-sm disabled:opacity-60"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            <UserPlus size={17} />
            {join.isPending ? tu("joiningVerb") : tu("joinRoomVerb")}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setRoomCallOpen(true)}
          aria-label={tu("startGroupCallAria", { name: room.name })}
          className="flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 text-sm font-extrabold text-[var(--text)]"
        >
          <Video size={17} style={{ color: "var(--accent)" }} /> {tu("groupVideoCall")}
        </button>
      </div>

      <p className="mx-4 mt-2 text-sm font-semibold text-[var(--dim)]">
        {tu("groupCallExplain")}
      </p>

      {!room.isMember && room.visibility === "public" && (
        <div className="mx-4 mt-3 flex items-center gap-3 rounded-3xl bg-[var(--surface-alt)] px-4 py-3">
          <p className="min-w-0 flex-1 text-sm font-semibold text-[var(--text)]">
            {tu("visitorText")}
          </p>
          <button
            type="button"
            disabled={join.isPending}
            onClick={() => join.mutate()}
            className="shrink-0 rounded-full px-4 py-2 font-extrabold text-white disabled:opacity-60"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            {join.isPending ? tu("joiningVerb") : tu("joinRoomVerb")}
          </button>
        </div>
      )}

      <RoomGiftSection token={token} room={room} />

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {messagesQuery.isPending && (
          <p className="py-12 text-center text-[var(--dim)]">
            {tu("loadingMessages")}
          </p>
        )}
        {messagesQuery.error && (
          <div className="py-12 text-center">
            <Lock className="mx-auto text-[var(--dim)]" size={40} />
            <p className="mx-auto mt-3 max-w-xs font-semibold text-[var(--text)]">
              {messagesQuery.error.message}
            </p>
            <button
              type="button"
              onClick={onBack}
              className="mt-4 rounded-full px-6 py-2.5 font-extrabold text-white"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              {tu("backToRoomsBtn")}
            </button>
          </div>
        )}
        {messagesQuery.data && messages.length === 0 && (
          <div className="py-12 text-center">
            <div className="flex justify-center">
              <Avatar name={room.name} color={room.color} size={72} />
            </div>
            <p className="mt-3 font-extrabold text-[var(--text)]">
              {room.name}
            </p>
            {room.description && (
              <p className="mx-auto mt-1 max-w-xs text-sm font-semibold text-[var(--dim)]">
                {room.description}
              </p>
            )}
            <p className="mx-auto mt-1 max-w-xs text-sm text-[var(--dim)]">
              {tu("roomStartText")}
            </p>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          {messages.map((m) => {
            const day = new Date(m.createdAt).toDateString();
            const showDay = day !== lastDay;
            lastDay = day;
            const mine = m.senderUserId != null && m.senderUserId === user.id;
            const senderName = m.senderName ?? tu("userFallback");
            return (
              <div key={m.id}>
                {showDay && (
                  <p className="py-2 text-center text-xs font-bold text-[var(--dim)]">
                    {formatFullDate(m.createdAt)}
                  </p>
                )}
                {!mine && (
                  <p className="pl-9 text-[11px] font-bold text-[var(--dim)]">
                    {senderName}
                  </p>
                )}
                <div
                  className={`flex items-end gap-2 ${
                    mine ? "justify-end" : "justify-start"
                  }`}
                >
                  {!mine && (
                    <Avatar name={senderName} color={room.color} size={28} />
                  )}
                  {m.kind === "gift" ? (
                    <div>
                      <GiftMessageCard
                        token={token}
                        message={{
                          id: m.id,
                          sender: "contact",
                          senderUserId: m.senderUserId,
                          senderName: m.senderName,
                          kind: m.kind,
                          body: m.body,
                          giftId: m.giftId,
                          giftName: m.giftName,
                          giftIcon: m.giftIcon,
                          giftCoins: m.giftCoins,
                          mediaUrl: null,
                          mediaType: null,
                          mediaMime: null,
                          createdAt: m.createdAt,
                        }}
                      />
                      <p
                        className={`mt-1 text-[11px] font-semibold text-[var(--dim)] ${
                          mine ? "text-right" : ""
                        }`}
                      >
                        {formatClock(m.createdAt)}
                      </p>
                    </div>
                  ) : (
                    <div
                      className={`max-w-[78%] px-3.5 py-2 text-base leading-snug shadow-sm ${
                        mine
                          ? "rounded-3xl rounded-br-md text-white"
                          : "rounded-3xl rounded-bl-md bg-[var(--surface)] text-[var(--text)]"
                      }`}
                      style={
                        mine
                          ? {
                              background:
                                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                            }
                          : undefined
                      }
                    >
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      <p
                        className={`mt-0.5 text-right text-[11px] font-semibold ${
                          mine ? "text-white/75" : "text-[var(--dim)]"
                        }`}
                      >
                        {formatClock(m.createdAt)}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="glass px-3 pt-2 pb-safe shadow-[0_-2px_12px_rgba(20,24,60,0.06)]">
        {draftError && (
          <p className="pb-1 text-sm font-semibold text-red-500">
            {draftError}
          </p>
        )}
        <form
          className="flex items-end gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <button
            type="button"
            aria-label={tu("sendGiftToRoom")}
            onClick={() => setGiftOpen(true)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            style={{ color: "var(--gift)" }}
          >
            <Gift size={24} />
          </button>
          <label className="min-w-0 flex-1">
            <span className="sr-only">{tu("messageToRoom", { name: room.name })}</span>
            <input
              {...FIELDS.sendRoomMessage.body}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Aa"
              autoComplete="off"
              className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
            />
          </label>
          <button
            type="submit"
            aria-label={tu("sendToRoomAria")}
            disabled={send.isPending}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-md disabled:opacity-60"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            <SendHorizontal size={20} />
          </button>
        </form>
      </div>

      {membersOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-label={tu("roomMembersAria")}
          onClick={() => setMembersOpen(false)}
        >
          <div
            className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-4 pb-safe shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-lg font-extrabold text-[var(--text)]">
                {room.name}
              </p>
              <button
                type="button"
                aria-label={tu("closeMembers")}
                onClick={() => setMembersOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={20} />
              </button>
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--dim)]">
              {room.visibility === "public" ? (
                <Globe size={14} />
              ) : (
                <Lock size={14} />
              )}
              {room.visibility === "public"
                ? tu("publicRoomNote")
                : tu("privateRoomNote")}
            </p>
            {room.visibility === "private" && room.inviteCode && (
              <p className="mt-3 flex items-center gap-2 rounded-2xl bg-[var(--surface-alt)] px-3 py-2.5 text-sm font-bold text-[var(--text)]">
                <KeyRound size={16} />
                {tu("inviteCodeLabel")}
                <span className="tracking-widest">{room.inviteCode}</span>
                <span className="font-semibold text-[var(--dim)]">
                  {tu("inviteCodeHint")}
                </span>
              </p>
            )}
            <p className="mt-4 text-sm font-extrabold text-[var(--text)]">
              {tu("membersCount", {
                count: membersQuery.data?.members.length ?? room.memberCount,
              })}
            </p>
            {membersQuery.isPending && (
              <p className="py-4 text-[var(--dim)]">{tu("loadingMembers")}</p>
            )}
            <ul className="mt-2 flex flex-col gap-1">
              {(membersQuery.data?.members ?? []).map((mb) => (
                <li
                  key={mb.userId}
                  className="flex items-center gap-3 rounded-2xl px-2 py-2"
                >
                  <Avatar name={mb.userName} color={mb.color} size={36} photoUrl={mb.photoUrl} />
                  <span className="min-w-0 flex-1 truncate font-bold text-[var(--text)]">
                    {mb.userName}
                    {mb.userId === user.id ? tu("youSuffix") : ""}
                  </span>
                  {mb.isOwner && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--dim)]">
                      <Crown size={11} /> {tu("ownerBadge")}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-col gap-2">
              {room.isMember && !room.isOwner && (
                <button
                  type="button"
                  onClick={() => setConfirmLeave(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border)] py-2.5 font-extrabold text-[var(--text)]"
                >
                  <LogOut size={17} /> {tu("leaveRoomBtn")}
                </button>
              )}
              {room.isOwner && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-red-500 py-2.5 font-extrabold text-white"
                >
                  <Trash2 size={17} /> {tu("deleteRoomBtn")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmLeave && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={tu("leaveRoomTitle")}
        >
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-5 pb-safe shadow-xl">
            <p className="font-extrabold text-[var(--text)]">
              {tu("leaveRoomQ", { name: room.name })}
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {room.visibility === "private"
                ? tu("leavePrivateText")
                : tu("leavePublicText")}
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmLeave(false)}
                className="flex-1 rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
              >
                {tu("cancel")}
              </button>
              <button
                type="button"
                disabled={leaveRoom.isPending}
                onClick={() => leaveRoom.mutate()}
                className="flex-1 rounded-full bg-red-500 py-2.5 font-extrabold text-white disabled:opacity-60"
              >
                {tu("leaveVerb")}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={tu("deleteRoomTitle")}
        >
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-5 pb-safe shadow-xl">
            <p className="font-extrabold text-[var(--text)]">
              {tu("deleteRoomQ", { name: room.name })}
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {tu("deleteRoomText")}
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
              >
                {tu("cancel")}
              </button>
              <button
                type="button"
                disabled={deleteRoom.isPending}
                onClick={() => deleteRoom.mutate()}
                className="flex-1 rounded-full bg-red-500 py-2.5 font-extrabold text-white disabled:opacity-60"
              >
                {tu("delete")}
              </button>
            </div>
          </div>
        </div>
      )}

      {giftOpen && (
        <RoomGiftSheet
          token={token}
          room={room}
          onClose={() => setGiftOpen(false)}
        />
      )}

      {fxGift && <GiftEffect gift={fxGift} onDone={() => setFxGift(null)} />}

      {roomCallOpen && (
        <RoomVideoCall
          token={token}
          user={user}
          room={room}
          onClose={() => setRoomCallOpen(false)}
        />
      )}
    </div>
  );
}

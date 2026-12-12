import {
useEffect,
useRef,
useState,
type TouchEvent as ReactTouchEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ChevronDown,
ChevronUp,
Eye,
Gift,
Radio,
Send,
Swords,
Trophy,
Video,
VideoOff,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import {
banknoteImage,
formatCallTimer,
formatEur,
type CurrentUser,
type LiveBroadcast,
type LiveComment,
type LiveDuel,
type LiveGiftEvent,
type LiveParticipant,
} from "../lib";
import { LivePeerManager } from "../livePeer";
import { playGiftSound } from "../sound";
import { profileSummary } from "../profileInfo";
import { useSettings } from "../settings";
import { Avatar } from "./ChatList";

const FIELDS = actionFields<typeof Actions>();

export function LiveBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-red-600 px-1.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-white">
      <Radio size={12} />
      Live
    </span>
  );
}

/**
 * The duel inside a live broadcast, as everyone sees it: while the
 * proposal waits, who challenged whom and for how many minutes;
 * while the duel runs, both names, the gift score of each, the
 * score bar and the countdown of the agreed limit (5, 10, 15 or
 * 20 minutes — the choice the two people made between themselves);
 * when it ends, the winner. Declined, withdrawn and expired
 * proposals show nothing here — the two people in the call get
 * their own note on the call screen.
 */
export function LiveDuelBar({ duel }: { duel: LiveDuel }) {
  const { tu } = useSettings();
  // The countdown ticks locally between polls, anchored to the
  // server's remaining seconds so every phone counts the same.
  const [remaining, setRemaining] = useState(duel.remainingSec);
  useEffect(() => {
    setRemaining(duel.remainingSec);
    if (duel.status !== "active" && duel.status !== "pending") return;
    const startRemaining = duel.remainingSec;
    const startAt = Date.now();
    const id = window.setInterval(() => {
      setRemaining(
        Math.max(0, startRemaining - Math.floor((Date.now() - startAt) / 1000)),
      );
    }, 500);
    return () => window.clearInterval(id);
  }, [duel.id, duel.status, duel.remainingSec]);
  // The winner fanfare, once, at the moment a running duel finishes
  // in front of this screen — not when opening a broadcast whose
  // duel already ended.
  const prevStatusRef = useRef(duel.status);
  useEffect(() => {
    if (prevStatusRef.current === "active" && duel.status === "finished") {
      playGiftSound("banknote");
    }
    prevStatusRef.current = duel.status;
  }, [duel.status]);

  if (
    duel.status === "declined" ||
    duel.status === "cancelled" ||
    duel.status === "expired"
  ) {
    return null;
  }

  if (duel.status === "pending") {
    return (
      <div
        className="flex w-full max-w-md items-center gap-2 rounded-3xl bg-black/60 px-3.5 py-2.5 text-white shadow-xl"
        role="status"
        aria-label={tu("duelTitle")}
      >
        <Swords size={20} className="shrink-0 text-amber-300" />
        <span className="min-w-0 flex-1 text-sm font-extrabold leading-snug">
          {duel.challengerName} — {duel.opponentName}
          <span className="block font-bold text-white/75">
            {tu("duelPendingNote", { minutes: duel.durationMinutes })}
          </span>
        </span>
        <span className="shrink-0 font-mono text-base font-black tabular-nums">
          {formatCallTimer(remaining)}
        </span>
      </div>
    );
  }

  const total = duel.challengerScoreCoins + duel.opponentScoreCoins;
  const challengerPct =
    total > 0 ? (duel.challengerScoreCoins / total) * 100 : 50;
  const finished = duel.status === "finished";
  return (
    <div
      className="w-full max-w-md rounded-3xl bg-black/60 px-3.5 py-2.5 text-white shadow-xl"
      role="status"
      aria-label={tu("duelTitle")}
    >
      <div className="flex items-center justify-center gap-2 text-center">
        {finished ? (
          <>
            <Trophy size={20} className="shrink-0 text-amber-300" />
            <span className="text-base font-black leading-tight">
              {duel.winnerName
                ? tu("duelWinner", { name: duel.winnerName })
                : tu("duelDraw")}
            </span>
          </>
        ) : (
          <>
            <Swords size={18} className="shrink-0 text-amber-300" />
            <span className="font-mono text-xl font-black tabular-nums leading-none">
              {formatCallTimer(remaining)}
            </span>
            <span className="text-sm font-extrabold text-white/75">
              / {tu("duelMinutes", { minutes: duel.durationMinutes })}
            </span>
          </>
        )}
      </div>
      <div className="mt-1.5 flex items-end gap-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-extrabold leading-tight">
            {duel.challengerName}
          </span>
          <span className="block text-base font-black leading-tight text-rose-300">
            {formatEur(duel.challengerScoreCoins)}
          </span>
        </span>
        <span className="min-w-0 flex-1 text-right">
          <span className="block truncate text-sm font-extrabold leading-tight">
            {duel.opponentName}
          </span>
          <span className="block text-base font-black leading-tight text-sky-300">
            {formatEur(duel.opponentScoreCoins)}
          </span>
        </span>
      </div>
      <div
        className="mt-1 flex h-3 w-full overflow-hidden rounded-full bg-sky-600"
        aria-hidden="true"
      >
        <div
          className="h-full bg-gradient-to-r from-rose-600 to-rose-400 transition-[width] duration-500"
          style={{ width: `${challengerPct}%` }}
        />
      </div>
      {!finished && (
        <p className="mt-1 text-center text-xs font-bold text-white/70">
          {tu("duelScoreNote")}
        </p>
      )}
    </div>
  );
}

/**
 * The duel as a slim TikTok-style strip over the top of the clean
 * full-screen picture: challenger and score on the left, the
 * countdown in the middle, opponent and score on the right, and the
 * red/blue score bar under them. Nothing else stands on the screen
 * while the duel runs — the whole duel card, chat and gifts wait
 * behind a tap on the picture.
 */
export function LiveDuelStrip({ duel }: { duel: LiveDuel }) {
  const { tu } = useSettings();
  const [remaining, setRemaining] = useState(duel.remainingSec);
  useEffect(() => {
    setRemaining(duel.remainingSec);
    if (duel.status !== "active") return;
    const startRemaining = duel.remainingSec;
    const startAt = Date.now();
    const id = window.setInterval(() => {
      setRemaining(
        Math.max(0, startRemaining - Math.floor((Date.now() - startAt) / 1000)),
      );
    }, 500);
    return () => window.clearInterval(id);
  }, [duel.id, duel.status, duel.remainingSec]);
  if (duel.status !== "active") return null;
  const total = duel.challengerScoreCoins + duel.opponentScoreCoins;
  const challengerPct =
    total > 0 ? (duel.challengerScoreCoins / total) * 100 : 50;
  return (
    <div
      className="pointer-events-none absolute inset-x-3 top-safe z-20 mt-2 rounded-2xl bg-black/45 px-3 py-1.5 text-white"
      role="status"
      aria-label={tu("duelTitle")}
    >
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-extrabold leading-tight">
            {duel.challengerName}
          </span>
          <span className="block text-sm font-black leading-tight text-rose-300">
            {formatEur(duel.challengerScoreCoins)}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 font-mono text-base font-black tabular-nums">
          <Swords size={15} className="text-amber-300" />
          {formatCallTimer(remaining)}
        </span>
        <span className="min-w-0 flex-1 text-right">
          <span className="block truncate text-xs font-extrabold leading-tight">
            {duel.opponentName}
          </span>
          <span className="block text-sm font-black leading-tight text-sky-300">
            {formatEur(duel.opponentScoreCoins)}
          </span>
        </span>
      </div>
      <div
        className="mt-1 flex h-2 w-full overflow-hidden rounded-full bg-sky-600"
        aria-hidden="true"
      >
        <div
          className="h-full bg-gradient-to-r from-rose-600 to-rose-400 transition-[width] duration-500"
          style={{ width: `${challengerPct}%` }}
        />
      </div>
    </div>
  );
}

/**
 * "Naživo teraz" in the friends room — the one room of Ediechatt.
 * Video calls switched to live stand here; anyone can tap Sledovať
 * and watch both people, write comments, send banknote gifts and
 * join the window (okienko) as a guest. Hidden while nobody is live.
 */
export function LiveNowSection({
  token,
  user,
}: {
  token: string;
  user: CurrentUser;
}) {
  const { tu } = useSettings();
  const [watching, setWatching] = useState<LiveBroadcast | null>(null);
  const liveQuery = useQuery({
    queryKey: ["liveBroadcasts", token],
    queryFn: () => api.listLiveBroadcasts({ token }),
    refetchInterval: 5000,
  });
  const broadcasts = liveQuery.data?.broadcasts ?? [];
  if (broadcasts.length === 0 && !watching) return null;
  const watchingIndex = watching
    ? broadcasts.findIndex((b) => b.id === watching.id)
    : -1;
  const swipeTo = (dir: 1 | -1) => {
    if (broadcasts.length < 2 || watchingIndex < 0) return;
    const next =
      broadcasts[
        (watchingIndex + dir + broadcasts.length) % broadcasts.length
      ];
    if (next) setWatching(next);
  };
  return (
    <section>
      <h2 className="mb-1.5 flex items-center gap-2 px-1 text-sm font-black text-[var(--text)]">
        <LiveBadge />
        {tu("liveNowTitle")} ({broadcasts.length})
      </h2>
      <ul className="flex flex-col gap-2">
        {broadcasts.map((b) => (
          <li
            key={b.id}
            className="glass lux-tile rounded-3xl px-3.5 py-3"
            style={{ border: "2px solid rgba(220,38,38,0.65)" }}
          >
            <div className="flex items-center gap-3">
              <span className="flex shrink-0 -space-x-3">
                <Avatar
                  name={b.hostName}
                  color={b.hostColor}
                  size={52}
                  photoUrl={b.hostPhotoUrl}
                  online
                />
                <Avatar
                  name={b.partnerName}
                  color={b.partnerColor}
                  size={52}
                  photoUrl={b.partnerPhotoUrl}
                  online
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <LiveBadge />
                  <span className="flex items-center gap-1 text-xs font-extrabold text-[var(--dim)]">
                    <Eye size={14} />
                    {tu("liveViewers", { count: b.viewerCount })}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-lg font-black leading-tight text-[var(--text)]">
                  {b.hostName} + {b.partnerName}
                </span>
                {/* The whole profiles transferred into the live
                    broadcast with both people. */}
                {profileSummary(tu, b.hostProfile) && (
                  <span className="block text-xs font-semibold leading-snug text-[var(--dim)]">
                    {b.hostName}: {profileSummary(tu, b.hostProfile)}
                  </span>
                )}
                {profileSummary(tu, b.partnerProfile) && (
                  <span className="block text-xs font-semibold leading-snug text-[var(--dim)]">
                    {b.partnerName}: {profileSummary(tu, b.partnerProfile)}
                  </span>
                )}
              </span>
            </div>
            {b.duel &&
              (b.duel.status === "active" || b.duel.status === "pending") && (
                <p className="mt-2 flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-sm font-extrabold text-white">
                  <Swords size={16} className="shrink-0 text-amber-300" />
                  {tu("duelBtn")} ·{" "}
                  {tu("duelMinutes", { minutes: b.duel.durationMinutes })}
                  {b.duel.status === "active" && (
                    <span className="ml-auto shrink-0 tabular-nums">
                      {formatEur(b.duel.challengerScoreCoins)} :{" "}
                      {formatEur(b.duel.opponentScoreCoins)}
                    </span>
                  )}
                </p>
              )}
            <button
              type="button"
              onClick={() => setWatching(b)}
              aria-label={`${tu("liveWatch")}: ${b.hostName} + ${b.partnerName}`}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-red-600 px-4 py-2.5 font-extrabold text-white shadow disabled:opacity-60"
            >
              <Eye size={17} />
              {tu("liveWatch")}
            </button>
          </li>
        ))}
      </ul>
      {watching && (
        <LiveViewer
          key={watching.id}
          token={token}
          user={user}
          broadcast={watching}
          position={
            watchingIndex >= 0
              ? { index: watchingIndex, total: broadcasts.length }
              : null
          }
          onSwipe={swipeTo}
          onClose={() => setWatching(null)}
        />
      )}
    </section>
  );
}

function LiveTile({
  participant,
  stream,
  muted,
}: {
  participant: LiveParticipant;
  stream: MediaStream | null;
  muted?: boolean;
}) {
  const { tu } = useSettings();
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = videoRef.current;
    if (el && stream && el.srcObject !== stream) {
      el.srcObject = stream;
      void el.play().catch(() => {});
    }
  }, [stream]);
  return (
    <div className="relative min-h-0 overflow-hidden rounded-2xl bg-black">
      {stream ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={muted}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <Avatar
            name={participant.name ?? ""}
            color={participant.color}
            size={72}
            photoUrl={participant.photoUrl}
          />
        </div>
      )}
      <span className="absolute bottom-2 left-2 flex max-w-[92%] items-center gap-1.5 rounded-2xl bg-black/55 py-1 pl-1 pr-2.5 text-xs font-extrabold text-white">
        <Avatar
          name={participant.name ?? ""}
          color={participant.color}
          size={24}
          photoUrl={participant.photoUrl}
        />
        <span className="min-w-0">
          <span className="block truncate leading-tight">
            {participant.name}
          </span>
          {participant.profile &&
            profileSummary(tu, participant.profile) && (
              <span className="block text-[11px] font-semibold leading-tight text-white/80">
                {profileSummary(tu, participant.profile)}
              </span>
            )}
        </span>
      </span>
    </div>
  );
}

/**
 * Watching a live broadcast full-screen: both people in the call
 * (and guests in the window) as picture tiles, comments under the
 * picture, banknote gifts to either person, and the button to join
 * the window (okienko) with one's own camera.
 */
function LiveViewer({
  token,
  user,
  broadcast,
  position,
  onSwipe,
  onClose,
}: {
  token: string;
  user: CurrentUser;
  broadcast: LiveBroadcast;
  // Where this broadcast stands in the live list, for swiping
  // through who is broadcasting live.
  position: { index: number; total: number } | null;
  onSwipe: (dir: 1 | -1) => void;
  onClose: () => void;
}) {
  const { t, tu } = useSettings();
  const queryClient = useQueryClient();
  const [participants, setParticipants] = useState<LiveParticipant[]>([]);
  const [viewerCount, setViewerCount] = useState(broadcast.viewerCount);
  const [duel, setDuel] = useState<LiveDuel | null>(broadcast.duel);
  const [comments, setComments] = useState<LiveComment[]>([]);
  const [commentDraft, setCommentDraft] = useState("");
  const [giftBanner, setGiftBanner] = useState<LiveGiftEvent | null>(null);
  const [giftPickerOpen, setGiftPickerOpen] = useState(false);
  const [giftRecipientId, setGiftRecipientId] = useState(broadcast.hostUserId);
  const [error, setError] = useState("");
  const [ended, setEnded] = useState(false);
  const [isGuest, setIsGuest] = useState(false);
  const [guestBusy, setGuestBusy] = useState(false);
  const [, setStreamTick] = useState(0);

  const streamsRef = useRef(new Map<number, MediaStream>());
  const localStreamRef = useRef<MediaStream | null>(null);
  const isGuestRef = useRef(false);
  isGuestRef.current = isGuest;
  const participantsRef = useRef<LiveParticipant[]>([]);
  participantsRef.current = participants;
  const afterSignalIdRef = useRef(0);
  const afterCommentIdRef = useRef(0);
  const afterGiftIdRef = useRef(0);
  const giftBannerTimerRef = useRef<number | null>(null);

  const peersRef = useRef<LivePeerManager | null>(null);
  if (!peersRef.current) {
    peersRef.current = new LivePeerManager({
      sendSignal: (toUserId, kind, payload) => {
        void api
          .sendLiveSignal({ token, liveId: broadcast.id, toUserId, kind, payload })
          .catch(() => {});
      },
      onStream: (userId, stream) => {
        if (stream) streamsRef.current.set(userId, stream);
        else streamsRef.current.delete(userId);
        setStreamTick((n) => n + 1);
      },
      getLocalStream: () => localStreamRef.current,
      shouldPublish: () => isGuestRef.current,
    });
  }

  const showGiftBanner = (gift: LiveGiftEvent) => {
    setGiftBanner(gift);
    if (giftBannerTimerRef.current) {
      window.clearTimeout(giftBannerTimerRef.current);
    }
    giftBannerTimerRef.current = window.setTimeout(
      () => setGiftBanner(null),
      4500,
    );
  };

  // Join, then poll the broadcast feed: participants, signals,
  // comments and gifts. Polling is the viewer heartbeat.
  useEffect(() => {
    let stopped = false;
    const peers = peersRef.current;
    const tick = async () => {
      if (stopped) return;
      try {
        const res = await api.pollLiveBroadcast({
          token,
          liveId: broadcast.id,
          afterSignalId: afterSignalIdRef.current,
          afterCommentId: afterCommentIdRef.current,
          afterGiftId: afterGiftIdRef.current,
        });
        if (stopped) return;
        if (res.status === "ended") {
          setDuel(res.duel);
          setEnded(true);
          peers?.closeAll();
          return;
        }
        setParticipants(res.participants);
        setViewerCount(res.viewerCount);
        setDuel(res.duel);
        if (res.comments.length > 0) {
          afterCommentIdRef.current = Math.max(
            afterCommentIdRef.current,
            ...res.comments.map((c) => c.id),
          );
          setComments((prev) => {
            const seen = new Set(prev.map((c) => c.id));
            return [...prev, ...res.comments.filter((c) => !seen.has(c.id))].slice(-50);
          });
        }
        if (res.gifts.length > 0) {
          afterGiftIdRef.current = Math.max(
            afterGiftIdRef.current,
            ...res.gifts.map((g) => g.id),
          );
          const last = res.gifts[res.gifts.length - 1];
          if (last) showGiftBanner(last);
        }
        const roleOf = new Map(res.participants.map((p) => [p.userId, p.role]));
        for (const sig of res.signals) {
          afterSignalIdRef.current = Math.max(afterSignalIdRef.current, sig.id);
          // Offers only ever come from publishers and guests; a plain
          // viewer's offer is never legitimate.
          if (sig.kind === "offer" && roleOf.get(sig.fromUserId) === "viewer") {
            continue;
          }
          await peers?.handleSignal(sig);
        }
        // Keep connections only to people who publish to us (and,
        // while we are a guest in the window, to everyone — we
        // publish to all of them).
        const keep = new Set<number>();
        for (const p of res.participants) {
          if (p.userId === user.id) continue;
          if (isGuestRef.current || p.role !== "viewer") keep.add(p.userId);
        }
        peers?.retainOnly(keep);
        if (isGuestRef.current) {
          for (const p of res.participants) {
            if (p.userId !== user.id) void peers?.connectTo(p.userId);
          }
        }
      } catch {
        // transient — the next tick retries
      }
    };
    const start = async () => {
      try {
        const res = await api.joinLiveBroadcast({ token, liveId: broadcast.id });
        if (stopped) return;
        setParticipants(res.participants);
        setViewerCount(res.live.viewerCount);
        setDuel(res.live.duel);
      } catch (e) {
        if (!stopped) {
          setError(e instanceof Error ? e.message : tu("liveEnded"));
          setEnded(true);
        }
        return;
      }
      void tick();
    };
    void start();
    const id = window.setInterval(() => void tick(), 1000);
    return () => {
      stopped = true;
      window.clearInterval(id);
      peers?.closeAll();
      localStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
      void api.leaveLiveBroadcast({ token, liveId: broadcast.id }).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["liveBroadcasts"] });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [broadcast.id]);

  const sendComment = useMutation({
    mutationFn: async (body: string) =>
      await api.sendLiveComment({ token, liveId: broadcast.id, body }),
    onSuccess: (res) => {
      setCommentDraft("");
      setError("");
      afterCommentIdRef.current = Math.max(
        afterCommentIdRef.current,
        res.comment.id,
      );
      setComments((prev) =>
        prev.some((c) => c.id === res.comment.id)
          ? prev
          : [...prev, res.comment].slice(-50),
      );
    },
    onError: (e) => setError(e.message),
  });

  const shopQuery = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
    enabled: giftPickerOpen,
  });
  const sendGift = useMutation({
    mutationFn: async (giftId: string) =>
      await api.sendLiveGift({
        token,
        liveId: broadcast.id,
        recipientUserId: giftRecipientId,
        giftId,
      }),
    onSuccess: (res) => {
      setError("");
      setGiftPickerOpen(false);
      afterGiftIdRef.current = Math.max(afterGiftIdRef.current, res.gift.id);
      showGiftBanner(res.gift);
      queryClient.invalidateQueries({ queryKey: ["shop"] });
    },
    onError: (e) => setError(e.message),
  });

  const joinWindow = async () => {
    setGuestBusy(true);
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: true,
      });
      localStreamRef.current = stream;
      await api.joinLiveWindow({ token, liveId: broadcast.id });
      isGuestRef.current = true;
      setIsGuest(true);
      // Publish to everyone already in the broadcast: renegotiate
      // the connections to the publishers and earlier guests, offer
      // fresh ones to the plain viewers.
      for (const p of participantsRef.current) {
        if (p.userId !== user.id) {
          void peersRef.current?.connectTo(p.userId);
        }
      }
    } catch (e) {
      localStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
      setError(
        e instanceof Error && e.message && !(e instanceof DOMException)
          ? e.message
          : tu("liveCameraError"),
      );
    } finally {
      setGuestBusy(false);
    }
  };

  const leaveWindow = async () => {
    setGuestBusy(true);
    try {
      await peersRef.current?.stopPublishing();
      localStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
      isGuestRef.current = false;
      setIsGuest(false);
      await api.leaveLiveWindow({ token, liveId: broadcast.id });
    } catch {
      // the heartbeat expiry cleans the guest seat up anyway
    } finally {
      setGuestBusy(false);
    }
  };

  const publishers = participants.filter(
    (p) => p.role === "host" || p.role === "partner",
  );
  const guests = participants.filter((p) => p.role === "guest");
  // Swipe with a finger over the picture to browse who is
  // broadcasting live: up = next broadcast, down = previous one,
  // like TikTok. Swipes starting on a button, the comment field or
  // the gift picker do not switch broadcasts.
  const touchStartYRef = useRef<number | null>(null);
  const onTouchStart = (e: ReactTouchEvent) => {
    const target = e.target as HTMLElement;
    if (
      giftPickerOpen ||
      target.closest("button, input, textarea, a")
    ) {
      touchStartYRef.current = null;
      return;
    }
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };
  const onTouchEnd = (e: ReactTouchEvent) => {
    const startY = touchStartYRef.current;
    touchStartYRef.current = null;
    if (startY == null || !position || position.total < 2) return;
    const endY = e.changedTouches[0]?.clientY;
    if (endY == null) return;
    const dy = endY - startY;
    if (dy <= -60) onSwipe(1);
    else if (dy >= 60) onSwipe(-1);
  };

  const tiles = [...publishers, ...guests];
  const balance = shopQuery.data?.balanceCoins;

  return (
    <div
      className="fixed inset-0 z-[75] flex touch-pan-x flex-col bg-black text-white"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      role="dialog"
      aria-modal="true"
      aria-label={`${tu("liveNowTitle")}: ${broadcast.hostName} + ${broadcast.partnerName}`}
    >
      <div className="flex items-center gap-2 px-3 pb-2 pt-safe">
        <LiveBadge />
        <span className="min-w-0 flex-1 truncate font-extrabold">
          {broadcast.hostName} + {broadcast.partnerName}
        </span>
        <span className="flex items-center gap-1 text-sm font-extrabold text-white/85">
          <Eye size={16} />
          {tu("liveViewers", { count: viewerCount })}
        </span>
        {position && position.total > 1 && (
          <>
            <span className="text-sm font-extrabold text-white/70">
              {position.index + 1}/{position.total}
            </span>
            <button
              type="button"
              onClick={() => onSwipe(-1)}
              aria-label={tu("liveSwipeHint")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
            >
              <ChevronUp size={19} />
            </button>
            <button
              type="button"
              onClick={() => onSwipe(1)}
              aria-label={tu("liveSwipeHint")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
            >
              <ChevronDown size={19} />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label={t("close")}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
        >
          <X size={19} />
        </button>
      </div>

      {ended ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
          {duel?.status === "finished" && <LiveDuelBar duel={duel} />}
          <p className="text-lg font-extrabold">{tu("liveEnded")}</p>
          {error && <p className="font-semibold text-white/70">{error}</p>}
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white px-6 py-2.5 font-extrabold text-black"
          >
            {t("close")}
          </button>
        </div>
      ) : (
        <>
          {/* While a duel runs, the two broadcasters stand side by
              side like a TikTok battle; otherwise the two pictures
              stack one above the other. */}
          <div
            className={`grid min-h-0 flex-1 gap-2 px-3 ${
              duel?.status === "active" && tiles.length === 2
                ? "grid-cols-2"
                : tiles.length <= 2
                  ? "grid-rows-2"
                  : "grid-cols-2"
            }`}
            style={
              tiles.length > 2
                ? { gridTemplateRows: `repeat(${Math.ceil(tiles.length / 2)}, minmax(0,1fr))` }
                : undefined
            }
          >
            {tiles.length === 0 ? (
              <p className="flex items-center justify-center font-bold text-white/70">
                {tu("liveConnecting")}
              </p>
            ) : (
              tiles.map((p) => (
                <LiveTile
                  key={p.userId}
                  participant={p}
                  stream={
                    p.userId === user.id
                      ? localStreamRef.current
                      : (streamsRef.current.get(p.userId) ?? null)
                  }
                  muted={p.userId === user.id}
                />
              ))
            )}
          </div>

          {giftBanner && (
            <div className="pointer-events-none absolute inset-x-0 top-16 flex justify-center px-4">
              <div className="flex items-center gap-2.5 rounded-3xl bg-black/65 py-2 pl-2 pr-4 shadow-xl">
                {banknoteImage(giftBanner.giftId) && (
                  <img
                    src={banknoteImage(giftBanner.giftId) ?? ""}
                    alt=""
                    className="h-10 w-auto rounded-lg"
                  />
                )}
                <span className="font-extrabold">
                  {tu("liveGiftSent", {
                    sender: giftBanner.senderName,
                    gift: giftBanner.giftName,
                    recipient: giftBanner.recipientName,
                  })}
                </span>
              </div>
            </div>
          )}

          {duel && (
            <div className="flex justify-center px-3 pt-2">
              <LiveDuelBar duel={duel} />
            </div>
          )}

          {/* Comments under the picture, newest last. */}
          <div className="max-h-36 overflow-y-auto px-3 pt-2">
            {comments.slice(-12).map((c) => (
              <p key={c.id} className="py-0.5 text-sm leading-snug">
                <span className="font-extrabold text-amber-300">{c.userName}: </span>
                <span className="font-semibold text-white/95">{c.body}</span>
              </p>
            ))}
          </div>

          {isGuest && (
            <p className="px-3 pt-1 text-center text-sm font-extrabold text-green-300">
              {tu("inWindowNote")}
            </p>
          )}
          {position && position.total > 1 && (
            <p className="px-3 pt-1 text-center text-xs font-bold text-white/60">
              {tu("liveSwipeHint")}
            </p>
          )}
          {error && (
            <p className="mx-3 mt-2 rounded-2xl bg-red-950 px-3 py-2 text-center text-sm font-semibold text-red-200">
              {error}
            </p>
          )}

          {giftPickerOpen && (
            <div className="mx-3 mt-2 max-h-64 overflow-y-auto rounded-3xl bg-white/10 p-3">
              <p className="text-sm font-black">{tu("liveGiftFor")}</p>
              <div className="mt-1.5 flex gap-2">
                {[
                  {
                    id: broadcast.hostUserId,
                    name: broadcast.hostName,
                    profile: broadcast.hostProfile,
                  },
                  {
                    id: broadcast.partnerUserId,
                    name: broadcast.partnerName,
                    profile: broadcast.partnerProfile,
                  },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    aria-pressed={giftRecipientId === r.id}
                    onClick={() => setGiftRecipientId(r.id)}
                    className={`flex-1 rounded-full px-3 py-2 font-extrabold ${
                      giftRecipientId === r.id
                        ? "bg-amber-400 text-black"
                        : "bg-white/15 text-white"
                    }`}
                  >
                    <span className="block leading-tight">{r.name}</span>
                    {profileSummary(tu, r.profile) && (
                      <span className="block text-[11px] font-semibold leading-tight opacity-75">
                        {profileSummary(tu, r.profile)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              {balance != null && (
                <p className="mt-2 text-sm font-bold text-white/80">
                  {formatEur(balance)} · {balance} {tu("coinsWord")}
                </p>
              )}
              <div className="mt-2 grid grid-cols-5 gap-1.5">
                {(shopQuery.data?.gifts ?? []).map((g) => {
                  const img = banknoteImage(g.id);
                  const afford = balance == null || balance >= g.coins;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      disabled={sendGift.isPending}
                      onClick={() => sendGift.mutate(g.id)}
                      aria-label={tu("sendGiftAria", {
                        name: g.name,
                        coins: g.coins,
                      })}
                      className="flex flex-col items-center gap-0.5 rounded-2xl bg-white/10 p-1 disabled:opacity-50"
                    >
                      {img ? (
                        <img src={img} alt="" className="w-full rounded-lg" />
                      ) : (
                        <Gift size={22} />
                      )}
                      <span
                        className={`rounded-full px-1.5 text-[11px] font-black ${
                          afford ? "bg-amber-400 text-black" : "bg-red-600 text-white"
                        }`}
                      >
                        {formatEur(g.coins)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(
                    new CustomEvent("ediechatt-open-atm", {
                      detail: { section: "buy" },
                    }),
                  );
                }}
                className="mt-2.5 w-full rounded-full bg-white/15 py-2.5 font-extrabold text-white"
              >
                {tu("atmHomeBtn")}
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 px-3 py-2.5 pb-safe">
            <input
              {...FIELDS.sendLiveComment.body}
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && commentDraft.trim()) {
                  sendComment.mutate(commentDraft.trim());
                }
              }}
              placeholder={tu("liveCommentPh")}
              aria-label={tu("liveCommentPh")}
              className="min-w-0 flex-1 rounded-full bg-white/15 px-4 py-2.5 font-semibold text-white outline-none placeholder:text-white/60"
            />
            <button
              type="button"
              disabled={!commentDraft.trim() || sendComment.isPending}
              onClick={() => sendComment.mutate(commentDraft.trim())}
              aria-label={tu("send")}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-600 text-white disabled:opacity-50"
            >
              <Send size={18} />
            </button>
            <button
              type="button"
              onClick={() => setGiftPickerOpen((v) => !v)}
              aria-label={tu("sendGiftBtn")}
              aria-pressed={giftPickerOpen}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 font-extrabold text-white"
              style={{ background: "var(--gift)" }}
            >
              <Gift size={18} />
              {tu("hGiftsWord")}
            </button>
            <button
              type="button"
              disabled={guestBusy}
              onClick={() => void (isGuest ? leaveWindow() : joinWindow())}
              aria-label={isGuest ? tu("leaveWindow") : tu("joinWindow")}
              className={`flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 font-extrabold disabled:opacity-50 ${
                isGuest ? "bg-white text-black" : "bg-white/15 text-white"
              }`}
            >
              {isGuest ? <VideoOff size={18} /> : <Video size={18} />}
              <span className="hidden sm:inline">
                {isGuest ? tu("leaveWindow") : tu("joinWindow")}
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// WebRTC peer management for a live broadcast of a video call.
//
// Everyone in the broadcast — the two people in the call (host and
// partner), guests in the window (okienko) and plain viewers — is
// connected by a mesh of one peer connection per pair, signaled
// through the server (live_signals, polled). Who publishes to whom:
//
//   host/partner ──► viewer   (publisher offers, viewer answers
//                              receive-only)
//   host/partner ──► guest    (the same connection the guest had as
//                              a viewer; the guest adds their camera
//                              and renegotiates, so it becomes
//                              two-way)
//   guest ──► viewer          (guest offers, viewer answers
//                              receive-only)
//   guest ──► guest           (the same connection from when one of
//                              them was still a viewer, renegotiated
//                              to two-way by whoever joins later)
//
// This class owns the peer connections of one phone. The caller
// decides, from the participant list, which peers to offer to and
// whether the local camera goes to them (publish) — viewers never
// publish, publishers and guests publish to everyone.

export const LIVE_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
    ],
  },
];

export interface LiveSignal {
  id: number;
  fromUserId: number;
  kind: "offer" | "answer" | "ice";
  payload: string;
}

interface PeerEntry {
  pc: RTCPeerConnection;
  pendingIce: string[];
  remoteSet: boolean;
  // Whether our local tracks are already on this connection.
  publishing: boolean;
}

export class LivePeerManager {
  private peers = new Map<number, PeerEntry>();
  private sendSignal: (
    toUserId: number,
    kind: "offer" | "answer" | "ice",
    payload: string,
  ) => void;
  private onStream: (userId: number, stream: MediaStream | null) => void;
  private getLocalStream: () => MediaStream | null;
  private shouldPublish: () => boolean;

  constructor(opts: {
    sendSignal: (
      toUserId: number,
      kind: "offer" | "answer" | "ice",
      payload: string,
    ) => void;
    onStream: (userId: number, stream: MediaStream | null) => void;
    getLocalStream: () => MediaStream | null;
    // True while this phone publishes its camera (publisher in the
    // call, or a guest in the window); false for a plain viewer.
    shouldPublish: () => boolean;
  }) {
    this.sendSignal = opts.sendSignal;
    this.onStream = opts.onStream;
    this.getLocalStream = opts.getLocalStream;
    this.shouldPublish = opts.shouldPublish;
  }

  has(userId: number): boolean {
    return this.peers.has(userId);
  }

  private createPeer(userId: number): PeerEntry {
    const existing = this.peers.get(userId);
    if (existing) return existing;
    const pc = new RTCPeerConnection({ iceServers: LIVE_ICE_SERVERS });
    const entry: PeerEntry = {
      pc,
      pendingIce: [],
      remoteSet: false,
      publishing: false,
    };
    this.peers.set(userId, entry);
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal(userId, "ice", JSON.stringify(ev.candidate));
      }
    };
    pc.ontrack = (ev) => {
      const stream = ev.streams[0] ?? new MediaStream([ev.track]);
      this.onStream(userId, stream);
    };
    return entry;
  }

  // Puts our local camera/microphone tracks on the connection (once).
  private publishTracks(entry: PeerEntry): boolean {
    if (entry.publishing) return true;
    const stream = this.getLocalStream();
    if (!stream || stream.getTracks().length === 0) return false;
    for (const track of stream.getTracks()) {
      entry.pc.addTrack(track, stream);
    }
    entry.publishing = true;
    return true;
  }

  private async offer(userId: number, entry: PeerEntry): Promise<void> {
    try {
      const offer = await entry.pc.createOffer();
      await entry.pc.setLocalDescription(offer);
      if (offer.sdp) this.sendSignal(userId, "offer", offer.sdp);
    } catch {
      // transient — the next poll round offers again if still needed
    }
  }

  /**
   * Makes sure we are connected to this participant, offering when
   * the connection is new. Publishers and guests offer to viewers;
   * a guest who just joined the window renegotiates the connections
   * they already have (to the publishers and earlier guests) by
   * adding their camera and offering again.
   */
  async connectTo(userId: number): Promise<void> {
    const existed = this.peers.has(userId);
    const entry = this.createPeer(userId);
    if (this.shouldPublish()) {
      const wasPublishing = entry.publishing;
      if (!this.publishTracks(entry)) return;
      if (!existed || !wasPublishing) {
        await this.offer(userId, entry);
      }
    } else if (!existed) {
      // A plain viewer never offers first: publishers and guests
      // offer to viewers. The connection is created by their offer.
      this.closePeer(userId);
    }
  }

  async handleSignal(sig: LiveSignal): Promise<void> {
    const userId = sig.fromUserId;
    if (sig.kind === "ice") {
      const entry = this.peers.get(userId);
      if (!entry) return;
      if (!entry.remoteSet) {
        entry.pendingIce.push(sig.payload);
        return;
      }
      try {
        await entry.pc.addIceCandidate(JSON.parse(sig.payload));
      } catch {
        // stale candidate — ignore
      }
      return;
    }
    const entry = this.createPeer(userId);
    if (sig.kind === "offer") {
      try {
        // Glare (both sides offered at once, e.g. two guests joining
        // the window in the same second): roll our offer back and
        // answer theirs; our camera tracks stay on the connection.
        if (entry.pc.signalingState === "have-local-offer") {
          await entry.pc.setLocalDescription({ type: "rollback" });
        }
        await entry.pc.setRemoteDescription({
          type: "offer",
          sdp: sig.payload,
        });
        entry.remoteSet = true;
        if (this.shouldPublish()) {
          this.publishTracks(entry);
        } else if (!entry.publishing) {
          // Receive-only answer: make sure audio and video m-lines
          // exist so both tracks of the publisher arrive.
          const kinds = new Set(
            entry.pc.getTransceivers().map((t) => t.receiver.track.kind),
          );
          if (!kinds.has("audio")) {
            entry.pc.addTransceiver("audio", { direction: "recvonly" });
          }
          if (!kinds.has("video")) {
            entry.pc.addTransceiver("video", { direction: "recvonly" });
          }
        }
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        if (answer.sdp) this.sendSignal(userId, "answer", answer.sdp);
        await this.flushIce(entry);
      } catch {
        // duplicate or stale offer — ignore
      }
      return;
    }
    // answer
    try {
      await entry.pc.setRemoteDescription({
        type: "answer",
        sdp: sig.payload,
      });
      entry.remoteSet = true;
      await this.flushIce(entry);
    } catch {
      // duplicate or stale answer — ignore
    }
  }

  private async flushIce(entry: PeerEntry): Promise<void> {
    const pending = entry.pendingIce;
    entry.pendingIce = [];
    for (const payload of pending) {
      try {
        await entry.pc.addIceCandidate(JSON.parse(payload));
      } catch {
        // stale candidate — ignore
      }
    }
  }

  // Stops publishing our camera on every connection (leaving the
  // window) and renegotiates, so the other sides drop our picture
  // but keep sending theirs to us as a plain viewer.
  async stopPublishing(): Promise<void> {
    for (const [userId, entry] of Array.from(this.peers.entries())) {
      if (!entry.publishing) continue;
      for (const sender of entry.pc.getSenders()) {
        if (sender.track) {
          try {
            entry.pc.removeTrack(sender);
          } catch {
            // already removed
          }
        }
      }
      entry.publishing = false;
      await this.offer(userId, entry);
    }
  }

  // Camera flip during the call: swap the video track everywhere.
  async replaceVideoTrack(track: MediaStreamTrack): Promise<void> {
    for (const entry of Array.from(this.peers.values())) {
      for (const sender of entry.pc.getSenders()) {
        if (sender.track?.kind === "video") {
          try {
            await sender.replaceTrack(track);
          } catch {
            // keep the old track on this connection
          }
        }
      }
    }
  }

  closePeer(userId: number): void {
    const entry = this.peers.get(userId);
    if (!entry) return;
    try {
      entry.pc.close();
    } catch {
      // already closed
    }
    this.peers.delete(userId);
    this.onStream(userId, null);
  }

  // Closes connections to people who are no longer in the broadcast
  // (or no longer publish to us).
  retainOnly(userIds: Set<number>): void {
    for (const userId of Array.from(this.peers.keys())) {
      if (!userIds.has(userId)) this.closePeer(userId);
    }
  }

  closeAll(): void {
    for (const userId of Array.from(this.peers.keys())) {
      this.closePeer(userId);
    }
  }
}

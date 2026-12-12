// Gift sound effects, synthesized live with WebAudio — no audio files.
// Sending a gift plays a short MODERN MUSIC jingle: a pop/EDM-style
// groove at 112 BPM (kick, off-beat hats, bass, chord stabs and a
// catchy lead hook over a I–V–vi–IV progression). Banknote gifts get
// the same groove with an extra coin sparkle on top. Playback is
// best-effort: browsers may block audio before the first user gesture,
// and that is fine.

import { materializePickedFile } from "./pickedFile";

let ctx: AudioContext | null = null;

function audioContext(): AudioContext | null {
  try {
    if (!ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    // "interrupted" is iOS Safari's extra state after a call or a
    // lock-screen pause; it needs the same resume as "suspended".
    if ((ctx.state as string) !== "running") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

// Browsers only let audio start from a real user gesture. A gift
// effect, though, begins after the server answers the tap that sent
// it — and a live gift arrives by polling, with no tap at all — so
// creating/resuming the context inside the effect is too late on
// strict browsers (iOS Safari above all): the context stays
// suspended and the lion roars silently. Unlock it on every real
// gesture in the app instead: the tap that sends the gift (or joins
// the live) leaves a running context behind, and the effect that
// follows a moment later is heard. Resuming an already running
// context is a no-op, so listening for the app's whole life also
// recovers audio after iOS interrupts it.
function unlockAudio(): void {
  const ac = audioContext();
  if (!ac) return;
  try {
    // A one-sample silent buffer played inside the gesture: some
    // browsers only mark the context unlocked once a source has
    // actually started during the gesture.
    const src = ac.createBufferSource();
    src.buffer = ac.createBuffer(1, 1, ac.sampleRate);
    src.connect(ac.destination);
    src.start();
  } catch {
    // best-effort; the resume above is the important part
  }
}

if (typeof window !== "undefined") {
  for (const eventName of ["pointerdown", "touchend", "keydown"] as const) {
    window.addEventListener(eventName, unlockAudio, { passive: true });
  }
}

// A sound scheduled while the context is still suspended does not
// advance: its clock is frozen until a gesture unlocks audio, and
// then it plays from the start. The internal auto-stop must not
// disconnect it in the meantime (a plain wall-clock timer would
// silence the roar before it ever sounded), so it waits while the
// context is not running — bounded, so nothing lingers forever.
// An explicit stop() from the caller still silences at once.
function autoStopWhenPlayed(
  ac: AudioContext,
  stop: () => void,
  afterMs: number,
): void {
  const startedAt = Date.now();
  const check = () => {
    if (ac.state === "running" || Date.now() - startedAt > 15000) {
      window.setTimeout(stop, afterMs);
    } else {
      window.setTimeout(check, 400);
    }
  };
  check();
}

function tone(
  ac: AudioContext,
  freq: number,
  startAt: number,
  duration: number,
  type: OscillatorType,
  peak: number,
  dest: AudioNode = ac.destination,
) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t0 = ac.currentTime + startAt;
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(dest);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

// ---- Virtual ATM key beep ----------------------------------------------
//
// The beep a real ATM makes at every key press: one short, high,
// steady tone (~2.1 kHz, about a tenth of a second) with a faint
// octave harmonic on top, synthesized live — no audio file. Every
// button of the virtual ATM plays it the moment it is pressed, so
// the machine sounds like the real thing. Best-effort like the rest:
// if the browser has no audio, the press simply stays silent.

export function playAtmBeep(): void {
  const ac = audioContext();
  if (!ac) return;
  try {
    const t0 = ac.currentTime;
    const partial = (freq: number, peak: number, holdUntil: number) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      // Fast attack, steady hold, fast release — the flat envelope
      // of a real ATM beeper, not a fading musical note.
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + 0.006);
      gain.gain.setValueAtTime(peak, t0 + holdUntil);
      gain.gain.linearRampToValueAtTime(0, t0 + holdUntil + 0.025);
      osc.connect(gain).connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + holdUntil + 0.05);
    };
    partial(2093, 0.22, 0.075);
    partial(4186, 0.045, 0.055);
  } catch {
    // Audio is decorative; never let it break the press.
  }
}

// ---- Virtual ATM receipt printer ---------------------------------------
//
// The paper statement feeding out of the machine after a transaction:
// a low motor hum with short stepped paper-feed bursts, synthesized
// live — no audio file. Best-effort like the beep.

export function playAtmPrintSound(): void {
  const ac = audioContext();
  if (!ac) return;
  try {
    const t0 = ac.currentTime;
    // Motor hum under the whole print.
    const motor = ac.createOscillator();
    const motorGain = ac.createGain();
    motor.type = "sawtooth";
    motor.frequency.setValueAtTime(82, t0);
    motor.frequency.linearRampToValueAtTime(96, t0 + 1.35);
    motorGain.gain.setValueAtTime(0, t0);
    motorGain.gain.linearRampToValueAtTime(0.035, t0 + 0.08);
    motorGain.gain.setValueAtTime(0.035, t0 + 1.25);
    motorGain.gain.linearRampToValueAtTime(0, t0 + 1.45);
    const motorFilter = ac.createBiquadFilter();
    motorFilter.type = "lowpass";
    motorFilter.frequency.value = 420;
    motor.connect(motorFilter).connect(motorGain).connect(ac.destination);
    motor.start(t0);
    motor.stop(t0 + 1.5);
    // Stepped paper-feed bursts.
    for (let i = 0; i < 7; i++) {
      const start = t0 + 0.12 + i * 0.18;
      const len = Math.max(1, Math.floor(ac.sampleRate * 0.09));
      const buffer = ac.createBuffer(1, len, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let j = 0; j < len; j++) data[j] = (Math.random() * 2 - 1) * 0.7;
      const src = ac.createBufferSource();
      src.buffer = buffer;
      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1800;
      filter.Q.value = 0.8;
      const gain = ac.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.06, start + 0.015);
      gain.gain.linearRampToValueAtTime(0, start + 0.09);
      src.connect(filter).connect(gain).connect(ac.destination);
      src.start(start);
      src.stop(start + 0.12);
    }
  } catch {
    // Audio is decorative; never let it break the transaction.
  }
}

// ---- Incoming-call ringtones -------------------------------------------
//
// The ringtone a person hears when a (video) call comes in is THEIR
// choice, made in Settings: one of the preset rings below — all
// synthesized live with WebAudio, no audio files — or their own sound
// picked from the phone's gallery/files, stored as a blob in
// IndexedDB (localStorage is far too small for audio) and looped
// through an <audio> element. The choice itself (a preset id or
// "custom", plus the custom file's name for display) lives in
// localStorage, so it survives restarts of the app. startRingtone()
// reads the choice at the moment a call rings. Playback is
// best-effort — browsers may keep audio suspended until a user
// gesture, exactly as before.

export const RINGTONE_CUSTOM_ID = "custom";
export const DEFAULT_RINGTONE_ID = "classic";

const RINGTONE_ID_KEY = "edie-chat-ringtone";
const RINGTONE_CUSTOM_NAME_KEY = "edie-chat-ringtone-custom-name";
const CUSTOM_DB_NAME = "edie-chat-ringtones";
const CUSTOM_STORE = "files";
const CUSTOM_BLOB_KEY = "custom";
/** Upper bound for a custom ringtone file (8 MB is plenty for a ring). */
export const CUSTOM_RINGTONE_MAX_BYTES = 8 * 1024 * 1024;

interface RingNote {
  freq: number;
  /** Seconds from the start of one ring cycle. */
  at: number;
  dur: number;
  type: OscillatorType;
  peak: number;
}

export interface RingtoneDef {
  id: string;
  nameSk: string;
  nameEn: string;
  /** Length of one ring cycle in seconds; the pattern repeats. */
  cycleSec: number;
  notes: RingNote[];
}

const CLASSIC_RINGTONE: RingtoneDef = {
  id: DEFAULT_RINGTONE_ID,
  nameSk: "Klasické",
  nameEn: "Classic",
  cycleSec: 2.1,
  notes: [
    { freq: 440, at: 0, dur: 0.42, type: "sine", peak: 0.11 },
    { freq: 480, at: 0.46, dur: 0.42, type: "sine", peak: 0.11 },
  ],
};

export const RINGTONES: RingtoneDef[] = [
  CLASSIC_RINGTONE,
  {
    id: "melody",
    nameSk: "Melódia",
    nameEn: "Melody",
    cycleSec: 2.4,
    notes: [
      { freq: 523.25, at: 0, dur: 0.22, type: "triangle", peak: 0.12 },
      { freq: 659.25, at: 0.18, dur: 0.22, type: "triangle", peak: 0.12 },
      { freq: 783.99, at: 0.36, dur: 0.22, type: "triangle", peak: 0.12 },
      { freq: 1046.5, at: 0.54, dur: 0.3, type: "triangle", peak: 0.13 },
      { freq: 783.99, at: 0.9, dur: 0.2, type: "triangle", peak: 0.1 },
      { freq: 659.25, at: 1.08, dur: 0.26, type: "triangle", peak: 0.1 },
    ],
  },
  {
    id: "chime",
    nameSk: "Zvončeky",
    nameEn: "Chimes",
    cycleSec: 2.6,
    notes: [
      { freq: 1318.5, at: 0, dur: 0.9, type: "sine", peak: 0.08 },
      { freq: 987.77, at: 0.35, dur: 0.9, type: "sine", peak: 0.08 },
      { freq: 783.99, at: 0.7, dur: 1.1, type: "sine", peak: 0.09 },
    ],
  },
  {
    id: "digital",
    nameSk: "Digitálne",
    nameEn: "Digital",
    cycleSec: 2.2,
    notes: [
      { freq: 1046.5, at: 0, dur: 0.12, type: "square", peak: 0.055 },
      { freq: 1046.5, at: 0.22, dur: 0.12, type: "square", peak: 0.055 },
      { freq: 1046.5, at: 0.44, dur: 0.12, type: "square", peak: 0.055 },
      { freq: 1318.5, at: 0.75, dur: 0.2, type: "square", peak: 0.06 },
    ],
  },
  {
    id: "gentle",
    nameSk: "Jemné",
    nameEn: "Gentle",
    cycleSec: 2.8,
    notes: [
      { freq: 220, at: 0, dur: 0.8, type: "sine", peak: 0.09 },
      { freq: 329.63, at: 0.5, dur: 0.8, type: "sine", peak: 0.08 },
      { freq: 220, at: 1.3, dur: 0.9, type: "sine", peak: 0.07 },
    ],
  },
];

function ringtoneStorageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function ringtoneStorageSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage unavailable — the choice lasts for this session only
  }
}
function ringtoneStorageRemove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/** The ringtone id the person picked in Settings ("classic" default). */
export function loadRingtoneId(): string {
  const stored = ringtoneStorageGet(RINGTONE_ID_KEY);
  if (
    stored &&
    (stored === RINGTONE_CUSTOM_ID ||
      RINGTONES.some((r) => r.id === stored))
  ) {
    return stored;
  }
  return DEFAULT_RINGTONE_ID;
}

export function saveRingtoneId(id: string) {
  ringtoneStorageSet(RINGTONE_ID_KEY, id);
}

/** Display name of the saved custom ringtone file, if any. */
export function loadCustomRingtoneName(): string | null {
  return ringtoneStorageGet(RINGTONE_CUSTOM_NAME_KEY);
}

function openCustomDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(CUSTOM_DB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          req.result.createObjectStore(CUSTOM_STORE);
        } catch {
          // store already exists
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

let customUrlCache: string | null = null;

function dropCustomUrlCache() {
  if (customUrlCache) {
    try {
      URL.revokeObjectURL(customUrlCache);
    } catch {
      // ignore
    }
    customUrlCache = null;
  }
}

/**
 * Saves the person's own sound file as their custom ringtone.
 * Returns false when the device cannot store it (no IndexedDB).
 */
export async function saveCustomRingtone(file: File): Promise<boolean> {
  // Copy the gallery pick into memory first (see pickedFile.ts):
  // storing the raw pick would read it later, after its Android
  // permission grant may already be gone.
  let safeFile: File;
  try {
    safeFile = await materializePickedFile(file);
  } catch {
    return false;
  }
  const db = await openCustomDb();
  if (!db) return false;
  const ok = await new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(CUSTOM_STORE, "readwrite");
      tx.objectStore(CUSTOM_STORE).put(safeFile, CUSTOM_BLOB_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
  try {
    db.close();
  } catch {
    // ignore
  }
  if (ok) {
    dropCustomUrlCache();
    ringtoneStorageSet(RINGTONE_CUSTOM_NAME_KEY, file.name);
  }
  return ok;
}

/** Object URL of the saved custom ringtone, or null when there is none. */
export async function getCustomRingtoneUrl(): Promise<string | null> {
  if (customUrlCache) return customUrlCache;
  const db = await openCustomDb();
  if (!db) return null;
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      const req = db
        .transaction(CUSTOM_STORE, "readonly")
        .objectStore(CUSTOM_STORE)
        .get(CUSTOM_BLOB_KEY);
      req.onsuccess = () =>
        resolve(req.result instanceof Blob ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  try {
    db.close();
  } catch {
    // ignore
  }
  if (!blob) return null;
  try {
    customUrlCache = URL.createObjectURL(blob);
  } catch {
    return null;
  }
  return customUrlCache;
}

/** Deletes the saved custom ringtone file and its display name. */
export async function deleteCustomRingtone(): Promise<void> {
  const db = await openCustomDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(CUSTOM_STORE, "readwrite");
        tx.objectStore(CUSTOM_STORE).delete(CUSTOM_BLOB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
    try {
      db.close();
    } catch {
      // ignore
    }
  }
  dropCustomUrlCache();
  ringtoneStorageRemove(RINGTONE_CUSTOM_NAME_KEY);
}

function startPresetLoop(def: RingtoneDef): () => void {
  const ac = audioContext();
  if (!ac) return () => {};
  let stopped = false;
  const ring = () => {
    if (stopped) return;
    try {
      for (const n of def.notes) {
        tone(ac, n.freq, n.at, n.dur, n.type, n.peak);
      }
    } catch {
      // decorative only
    }
  };
  ring();
  const timer = window.setInterval(ring, def.cycleSec * 1000);
  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}

function startCustomLoop(): () => void {
  let stopped = false;
  let audio: HTMLAudioElement | null = null;
  let stopFallback: (() => void) | null = null;
  void getCustomRingtoneUrl().then((url) => {
    if (stopped) return;
    if (!url) {
      // The custom file is gone (device storage was cleared): ring
      // the classic preset rather than staying silent.
      stopFallback = startPresetLoop(CLASSIC_RINGTONE);
      return;
    }
    try {
      audio = new Audio(url);
      audio.loop = true;
      void audio.play().catch(() => {});
    } catch {
      // best-effort
    }
  });
  return () => {
    stopped = true;
    if (stopFallback) stopFallback();
    if (audio) {
      try {
        audio.pause();
      } catch {
        // ignore
      }
      audio = null;
    }
  };
}

/**
 * Plays the ringtone with the given id on a loop (used by the preview
 * buttons in Settings). Returns the stop function.
 */
export function playRingtonePreview(id: string): () => void {
  if (id === RINGTONE_CUSTOM_ID) return startCustomLoop();
  const def = RINGTONES.find((r) => r.id === id) ?? CLASSIC_RINGTONE;
  return startPresetLoop(def);
}

/**
 * The incoming-call ringtone: whatever the person picked in Settings,
 * looped until stopped. Returns the stop function.
 */
export function startRingtone(): () => void {
  return playRingtonePreview(loadRingtoneId());
}

// MIDI note number -> frequency.
function freq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// EDM kick: a sine that drops from 160 Hz to ~48 Hz in a tenth of a
// second — the thump under the modern-music groove.
function kick(ac: AudioContext, startAt: number, dest: AudioNode) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const t0 = ac.currentTime + startAt;
  osc.type = "sine";
  osc.frequency.setValueAtTime(160, t0);
  osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.11);
  gain.gain.setValueAtTime(0.45, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
  osc.connect(gain).connect(dest);
  osc.start(t0);
  osc.stop(t0 + 0.2);
}

// Hi-hat: a short burst of high-passed white noise.
function hat(ac: AudioContext, startAt: number, peak: number, dest: AudioNode) {
  const duration = 0.05;
  const len = Math.max(1, Math.floor(ac.sampleRate * duration));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 6500;
  const gain = ac.createGain();
  const t0 = ac.currentTime + startAt;
  gain.gain.setValueAtTime(peak, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(filter).connect(gain).connect(dest);
  src.start(t0);
  src.stop(t0 + duration + 0.05);
}

// Only one gift jingle may ever sound at a time: starting a new one
// silences the previous, and the returned stop function silences
// this one at once (tap to skip, effect finished, screen closed).
let stopCurrentGiftSound: (() => void) | null = null;

export function playGiftSound(kind: "banknote" | "classic"): () => void {
  const ac = audioContext();
  if (!ac) return () => {};
  if (stopCurrentGiftSound) stopCurrentGiftSound();
  // Every note of the jingle runs through this one master gain, so
  // disconnecting it stops the whole sound immediately — scheduled
  // notes included — instead of letting it play out.
  const master = ac.createGain();
  master.gain.value = 1;
  master.connect(ac.destination);
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (stopCurrentGiftSound === stop) stopCurrentGiftSound = null;
    try {
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setValueAtTime(0, ac.currentTime);
      master.disconnect();
    } catch {
      // already silent
    }
  };
  stopCurrentGiftSound = stop;
  try {
    // Modern music: a 4-beat pop/EDM groove at 112 BPM over the
    // I–V–vi–IV progression (C – G – Am – F) — kick on every beat,
    // hats on the off-beats, a square-wave bass on the chord roots,
    // triangle chord stabs and a bright lead hook on top.
    const beat = 60 / 112;
    const chords: number[][] = [
      [60, 64, 67], // C
      [59, 62, 67], // G
      [60, 64, 69], // Am
      [57, 60, 65], // F
    ];
    const bassRoots = [36, 43, 45, 41]; // C2, G2, A2, F2
    for (let i = 0; i < 4; i++) {
      const t = i * beat;
      const chord = chords[i] ?? [];
      const root = bassRoots[i] ?? 36;
      kick(ac, t, master);
      hat(ac, t + beat / 2, 0.055, master);
      tone(ac, freq(root), t, beat * 0.92, "square", 0.075, master);
      for (const n of chord) {
        tone(ac, freq(n), t, 0.2, "triangle", 0.07, master);
        tone(ac, freq(n), t + beat / 2, 0.15, "triangle", 0.05, master);
      }
    }
    // Lead hook (E5 G5 C6 G5 | A5 G5 E5 D5), square lead + sine sparkle.
    const lead: [number, number][] = [
      [76, 0],
      [79, 0.5],
      [84, 1],
      [79, 1.5],
      [81, 2],
      [79, 2.5],
      [76, 3],
      [74, 3.5],
    ];
    for (const [n, b] of lead) {
      tone(ac, freq(n), b * beat, 0.24, "square", 0.05, master);
      tone(ac, freq(n + 12), b * beat, 0.18, "sine", 0.03, master);
    }
    if (kind === "banknote") {
      // Coin sparkle over the last beat — money over the music.
      tone(ac, 2637, 3 * beat, 0.3, "sine", 0.1, master);
      tone(ac, 3136, 3.25 * beat, 0.32, "sine", 0.09, master);
      tone(ac, 3520, 3.5 * beat, 0.45, "sine", 0.09, master);
    }
  } catch {
    // Audio is decorative; never let it break the flow.
  }
  // The jingle is finite (~2.3 s); release the master gain shortly
  // after its last note so nothing can linger or stack up.
  autoStopWhenPlayed(ac, stop, 2600);
  return stop;
}

// ---- The Ediechatt lion roar -------------------------------------------
//
// Our own lion gift ends with the lion alone full-screen, roaring —
// so he needs a roar everyone actually hears. The first version was
// almost only sub-bass (a 41 Hz sine under an 82 Hz saw through a
// lowpass): a phone speaker cannot reproduce that, so on the phone
// the lion was silent. This roar keeps the deep chest fundamental
// for headphones but puts its real energy where a phone speaker
// works — a stack of harmonics (2x, 3x, 4x, 6x) through three
// formant resonances (the throat/mouth resonances that make a roar
// sound like a roar, ~480 / 850 / 1350 Hz), plus loud breath noise
// in the same band. A compressor keeps the whole thing loud
// without clipping. The pitch rises and falls like a real roar,
// the envelope pulses twice, and a slow tremor adds the growling
// "rrr". Synthesized live with WebAudio, no audio file;
// best-effort like every sound here; returns a stop function.

export function playLionRoar(): () => void {
  const ac = audioContext();
  if (!ac) return () => {};
  // Loud but never clipping: everything runs through a compressor.
  const compressor = ac.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 18;
  compressor.ratio.value = 8;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.18;
  compressor.connect(ac.destination);
  const master = ac.createGain();
  master.gain.value = 1.15;
  master.connect(compressor);
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setValueAtTime(0, ac.currentTime);
      master.disconnect();
      compressor.disconnect();
    } catch {
      // already silent
    }
  };
  try {
    const t0 = ac.currentTime;
    const dur = 2.3;
    // The roar envelope: fast attack, a long powerful hold with a
    // second pulse (a real roar comes in waves), then a slow fall.
    const env = ac.createGain();
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(0.95, t0 + 0.13);
    env.gain.setValueAtTime(0.95, t0 + dur * 0.42);
    env.gain.linearRampToValueAtTime(0.62, t0 + dur * 0.55);
    env.gain.linearRampToValueAtTime(0.9, t0 + dur * 0.66);
    env.gain.setValueAtTime(0.9, t0 + dur * 0.78);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    env.connect(master);
    // Tremor: the growling "rrr" riding on the whole roar, as a
    // gain stage of its own so it can never push the envelope
    // negative at the attack.
    const tremorStage = ac.createGain();
    tremorStage.gain.value = 0.8;
    tremorStage.connect(env);
    const tremor = ac.createOscillator();
    tremor.type = "sine";
    tremor.frequency.setValueAtTime(22, t0);
    tremor.frequency.linearRampToValueAtTime(16, t0 + dur);
    const tremorDepth = ac.createGain();
    tremorDepth.gain.value = 0.2;
    tremor.connect(tremorDepth).connect(tremorStage.gain);
    tremor.start(t0);
    tremor.stop(t0 + dur + 0.05);
    // Formant resonances: three bandpass peaks the harmonic stack
    // sings through — this is the part a phone speaker reproduces.
    const formants: [number, number, number][] = [
      // [centre Hz at the roar's peak, Q, gain]
      [480, 2.4, 1.0],
      [850, 3.2, 0.75],
      [1350, 4.0, 0.45],
    ];
    const formantInputs: BiquadFilterNode[] = [];
    for (const [centre, q, gain] of formants) {
      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      // The resonances open as the roar rises and close as it falls.
      filter.frequency.setValueAtTime(centre * 0.72, t0);
      filter.frequency.linearRampToValueAtTime(centre, t0 + 0.32);
      filter.frequency.setValueAtTime(centre, t0 + dur * 0.6);
      filter.frequency.linearRampToValueAtTime(centre * 0.66, t0 + dur);
      filter.Q.value = q;
      const g = ac.createGain();
      g.gain.value = gain;
      filter.connect(g).connect(tremorStage);
      formantInputs.push(filter);
    }
    // A dark lowpass path beside the formants keeps the chest
    // weight for headphones and bigger speakers.
    const chest = ac.createBiquadFilter();
    chest.type = "lowpass";
    chest.frequency.setValueAtTime(520, t0);
    chest.frequency.linearRampToValueAtTime(980, t0 + 0.32);
    chest.frequency.linearRampToValueAtTime(420, t0 + dur);
    chest.Q.value = 1.6;
    const chestGain = ac.createGain();
    chestGain.gain.value = 0.55;
    chest.connect(chestGain).connect(tremorStage);
    // The voice: a harmonic stack on a fundamental that sweeps up
    // as the roar opens and down as it dies. The harmonics — not
    // the fundamental — carry the sound on a phone.
    const voice = (
      type: OscillatorType,
      from: number,
      peak: number,
      detune: number,
    ) => {
      const osc = ac.createOscillator();
      osc.type = type;
      osc.detune.value = detune;
      osc.frequency.setValueAtTime(from, t0);
      osc.frequency.exponentialRampToValueAtTime(from * 1.5, t0 + 0.32);
      osc.frequency.setValueAtTime(from * 1.5, t0 + dur * 0.55);
      osc.frequency.exponentialRampToValueAtTime(from * 0.8, t0 + dur);
      const g = ac.createGain();
      g.gain.value = peak;
      osc.connect(g);
      g.connect(chest);
      for (const input of formantInputs) g.connect(input);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    };
    voice("sawtooth", 92, 0.5, 0); // fundamental — chest weight
    voice("sawtooth", 92, 0.34, 11); // detuned twin — roughness
    voice("sawtooth", 184, 0.42, -5); // 2x — phone-audible body
    voice("sawtooth", 276, 0.34, 7); // 3x
    voice("square", 368, 0.2, -8); // 4x
    voice("sawtooth", 552, 0.14, 5); // 6x — the snarl on top
    voice("sine", 46, 0.55, 0); // sub, for headphones only
    // Breath noise through a sweeping bandpass in the audible
    // band, following the same envelope — the air of the roar.
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // Slightly browned noise: less hiss, more throat.
      const white = Math.random() * 2 - 1;
      last = last * 0.55 + white * 0.45;
      data[i] = last * 1.6;
    }
    const breath = ac.createBufferSource();
    breath.buffer = buffer;
    const breathFilter = ac.createBiquadFilter();
    breathFilter.type = "bandpass";
    breathFilter.frequency.setValueAtTime(620, t0);
    breathFilter.frequency.linearRampToValueAtTime(1150, t0 + 0.32);
    breathFilter.frequency.setValueAtTime(1150, t0 + dur * 0.55);
    breathFilter.frequency.linearRampToValueAtTime(520, t0 + dur);
    breathFilter.Q.value = 0.8;
    const breathGain = ac.createGain();
    breathGain.gain.value = 0.5;
    breath.connect(breathFilter).connect(breathGain).connect(tremorStage);
    breath.start(t0);
    breath.stop(t0 + dur + 0.05);
  } catch {
    // Audio is decorative; never let it break the effect.
  }
  autoStopWhenPlayed(ac, stop, 2600);
  return stop;
}

// ---- Duel winner fireworks ----------------------------------------------
//
// The beautiful fireworks that explode in the winner's window in the
// duel's last second get their own sound, synthesized live — no audio
// file: a rising whistle, a deep boom and a shower of crackles, several
// bursts one after another like a real firework show. Best-effort like
// the rest: if the browser has no audio, the fireworks stay silent.

export function playFireworksSound(): void {
  const ac = audioContext();
  if (!ac) return;
  try {
    const master = ac.createGain();
    master.gain.value = 0.9;
    master.connect(ac.destination);
    // One shared noise buffer for every boom and crackle.
    const len = Math.max(1, Math.floor(ac.sampleRate * 1.2));
    const noise = ac.createBuffer(1, len, ac.sampleRate);
    const data = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 2.2;
    }
    const boom = (at: number, peak: number) => {
      const t0 = ac.currentTime + at;
      // The deep thump: browned noise through a lowpass that falls
      // fast, plus a low sine drop underneath.
      const src = ac.createBufferSource();
      src.buffer = noise;
      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(900, t0);
      filter.frequency.exponentialRampToValueAtTime(70, t0 + 0.55);
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.85);
      src.connect(filter).connect(g).connect(master);
      src.start(t0);
      src.stop(t0 + 0.9);
      const sub = ac.createOscillator();
      sub.type = "sine";
      sub.frequency.setValueAtTime(120, t0);
      sub.frequency.exponentialRampToValueAtTime(38, t0 + 0.5);
      const subGain = ac.createGain();
      subGain.gain.setValueAtTime(peak * 0.8, t0);
      subGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
      sub.connect(subGain).connect(master);
      sub.start(t0);
      sub.stop(t0 + 0.65);
      // The crackle shower after the burst: tiny bright pops
      // scattered over the next second.
      for (let i = 0; i < 26; i++) {
        const ct = t0 + 0.08 + Math.random() * 0.95;
        const pop = ac.createBufferSource();
        pop.buffer = noise;
        pop.playbackRate.value = 1.6 + Math.random() * 1.8;
        const hp = ac.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 2600;
        const pg = ac.createGain();
        pg.gain.setValueAtTime(0, ct);
        pg.gain.linearRampToValueAtTime(0.05 + Math.random() * 0.09, ct + 0.004);
        pg.gain.exponentialRampToValueAtTime(0.0001, ct + 0.05);
        pop.connect(hp).connect(pg).connect(master);
        pop.start(ct, Math.random() * 0.8);
        pop.stop(ct + 0.07);
      }
    };
    const whistle = (at: number, dur: number) => {
      const t0 = ac.currentTime + at;
      const osc = ac.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(900, t0);
      osc.frequency.exponentialRampToValueAtTime(2400, t0 + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.045, t0 + 0.06);
      g.gain.setValueAtTime(0.045, t0 + dur - 0.03);
      g.gain.linearRampToValueAtTime(0, t0 + dur);
      osc.connect(g).connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    };
    // The crowd cheers the winner: a warm noise swell with a slow
    // rise, like everyone watching applauding at once, under the
    // bursts.
    const cheer = ac.createBufferSource();
    cheer.buffer = noise;
    cheer.loop = true;
    const cheerFilter = ac.createBiquadFilter();
    cheerFilter.type = "bandpass";
    cheerFilter.frequency.setValueAtTime(700, ac.currentTime);
    cheerFilter.frequency.linearRampToValueAtTime(1100, ac.currentTime + 0.7);
    cheerFilter.frequency.linearRampToValueAtTime(800, ac.currentTime + 4.2);
    cheerFilter.Q.value = 0.55;
    const cheerGain = ac.createGain();
    cheerGain.gain.setValueAtTime(0, ac.currentTime);
    cheerGain.gain.linearRampToValueAtTime(0.16, ac.currentTime + 0.55);
    cheerGain.gain.setValueAtTime(0.16, ac.currentTime + 3.4);
    cheerGain.gain.linearRampToValueAtTime(0, ac.currentTime + 4.8);
    cheer.connect(cheerFilter).connect(cheerGain).connect(master);
    cheer.start();
    cheer.stop(ac.currentTime + 4.9);
    // The first burst explodes at once — that is the last second of
    // the duel — then rockets whistle up and burst after it, the
    // last one the biggest finale.
    boom(0, 0.85);
    whistle(0.35, 0.5);
    boom(0.85, 0.7);
    whistle(1.05, 0.45);
    boom(1.5, 0.75);
    boom(2.05, 0.65);
    whistle(2.3, 0.55);
    boom(2.85, 0.8);
    boom(3.45, 0.7);
    boom(3.7, 0.65);
    boom(3.95, 1);
  } catch {
    // Audio is decorative; never let it break the effect.
  }
}

// ---- Duel countdown ticks -------------------------------------------------
//
// The last five seconds of a duel tick out loud, higher and longer
// on the final second, so the whole screen feels the two timer
// lines meeting in the middle before the winner's fireworks
// explode. Best-effort like the rest of the sounds here.

export function playDuelCountdownTick(finalSecond: boolean): void {
  const ac = audioContext();
  if (!ac) return;
  try {
    tone(
      ac,
      finalSecond ? 1318 : 880,
      0,
      finalSecond ? 0.32 : 0.14,
      "sine",
      finalSecond ? 0.22 : 0.13,
    );
    tone(
      ac,
      finalSecond ? 2637 : 1760,
      0,
      finalSecond ? 0.2 : 0.09,
      "sine",
      0.05,
    );
  } catch {
    // Audio is decorative; never let it break the duel.
  }
}

// ---- Duel start clash and lead change ------------------------------------
//
// Better than TikTok: a duel in Ediechatt opens with a VS clash —
// a whoosh, two swords ringing against each other and a deep drum
// hit — and when the lead changes hands mid-duel a bright rising
// arpeggio announces the new leader. Synthesized live, best-effort.

export function playDuelStartSound(): void {
  const ac = audioContext();
  if (!ac) return;
  try {
    const t0 = ac.currentTime;
    // Whoosh in.
    const len = Math.max(1, Math.floor(ac.sampleRate * 0.5));
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const whoosh = ac.createBufferSource();
    whoosh.buffer = buffer;
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(400, t0);
    bp.frequency.exponentialRampToValueAtTime(3200, t0 + 0.32);
    bp.Q.value = 1.4;
    const wg = ac.createGain();
    wg.gain.setValueAtTime(0, t0);
    wg.gain.linearRampToValueAtTime(0.22, t0 + 0.3);
    wg.gain.linearRampToValueAtTime(0, t0 + 0.45);
    whoosh.connect(bp).connect(wg).connect(ac.destination);
    whoosh.start(t0);
    // Swords clash: bright metallic partials ringing out.
    for (const [freq, peak] of [
      [2093, 0.16],
      [2637, 0.12],
      [3520, 0.09],
      [4699, 0.06],
    ] as const) {
      tone(ac, freq, 0.34, 0.9, "triangle", peak);
    }
    // Deep drum hit under the clash.
    const drum = ac.createOscillator();
    drum.type = "sine";
    drum.frequency.setValueAtTime(160, t0 + 0.34);
    drum.frequency.exponentialRampToValueAtTime(45, t0 + 0.85);
    const dg = ac.createGain();
    dg.gain.setValueAtTime(0.5, t0 + 0.34);
    dg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.95);
    drum.connect(dg).connect(ac.destination);
    drum.start(t0 + 0.34);
    drum.stop(t0 + 1);
  } catch {
    // Audio is decorative; never let it break the duel.
  }
}

export function playDuelLeadChangeSound(): void {
  const ac = audioContext();
  if (!ac) return;
  try {
    // A quick golden arpeggio up — the crown changes heads.
    [659, 880, 1109, 1319].forEach((freq, i) => {
      tone(ac, freq, i * 0.07, 0.34, "triangle", 0.14);
    });
  } catch {
    // Audio is decorative; never let it break the duel.
  }
}

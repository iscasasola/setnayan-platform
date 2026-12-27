'use client';

// lib/papic-upload/browser.ts — the ONE uploader on this page, wired to the
// browser: IndexedDB, fetch, the page's events, the Wake Lock, the tab lock.
//
// Every camera on the page (guest camera, supplier camera) hands shots to this
// same instance, so there is never a second sender.

import { PapicUploader, type UploaderDeps, type NewShot, type ShotOutcome } from './replayer';
import * as store from './store';
import { noteLost } from './lost';
import { attachBody, callLane, recordBody, signBody } from './lanes';
import { papicTransport } from './transport';
import { installNativeBackgroundSend } from './native-send';
import { hasBackgroundSend } from './background-send-ua';
import { faceVectorsFrom, makeClipWebCopy, makePhotoPieces, makePoster } from './prepare';
import { newClientCaptureId } from '../papic-client-capture-id';

const TAB_LOCK = 'setnayan-papic-uploader';
const CHANNEL = 'setnayan-papic-uploader';

type ConnectionLike = { type?: string; saveData?: boolean };

/**
 * An original goes on Wi-Fi, or when the browser will not say (iOS Safari). In the iPhone app that sends in the
 * background it goes on ANY connection, mobile data too (owner, 9 Dec 2026: "Mobile data too, right away").
 */
function fullAllowed(): boolean {
  if (hasBackgroundSend(navigator.userAgent)) return true;
  const c = (navigator as Navigator & { connection?: ConnectionLike }).connection;
  if (!c) return true;
  if (c.saveData) return false;
  if (typeof c.type !== 'string' || c.type === 'unknown' || c.type === 'other') return true;
  return c.type === 'wifi' || c.type === 'ethernet';
}

function makeDeps(): UploaderDeps {
  return {
    store,
    transport: papicTransport,
    call: callLane,
    bodies: { sign: signBody, record: recordBody, attach: attachBody },
    prepare: {
      photoPieces: makePhotoPieces,
      poster: makePoster,
      clipWeb: makeClipWebCopy,
      faceVectors: faceVectorsFrom,
    },
    now: () => Date.now(),
    random: () => Math.random(),
    fullAllowed,
    online: () => navigator.onLine !== false,
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (t) => window.clearTimeout(t as number),
    outcomes: { note: noteOutcome, read: readOutcome, lost: noteLost },
    takeOver: takeOverSending,
  };
}

type LocksLike = {
  request: (name: string, ...args: unknown[]) => Promise<void>;
};

function webLocks(): LocksLike | undefined {
  return (navigator as Navigator & { locks?: LocksLike }).locks;
}

/** Become the sender: hold the tab lock for the life of the page. `steal` takes it from a tab that is not letting go. */
function holdSenderLock(u: PapicUploader, steal: boolean): void {
  const locks = webLocks();
  if (!locks) {
    u.sender = true;
    return;
  }
  const hold = () => {
    u.sender = true;
    void u.reload();
    return new Promise<void>(() => {}); // held for the life of the page
  };
  const done = steal ? locks.request(TAB_LOCK, { steal: true }, hold) : locks.request(TAB_LOCK, hold);
  // A stolen lock rejects the old holder's request (AbortError) — that tab then only saves and announces.
  void done.catch(() => {
    u.sender = false;
  });
}

/**
 * 🚫 "TRY AGAIN" FROM A TAB THAT IS NOT THE SENDER (live fault 1 Dec 2026). iOS freezes a tab in the background; a
 * frozen tab can keep the send lock while the camera in front holds the shots. The person's tap is the signal: this
 * page steals the lock and sends. Safe — every piece and every record is idempotent by the shutter's id.
 */
function takeOverSending(): void {
  if (instance && !instance.sender) holdSenderLock(instance, true);
}

/* 📝 HOW EACH SHOT ENDED, FOR THE OTHER TABS (walkthrough 4, 1 Dec 2026 — see `settleGone` in replayer.ts). A tiny note
   per shot in localStorage, kept an hour: long enough for any open camera on this phone to read it, never a store.
   Storage refused (a private window): nothing is noted, and a tab that sees a shot leave counts it as neither. */
const OUTCOME_KEY = 'setnayan.papic.outcome.';
const OUTCOME_KEEP_MS = 60 * 60 * 1000;

function noteOutcome(shotId: string, outcome: ShotOutcome): void {
  try {
    const now = Date.now();
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const k = window.localStorage.key(i);
      if (!k?.startsWith(OUTCOME_KEY)) continue;
      const at = Number(JSON.parse(window.localStorage.getItem(k) ?? '{}').at);
      if (!(now - at < OUTCOME_KEEP_MS)) window.localStorage.removeItem(k);
    }
    window.localStorage.setItem(OUTCOME_KEY + shotId, JSON.stringify({ ...outcome, at: now }));
  } catch {
    /* storage refused — see above */
  }
}

function readOutcome(shotId: string): ShotOutcome | null {
  try {
    const raw = window.localStorage.getItem(OUTCOME_KEY + shotId);
    if (!raw) return null;
    const o = JSON.parse(raw) as { kind?: unknown; code?: unknown };
    if (o.kind === 'done') return { kind: 'done' };
    if (o.kind === 'refused') return { kind: 'refused', code: typeof o.code === 'string' ? o.code : 'refused' };
    return null;
  } catch {
    return null;
  }
}

/** A tab that is not the sender re-reads the queue this often while it shows shots waiting. */
export const NOT_SENDER_RECHECK_MS = 2000;

let instance: PapicUploader | null = null;
let channel: BroadcastChannel | null = null;
let wakeLock: { release: () => Promise<void> } | null = null;

async function syncWakeLock(u: PapicUploader): Promise<void> {
  const wl = (navigator as Navigator & {
    wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void>; addEventListener?: (e: string, f: () => void) => void }> };
  }).wakeLock;
  const want = u.pending() > 0 && document.visibilityState === 'visible';
  try {
    if (want && !wakeLock && wl) {
      const lock = await wl.request('screen');
      wakeLock = lock;
      lock.addEventListener?.('release', () => {
        if (wakeLock === lock) wakeLock = null;
      });
    } else if (!want && wakeLock) {
      const l = wakeLock;
      wakeLock = null;
      await l.release();
    }
  } catch {
    // Not supported / refused (battery saver): the queue still works.
  }
}

/** Re-file shots saved by the old queue (multipart payloads, before 2026-10-23). */
async function adoptLegacy(u: PapicUploader): Promise<void> {
  let items: Awaited<ReturnType<typeof store.loadLegacyItems>> = [];
  try {
    items = await store.loadLegacyItems();
  } catch {
    return;
  }
  for (const item of items) {
    const p = item.payload as Record<string, unknown>;
    const bytes = p.bytes;
    const primary =
      bytes instanceof Blob ? bytes : bytes instanceof ArrayBuffer ? new Blob([bytes], { type: String(p.content_type ?? '') }) : null;
    if (!primary) {
      await store.dropLegacyItem(item.item_id).catch(() => {});
      continue;
    }
    const poster = p.poster_bytes instanceof Blob ? p.poster_bytes : null;
    const shot: NewShot = {
      id: typeof p.client_capture_id === 'string' ? p.client_capture_id : newClientCaptureId(),
      lane: p.mode === 'vendor' ? 'vendor' : 'guest',
      eventId: p.mode === 'vendor' ? String(p.event_id ?? item.event_id) : item.event_id,
      media: p.media_type === 'clip' ? 'clip' : 'photo',
      capturedAtMs: typeof p.captured_at_ms === 'number' && p.captured_at_ms > 0 ? p.captured_at_ms : Date.parse(item.queued_at) || Date.now(),
      durationMs: typeof p.duration_ms === 'number' ? p.duration_ms : undefined,
      sharePublicly: p.share_publicly === true,
      consent: p.mode === 'vendor' ? true : undefined,
      deviceModel: typeof p.device_model === 'string' ? p.device_model : undefined,
      primary,
      poster,
      // Nobody wrote down who took it: held for "Send as me" (re-review 2026-10-24).
      adopted: true,
    };
    try {
      await u.addShot(shot);
      await store.dropLegacyItem(item.item_id);
    } catch {
      // leave it for the next visit
    }
  }
}

/** The page's uploader. Starts it on first use (browser only). */
export function papicUploader(): PapicUploader {
  if (instance) return instance;
  // 📤 The iPhone app 1.1+ (`SetnayanBackgroundSend/1`): each shot phase is handed to iOS, which keeps sending after
  // the app is left. Anywhere else this does nothing and the page sends every byte itself (lib/papic-upload/native-send.ts).
  installNativeBackgroundSend();
  const u = new PapicUploader(makeDeps());
  instance = u;
  if (typeof window === 'undefined') return u;

  // One sender across tabs (Web Locks: Safari 15.4+, Chrome 69+). A tab that is
  // not the sender saves shots and tells the sender; when the sender's tab
  // closes, the next tab takes over. Without Web Locks every tab sends — safe,
  // because every piece and every record is idempotent by the shutter's id.
  if (webLocks()) {
    u.sender = false;
    holdSenderLock(u, false);
  }
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => void u.reload();
  } catch {
    channel = null;
  }
  // 📤 A tab that is not the sender does not wait on the sender's broadcast alone (a backgrounded sender's timer, a
  // closed channel): while its chip shows shots waiting, it reads the queue itself (walkthrough 4, 1 Dec 2026).
  window.setInterval(() => {
    if (!u.sender && u.pending() > 0) void u.reload();
  }, NOT_SENDER_RECHECK_MS);
  window.addEventListener('storage', (e) => {
    if (e.key?.startsWith(OUTCOME_KEY) && u.pending() > 0) void u.reload();
  });

  // Ask the browser to keep this site's storage under pressure (the queue holds
  // shots nobody else has yet). Best-effort; never asked twice per page.
  try {
    void navigator.storage?.persist?.();
  } catch {
    /* unsupported */
  }

  const wake = () => u.wake();
  window.addEventListener('online', wake);
  window.addEventListener('offline', () => u.wake());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') u.wake();
    void syncWakeLock(u);
  });
  // The sender tells the other tabs whenever its queue moves, so their chip
  // follows the truth instead of a stale "Sending" (review 2026-10-23, minor 9).
  let postTimer: number | null = null;
  u.subscribe(() => {
    void syncWakeLock(u);
    if (!u.sender || !channel || postTimer !== null) return;
    // Trailing, at most twice a second — the last change is always announced.
    postTimer = window.setTimeout(() => {
      postTimer = null;
      try {
        channel?.postMessage('changed');
      } catch {
        /* closed */
      }
    }, 500);
  });

  void (async () => {
    await u.load();
    await adoptLegacy(u);
    u.kick();
  })();
  return u;
}

/** Hand a shot to the uploader and tell other tabs. */
export async function saveShot(shot: NewShot): Promise<void> {
  const u = papicUploader();
  await u.addShot(shot);
  try {
    channel?.postMessage('changed');
  } catch {
    /* closed */
  }
}

/** Remove shots the event would not take (`PapicUploader.removeKept`) and tell other tabs. */
export async function removeKeptShots(ids: readonly string[]): Promise<void> {
  await papicUploader().removeKept(ids);
  try {
    channel?.postMessage('changed');
  } catch {
    /* closed */
  }
}

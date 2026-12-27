'use client';

/**
 * 📶 useOfflineCopy — the page half of THE SAVED COPY FOR A NO-SIGNAL VENUE (EV3, owner 2026-10-28; the worker half is
 * `public/sw.js` "THE SAVED COPY FOR A NO-SIGNAL VENUE", the rules are `lib/offline-copies.ts`).
 *
 * ALWAYS ON: opened with signal inside the event's window (T-3 days → the day after), the page asks the worker to keep
 * this viewer's copies of its event's pages (`OFFLINE_SAVE`, not forced — the worker re-renders only copies older than
 * 30 min). "Update now" forces it. The hook reads what is kept straight from Cache Storage, so the mark is the truth of
 * the phone, not of this page's memory — and a save that did not land is said (`failed`), never drawn as saved.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  OFFLINE_COPIES_CACHE,
  OFFLINE_COPY_UNREAD,
  OFFLINE_REGISTRY_PATH,
  offlineCopiesUntil,
  offlineSavingOpen,
  parseOfflineRegistry,
  savedAtFor,
  savedCopyOnScreen,
  staleFor,
  type OfflineRegistry,
  type SaveProblem,
  type SavedPhase,
} from '@/lib/offline-copies';
import { loadedBuild, loadedCode } from '@/lib/loaded-code';

type SaveAnswer = { ok: boolean; savedAt: number | null; failed: string[]; dev?: boolean; refused?: boolean; full?: boolean; behind?: boolean };
/** 📶 M7: the worker's early note — the `first` pages are kept and the registry names them; the rest still saving. */
type FirstAnswer = SaveAnswer & { first: true };

/** Rendering four pages on venue Wi-Fi can be slow; past this the save is reported as not landed. */
const SAVE_TIMEOUT_MS = 90_000;
/** The files a page has loaded are small, and most are on the phone already. */
const CODE_TIMEOUT_MS = 20_000;

export function workerSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && typeof caches !== 'undefined';
}

/** This phone keeps a copy beyond Safari's 7-day purge: the installed app / Home Screen / the native shell. */
export function runsAsInstalledApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
    if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
    return Boolean((window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

type Kept = { savedAt: number | null; stale: boolean; reg?: OfflineRegistry | null; unreadable?: boolean };

export async function readKept(viewer: string, eventId: string, paths: readonly string[], version: string | null): Promise<Kept> {
  try {
    if (!(await caches.has(OFFLINE_COPIES_CACHE))) return { savedAt: null, stale: false, reg: null };
    const cache = await caches.open(OFFLINE_COPIES_CACHE);
    const res = await cache.match(OFFLINE_REGISTRY_PATH);
    if (!res) return { savedAt: null, stale: false, reg: null };
    const reg = parseOfflineRegistry(await res.json());
    const savedAt = savedAtFor(reg, viewer, eventId, paths, Date.now());
    return { savedAt, stale: savedAt !== null && staleFor(reg, viewer, eventId, paths, version), reg };
  } catch {
    return { savedAt: null, stale: false, unreadable: true };
  }
}

/**
 * 📶 M7: are these pages really in Cache Storage — each one's own entry, not only the registry's word for it? Asked
 * before the mark says "Saved" on the worker's early note. Keys are the bare addresses the hub asks with; anything else
 * (or a read that throws) is "not held", and the mark simply waits for the final answer.
 */
export async function pagesHeld(paths: readonly string[]): Promise<boolean> {
  try {
    if (paths.length === 0 || !(await caches.has(OFFLINE_COPIES_CACHE))) return false;
    const cache = await caches.open(OFFLINE_COPIES_CACHE);
    for (const p of paths) {
      if (!(await cache.match(new URL(p, window.location.origin).href))) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function askWorker(
  data: Record<string, unknown>,
  onFirst: ((answer: FirstAnswer) => void) | null = null,
  timeoutMs: number = SAVE_TIMEOUT_MS,
): Promise<SaveAnswer | null> {
  if (!workerSupported()) return null;
  const sw = navigator.serviceWorker;
  const ready = await Promise.race([
    sw.ready.then((r) => r.active ?? null),
    new Promise<null>((r) => window.setTimeout(() => r(null), 8_000)),
  ]);
  const target = sw.controller ?? ready;
  if (!target) return null;
  return new Promise<SaveAnswer | null>((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve(null), timeoutMs);
    channel.port1.onmessage = (e: MessageEvent) => {
      const answer = (e.data ?? null) as (SaveAnswer & { first?: boolean }) | null;
      // 📶 M7: the early note is not the answer — the save goes on; only the final message settles it.
      if (answer?.first === true) {
        onFirst?.(answer as FirstAnswer);
        return;
      }
      window.clearTimeout(timer);
      resolve(answer);
    };
    try {
      target.postMessage(data, [channel.port2]);
    } catch {
      window.clearTimeout(timer);
      resolve(null);
    }
  });
}

/**
 * 🧩 The code this page has loaded so far, kept too — the late pieces no page's HTML names (`lib/loaded-code.ts`). Asked
 * twice at most: right after an update the older worker may still be the one listening, and it does not know the question.
 */
export async function keepLoadedCode(viewer: string, eventId: string): Promise<SaveAnswer | null> {
  const code = loadedCode();
  if (!code) return null;
  const ask = () => askWorker({ type: 'OFFLINE_CODE', viewer, eventId, code }, null, CODE_TIMEOUT_MS);
  return (await ask()) ?? (await ask());
}

export type OfflineCopy = {
  phase: SavedPhase;
  savedAt: number | null;
  online: boolean;
  now: number;
  /** Inside the event's window (T-3 days → the day after). Outside it nothing is kept or offered. */
  open: boolean;
  installed: boolean;
  /** The page on screen is the saved copy (saved at this time) — the worker opened it with no signal. */
  onCopy: number | null;
  /** 🧾 The kept copy is from before the version this page was rendered with (a Release, an edit) — never "Saved". */
  stale: boolean;
  /** Why the last save did not land, when the phone knows (`savedMark`): no room left, or this page is from before an update. */
  problem: SaveProblem | null;
  /** "Update now" — forces a fresh copy of every page. Resolves true only when every page landed. On the saved copy it
   *  loads the page again instead (network-first: the latest with signal, the copy without). */
  update: () => Promise<boolean>;
};

export function useOfflineCopy({
  viewer,
  eventId,
  eventDate,
  eventEndDate = null,
  paths,
  first = null,
  auto = true,
  version = null,
  pieces = null,
}: {
  viewer: string;
  eventId: string;
  eventDate: string | null;
  eventEndDate?: string | null;
  paths: readonly string[];
  /**
   * 📶 M7: the pages this screen is ON (a subset of `paths`; the guest hub's are `guestHubFirstPaths`). The worker keeps
   * them first and says so; the mark reads "Saved" once Cache Storage holds them (`readKept` + `pagesHeld`), while the
   * rest finish quietly. Absent: the mark waits for every page, as before.
   */
  first?: readonly string[] | null;
  auto?: boolean;
  /**
   * 🧾 The version of what this page drew (`copyVersionOf`, rendered as `data-sn-copy-version`). A kept copy whose
   * recorded version differs is stale: re-rendered on the next save however fresh, never drawn as saved meanwhile.
   * `OFFLINE_COPY_UNREAD` — this page could not read what it shows: nothing is saved automatically (the worker would
   * refuse it) and the older copy is named as not updated.
   */
  version?: string | null;
  /**
   * 🧩 Files a saved page asks for only on a tap (the check-in desk's QR reader): loaded here before the save, so they are
   * among the files kept. A stable function — one per screen, declared outside the component.
   */
  pieces?: (() => Promise<unknown>) | null;
}): OfflineCopy {
  const [phase, setPhase] = useState<SavedPhase>('checking');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [stale, setStale] = useState(false);
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [installed, setInstalled] = useState(false);
  const [onCopy, setOnCopy] = useState<number | null>(null);
  const [problem, setProblem] = useState<SaveProblem | null>(null);
  const busy = useRef(false);
  const key = paths.join('|');
  const firstKey = first && first.length > 0 ? first.join('|') : '';
  const open = offlineSavingOpen(eventDate, now, eventEndDate);

  const save = useCallback(
    async (force: boolean): Promise<boolean> => {
      if (busy.current) return false;
      const until = offlineCopiesUntil(eventDate, eventEndDate);
      if (until === null || !offlineSavingOpen(eventDate, Date.now(), eventEndDate)) {
        // Nothing may be saved now: a copy held back as stale says it was not updated (never left at "Saving…").
        setPhase((p) => (p === 'saving' ? 'failed' : p));
        return false;
      }
      busy.current = true;
      setPhase('saving');
      // 📶 M7: set once the final answer is in — an early note that lands after it never overrides what it said.
      let settled = false;
      const firstPaths = firstKey ? firstKey.split('|') : [];
      const onFirst = firstPaths.length
        ? async () => {
            const kept = await readKept(viewer, eventId, firstPaths, version);
            if (kept.savedAt === null || !(await keepLoadedCode(viewer, eventId))?.ok) return;
            // Never "Saved" on the worker's word alone: the registry must name these pages (of this version) AND each
            // page's own entry must be in Cache Storage.
            if (kept.savedAt === null || kept.stale || !(await pagesHeld(firstPaths)) || settled) return;
            setSavedAt(kept.savedAt);
            setStale(false);
            setNow(Date.now());
            setPhase('saved');
          }
        : null;
      try {
        // 🧩 A piece that did not load is not among the files kept — and the save says so below.
        const gotPieces = !pieces || (await pieces().then(() => true, () => false));
        const build = loadedBuild();
        const answer = await askWorker(
          {
            type: 'OFFLINE_SAVE',
            viewer,
            eventId,
            until,
            paths: key.split('|'),
            ...(firstPaths.length ? { first: firstPaths } : {}),
            force,
            ...(version ? { version } : {}),
            ...(build ? { build } : {}),
          },
          onFirst ? () => void onFirst() : null,
        );
        // 🧩 The files that arrived after the page: listed now, when they have.
        const code = answer?.ok ? await keepLoadedCode(viewer, eventId) : null;
        settled = true;
        const kept = await readKept(viewer, eventId, key.split('|'), version);
        setSavedAt(kept.savedAt);
        setStale(kept.stale);
        setNow(Date.now());
        // 🔑 Only the worker's own "every page landed" is saved — and only a copy of THIS version. No answer, a refusal,
        // a dev host, a page that failed, a copy still older than the change: failed — the older copy (if any) is
        // named, never presented as fresh.
        const ok = Boolean(answer?.ok) && Boolean(code?.ok) && gotPieces && kept.savedAt !== null && !kept.stale;
        setProblem(ok ? null : answer?.behind ? 'behind' : answer?.full || code?.full ? 'full' : null);
        setPhase(ok ? 'saved' : 'failed');
        return ok;
      } finally {
        busy.current = false;
      }
    },
    [viewer, eventId, eventDate, eventEndDate, key, firstKey, version, pieces],
  );

  useEffect(() => {
    let alive = true;
    setInstalled(runsAsInstalledApp());
    const copyAt = savedCopyOnScreen();
    setOnCopy(copyAt);
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    setOnline(isOnline);
    if (!workerSupported()) {
      setPhase('unsupported');
      return;
    }
    void readKept(viewer, eventId, key.split('|'), version).then((kept) => {
      if (!alive) return;
      setSavedAt(kept.savedAt);
      setStale(kept.stale);
      // 🧾 This page could not read what it shows: the copy (if any) is the older one, and is said to be.
      if (version === OFFLINE_COPY_UNREAD) {
        setPhase('failed');
        return;
      }
      // A copy older than this page's version is never drawn as saved, not even for the moment before the save runs.
      setPhase(kept.savedAt === null ? 'none' : kept.stale ? 'saving' : 'saved');
      // ALWAYS ON: every open with signal refreshes the copy (the worker skips pages it saved < 30 min ago — unless the
      // copy's version differs from this page's). Not from the copy itself: it was opened because the network failed.
      if (auto && isOnline && copyAt === null) void save(false);
      else if (kept.stale) setPhase('failed');
    });
    const goOnline = () => {
      setOnline(true);
      setNow(Date.now());
    };
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    // The age in the mark moves on while the page stays open ("Saved 3 hours ago" turns amber on its own).
    const tick = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      alive = false;
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.clearInterval(tick);
    };
  }, [viewer, eventId, key, auto, save, version]);

  const update = useCallback(async () => {
    // The saved copy, or a page from before an update: only loading it again brings the latest.
    if (onCopy !== null || problem === 'behind') {
      window.location.reload();
      return false;
    }
    return save(true);
  }, [save, onCopy, problem]);
  return { phase, savedAt, online, now, open, installed, onCopy, stale, problem, update };
}

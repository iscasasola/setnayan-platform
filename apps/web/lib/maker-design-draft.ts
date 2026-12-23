/**
 * 📝 MAKER DRAFTS — a design in progress is kept on this device until it is sent.
 *
 * Owner, 22 Dec 2026: "keep building the next versions of the makers" — the maker walkthrough's leftovers: closing a
 * designer before Send lost the whole design. Every maker (Cake, Gown, Shoe, Jewellery, Bag) now keeps its design in
 * progress in this browser's localStorage, and the next open of the same maker in the same chat picks it up with the
 * line "Picked up where you left off · Start fresh". Sending clears it.
 *
 *   · ONE helper for all five (this file + `app/_components/maker-design-draft.tsx`). No database table: a draft is the
 *     couple's own unsent work on their own device; nothing reaches the shop until Send.
 *   · Keyed by maker + chat thread (a thread is one couple's chat with one shop for one event) + where the design
 *     started: a fresh design, or a hash of the sent design / shared look it was opened from ("Change my design").
 *     So a draft never lands on a different design than the one it was made from.
 *   · Read back through each maker's own server check (`sanitize*Config` against the shop's current offer): a draft the
 *     shop's offer no longer allows is not restored.
 *   · Kept 30 days. Storage refused (a private window) = no draft, never an error.
 *
 * Pure: takes the Storage it works on, so it is tested without a browser. 🔒 lib/maker-design-drafts-are-kept-until-sent.test.ts
 */
import type { MakerKey } from '@/lib/makers';

export const MAKER_DRAFT_PREFIX = 'sn:design-draft:v1:';
/** A draft older than this is dropped, not restored. */
export const MAKER_DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** A draft larger than this is not kept (every maker's design is far smaller). */
export const MAKER_DRAFT_MAX_CHARS = 200_000;

export const MAKER_DRAFT_WORDS = { restored: 'Picked up where you left off', fresh: 'Start fresh' } as const;

/** Small, stable FNV-1a hash of what the designer was opened from (a sent design or a shared look). */
export function makerDraftFrom(start: unknown): string {
  if (start == null) return 'new';
  let s: string;
  try {
    s = JSON.stringify(start) ?? '';
  } catch {
    return 'new';
  }
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `s${(h >>> 0).toString(36)}`;
}

export function makerDraftKey(maker: MakerKey, threadId: string, start: unknown): string {
  return `${MAKER_DRAFT_PREFIX}${maker}:${threadId}:${makerDraftFrom(start)}`;
}

/**
 * `aside`: kept with the design but not part of it — where she was in the maker (the Gown Maker's step). Moving around
 * alone never makes a draft; it rides along with one. (Owner, 23 Dec 2026, the drafts' follow-ups: "reopen on the step
 * where she stopped".)
 */
type DraftRecord = { v: 1; at: number; value: unknown; aside?: unknown };

/** The stored design, unchecked (each maker checks it against the shop's offer), or null. */
export function readMakerDraft(store: Storage | null, key: string, now = Date.now()): unknown | null {
  return readMakerDraftRecord(store, key, now)?.value ?? null;
}

/** The stored design and what was kept aside with it (unchecked), or null. */
export function readMakerDraftRecord(store: Storage | null, key: string, now = Date.now()): { value: unknown; aside: unknown } | null {
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const rec = JSON.parse(raw) as Partial<DraftRecord> | null;
    if (!rec || rec.v !== 1 || typeof rec.at !== 'number' || rec.value == null || now - rec.at > MAKER_DRAFT_MAX_AGE_MS) {
      store.removeItem(key);
      return null;
    }
    return { value: rec.value, aside: rec.aside ?? null };
  } catch {
    return null;
  }
}

export function writeMakerDraft(store: Storage | null, key: string, value: unknown, now = Date.now(), aside?: unknown): boolean {
  if (!store) return false;
  try {
    const raw = JSON.stringify((aside === undefined ? { v: 1, at: now, value } : { v: 1, at: now, value, aside }) satisfies DraftRecord);
    if (raw.length > MAKER_DRAFT_MAX_CHARS) return false;
    store.setItem(key, raw);
    return true;
  } catch {
    return false;
  }
}

export function removeMakerDraft(store: Storage | null, key: string): void {
  try {
    store?.removeItem(key);
  } catch {
    // Storage refused: there is nothing to remove.
  }
}

/** This browser's localStorage, or null where there is none (the server) or it is refused. */
export function makerDraftStore(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

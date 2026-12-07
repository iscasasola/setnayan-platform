/**
 * seating-other-windows.ts — ONE EDITABLE SEAT PLAN PER PERSON, however many windows they open it in (7 Dec 2026).
 *
 * 🪟 The editor lock (`use-seating-lock.ts`) is keyed by PERSON: a second tab, or the phone beside the computer, asks
 * `acquire_seating_editor_lock` and hears `refreshed` ("already yours") — so both windows went to editing, and neither
 * followed the other (`use-seating-live-refresh.ts` listens only on a view-only surface). Two editable copies of one
 * plan, each saving over the other.
 *
 * The lock RPC stays as it is (no migration). Each OPEN of the plan gets its own id (`newWindowId`), and while it edits
 * it publishes WHEN it claimed the edit — the server's clock from the acquire envelope, so a phone and a laptop whose
 * clocks disagree still agree on the order. This person's other windows hear it on presence (another device) and on
 * this browser's own `BroadcastChannel` (another tab). The newest claim keeps the edit; every older window steps back
 * to view-only — it writes what it had not saved first, still under the same lock — and says "you're editing in
 * another window". A touch there claims it again, and the other window steps back the same way.
 *
 * Pure (no React, no Supabase): the node guard drives two windows through it —
 * `the-same-person-edits-in-one-window.test.ts`.
 */

/** One open of the plan, as the person's other windows see it. `since` is null while it is not editing. */
export type WindowClaim = { id: string; since: string | null };

/** A message on this browser's channel between one person's tabs of one plan. */
export type WindowMessage =
  /** "I am here — say your claim" (a window that just opened). */
  | { kind: 'hello'; id: string }
  /** "This is my claim" (null: I am not editing). */
  | { kind: 'claim'; id: string; since: string | null }
  /** "I closed." */
  | { kind: 'gone'; id: string };

export const NO_WINDOWS: readonly WindowClaim[] = Object.freeze([]);

/**
 * A fresh id for ONE open of the plan. Never `sessionStorage`: "Duplicate tab" copies it, and the copy would be the
 * same window to itself.
 */
export function newWindowId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/** The channel this browser's tabs of one person's plan talk on. */
export function windowChannelName(eventId: string, personId: string): string {
  return `setnayan-seat-plan-windows:${eventId}:${personId}`;
}

const ms = (iso: string | null): number => {
  if (!iso) return Number.NaN;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Number.NaN : t;
};

/**
 * Did claim `a` come AFTER claim `b`? The later claim keeps the edit. Same millisecond: the larger id, so both windows
 * reach the same answer. A claim the clock cannot read is never the later one.
 */
export function claimIsNewer(a: WindowClaim, b: WindowClaim): boolean {
  const ta = ms(a.since);
  const tb = ms(b.since);
  if (Number.isNaN(ta)) return false;
  if (Number.isNaN(tb)) return true;
  if (ta !== tb) return ta > tb;
  return a.id > b.id;
}

/** Some other window of this person holds the edit. */
export function editingElsewhere(others: readonly WindowClaim[]): boolean {
  return others.some((w) => w.since !== null);
}

/** Another window of this person claimed the edit after this one did — this one must step back. */
export function anotherWindowIsNewer(mine: WindowClaim, others: readonly WindowClaim[]): boolean {
  if (mine.since === null) return editingElsewhere(others);
  return others.some((w) => w.id !== mine.id && w.since !== null && claimIsNewer(w, mine));
}

/** What a window's lock does when its person's other windows change. */
export type WindowStep =
  /** Editing, and a newer window claimed it: write what is unsaved, then view-only ("in another window"). */
  | 'step_back'
  /** Not editing and not asking, and another window edits: view-only, following that window live. */
  | 'look_only'
  /** View-only because another window edited, and none does now: back to idle (a touch takes it). */
  | 'free'
  | null;

export function windowStep(
  me: { status: string; why: string | null; claim: WindowClaim },
  others: readonly WindowClaim[],
): WindowStep {
  if (me.status === 'editing') return anotherWindowIsNewer(me.claim, others) ? 'step_back' : null;
  if (me.status === 'idle') return editingElsewhere(others) ? 'look_only' : null;
  if (me.status === 'view_only' && me.why === 'elsewhere') return editingElsewhere(others) ? null : 'free';
  return null;
}

/** Same windows, same claims (order ignored). */
export function sameWindows(a: readonly WindowClaim[], b: readonly WindowClaim[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  const byId = new Map(a.map((w) => [w.id, w.since] as const));
  return b.every((w) => byId.has(w.id) && byId.get(w.id) === w.since);
}

/**
 * Two sources of the same windows (presence, and this browser's channel) as one list. A window either source sees
 * claiming is claiming — the later of the two claims — so a source that is slower to hear "stepped back" never frees
 * the plan early, and one that has not heard a new window yet never hides it.
 */
export function mergeWindows(a: readonly WindowClaim[], b: readonly WindowClaim[]): readonly WindowClaim[] {
  if (b.length === 0) return a;
  if (a.length === 0) return b;
  const out = new Map<string, WindowClaim>();
  for (const w of [...a, ...b]) {
    const had = out.get(w.id);
    out.set(w.id, !had ? w : had.since === null ? w : w.since === null ? had : claimIsNewer(w, had) ? w : had);
  }
  return [...out.values()];
}

/**
 * A window that held the edit has let it go — stepped back (after writing what it had not saved), tapped Done, or
 * closed. Whoever is still open reads the plan once: those writes landed where nobody was listening.
 */
export function aWindowLetGo(prev: readonly WindowClaim[], next: readonly WindowClaim[]): boolean {
  return prev.some((p) => p.since !== null && !next.some((n) => n.id === p.id && n.since !== null));
}

/** One presence entry, as far as windows go (`use-seating-presence.ts` tracks these beside the name and lock). */
type WindowMeta = { window?: string | null; editSince?: string | null };

/**
 * This person's OTHER windows, read off a presence `sync`: the entries under their own key (each open of the plan
 * tracks one) that are not this window. Other people are not windows — they are peers (`nextPeers`). Returns `prev`
 * itself when nothing changed, so the caller sets no state for an unchanged sync.
 */
export function otherWindowsOnPresence(
  prev: readonly WindowClaim[],
  state: Record<string, readonly WindowMeta[] | undefined>,
  meId: string,
  windowId: string | null,
): readonly WindowClaim[] {
  if (!windowId) return prev.length === 0 ? prev : NO_WINDOWS;
  const next: WindowClaim[] = [];
  for (const meta of state[meId] ?? []) {
    const id = meta?.window;
    if (typeof id !== 'string' || id.length === 0 || id === windowId) continue;
    next.push({ id, since: typeof meta.editSince === 'string' ? meta.editSince : null });
  }
  if (next.length === 0) return prev.length === 0 ? prev : NO_WINDOWS;
  return sameWindows(prev, next) ? prev : next;
}

/** A message off the channel, or null when it is not one of ours. */
export function readWindowMessage(data: unknown): WindowMessage | null {
  if (!data || typeof data !== 'object') return null;
  const m = data as { kind?: unknown; id?: unknown; since?: unknown };
  if (typeof m.id !== 'string' || m.id.length === 0) return null;
  if (m.kind === 'hello' || m.kind === 'gone') return { kind: m.kind, id: m.id };
  if (m.kind === 'claim' && (m.since === null || typeof m.since === 'string')) return { kind: 'claim', id: m.id, since: m.since };
  return null;
}

/** The windows this channel has heard of, after one message. `gone` forgets the window; `hello` changes nothing. */
export function windowsAfterMessage(prev: readonly WindowClaim[], m: WindowMessage): readonly WindowClaim[] {
  if (m.kind === 'hello') return prev;
  const rest = prev.filter((w) => w.id !== m.id);
  const next = m.kind === 'gone' ? rest : [...rest, { id: m.id, since: m.since }];
  if (next.length === 0) return prev.length === 0 ? prev : NO_WINDOWS;
  return sameWindows(prev, next) ? prev : next;
}

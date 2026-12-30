/**
 * 🪑 SEAT CHANGES WAIT FOR DONE (owner 10 Dec 2026, Setnayan-specs DECISION_LOG 2026-12-10: "Seat changes wait for Done;
 * no Undo. Add 'Clear this table'." Drawing PR #8958 @ d08a78c16d, `build-sessions/seat-plan-done-2026-12-10/`, approved
 * with the Back amendment: Back with unsaved changes asks Save · Discard · Keep editing).
 *
 * The seat plan keeps ONE list of the seat changes made since the last save. Nothing is written while it grows: each
 * change carries the SHIPPED server calls it would have made (by name and form fields, so the list can be kept on the
 * device when the tab closes) and the seats it draws (`ops`, absolute: "Ana sits at Table 4, chair 9"). The editor draws
 * the saved plan with every change laid over it (`overlaySeatChanges`, `overlayChairs`); Done sends the calls in order
 * through `useSeatingWrites()`, the existing actions (no new server action — the cap).
 *
 * Pure: no React, no Supabase, no Node (it runs in the browser). 🔒 lib/seat-plan-pending.test.ts
 */

import { formatCount } from '@/lib/format-number';

/** What a change draws on the plan. Every op is absolute, so laying one twice (or over a newer read) is harmless. */
export type PendingSeatOp =
  | { type: 'seat'; guestId: string; tableId: string; seat: number | null }
  | { type: 'unseat'; guestId: string }
  | { type: 'seatGroup'; ids: string[]; tableId: string }
  | { type: 'lock'; guestId: string; locked: boolean }
  /** 🔢 Seat plan 2a (spec #8979): a guest's seating priority (1–4, null = their role's) waits for Done like a seat. */
  | { type: 'priority'; guestId: string; value: number | null };

/** A chair taken away from a table, or given back (`setTableSeat`). */
export type PendingChairOp = { tableId: string; seat: number; removed: boolean };

/** The shipped calls a change sends on Done. `acceptArrange` is the auto-arrange plan's own path (seat-plan-calls.ts). */
export const PENDING_CALLS = [
  'assignGuest',
  'unassignGuest',
  'swapSeats',
  'swapTableOccupants',
  'assignGroup',
  'seatRoleAtTable',
  'toggleSeatLock',
  'lockAndFill',
  'autoArrange',
  'setTableSeat',
  'acceptArrange',
  'setGuestSeatingPriority',
] as const;
export type PendingCallName = (typeof PENDING_CALLS)[number];

export type PendingCall = { call: PendingCallName; fields: Array<[string, string]> };

/** One row of the changes sheet: a hand move, a lock, a bulk run (one row for the whole run), a cleared table. */
export type PendingSeatChange = {
  id: string;
  /** When it was made (ms) — the sheet lists newest first. */
  at: number;
  /** The row's first line ("Ana Reyes", "Auto arrange", "Table 4"). */
  label: string;
  /** Its second line ("Table 2 → Table 4, seat 9", "38 guests seated"). */
  detail: string;
  calls: PendingCall[];
  ops: PendingSeatOp[];
  chairs?: PendingChairOp[];
};

/** The seat facts a change touches — the editor's guest rows carry more; only these move. */
export type SeatFacts = {
  guest_id: string;
  seated_table_id: string | null;
  seat_number: number | null;
  seat_locked: boolean;
  seat_placed_by?: string | null;
  /** Their priority override (1–4), null = their role's. Optional: a caller that never sets one need not carry it. */
  seating_priority?: number | null;
};

/** One op over the guests (the shipped optimistic reducer, moved here so the pending list and a press draw alike). */
export function applySeatOp<G extends SeatFacts>(state: readonly G[], op: PendingSeatOp): G[] {
  switch (op.type) {
    // 🪑 A hand placement: the server stamps it 'couple' (`placedByCouple`), so the drawn row says so too.
    case 'seat':
      return state.map((g) => (g.guest_id === op.guestId ? { ...g, seated_table_id: op.tableId, seat_number: op.seat, seat_placed_by: 'couple' } : g));
    case 'unseat':
      return state.map((g) => (g.guest_id === op.guestId ? { ...g, seated_table_id: null, seat_number: null } : g));
    case 'lock':
      return state.map((g) => (g.guest_id === op.guestId ? { ...g, seat_locked: op.locked } : g));
    case 'priority':
      return state.map((g) => (g.guest_id === op.guestId ? { ...g, seating_priority: op.value } : g));
    case 'seatGroup': {
      const set = new Set(op.ids);
      return state.map((g) => (set.has(g.guest_id) ? { ...g, seated_table_id: op.tableId, seat_number: null, seat_placed_by: 'couple' } : g));
    }
  }
}

/** The saved guests with every waiting change laid over them, oldest first. */
export function overlaySeatChanges<G extends SeatFacts>(saved: readonly G[], changes: readonly PendingSeatChange[]): G[] {
  let state = saved as G[];
  for (const c of changes) for (const op of c.ops) state = applySeatOp(state, op);
  return state;
}

/** The saved tables with every waiting chair change laid over them. `removed_seats` stays sorted. */
export function overlayChairs<T extends { table_id: string; removed_seats?: number[] | null }>(saved: readonly T[], changes: readonly PendingSeatChange[]): T[] {
  const chairs = changes.flatMap((c) => c.chairs ?? []);
  if (chairs.length === 0) return saved as T[];
  const byTable = new Map<string, Set<number>>();
  for (const t of saved) byTable.set(t.table_id, new Set(t.removed_seats ?? []));
  for (const ch of chairs) {
    const set = byTable.get(ch.tableId);
    if (!set) continue;
    if (ch.removed) set.add(ch.seat);
    else set.delete(ch.seat);
  }
  return saved.map((t) => {
    const next = [...(byTable.get(t.table_id) ?? [])].sort((a, b) => a - b);
    const was = t.removed_seats ?? [];
    return next.length === was.length && next.every((s, i) => s === was[i]) ? t : { ...t, removed_seats: next };
  });
}

/**
 * The guests whose seat is not what was saved — the NET count (drawing pick 2: a guest moved away and back again is 0).
 * A seat, a chair number or a lock that differs counts the guest once.
 */
export function changedGuestIds(saved: readonly SeatFacts[], now: readonly SeatFacts[]): string[] {
  const before = new Map(saved.map((g) => [g.guest_id, g] as const));
  const out: string[] = [];
  for (const g of now) {
    const b = before.get(g.guest_id);
    if (!b) continue;
    if (
      b.seated_table_id !== g.seated_table_id ||
      b.seat_number !== g.seat_number ||
      Boolean(b.seat_locked) !== Boolean(g.seat_locked) ||
      (b.seating_priority ?? null) !== (g.seating_priority ?? null)
    )
      out.push(g.guest_id);
  }
  return out;
}

/** Chairs whose state differs from the save, as "tableId:seat". */
export function changedChairKeys(saved: ReadonlyArray<{ table_id: string; removed_seats?: number[] | null }>, now: ReadonlyArray<{ table_id: string; removed_seats?: number[] | null }>): string[] {
  const before = new Map(saved.map((t) => [t.table_id, new Set(t.removed_seats ?? [])] as const));
  const out: string[] = [];
  for (const t of now) {
    const b = before.get(t.table_id) ?? new Set<number>();
    const a = new Set(t.removed_seats ?? []);
    for (const s of a) if (!b.has(s)) out.push(`${t.table_id}:${s}`);
    for (const s of b) if (!a.has(s)) out.push(`${t.table_id}:${s}`);
  }
  return out;
}

/** The tables the dashed ring marks: where a changed guest sat, where they sit now, and every table with a changed chair. */
export function changedTableIds(saved: readonly SeatFacts[], now: readonly SeatFacts[], chairKeys: readonly string[] = []): Set<string> {
  const before = new Map(saved.map((g) => [g.guest_id, g] as const));
  const out = new Set<string>();
  const nowById = new Map(now.map((g) => [g.guest_id, g] as const));
  for (const id of changedGuestIds(saved, now)) {
    const b = before.get(id);
    const n = nowById.get(id);
    if (b?.seated_table_id) out.add(b.seated_table_id);
    if (n?.seated_table_id) out.add(n.seated_table_id);
  }
  for (const k of chairKeys) out.add(k.slice(0, k.lastIndexOf(':')));
  return out;
}

/** How many seat changes wait: changed guests plus changed chairs (each counted once). */
export function pendingSeatCount(saved: readonly SeatFacts[], now: readonly SeatFacts[], chairKeys: readonly string[] = []): number {
  return changedGuestIds(saved, now).length + chairKeys.length;
}

/**
 * 🔢 THE ONE COUNT (controller review of #8967, 10 Dec 2026: the chip said "1 change" while Done said "Saved 1 of 2").
 * How many seat changes a list makes over the saved seats, counted the chip's way: each guest whose seat differs, each
 * chair taken away or given back — NET (a guest moved away and back again is 0). The chip, the changes sheet, the leave
 * question and Done's line all read this. 🔒 lib/seat-plan-pending.test.ts
 */
export function seatChangeCount<T extends { table_id: string; removed_seats?: number[] | null }>(
  savedGuests: readonly SeatFacts[],
  savedTables: readonly T[],
  list: readonly PendingSeatChange[],
): number {
  if (list.length === 0) return 0;
  return pendingSeatCount(savedGuests, overlaySeatChanges(savedGuests, list), changedChairKeys(savedTables, overlayChairs(savedTables, list)));
}

/** The hand calls a later change can stand in for: each one's ops name every guest it moves or locks, and nothing else. */
const FOLDING_CALLS: ReadonlySet<PendingCallName> = new Set(['assignGuest', 'unassignGuest', 'swapSeats', 'toggleSeatLock', 'setGuestSeatingPriority']);

/** What a hand change sets, as "seat:<guest>" / "lock:<guest>" — null for a change that can't fold (a bulk run, a chair). */
function setsOf(c: PendingSeatChange): Set<string> | null {
  if (c.chairs?.length || c.calls.some((x) => !FOLDING_CALLS.has(x.call))) return null;
  const out = new Set<string>();
  for (const op of c.ops) {
    if (op.type === 'seatGroup') return null;
    out.add(`${op.type === 'lock' ? 'lock' : op.type === 'priority' ? 'priority' : 'seat'}:${op.guestId}`);
  }
  return out;
}

/**
 * 🪑 ONE CHANGE INTO THE LIST, FOLDED (found walking #8967, 10 Dec 2026: Maria seated at Choir, taken off, seated at
 * Family — Done still sent "Maria → Choir" first, Choir refused it, and Done stopped on a write nobody wanted any more).
 * A hand change at the end of the list that only set what the new one sets again is dropped — its write would be undone
 * at once. Only the end folds, so every other write keeps its order. A list that comes back to the saved seats (net 0,
 * the chip's own count) is emptied: Done has nothing to send. 🔒 lib/seat-plan-pending.test.ts
 */
export function foldSeatChange<T extends { table_id: string; removed_seats?: number[] | null }>(
  list: readonly PendingSeatChange[],
  change: PendingSeatChange,
  savedGuests: readonly SeatFacts[],
  savedTables: readonly T[],
): PendingSeatChange[] {
  const next = [...list];
  const covers = setsOf(change);
  if (covers) {
    for (let tail = next.at(-1); tail; tail = next.at(-1)) {
      const sets = setsOf(tail);
      if (!sets || sets.size === 0 || [...sets].some((k) => !covers.has(k))) break;
      next.pop();
    }
  }
  next.push(change);
  return seatChangeCount(savedGuests, savedTables, next) === 0 ? [] : next;
}

/**
 * Done's tally in the chip's unit: everything the chip counted when Done was pressed (`total`), and what is still not
 * saved after the first `sent` changes of the list landed (`left` — the chip's next number). `layout` is the layout's
 * unsaved count, which stays unsaved when a seat change is refused (the layout is written after the seats).
 */
export function doneTally<T extends { table_id: string; removed_seats?: number[] | null }>(
  savedGuests: readonly SeatFacts[],
  savedTables: readonly T[],
  list: readonly PendingSeatChange[],
  sent: number,
  layout = 0,
): { total: number; left: number } {
  const landed = list.slice(0, sent);
  const left = seatChangeCount(overlaySeatChanges(savedGuests, landed), overlayChairs(savedTables, landed), list.slice(sent)) + layout;
  const total = Math.max(seatChangeCount(savedGuests, savedTables, list) + layout, left);
  return { total, left };
}

/** The chip's words: "1 change" · "3 changes" (the shipped chip said "N unsaved" for the layout alone). */
export function changesWords(n: number, fmt: (n: number) => string = String): string {
  return `${fmt(n)} ${n === 1 ? 'change' : 'changes'}`;
}

/** A call's form for sending NOW: the fields it was made with, and the lock this window holds now (never the one it was
 *  made under — a draft kept from yesterday sends under today's lock). */
export function pendingForm(call: PendingCall, lockId: string | null): FormData {
  const fd = new FormData();
  for (const [k, v] of call.fields) if (k !== 'lock_id') fd.append(k, v);
  fd.set('lock_id', lockId ?? '');
  return fd;
}

/** A FormData as the list keeps it (strings only — the seat plan's forms carry no files). */
export function fieldsOf(fd: FormData): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const [k, v] of fd.entries()) if (typeof v === 'string' && k !== 'lock_id') out.push([k, v]);
  return out;
}

// ── Done, partway ───────────────────────────────────────────────────────────────────────────────────────────────

/** What Done says after sending the list: everything saved, or "Saved 9 of 11 changes. 2 couldn't be saved: <reason>." —
 *  never a ✓ for a part (drawing board 8). The numbers are `doneTally`'s, in the chip's unit. */
export function doneWords(sent: number, failed: number, reason: string | null): string {
  if (failed === 0) return 'Saved. Others can edit the plan now.';
  const why = reason ? `: ${reason.replace(/[.\s]+$/, '')}.` : '.';
  return `Saved ${formatCount(sent - failed)} of ${changesWords(sent, formatCount)}. ${formatCount(failed)} couldn’t be saved${why}`;
}

// ── Kept on the device when the tab closes (drawing pick 3, board 10) ─────────────────────────────────────────────

export const SEAT_DRAFT_VERSION = 1;

export type SeatDraft = {
  v: typeof SEAT_DRAFT_VERSION;
  eventId: string;
  /** The saved plan these changes were made on (`savedSeatsStamp`). Changed since → they are not put back. */
  stamp: string;
  /** When they were kept (ms). */
  keptAt: number;
  changes: PendingSeatChange[];
};

export function seatDraftKey(eventId: string): string {
  return `seating:draft:${eventId}`;
}

/** A short fingerprint of the SAVED seats and chairs: who sits where (and locked), and each table's taken-away chairs. */
export function savedSeatsStamp(guests: readonly SeatFacts[], tables: ReadonlyArray<{ table_id: string; removed_seats?: number[] | null }>): string {
  const seats = guests
    .filter((g) => g.seated_table_id)
    .map((g) => `${g.guest_id}:${g.seated_table_id}:${g.seat_number ?? '-'}:${g.seat_locked ? 1 : 0}`)
    .sort()
    .join(',');
  const chairs = tables
    .map((t) => `${t.table_id}:${[...(t.removed_seats ?? [])].sort((a, b) => a - b).join('.')}`)
    .sort()
    .join(',');
  // djb2, twice over (seats, then chairs) — a fingerprint, not a secret.
  let h = 5381;
  for (const ch of `${seats}|${chairs}`) h = ((h << 5) + h + ch.charCodeAt(0)) | 0;
  return `${(h >>> 0).toString(36)}.${seats.length}.${chairs.length}`;
}

const isStr = (x: unknown): x is string => typeof x === 'string';
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

type OpOf<T extends PendingSeatOp['type']> = Extract<PendingSeatOp, { type: T }>;

/**
 * One reader per kind of op. The mapped type makes a missing one a type error: `priority` was added to the list without
 * a reader (seat plan 2a), so a kept draft holding one priority change read as malformed and EVERY change in it was lost.
 */
const OP_READERS: { [T in PendingSeatOp['type']]: (r: Record<string, unknown>) => OpOf<T> | null } = {
  seat: (r) => (isStr(r.guestId) && isStr(r.tableId) && (r.seat === null || isNum(r.seat)) ? { type: 'seat', guestId: r.guestId, tableId: r.tableId, seat: r.seat } : null),
  unseat: (r) => (isStr(r.guestId) ? { type: 'unseat', guestId: r.guestId } : null),
  lock: (r) => (isStr(r.guestId) && typeof r.locked === 'boolean' ? { type: 'lock', guestId: r.guestId, locked: r.locked } : null),
  priority: (r) => (isStr(r.guestId) && (r.value === null || isNum(r.value)) ? { type: 'priority', guestId: r.guestId, value: r.value } : null),
  seatGroup: (r) => (isStr(r.tableId) && Array.isArray(r.ids) && r.ids.every(isStr) ? { type: 'seatGroup', ids: r.ids, tableId: r.tableId } : null),
};

function readOp(o: unknown): PendingSeatOp | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  if (!isStr(r.type) || !Object.hasOwn(OP_READERS, r.type)) return null;
  return OP_READERS[r.type as PendingSeatOp['type']](r);
}

function readChange(o: unknown): PendingSeatChange | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  if (!isStr(r.id) || !isNum(r.at) || !isStr(r.label) || !isStr(r.detail) || !Array.isArray(r.calls) || !Array.isArray(r.ops)) return null;
  const calls: PendingCall[] = [];
  for (const c of r.calls) {
    const cc = c as Record<string, unknown> | null;
    if (!cc || !(PENDING_CALLS as readonly string[]).includes(cc.call as string) || !Array.isArray(cc.fields)) return null;
    if (!cc.fields.every((f) => Array.isArray(f) && f.length === 2 && isStr(f[0]) && isStr(f[1]))) return null;
    calls.push({ call: cc.call as PendingCallName, fields: cc.fields as Array<[string, string]> });
  }
  const ops: PendingSeatOp[] = [];
  for (const x of r.ops) {
    const op = readOp(x);
    if (!op) return null;
    ops.push(op);
  }
  let chairs: PendingChairOp[] | undefined;
  if (r.chairs !== undefined) {
    if (!Array.isArray(r.chairs)) return null;
    chairs = [];
    for (const x of r.chairs) {
      const ch = x as Record<string, unknown> | null;
      if (!ch || !isStr(ch.tableId) || !isNum(ch.seat) || typeof ch.removed !== 'boolean') return null;
      chairs.push({ tableId: ch.tableId, seat: ch.seat, removed: ch.removed });
    }
  }
  return { id: r.id, at: r.at, label: r.label, detail: r.detail, calls, ops, ...(chairs ? { chairs } : {}) };
}

/** A kept draft read back, or null when it is not one of this event's (anything malformed is dropped, never half read). */
export function parseSeatDraft(raw: unknown, eventId: string): SeatDraft | null {
  let v: unknown = raw;
  if (typeof raw === 'string') {
    try {
      v = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (o.v !== SEAT_DRAFT_VERSION || o.eventId !== eventId || !isStr(o.stamp) || !isNum(o.keptAt) || !Array.isArray(o.changes)) return null;
  const changes: PendingSeatChange[] = [];
  for (const c of o.changes) {
    const ch = readChange(c);
    if (!ch) return null;
    changes.push(ch);
  }
  if (changes.length === 0) return null;
  return { v: SEAT_DRAFT_VERSION, eventId, stamp: o.stamp, keptAt: o.keptAt, changes };
}

/** On return: the kept changes go back on the plan only while the saved plan is the one they were made on. */
export function draftOutcome(draft: SeatDraft, stampNow: string): 'restore' | 'stale' {
  return draft.stamp === stampNow ? 'restore' : 'stale';
}

/** The line a returned draft wears (board 10). */
export function draftLine(n: number, when: string, outcome: 'restore' | 'stale', fmt: (n: number) => string = String): string {
  const what = changesWords(n, fmt);
  return outcome === 'restore'
    ? `${what} from ${when}, not saved yet.`
    : `Your ${what} from ${when} ${n === 1 ? 'wasn’t' : 'weren’t'} kept: the plan was saved since.`;
}

// ── An auto-arrange plan, read in the browser ────────────────────────────────────────────────────────────────────

export type PlanSeatRow = { guest_id: string; table: string; seat_number: number };
export type PlanForList = {
  base: string;
  clear: string[];
  newTables: Array<Record<string, unknown> & { key: string }>;
  positions: Record<string, { x: number; y: number }>;
  rows: PlanSeatRow[];
  unseated: number;
};

function b64urlToText(s: string): string | null {
  try {
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function textToB64url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * A `planId` (lib/seat-plan-api.ts › `encodePlanId`: base64url JSON) read in the browser, so Accept can put the plan's
 * seats into the list instead of writing them. The server reads it again on Done and re-checks every hard rule; this
 * reader only has to be honest about what it draws. Null when it does not read.
 */
export function readPlanId(id: string): PlanForList | null {
  const text = b64urlToText(id);
  if (text === null) return null;
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!isStr(o.base) || !Array.isArray(o.clear) || !o.clear.every(isStr) || !Array.isArray(o.rows) || !Array.isArray(o.newTables)) return null;
  const rows: PlanSeatRow[] = [];
  for (const r of o.rows as Array<Record<string, unknown>>) {
    if (!r || !isStr(r.guest_id) || !isStr(r.table) || !isNum(r.seat_number)) return null;
    rows.push({ guest_id: r.guest_id, table: r.table, seat_number: r.seat_number });
  }
  const newTables = (o.newTables as unknown[]).filter((t): t is Record<string, unknown> & { key: string } => Boolean(t) && typeof t === 'object' && isStr((t as Record<string, unknown>).key));
  const positions = o.positions && typeof o.positions === 'object' ? (o.positions as Record<string, { x: number; y: number }>) : {};
  const unseated = isNum(o.unseated) ? o.unseated : 0;
  return { base: o.base, clear: o.clear as string[], newTables, positions, rows, unseated };
}

/** A plan written back as a `planId` (the same encoding the server reads). */
export function writePlanId(plan: PlanForList): string {
  return textToB64url(JSON.stringify(plan));
}

/** What a plan draws: everyone it takes off first, then everyone it seats. Rows on a table the plan adds are left out
 *  (the caller makes those tables first and names them). */
export function planOps(plan: Pick<PlanForList, 'clear' | 'rows'>): PendingSeatOp[] {
  return [
    ...plan.clear.map((guestId) => ({ type: 'unseat' as const, guestId })),
    ...plan.rows.filter((r) => !r.table.startsWith('new:')).map((r) => ({ type: 'seat' as const, guestId: r.guest_id, tableId: r.table, seat: r.seat_number })),
  ];
}

// ── The plan as the list draws it, for the engine's read-only answers (preview · seat check · fill) ─────────────────

export type OverlaySeat = { guest_id: string; table_id: string; seat_number: number | null; locked: boolean };

/** The seats as the plan SHOWS them (saved + waiting), for a preview that must plan on what is drawn. */
export function overlaySeats(now: readonly SeatFacts[]): OverlaySeat[] {
  return now.filter((g) => g.seated_table_id).map((g) => ({ guest_id: g.guest_id, table_id: g.seated_table_id!, seat_number: g.seat_number, locked: g.seat_locked === true }));
}

/**
 * 🛡 SERVER SIDE: the seats a read-only answer plans on. With no `seats` sent, the saved ones. With them, the waiting
 * plan — but only guests and tables of THIS event (anything else is dropped), each guest once, a saved row's own fields
 * kept where the seat is the same. Never written: only the preview, the seat check and the fill's preview read it.
 */
export function seatsFromOverlay<R extends { guest_id: string; table_id: string; seat_number: number | null; locked?: boolean; placed_by?: string | null; assignment_id?: string }>(
  raw: unknown,
  saved: readonly R[],
  guestIds: ReadonlySet<string>,
  tableIds: ReadonlySet<string>,
): R[] {
  if (typeof raw !== 'string' || raw.length === 0) return saved as R[];
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return saved as R[];
  }
  if (!Array.isArray(v) || v.length > 5000) return saved as R[];
  const savedBy = new Map(saved.map((r) => [r.guest_id, r] as const));
  const seen = new Set<string>();
  const out: R[] = [];
  for (const x of v) {
    const o = x as Record<string, unknown> | null;
    if (!o || !isStr(o.guest_id) || !isStr(o.table_id)) continue;
    if (!guestIds.has(o.guest_id) || !tableIds.has(o.table_id) || seen.has(o.guest_id)) continue;
    const seat = o.seat_number === null ? null : isNum(o.seat_number) && Number.isInteger(o.seat_number) && o.seat_number >= 0 ? o.seat_number : null;
    seen.add(o.guest_id);
    const was = savedBy.get(o.guest_id);
    const same = was && was.table_id === o.table_id && was.seat_number === seat;
    out.push({
      ...(same ? was : ({ assignment_id: `waiting:${o.guest_id}`, placed_by: 'couple' } as unknown as R)),
      guest_id: o.guest_id,
      table_id: o.table_id,
      seat_number: seat,
      locked: o.locked === true,
    } as R);
  }
  return out;
}

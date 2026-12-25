/**
 * "YOUR CHECKLIST" — the last 30 days, for each identified guest (owner
 * 2026-09-26, DECISION_LOG "THE LAST 30 DAYS: EACH GUEST GETS YOUR CHECKLIST"
 * and "THE GUEST CHECKLIST IS INTERACTIVE — THEY TICK WHAT IS READY").
 *
 * Owner, verbatim: *"When we are on the countdown to the last 30 days. remind
 * each guest of what they need. the clothes they need? motif? etc."* →
 * *"something interactive they can mark checked if those are ready"*.
 *
 * Pure — no I/O. The page gathers the facts; this decides which items exist,
 * what each says, and how many are ticked. An item with nothing true to say is
 * NOT drawn (a "Your table" with no table is a promise, not a checklist item).
 *
 * 🔑 TICKS BELONG TO THE GUEST (saved server-side, `guest_checklist_ticks`),
 * never to the device, and are private to them.
 */

/* 🎨 No 'motif' (owner 2026-11-26, "remove motif colors. just keep what to wear"): the motif is the event's palette,
   not what a guest wears. An old stored 'motif' tick is dropped by `sanitizeTicks` on read — no migration. */
export const CHECKLIST_KEYS = ['wear', 'arrive', 'table', 'pass'] as const;
export type ChecklistKey = (typeof CHECKLIST_KEYS)[number];

export function isChecklistKey(v: unknown): v is ChecklistKey {
  return typeof v === 'string' && (CHECKLIST_KEYS as readonly string[]).includes(v);
}

/** Stored ticks are data a request wrote — keep only known keys, once each. */
export function sanitizeTicks(raw: unknown): ChecklistKey[] {
  if (!Array.isArray(raw)) return [];
  const out: ChecklistKey[] = [];
  for (const v of raw) if (isChecklistKey(v) && !out.includes(v)) out.push(v);
  return out;
}

/** Tick or untick one item — the stored array the save writes back. */
export function applyTick(current: readonly string[], key: ChecklistKey, done: boolean): ChecklistKey[] {
  const kept = sanitizeTicks(current).filter((k) => k !== key);
  return done ? [...kept, key] : kept;
}

/** The window: the 30 days before the event, up to and including the day before. */
export const CHECKLIST_WINDOW_DAYS = 30;

/**
 * Is the checklist shown today? Both dates are `YYYY-MM-DD` in the event's own
 * day (compared as calendar days, never through `new Date(eventDate)`, which is
 * midnight UTC and the previous evening in Manila).
 */
export function checklistShows(input: {
  eventDate: string | null | undefined;
  today: string;
  /** This guest's own answer: a guest who said no has nothing to prepare (guest walk, 24 Dec 2026). */
  rsvpStatus?: string | null;
}): boolean {
  if (input.rsvpStatus === 'declined') return false;
  const days = daysUntil(input);
  return days != null && days >= 1 && days <= CHECKLIST_WINDOW_DAYS;
}

/** A `YYYY-MM-DD` as a whole-day number, or null. */
function dayNumber(s: string | null | undefined): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? '');
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000;
}

export function daysUntil(input: { eventDate: string | null | undefined; today: string }): number | null {
  const e = dayNumber(input.eventDate);
  const t = dayNumber(input.today);
  if (e == null || t == null) return null;
  return Math.round(e - t);
}

export type ChecklistItem = {
  key: ChecklistKey;
  title: string;
  /** One quiet line under the title. */
  sub: string | null;
  /** One link on the line (Open in Maps · Save to Photos). */
  link?: { label: string; href: string; download?: boolean } | null;
};

/** The pass row's words: what to do. Done or not is the tick (`checklistProgress`), never these words. */
export const CHECKLIST_PASS_TITLE = 'Save your QR pass';

/** Does saving this row's file mean the row is done? The pass row: the save IS the readiness. */
export function savingTicks(item: Pick<ChecklistItem, 'key' | 'link'>): boolean {
  return item.key === 'pass' && Boolean(item.link?.download);
}

export function buildChecklist(input: {
  /** "Filipiniana formal" — the reader's own role's style, else the general dress code title. */
  wear: string | null;
  wearNote: string | null;
  /** "2:30 PM" — the first block of the run of show. */
  arriveBy: string | null;
  venueName: string | null;
  /** Only once the venue is open to this guest (they replied, or it is the day). */
  mapsHref: string | null;
  tableLabel: string | null;
  /** Where "Save to Photos" downloads this guest's own pass. Null: they have no
   *  pass yet (lib/pass-card.ts) — no pass item is drawn. */
  passHref: string | null;
}): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  if (input.wear || input.wearNote) {
    items.push({ key: 'wear', title: 'What to wear', sub: [input.wear, input.wearNote].filter(Boolean).join(' · ') || null });
  }
  if (input.arriveBy || input.venueName) {
    items.push({
      key: 'arrive',
      title: input.arriveBy ? `Arrive by ${input.arriveBy}` : 'How to get there',
      sub: input.venueName,
      link: input.mapsHref ? { label: 'Open in Maps', href: input.mapsHref } : null,
    });
  }
  if (input.tableLabel) items.push({ key: 'table', title: 'Your table', sub: input.tableLabel });
  if (input.passHref) {
    items.push({
      key: 'pass',
      // ☑ A TO-DO, NOT A STATUS (owner walk 2026-11-27, MASTER-PLAN B9): it read "Your QR pass saved" while the count
      // beside it said "0 of 1 ready" — two claims about one fact. Whether it is done is the tick's alone
      // (`checklistProgress`, the one reader), and "Save to Photos" ticks it when the save lands (guest-checklist.tsx).
      title: CHECKLIST_PASS_TITLE,
      sub: null,
      link: { label: 'Save to Photos', href: input.passHref, download: true },
    });
  }
  return items;
}

/** "3 of 5 ready", and whether they are all set. Only DRAWN items count. */
export function checklistProgress(items: readonly ChecklistItem[], ticks: readonly string[]): {
  ready: number;
  total: number;
  allSet: boolean;
} {
  const t = new Set(sanitizeTicks(ticks));
  const ready = items.filter((i) => t.has(i.key)).length;
  return { ready, total: items.length, allSet: items.length > 0 && ready === items.length };
}

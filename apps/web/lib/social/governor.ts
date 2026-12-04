/**
 * apps/web/lib/social/governor.ts
 *
 * The posting clock of the social auto-publish pipeline. Pure functions, no I/O, no env.
 *
 * Owner, 30 Nov 2026 ("build all 7 slots", specs DECISION_LOG "SEVEN DAILY FACEBOOK SLOTS, EACH WITH ITS JOB"),
 * which SUPERSEDES the three daily slots of 28 Nov. Each slot has one job, and each post source is coded to its slot
 * (`SOURCE_SLOT`, `reslotKind`):
 *
 *   • 08:00 Manila  `morning`   the daily post: inspirational · problem-solving · what Setnayan is (the planned library)
 *   • 10:00 Manila  `suppliers` supplier spotlight: a new shop (`vendor_feature`)
 *   • 12:00 Manila  `noon`      the true fact of the week (`usage_fact`); on a holiday the planned greeting
 *                               (`holiday`, a planned row with its own date) holds this instant instead
 *   • 14:00 Manila  `afternoon` recognition and last-minute posts (badges, milestones, events done, live updates,
 *                               Sunday totals, the Saturday wedding series) and every post with no slot of its own
 *   • 16:00 Manila  `articles`  an Articles teaser (lib/social/articles-sweep.ts)
 *   • 18:00 Manila  `boost`     the owner's own post, the one he boosts (the admin "New post")
 *   • 20:00 Manila  `evening`   commentable, viral-ready (the planned library)
 *
 * An empty slot stays empty: nothing is ever composed just to fill one.
 *
 * The daily cap is the slots themselves: ONE post per slot instant, planned or automatic. A post that finds its
 * slot taken queues for the next free slot of its kind. Nothing is ever posted outside a slot: a slot is open from
 * its instant. Facebook holds the schedule (owner 2026-11-28, cron-free): any visit's flush hands the next ~7 days
 * of slot posts to Facebook as scheduled posts (lib/social/fb-queue.ts), and Facebook publishes them AT the slot. A
 * post that could not be handed over (composed under 10 minutes before its slot) goes out on the first visit inside
 * its slot's open hour (`SLOT_OPEN_MS`). A slot that still closes unposted is re-slotted, never posted late
 * (`slotVerdict`).
 *
 * TIMEZONE NOTE: the Philippines has no DST and PHT is pinned at UTC+08:00, so a fixed +08:00 offset is correct
 * year-round. If PH ever reintroduced DST (last seen 1990) this file is the single place to revisit.
 */

export type SocialPlatform = 'facebook' | 'instagram' | 'tiktok';

/** The seven daily slots, plus `holiday`: the planned greeting that holds the 12:00 instant on its own date. */
export type SocialSlot = 'morning' | 'suppliers' | 'noon' | 'afternoon' | 'articles' | 'boost' | 'evening' | 'holiday';

/** A slot the governor hands out (every kind but the date-bound holiday greeting). */
export type DailySlot = Exclude<SocialSlot, 'holiday'>;

/** Manila wall-clock hour of each slot. */
export const SLOT_HOUR: Readonly<Record<SocialSlot, number>> = {
  morning: 8,
  suppliers: 10,
  noon: 12,
  holiday: 12,
  afternoon: 14,
  articles: 16,
  boost: 18,
  evening: 20,
};

/** The seven slots every day carries, in time order. */
export const DAILY_SLOTS: readonly DailySlot[] = ['morning', 'suppliers', 'noon', 'afternoon', 'articles', 'boost', 'evening'];

/** The slot every post with no slot of its own takes (recognitions, milestones, recaps, live updates…). */
export const AUTO_POST_SLOT = 'afternoon' as const satisfies DailySlot;

/** The owner's own post (the admin "New post"): the one he boosts. */
export const OWNER_POST_SLOT = 'boost' as const satisfies DailySlot;

/** The Articles teaser's slot (lib/social/articles-sweep.ts stamps it on the row). */
export const ARTICLES_SLOT = 'articles' as const satisfies DailySlot;

/**
 * Each automatic source's own slot. A source not named here takes `AUTO_POST_SLOT`. A source whose rows come in
 * more than one kind (an announcement is an Articles teaser OR the owner's own post) stamps its slot on the row
 * instead, and `reslotKind` keeps it.
 */
export const SOURCE_SLOT: Readonly<Partial<Record<string, DailySlot>>> = {
  vendor_feature: 'suppliers',
  usage_fact: 'noon',
};

/** Every kind that sits at the same Manila hour as `kind` (the 12:00 noon slot shares its instant with holiday). */
export function kindsAtHour(kind: SocialSlot): SocialSlot[] {
  return (Object.keys(SLOT_HOUR) as SocialSlot[]).filter((k) => SLOT_HOUR[k] === SLOT_HOUR[kind]);
}

/** "8:00 AM, 10:00 AM, 12:00 NN, 2:00 PM, 4:00 PM, 6:00 PM or 8:00 PM" — the daily slots, for a refusal line. */
function slotTimeText(hour: number): string {
  if (hour === 12) return '12:00 NN';
  return `${hour % 12 === 0 ? 12 : hour % 12}:00 ${hour < 12 ? 'AM' : 'PM'}`;
}
const SLOT_TIMES_TEXT = (() => {
  const t = DAILY_SLOTS.map((s) => slotTimeText(SLOT_HOUR[s]));
  return `${t.slice(0, -1).join(', ')} or ${t[t.length - 1]}`;
})();

/** How long a slot stays open for dispatch after its instant: the first flush inside this hour posts it. */
export const SLOT_OPEN_MS = 60 * 60 * 1000;

/**
 * The 14:00 live composer looks for real news from 10:00 Manila until 13:50 — the last moment Facebook still takes
 * the post as a scheduled post (10 minutes ahead), so the same visit hands it over (owner 2026-11-28).
 */
export const LIVE_COMPOSE_FROM_HOUR = 10;

/** How far ahead `nextFreeSlot` looks for a free slot. */
const SCAN_DAYS = 800;

/** Fixed PHT offset (see the timezone note above). */
const PH_UTC_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A dated, one-day catch-up (owner, 29 Nov 2026: "move all schedules. we want the posts that were supposed to be
 * today" · "we can have 6 posts today. so everything goes in sync"). On a catch-up day ONLY:
 *   • the Facebook cap is `cap` posts instead of one per daily slot;
 *   • every whole Manila hour from `firstHour` to `lastHour` is a post instant, so two posts are always ≥ 1 h apart
 *     (`MIN_GAP_MS`) — the one-post-per-instant UNIQUE index keeps them on distinct hours;
 *   • only a row that already carries a slot kind may sit on an extra hour; the catch-up migration
 *     (supabase/migrations/…_facebook_catch_up_29_nov.sql) is what puts rows there.
 * Every other day keeps the three daily slots exactly. The exception expires by its date: it never matches again.
 */
export type CatchUpDay = { readonly cap: number; readonly firstHour: number; readonly lastHour: number };
export const CATCH_UP_DAYS: Readonly<Record<string, CatchUpDay>> = {
  '2026-11-29': { cap: 6, firstHour: 8, lastHour: 22 },
};
/** The minimum gap between two posts on a catch-up day (the whole-hour grid holds it). */
export const CATCH_UP_MIN_GAP_MS = 60 * 60 * 1000;

/** The catch-up rule for a PH day key, or null on every ordinary day. */
export function catchUpDay(dayKey: string): CatchUpDay | null {
  return CATCH_UP_DAYS[dayKey] ?? null;
}

/** How many Facebook posts a PH day may carry: the catch-up cap, else one per daily slot. */
export function dailyCap(dayKey: string): number {
  return catchUpDay(dayKey)?.cap ?? DAILY_SLOTS.length;
}

/** True when `instant` is a whole hour inside a catch-up day's posting hours. */
export function isCatchUpInstant(instant: Date): boolean {
  const ms = instant.getTime();
  if (Number.isNaN(ms)) return false;
  const rule = catchUpDay(phDayKey(instant));
  if (!rule) return false;
  if (ms % (60 * 60 * 1000) !== 0) return false; // PHT is a whole-hour offset, so a whole UTC hour is a whole PH hour
  const hour = new Date(ms + PH_UTC_OFFSET_MS).getUTCHours();
  return hour >= rule.firstHour && hour <= rule.lastHour;
}

/** True when a catch-up day already holds its cap of posts in `taken` (always false on an ordinary day). */
function catchUpDayIsFull(dayKey: string, held: Set<number>): boolean {
  const rule = catchUpDay(dayKey);
  if (!rule) return false;
  let count = 0;
  for (const ms of held) if (phDayKey(new Date(ms)) === dayKey) count += 1;
  return count >= rule.cap;
}

export function isSocialSlot(value: unknown): value is SocialSlot {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(SLOT_HOUR, value);
}

/** True for a slot the governor hands out (a daily slot, never the holiday greeting). */
export function isDailySlot(value: unknown): value is DailySlot {
  return isSocialSlot(value) && value !== 'holiday';
}

/** The PH calendar day (YYYY-MM-DD) an instant falls on. */
export function phDayKey(instant: Date): string {
  return new Date(instant.getTime() + PH_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

/** Sunday, for a PH calendar day key — the day of the weekly totals. */
export function isPhSunday(dayKey: string): boolean {
  return new Date(`${dayKey}T00:00:00Z`).getUTCDay() === 0;
}

/** The PH day key `days` after `dayKey` (negative goes back). */
export function addPhDays(dayKey: string, days: number): string {
  return new Date(new Date(`${dayKey}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** The UTC instant of a slot on a PH calendar day. */
export function slotInstant(dayKey: string, slot: SocialSlot): Date {
  return new Date(`${dayKey}T${String(SLOT_HOUR[slot]).padStart(2, '0')}:00:00+08:00`);
}

/**
 * Which daily slot an instant is EXACTLY (to the second), or null. 12:00 is the daily `noon` slot; a holiday
 * greeting sits on that same instant under its own kind, so the answer for 12:00 is always `noon`.
 */
export function slotAt(instant: Date): DailySlot | null {
  const ms = instant.getTime();
  if (Number.isNaN(ms)) return null;
  const day = phDayKey(instant);
  for (const slot of DAILY_SLOTS) if (slotInstant(day, slot).getTime() === ms) return slot;
  return null;
}

/** True while `now` is inside the open hour of the slot that starts at `slotStart`. */
export function isSlotOpen(slotStart: Date, now: Date): boolean {
  const start = slotStart.getTime();
  return now.getTime() >= start && now.getTime() < start + SLOT_OPEN_MS;
}

/** The instant (ms) a slot is taken at. Takes Dates or ISO strings; bad values are ignored. */
function takenSet(taken: ReadonlyArray<Date | string | null | undefined>): Set<number> {
  const out = new Set<number>();
  for (const t of taken) {
    if (!t) continue;
    const ms = (t instanceof Date ? t : new Date(t)).getTime();
    if (!Number.isNaN(ms)) out.add(ms);
  }
  return out;
}

/**
 * The earliest `slot` instant that is still open or ahead at `from` (its hour has not closed) and that no post
 * holds yet. One post per slot instant is the whole daily cap: the planned library counts, because its rows sit in
 * `taken` like any other. A live update that finds today's 14:00 taken lands on the next free 14:00.
 *
 * `holiday` is never handed out here: the holiday extra exists only as a planned row with its own date.
 */
export function nextFreeSlot(
  slot: DailySlot,
  taken: ReadonlyArray<Date | string | null | undefined>,
  from: Date,
): Date {
  const held = takenSet(taken);
  const firstDay = phDayKey(from);
  // An 800-day scan guard: the planned library holds a morning and an evening every day through 2027, so a missed
  // planned morning may have to walk past the whole plan before it finds a free morning.
  for (let offset = 0; offset < SCAN_DAYS; offset += 1) {
    const day = addPhDays(firstDay, offset);
    const candidate = slotInstant(day, slot);
    if (candidate.getTime() + SLOT_OPEN_MS <= from.getTime()) continue; // this slot has closed
    if (catchUpDayIsFull(day, held)) continue; // a catch-up day at its cap takes nothing more
    if (!held.has(candidate.getTime())) return candidate;
  }
  return slotInstant(addPhDays(firstDay, SCAN_DAYS), slot);
}

/**
 * Kept for the admin announcement and every older caller: the next free slot for a site post is the next free
 * 14:00 (`AUTO_POST_SLOT`). The platform argument stays for the call shape; every platform shares one clock now,
 * because one row goes to every enabled platform at once.
 */
export function nextAvailableSlot(_platform: SocialPlatform, takenSlots: ReadonlyArray<Date | string>, now: Date): Date {
  return nextFreeSlot('afternoon', takenSlots, now);
}

/** What the dispatcher may do with one due row. */
export type SlotVerdict =
  /** Inside its slot's open hour: publish now. */
  | 'publish'
  /** Its slot is still ahead: wait. */
  | 'wait'
  /** Its slot closed with nothing posted, or it sits at a time that is not a slot: find it a new slot. */
  | 'reslot'
  /** A holiday greeting whose 12:00 closed unposted: it is date-bound, so it is never posted late. */
  | 'expire';

/**
 * The slot rule for one queued row. It must sit exactly on one of the seven daily slot instants (a holiday greeting
 * sits on 12:00). A row with no `scheduled_for` waits for the governor.
 *
 * A missed post is re-slotted, never lost (controller 2026-11-28): to the next free slot OF ITS OWN KIND
 * (`reslotKind`: a missed 10:00 supplier post to the next free 10:00) — the flush logs it and records it on the
 * row. Only a holiday greeting expires: it is written for its date.
 */
export function slotVerdict(
  row: { scheduled_for: string | null; slot: string | null; source_type?: string | null },
  now: Date,
): SlotVerdict {
  if (!row.scheduled_for) return 'wait';
  const at = new Date(row.scheduled_for);
  const isHoliday = row.slot === 'holiday';
  // On a catch-up day a slotted row may also sit on any posting hour (CATCH_UP_DAYS); a holiday row never moves.
  const onCatchUpHour = !isHoliday && isSocialSlot(row.slot) && isCatchUpInstant(at);
  // The instant must be a slot of the row's own kind (a 10:00 row is a `suppliers` row; 12:00 serves `noon` and the
  // holiday greeting). A row with no kind yet (from before the slot column) may sit on any daily slot.
  const instant = slotAt(at);
  const fits = instant !== null && (!isSocialSlot(row.slot) || kindsAtHour(row.slot).includes(instant));
  const slot = fits ? instant : onCatchUpHour ? row.slot : null;
  if (!slot) return 'reslot';
  if (isSlotOpen(at, now)) return 'publish';
  if (at.getTime() > now.getTime()) return 'wait';
  return isHoliday ? 'expire' : 'reslot';
}

/** Order of right to a contested slot: the plan first, then the live update, then every other auto-post. */
function claimRank(sourceType: string): number {
  if (sourceType === 'library') return 0;
  if (sourceType === 'live_update') return 1;
  return 2;
}

/**
 * Two queued rows on one slot instant (the planned library imported onto a 14:00 an auto-post already took, say):
 * the planned post keeps it and the others are bumped to find a new slot. Returns the post_ids to bump. Rows that
 * have already gone out (`publishing` / `published`) always keep their slot.
 */
export function slotClashLosers(
  rows: ReadonlyArray<{
    post_id: string;
    source_type: string;
    status: string;
    scheduled_for: string | null;
    created_at: string;
  }>,
): string[] {
  const bySlot = new Map<number, typeof rows[number][]>();
  for (const row of rows) {
    if (!row.scheduled_for) continue;
    const ms = new Date(row.scheduled_for).getTime();
    if (Number.isNaN(ms)) continue;
    const list = bySlot.get(ms) ?? [];
    list.push(row);
    bySlot.set(ms, list);
  }
  const losers: string[] = [];
  for (const list of bySlot.values()) {
    if (list.length < 2) continue;
    // Already handed to Facebook, going out, or out: it keeps its slot.
    const sent = list.some((r) => r.status === 'scheduled_on_fb' || r.status === 'publishing' || r.status === 'published');
    const ranked = [...list].sort(
      (a, b) =>
        Number(b.status !== 'scheduled') - Number(a.status !== 'scheduled') ||
        claimRank(a.source_type) - claimRank(b.source_type) ||
        a.created_at.localeCompare(b.created_at),
    );
    for (const row of ranked.slice(sent ? 0 : 1)) {
      if (row.status === 'scheduled') losers.push(row.post_id);
    }
  }
  return losers;
}

/**
 * The admin's "Post now": any daily slot open at `now` if no post holds it, else the next free 14:00. "Now" never
 * means outside a slot (owner, 28 Nov 2026).
 */
export function postNowSlot(taken: ReadonlyArray<Date | string | null | undefined>, now: Date): { at: Date; slot: SocialSlot } {
  const held = takenSet(taken);
  const day = phDayKey(now);
  for (const slot of DAILY_SLOTS) {
    if (catchUpDayIsFull(day, held)) break;
    const at = slotInstant(day, slot);
    if (isSlotOpen(at, now) && !held.has(at.getTime())) return { at, slot };
  }
  return { at: nextFreeSlot('afternoon', taken, now), slot: 'afternoon' };
}

/**
 * Which daily slot a row is slotted (or re-slotted) into — the one place a post's kind is decided:
 *   1. a row that already carries a daily slot keeps it (a planned library row, an Articles teaser, the owner's own
 *      post, a missed post going to the next free slot of its own kind);
 *   2. else its source's own slot (`SOURCE_SLOT`: a new shop → 10:00, a usage fact → 12:00);
 *   3. else 14:00 (`AUTO_POST_SLOT`). A missed holiday greeting is retried at 14:00 too.
 */
export function reslotKind(row: { source_type: string | null; slot: string | null }): DailySlot {
  if (isDailySlot(row.slot)) return row.slot;
  if (row.slot === 'holiday') return AUTO_POST_SLOT;
  return (row.source_type ? SOURCE_SLOT[row.source_type] : undefined) ?? AUTO_POST_SLOT;
}

/** What one attempt to write a row onto a slot came back with. `taken` = the database's one-post-per-slot index refused it. */
export type SlotClaimOutcome = 'ok' | 'taken' | 'error';

/**
 * Put a row on the earliest free slot of its kind, safely against a second flush doing the same at the same moment.
 * The database holds the rule (migration 20271365405436: a partial UNIQUE index on `social_posts.scheduled_for` for
 * slotted rows that are scheduled, publishing or published), so two runners that both pick the same free slot
 * cannot both keep it: the loser's write is refused (`taken`), the slot joins `taken`, and it tries the next free
 * one. Returns the slot it got, or null when the write failed for another reason or kept losing.
 */
export async function claimFreeSlot(
  kind: DailySlot,
  taken: Date[],
  floor: Date,
  tryClaim: (slot: Date) => Promise<SlotClaimOutcome>,
  maxAttempts = 5,
): Promise<Date | null> {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const slot = nextFreeSlot(kind, taken, floor);
    const outcome = await tryClaim(slot);
    taken.push(slot); // won or lost, nobody else in this pass may have it
    if (outcome === 'ok') return slot;
    if (outcome === 'error') return null;
  }
  return null;
}

/**
 * 🔀 THE ADMIN'S MOVE (owner 29 Nov 2026, the Social queue's "Move…"): may a queued post be put on `target`? A move
 * obeys the same clock as everything else, so the answer is null (yes) or the plain reason it may not:
 *   • only a REAL daily slot (one of the seven, `DAILY_SLOTS`) — never an arbitrary time;
 *   • a slot that has not opened yet — a move never posts late or "now" (Post now is its own control);
 *   • never onto a slot another post holds (`taken`) — trading places is the explicit swap, not a move;
 *   • a catch-up day at its cap takes nothing more (`CATCH_UP_DAYS`);
 *   • never before the post's content gate (`publish_after`, a couple's event + 7 days) or its pull window
 *     (`hold_until`): those protect the couple, and a move may not jump them.
 * Pure. The database's one-post-per-slot index is still the last word (a slot taken a moment ago is refused there).
 */
export function moveTargetRefusal(
  target: Date,
  taken: ReadonlyArray<Date | string | null | undefined>,
  now: Date,
  gates: { publish_after?: string | null; hold_until?: string | null } = {},
): string | null {
  const ms = target.getTime();
  if (Number.isNaN(ms)) return 'That is not a time.';
  if (!slotAt(target)) return `Posts go out only at ${SLOT_TIMES_TEXT}.`;
  if (ms <= now.getTime()) return 'That slot has already opened — pick a later one.';
  const held = takenSet(taken);
  if (held.has(ms)) return 'Another post holds that slot — swap with it instead.';
  if (catchUpDayIsFull(phDayKey(target), held)) return 'That day already carries all its posts.';
  const gate = gates.publish_after ? new Date(gates.publish_after).getTime() : NaN;
  if (Number.isFinite(gate) && gate > ms) return 'This post may not go out before its event gate — pick a later slot.';
  const hold = gates.hold_until ? new Date(gates.hold_until).getTime() : NaN;
  if (Number.isFinite(hold) && hold > ms) return 'This post is still in its pull window then — pick a later slot.';
  return null;
}

/**
 * 🔀 THE ADMIN'S SWAP: may two queued posts trade slots? Each must sit on a slot still ahead, neither may be the
 * date-bound holiday greeting, and each must be allowed at the OTHER's time by its own gate and pull window.
 */
export function swapRefusal(
  a: { scheduled_for: string | null; slot: string | null; publish_after?: string | null; hold_until?: string | null },
  b: { scheduled_for: string | null; slot: string | null; publish_after?: string | null; hold_until?: string | null },
  now: Date,
): string | null {
  if (!a.scheduled_for || !b.scheduled_for) return 'Both posts need a slot to trade.';
  if (a.slot === 'holiday' || b.slot === 'holiday') return 'A holiday greeting is written for its date and does not move.';
  const at = new Date(a.scheduled_for).getTime();
  const bt = new Date(b.scheduled_for).getTime();
  if (!(at > now.getTime()) || !(bt > now.getTime())) return 'One of these slots has already opened.';
  if (at === bt) return 'These posts already share a time.';
  const late = (gate: string | null | undefined, ms: number) => {
    const g = gate ? new Date(gate).getTime() : NaN;
    return Number.isFinite(g) && g > ms;
  };
  if (late(a.publish_after, bt) || late(b.publish_after, at)) return 'One of these posts may not go out before its event gate at the other time.';
  if (late(a.hold_until, bt) || late(b.hold_until, at)) return 'One of these posts is still in its pull window at the other time.';
  return null;
}

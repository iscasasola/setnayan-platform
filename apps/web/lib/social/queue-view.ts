/**
 * apps/web/lib/social/queue-view.ts — what the admin Social queue SHOWS (owner 29 Nov 2026, prototype
 * `social-queue-proto`, Option A: "maybe see them 1 post at a time? status? or find the best simplest way").
 *
 *   • ONE POST IS THE PAGE — the queue is stepped through ‹ › in posting order (`steppingOrder`), opening on the post
 *     that goes out next (`openingPost`);
 *   • the four count chips filter the stepping (`QUEUE_FILTERS`, `matchesFilter`);
 *   • a compact "Next 3 weeks" grid of days × slots is only for jumping (`gridWeeks`);
 *   • "Move…" offers the free slots and the swaps the governor allows (`freeSlotsFor`, `swapCandidatesFor`).
 *
 * Pure (no I/O, no React), so the page and its guard test share one answer. The governor's own rules decide what a
 * move may do (lib/social/governor.ts `moveTargetRefusal` / `swapRefusal`); the server re-checks every one.
 */
import { DAILY_SLOTS, SLOT_HOUR, addPhDays, moveTargetRefusal, phDayKey, slotInstant, swapRefusal } from '@/lib/social/governor';

/** One post as the queue page draws it. */
export type QueuePost = {
  post_id: string;
  title: string;
  body: string;
  status: 'scheduled' | 'scheduled_on_fb' | 'publishing' | 'published' | 'failed';
  scheduled_for: string | null;
  slot: string | null;
  publish_after: string | null;
  hold_until: string | null;
  /** The post's own photos, in order (`media_urls`, else `media_url`). Empty = no photo yet. */
  media: string[];
  /** The Graph error a failed post carries. */
  error: string | null;
  /** A hand-off to Facebook cut off before its id was saved: its Pull stays reachable. */
  cutOff?: boolean;
  source: string;
};

export type QueueFilter = 'queued' | 'held' | 'failed' | 'nophoto';
export const QUEUE_FILTERS: readonly QueueFilter[] = ['queued', 'held', 'failed', 'nophoto'];
export const FILTER_LABEL: Record<QueueFilter, string> = {
  queued: 'queued',
  held: 'held by Facebook',
  failed: 'failed',
  nophoto: 'no photo yet',
};

/** A post still on its way out (not yet published, not failed). */
export function isUpcoming(p: QueuePost): boolean {
  return p.status === 'scheduled' || p.status === 'scheduled_on_fb' || p.status === 'publishing';
}

export function hasNoPhoto(p: QueuePost): boolean {
  return p.media.length === 0 && isUpcoming(p);
}

export function matchesFilter(p: QueuePost, f: QueueFilter): boolean {
  if (f === 'queued') return p.status === 'scheduled';
  if (f === 'held') return p.status === 'scheduled_on_fb';
  if (f === 'failed') return p.status === 'failed';
  return hasNoPhoto(p);
}

const at = (p: QueuePost) => (p.scheduled_for ? new Date(p.scheduled_for).getTime() : Number.POSITIVE_INFINITY);

/**
 * The order ‹ › steps through: failed posts first (they need a decision, like the failed row on top of the grid), then
 * every upcoming post by its slot. Published posts are not stepped through — they are done.
 */
export function steppingOrder(posts: readonly QueuePost[], filter: QueueFilter | null = null): QueuePost[] {
  const failed = posts.filter((p) => p.status === 'failed').sort((a, b) => at(a) - at(b));
  const upcoming = posts.filter(isUpcoming).sort((a, b) => at(a) - at(b) || a.post_id.localeCompare(b.post_id));
  const all = [...failed, ...upcoming];
  return filter ? all.filter((p) => matchesFilter(p, filter)) : all;
}

/** The first post that goes out (the top line's "First in line"). */
export function firstInLine(posts: readonly QueuePost[]): QueuePost | null {
  return steppingOrder(posts).find((p) => p.status === 'scheduled' || p.status === 'scheduled_on_fb') ?? null;
}

/**
 * Which post the page opens on: the one asked for (`?at=` after a save, or a tap), else the next post to go out, else
 * the first in the stepping order (a failed one), else none.
 */
export function openingPost(posts: readonly QueuePost[], wanted: string | null, filter: QueueFilter | null = null): QueuePost | null {
  const order = steppingOrder(posts, filter);
  return (
    (wanted ? order.find((p) => p.post_id === wanted) : undefined) ??
    order.find((p) => isUpcoming(p)) ??
    order[0] ??
    null
  );
}

/** ‹ › — the post `step` places away in the stepping order, or null at either end. */
export function stepFrom(posts: readonly QueuePost[], currentId: string, step: -1 | 1, filter: QueueFilter | null = null): QueuePost | null {
  const order = steppingOrder(posts, filter);
  const i = order.findIndex((p) => p.post_id === currentId);
  if (i < 0) return order[0] ?? null;
  return order[i + step] ?? null;
}

export function filterCounts(posts: readonly QueuePost[]): Record<QueueFilter, number> {
  const out = { queued: 0, held: 0, failed: 0, nophoto: 0 };
  for (const p of posts) for (const f of QUEUE_FILTERS) if (matchesFilter(p, f)) out[f] += 1;
  return out;
}

// ── Times, in Manila ────────────────────────────────────────────────────────

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Mon 30 Nov" for a PH day key. */
export function dayLabel(dayKey: string): string {
  const d = new Date(`${dayKey}T00:00:00Z`);
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}

/** The PH wall-clock hour of an instant. */
export function phHour(iso: string): number {
  return new Date(new Date(iso).getTime() + 8 * 3_600_000).getUTCHours();
}

/** "8:00 AM", "12:00 NN", "2:00 PM" for a PH hour. */
export function hourLabel(hour: number): string {
  if (hour === 12) return '12:00 NN';
  if (hour === 0) return '12:00 MN';
  return `${hour % 12}:00 ${hour < 12 ? 'AM' : 'PM'}`;
}

/** "Mon 30 Nov · 8:00 AM" — a post's slot, or "No slot yet". */
export function whenLabel(iso: string | null): string {
  if (!iso) return 'No slot yet';
  return `${dayLabel(phDayKey(new Date(iso)))} · ${hourLabel(phHour(iso))}`;
}

// ── The 3-week grid ─────────────────────────────────────────────────────────

export type GridCell = { day: string; post: QueuePost | null; free: boolean };
export type GridRow = { hour: number; cells: GridCell[] };
export type GridWeek = { days: string[]; rows: GridRow[] };

/**
 * Three weeks of days × slots from `startDay`. Every week carries the seven daily slots (`DAILY_SLOTS`: 8 AM to 8 PM,
 * every two hours); any other hour a post sits on that week (a catch-up day's extra hours) gets a row of its own with
 * only its posts. An empty daily slot still ahead of `now` is FREE (dashed); one already past is just empty.
 */
export function gridWeeks(posts: readonly QueuePost[], startDay: string, now: Date, weeks = 3): GridWeek[] {
  const byInstant = new Map<string, QueuePost>();
  for (const p of posts) if (p.scheduled_for && p.status !== 'failed') byInstant.set(`${phDayKey(new Date(p.scheduled_for))}@${phHour(p.scheduled_for)}`, p);
  const out: GridWeek[] = [];
  for (let w = 0; w < weeks; w += 1) {
    const days = Array.from({ length: 7 }, (_, i) => addPhDays(startDay, w * 7 + i));
    const hours = new Set<number>(DAILY_SLOTS.map((s) => SLOT_HOUR[s]));
    for (const p of posts) {
      if (!p.scheduled_for || p.status === 'failed') continue;
      if (days.includes(phDayKey(new Date(p.scheduled_for)))) hours.add(phHour(p.scheduled_for));
    }
    const daily = new Set<number>(DAILY_SLOTS.map((s) => SLOT_HOUR[s]));
    const rows = [...hours].sort((a, b) => a - b).map((hour) => ({
      hour,
      cells: days.map((day) => {
        const post = byInstant.get(`${day}@${hour}`) ?? null;
        const instant = new Date(`${day}T${String(hour).padStart(2, '0')}:00:00+08:00`);
        return { day, post, free: !post && daily.has(hour) && instant.getTime() > now.getTime() };
      }),
    }));
    out.push({ days, rows });
  }
  return out;
}

// ── Move… ───────────────────────────────────────────────────────────────────

/** The instants every loaded post holds (what a move may not land on). */
function takenInstants(posts: readonly QueuePost[], except: string): string[] {
  return posts
    .filter((p) => p.post_id !== except && p.scheduled_for && p.status !== 'failed')
    .map((p) => p.scheduled_for as string);
}

/** The next `limit` free slots this post may move to, by the governor's rules, looking `days` ahead. */
export function freeSlotsFor(posts: readonly QueuePost[], post: QueuePost, now: Date, limit = 6, days = 60): Date[] {
  const taken = takenInstants(posts, post.post_id);
  const out: Date[] = [];
  const first = phDayKey(now);
  for (let d = 0; d < days && out.length < limit; d += 1) {
    for (const s of DAILY_SLOTS) {
      const candidate = slotInstant(addPhDays(first, d), s);
      if (!moveTargetRefusal(candidate, taken, now, post) && out.length < limit) out.push(candidate);
    }
  }
  return out;
}

/** The next `limit` posts after this one it may trade slots with (`swapRefusal`). */
export function swapCandidatesFor(posts: readonly QueuePost[], post: QueuePost, now: Date, limit = 6): QueuePost[] {
  const movable = (p: QueuePost) => p.status === 'scheduled' || p.status === 'scheduled_on_fb';
  return steppingOrder(posts)
    .filter((p) => p.post_id !== post.post_id && movable(p) && at(p) > at(post))
    .filter((p) => !swapRefusal(post, p, now))
    .slice(0, limit);
}

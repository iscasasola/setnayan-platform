/**
 * lib/memories-days.ts — 📅 THE EVENT'S ONE ALBUM, BY THE DAY EACH PHOTO WAS TAKEN (owner 13 Dec 2026, verbatim: *"Can we
 * still detect the dates, so they are albumed together?"*; one album per event: the owner confirmed shower and wedding
 * photos are one album).
 *
 *   · Every photo sits under the Manila calendar day it was TAKEN (`takenAt`, migration 20271387412785; a camera's shot
 *     is its shutter, a hand-added file its own EXIF / lastModified date).
 *   · Days run EARLIEST FIRST, so what was taken before the event day (preparations, the shower, the older photos the
 *     host added) comes first. Inside a day, earliest first too, so the day reads in order.
 *   · A day is headed by its date, e.g. "13 Dec", and the program's name for that day when one is on it
 *     ("13 Dec · Bridal shower"): the first top-level item of the run of show that day (`programDayLabels`).
 *   · ⚠ NOTHING IS DROPPED: a photo with no readable date sits in one trailing section, never lost.
 *
 * THE ONE READER for the day sections: the Memories gallery groups through this and nothing else. Pure.
 * Held by `memories-days.test.ts`.
 */

const MANILA = 'Asia/Manila';

/** One day section. `dayKey` is `YYYY-MM-DD` (Manila), or '' for the trailing no-date section. */
export type AlbumDay<T> = { dayKey: string; label: string; items: T[] };

/** The words of the trailing section — photos with no readable date. */
export const ALBUM_NO_DATE = 'No date';

/** The Manila calendar day of an instant, or null. */
export function manilaDayKey(iso: string | null | undefined, tz: string = MANILA): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(ms));
}

/** "13 Dec" — the year added only when it is not the year of `nowMs` (Manila). */
export function albumDayWords(dayKey: string, nowMs: number): string {
  const at = new Date(`${dayKey}T12:00:00+08:00`);
  if (!Number.isFinite(at.getTime())) return dayKey;
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: MANILA, day: 'numeric', month: 'short', year: 'numeric' }).formatToParts(at);
  const part = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? '';
  const thisYear = new Intl.DateTimeFormat('en-GB', { timeZone: MANILA, year: 'numeric' }).format(new Date(nowMs));
  return `${part('day')} ${part('month')}${part('year') === thisYear ? '' : ` ${part('year')}`}`;
}

/** A run-of-show item as the day labels need it (`event_schedule_blocks`). `startAt` is the venue's WALL CLOCK. */
export type ProgramItem = {
  label: string;
  startAt: string | null;
  parentId: string | null;
  skipped?: boolean;
};

/**
 * The program's name for each day: the FIRST top-level item that day (a part inside a chapter never names a day; a
 * skipped one did not happen). `startAt` is the venue's wall clock stored in a UTC column, so its day is its first ten
 * characters, never re-zoned.
 */
export function programDayLabels(items: readonly ProgramItem[]): Record<string, string> {
  const out: Record<string, string> = {};
  const top = items
    .filter((b) => !b.parentId && !b.skipped && typeof b.startAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(b.startAt) && b.label.trim())
    .sort((a, b) => (a.startAt! < b.startAt! ? -1 : a.startAt! > b.startAt! ? 1 : 0));
  for (const b of top) {
    const day = b.startAt!.slice(0, 10);
    if (!(day in out)) out[day] = b.label.trim();
  }
  return out;
}

/** The heading of one day: "13 Dec · Bridal shower", or "13 Dec". */
export function albumDayLabel(dayKey: string, programByDay: Readonly<Record<string, string>>, nowMs: number): string {
  const words = albumDayWords(dayKey, nowMs);
  const named = programByDay[dayKey];
  return named ? `${words} · ${named}` : words;
}

/** Group photos into day sections, earliest day first and earliest photo first; undated photos last. */
export function albumDays<T>(
  items: readonly T[],
  takenAtOf: (item: T) => string | null | undefined,
  opts: { programByDay?: Readonly<Record<string, string>>; nowMs: number; tz?: string },
): AlbumDay<T>[] {
  const byDay = new Map<string, { item: T; ms: number }[]>();
  const undated: T[] = [];
  for (const item of items) {
    const at = takenAtOf(item);
    const day = manilaDayKey(at, opts.tz);
    if (!day) {
      undated.push(item);
      continue;
    }
    const list = byDay.get(day) ?? [];
    list.push({ item, ms: Date.parse(at as string) });
    byDay.set(day, list);
  }
  const days: AlbumDay<T>[] = [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([dayKey, list]) => ({
      dayKey,
      label: albumDayLabel(dayKey, opts.programByDay ?? {}, opts.nowMs),
      items: list.sort((a, b) => a.ms - b.ms).map((x) => x.item),
    }));
  if (undated.length) days.push({ dayKey: '', label: ALBUM_NO_DATE, items: undated });
  return days;
}

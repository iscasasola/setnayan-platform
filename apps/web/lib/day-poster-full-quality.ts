/**
 * day-poster-full-quality.ts — the Our Day poster's "print in full quality until <date>" clock.
 *
 * Moved out of `lib/day-poster.ts` (#8712) so the poster's record (parse/serialize, which the Maker's print pieces
 * read on its first load) no longer drags the photo-retention modules (`face-data-retention-core`,
 * `papic-fullres-drop-core`, `cleanup-delete-scope`) into the Maker's first-load JavaScript. Only the day poster
 * route (`lib/day-poster-route.server.ts`) reads this.
 */
import { eventLastDay } from '@/lib/face-data-retention-core';
import { addDays, fullSizeKeptUntil, originalsKeptUntil } from '@/lib/papic-originals-reminder-core';

/**
 * 📅 "PRINT IN FULL QUALITY UNTIL <date>" (DECISION_LOG 2026-11-13 "CRISP PRINTS ONLY UNTIL THE PHOTOS ARE COMPRESSED").
 * The SAME clock the "Keep your photos" screen reads (`fullSizeKeptUntil`, lib/papic-originals-reminder-core.ts):
 * `FULL_RES_POST_EVENT_GRACE_DAYS` after the event's last day (`eventLastDay`: the end date, else the date). `until` is
 * the last day the originals are kept, as the couple reads it; `ended` once that day has passed. No date → no clock.
 */
export function dayPosterFullQuality(
  eventDate: string | null | undefined,
  eventEndDate: string | null | undefined,
  nowMs: number,
): { until: string | null; ended: boolean } {
  const last = eventLastDay(eventDate, eventEndDate);
  if (!last) return { until: null, ended: false };
  const open = fullSizeKeptUntil(eventDate, eventEndDate, nowMs);
  if (open) return { until: open.label, ended: false };
  const day = addDays(originalsKeptUntil(last), -1);
  const label = new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${day}T00:00:00Z`));
  return { until: label, ended: true };
}

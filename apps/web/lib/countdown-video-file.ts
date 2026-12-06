/**
 * apps/web/lib/countdown-video-file.ts — ⏳ THE COUNTDOWN VIDEO'S FINISHED FILE: where it lives, who gets it, when it goes
 * (owner, planning session 7 Dec 2026, every rule final):
 *
 *   · the MP4 is made in the couple's browser and uploaded to R2 — the PRIVATE thread-files bucket, under the event's own
 *     folder `events/<event_id>/countdown-video/<uuid>.mp4` (a private bucket: the file is a family's photos, and every
 *     door to it is signed after a check);
 *   · it is kept ONLY until the event day ends (Manila) and follows the date if it moves — `countdownVideoFileExpired`
 *     (lib/countdown-video-window.ts) is the one line every door and the deletion sweep share;
 *   · the couple can download it and send it to the LIGHTS-AND-SOUNDS supplier they booked on Setnayan; the supplier's
 *     link dies with the file;
 *   · the couple is reminded, in the app, to download their copy before it is deleted.
 *
 * Pure — the server, the sweep, the page and the tests read the same rules.
 */
import { isCountdownShape, type CountdownShape } from './countdown-video';
import { countdownVideoWindow } from './countdown-video-window';

/** The private bucket the finished file lives in. */
export const COUNTDOWN_VIDEO_BUCKET = 'setnayan-thread-files' as const;

/**
 * 🧮 BUILDER'S CALL — the largest file the upload accepts: 250 MB. Measured in headless Chromium, a full 5:05 file is
 * 22–24 MB at the renderer's 4 Mb/s; the cap leaves room for a busier set of photos without letting the upload door
 * carry anything else.
 */
export const COUNTDOWN_VIDEO_MAX_BYTES = 250 * 1024 * 1024;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The event's own folder for its finished file. */
export function countdownVideoFolder(eventId: string): string {
  return `events/${eventId}/countdown-video/`;
}

/** The one door to the file (a route that checks who is asking, then signs a short GET) — the couple's and the supplier's. */
export function countdownDownloadPath(eventId: string): string {
  return `/api/countdown-video/${eventId}`;
}

/**
 * The finished file, as the page reads it: none made yet, held (with its own download door), or deleted after the
 * event day. A file is never drawn as "none" once it was made: `deleted` says what happened.
 */
export type CountdownFile =
  | { kind: 'none' }
  | { kind: 'held'; shape: CountdownShape | null; bytes: number | null; madeAt: string | null; downloadUrl: string | null }
  | { kind: 'deleted'; deletedAt: string };

/** One booked lights-and-sounds supplier the couple can send the file to. */
export type CountdownSupplier = { vendorProfileId: string; name: string; sent: boolean };

/** The key one upload is given — a fresh UUID per make, so a new file never overwrites the one a supplier holds a link to. */
export function countdownVideoKey(eventId: string, uploadId: string): string {
  return `${countdownVideoFolder(eventId)}${uploadId}.mp4`;
}

/** Is this key one this event's upload door could have minted? Anything else is refused before any write. */
export function isCountdownVideoKey(key: unknown, eventId: string): key is string {
  if (typeof key !== 'string' || !UUID.test(eventId)) return false;
  const folder = countdownVideoFolder(eventId);
  if (!key.startsWith(folder) || !key.endsWith('.mp4')) return false;
  return UUID.test(key.slice(folder.length, -'.mp4'.length));
}

/** The name the downloaded file is saved under. */
export function countdownVideoFilename(shape: CountdownShape | null | undefined): string {
  const tag = shape && isCountdownShape(shape) ? `-${shape.replace(':', 'x')}` : '';
  return `countdown-video${tag}.mp4`;
}

/**
 * Is this booking the event's lights-and-sounds supplier? Both spellings the data carries: the enum
 * (`event_vendors.category = 'lights_and_sound'`) and the Suppliers-page row (`category_key = 'lights_sound'`).
 */
export function isLightsAndSoundBooking(row: { category?: string | null; category_key?: string | null }): boolean {
  return row.category === 'lights_and_sound' || row.category_key === 'lights_sound';
}

/** One day before a `YYYY-MM-DD`. */
function dayBefore(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * 🧮 BUILDER'S CALL — WHEN THE "DOWNLOAD YOUR COPY" REMINDER GOES: from the day before the event's last day, through that
 * day, once. A file made on the day itself is still reminded that day. Never after the file is gone.
 */
export function countdownReminderDue(input: { lastDay: string | null; today: string; alreadySent: boolean }): boolean {
  if (input.alreadySent || !input.lastDay) return false;
  return input.today >= dayBefore(input.lastDay) && input.today <= input.lastDay;
}

/** The words the supplier's chat message carries (the link is the guarded download door). */
export function countdownSendMessage(link: string): string {
  return `Our countdown video for the venue screen, to play before our entrance: ${link}\nThe link works until our event day ends.`;
}

/** One held file, as the sweep reads it (the row joined to its event's dates). */
export type CountdownHeldFile = {
  event_id: string;
  video_r2_key: string;
  reminder_sent_at: string | null;
  event_date: string | null;
  event_end_date: string | null;
  event_date_precision: string | null;
};

/**
 * What the sweep does today, for each held file — pure, so the test runs the decision itself:
 *   · `delete` — the event's last day has ended (Manila): the file goes, and every link with it;
 *   · `remind` — from the day before the last day, once: "download your copy";
 *   · otherwise nothing. A date that is not a real day deletes nothing (never on a guess).
 */
export function planCountdownSweep(
  rows: readonly CountdownHeldFile[],
  today: string,
): { remove: CountdownHeldFile[]; remind: CountdownHeldFile[] } {
  const remove: CountdownHeldFile[] = [];
  const remind: CountdownHeldFile[] = [];
  for (const r of rows) {
    if (!isCountdownVideoKey(r.video_r2_key, r.event_id)) continue;
    const w = countdownVideoWindow({
      eventDate: r.event_date,
      eventEndDate: r.event_end_date,
      precision: r.event_date_precision,
      today,
    });
    if (w.state === 'ended') remove.push(r);
    else if (w.state === 'open' && countdownReminderDue({ lastDay: w.lastDay, today, alreadySent: r.reminder_sent_at !== null })) {
      remind.push(r);
    }
  }
  return { remove, remind };
}

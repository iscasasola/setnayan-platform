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
import type { CountdownShape } from './countdown-video';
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

/** Which event a stored countdown file belongs to — only a key that event's door could have minted; else null. */
export function countdownKeyEventId(key: string): string | null {
  const hit = /^events\/([^/]+)\/countdown-video\//.exec(key);
  const eventId = hit?.[1] ?? null;
  return eventId && isCountdownVideoKey(key, eventId) ? eventId : null;
}

/**
 * How old a file that is not the event's recorded one must be before the sweep treats it as a stray: an upload that
 * was presigned but never finalized, or the file a replace failed to delete. A day — far past any upload in flight.
 */
export const COUNTDOWN_STRAY_AFTER_MS = 24 * 60 * 60 * 1000;

/** What the sweep knows about one event whose countdown folder holds files. */
export type CountdownFolderFacts =
  /** The event row is gone (deleted; the countdown row cascaded with it): nothing may keep its files. */
  | { kind: 'gone' }
  /** The event is here. `closed` = its last day has ended or it has no set day (`countdownVideoFileExpired`). */
  | { kind: 'here'; closed: boolean; currentKey: string | null };

/**
 * ⏳ THE WHOLE FOLDER, NOT ONLY THE KEY ON THE ROW (controller review of #8846, 9 Dec 2026). Every object R2 holds
 * under an event's `countdown-video/` folder is judged — pure, so the test runs the decision itself:
 *   · the event is gone, or its file is closed → every object in the folder goes;
 *   · otherwise → only a stray goes: not the recorded file, and older than `COUNTDOWN_STRAY_AFTER_MS`.
 * An event the sweep could not read (absent from `facts`) is left alone this pass, never guessed. A key no event's door
 * could have minted is never handed to the delete.
 */
export function planCountdownFolderSweep(
  objects: readonly { key: string; lastModified: Date | null }[],
  facts: ReadonlyMap<string, CountdownFolderFacts>,
  nowMs: number,
): { eventId: string; key: string }[] {
  const out: { eventId: string; key: string }[] = [];
  for (const o of objects) {
    const eventId = countdownKeyEventId(o.key);
    if (!eventId) continue;
    const f = facts.get(eventId);
    if (!f) continue;
    if (f.kind === 'gone' || f.closed) {
      out.push({ eventId, key: o.key });
      continue;
    }
    const age = o.lastModified ? nowMs - o.lastModified.getTime() : null;
    if (o.key !== f.currentKey && age !== null && age > COUNTDOWN_STRAY_AFTER_MS) out.push({ eventId, key: o.key });
  }
  return out;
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
 *   · otherwise nothing. A date that is no longer a set day (a month or year only, or cleared) CLOSES the file and it
 *     is deleted too (`countdownVideoFileExpired`, controller review of #8846) — no day to keep it until.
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
    if (w.state === 'ended' || w.state === 'no-date') remove.push(r);
    else if (w.state === 'open' && countdownReminderDue({ lastDay: w.lastDay, today, alreadySent: r.reminder_sent_at !== null })) {
      remind.push(r);
    }
  }
  return { remove, remind };
}

/**
 * ⏳ ONE SWEEP RUN LISTS AT MOST THIS MANY OBJECTS under `events/` in thread-files, then stops and says where
 * (`countdownSweepResumeAfter`). The next run starts after that key, so every folder is reached however many events
 * there are, and no single run grows with the bucket.
 */
export const COUNTDOWN_SWEEP_LIST_PER_RUN = 5000;

/**
 * Where the next run starts. A listing that stopped at the cap resumes after the last key it kept; one that reached the
 * end starts again from the beginning (null). Pure — lib/countdown-video-file.test.ts drives it.
 */
export function countdownSweepResumeAfter(listing: { truncated: boolean; lastKey: string | null }): string | null {
  return listing.truncated && listing.lastKey ? listing.lastKey : null;
}

/**
 * The row once its file is gone — deleted by the sweep (HEAD-confirmed), or found already missing from R2. Every
 * field that described the file is cleared together, so nothing still names a size or a shape for a file that is not
 * there; `video_deleted_at` says when, and `sent_to` empties because every supplier link died with the file.
 */
export function countdownVideoClearedFields(nowIso: string): {
  video_r2_key: null;
  video_shape: null;
  video_bytes: null;
  video_deleted_at: string;
  sent_to: string[];
} {
  return { video_r2_key: null, video_shape: null, video_bytes: null, video_deleted_at: nowIso, sent_to: [] };
}

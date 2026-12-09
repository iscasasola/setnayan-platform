import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { runClaimedJob } from '@/lib/periodic-jobs';
import { COUNTDOWN_VIDEO_GAP_MS } from '@/lib/periodic-job-registry';
import { cleanupDelete } from '@/lib/cleanup-delete';
import { countdownVideoScope } from '@/lib/cleanup-delete-scope';
import { r2HeadOutcome, r2List, R2_BUCKETS } from '@/lib/r2';
import { emitNotification } from '@/lib/notification-emit';
import { manilaTodayISO } from '@/lib/event-board';
import { formatLongDate } from '@/lib/format-date';
import { countdownVideoHref } from '@/lib/memories-keepsakes';
import { countdownVideoFileExpired, countdownVideoLastDay } from '@/lib/countdown-video-window';
import {
  COUNTDOWN_VIDEO_BUCKET,
  countdownKeyEventId,
  planCountdownFolderSweep,
  planCountdownSweep,
  type CountdownFolderFacts,
  type CountdownHeldFile,
} from '@/lib/countdown-video-file';

/**
 * countdown-video-sweep.ts — ⏳ THE COUNTDOWN VIDEO IS KEPT ONLY UNTIL THE EVENT DAY ENDS (owner, planning session
 * 7 Dec 2026, final). The decision is `planCountdownSweep` (lib/countdown-video-file.ts, pure and tested); this file
 * binds it to the database, R2 and the notices.
 *
 *   · THE WHOLE FOLDER — R2 is listed (`events/` in thread-files, countdown folders only), so strays (an upload never
 *     finalized, a replaced file whose delete failed) and a DELETED event's files go too (`planCountdownFolderSweep`).
 *   · DELETE — once the event's last day has ended in Manila (or it no longer has a set day), the MP4 goes through the pinned executor (`cleanupDelete`
 *     + `countdownVideoScope`: the event's own folder only), a HEAD must answer 404, and only then is the row cleared
 *     (`video_r2_key` null, `video_deleted_at` stamped, `sent_to` emptied). Every supplier link dies with it — and every
 *     door already refuses on the day itself, so nothing waits on this run.
 *   · REMIND — from the day before the last day, once per file: each host is told in the app to download their copy
 *     (`countdown_video_expiring`, IN-APP ONLY: the email allowlist is frozen).
 *
 * CRON-FREE: an hourly claim (`COUNTDOWN_VIDEO_GAP_MS`) carried by admin AND public traffic (the home page), so a quiet
 * console cannot keep a file past its day. rows_affected = files R2 confirmed gone. Never throws.
 */

/** The most objects one pass lists under `events/` in thread-files; a truncated listing is said in the log. */
const LIST_CEILING = 5000;
/** Rows and events are read in chunks of this many ids. */
const CHUNK = 100;

export type CountdownSweepSummary = {
  held: number;
  deleted: number;
  unconfirmed: number;
  refused: number;
  reminded: number;
  failed: number;
  /** Objects removed from a folder that were not (or no longer) the row's file: strays, closed and deleted events. */
  swept: number;
};

type HeldRow = { event_id: string; video_r2_key: string | null; reminder_sent_at: string | null };
type EventDates = { event_id: string; event_date: string | null; event_end_date: string | null; event_date_precision: string | null };

function chunks<T>(xs: readonly T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

export async function runCountdownVideoSweep(now: Date = new Date()): Promise<CountdownSweepSummary> {
  const admin = createAdminClient();
  const today = manilaTodayISO(now);
  const s: CountdownSweepSummary = { held: 0, deleted: 0, unconfirmed: 0, refused: 0, reminded: 0, failed: 0, swept: 0 };

  // ⏳ WHAT R2 ACTUALLY HOLDS, not only what a row names (controller review of #8846, 9 Dec 2026): every object under
  // `events/<id>/countdown-video/` — so a file never finalized, a replaced file whose delete failed, and the files of an
  // event deleted since (its row cascaded away) are all found. Only the countdown folders are kept from the listing.
  const listing = await r2List({ bucket: R2_BUCKETS.threadFiles, prefix: 'events/', maxKeys: LIST_CEILING });
  if (listing.truncated) {
    console.warn(`[countdown-video-sweep] the events/ listing stopped at ${LIST_CEILING}; the rest are judged next pass.`);
  }
  const objects = listing.objects.filter((o) => countdownKeyEventId(o.key) !== null);
  const ids = [...new Set(objects.map((o) => countdownKeyEventId(o.key) as string))];

  // Only the events that hold files are read (the due rows), in chunks — never "the 200 oldest".
  const events = new Map<string, EventDates>();
  const rowsById = new Map<string, HeldRow>();
  for (const part of chunks(ids, CHUNK)) {
    const [evRes, rowRes] = await Promise.all([
      admin.from('events').select('event_id, event_date, event_end_date, event_date_precision').in('event_id', part),
      admin.from('event_countdown_videos').select('event_id, video_r2_key, reminder_sent_at').in('event_id', part),
    ]);
    if (evRes.error) throw new Error(`countdown video events: ${evRes.error.message}`);
    if (rowRes.error) throw new Error(`countdown video files: ${rowRes.error.message}`);
    for (const e of (evRes.data ?? []) as EventDates[]) events.set(e.event_id, e);
    for (const r of (rowRes.data ?? []) as HeldRow[]) rowsById.set(r.event_id, r);
  }

  const facts = new Map<string, CountdownFolderFacts>();
  for (const id of ids) {
    const ev = events.get(id);
    if (!ev) {
      facts.set(id, { kind: 'gone' });
      continue;
    }
    const closed = countdownVideoFileExpired({
      eventDate: ev.event_date,
      eventEndDate: ev.event_end_date,
      precision: ev.event_date_precision,
      today,
    });
    facts.set(id, { kind: 'here', closed, currentKey: rowsById.get(id)?.video_r2_key ?? null });
  }

  const rows: CountdownHeldFile[] = [];
  for (const [id, r] of rowsById) {
    const ev = events.get(id);
    if (!ev || !r.video_r2_key) continue;
    rows.push({
      event_id: id,
      video_r2_key: r.video_r2_key,
      reminder_sent_at: r.reminder_sent_at ?? null,
      event_date: ev.event_date,
      event_end_date: ev.event_end_date,
      event_date_precision: ev.event_date_precision,
    });
  }
  s.held = rows.length;
  const plan = planCountdownSweep(rows, today);
  const rowKeys = new Set(plan.remove.map((r) => r.video_r2_key));

  // Strays, and every other object of a closed or deleted event's folder (the row's own file is handled below, with
  // its HEAD proof and the row cleared after it).
  for (const d of planCountdownFolderSweep(objects, facts, now.getTime())) {
    if (rowKeys.has(d.key)) continue;
    try {
      const outcome = await cleanupDelete(`r2://${COUNTDOWN_VIDEO_BUCKET}/${d.key}`, countdownVideoScope(d.eventId));
      if (outcome === 'refused') s.refused += 1;
      else s.swept += 1;
    } catch (e) {
      s.failed += 1;
      console.error('[countdown-video-sweep] stray delete skipped this pass:', (e as Error)?.message ?? e);
    }
  }

  for (const r of plan.remove) {
    try {
      const outcome = await cleanupDelete(`r2://${COUNTDOWN_VIDEO_BUCKET}/${r.video_r2_key}`, countdownVideoScope(r.event_id));
      if (outcome === 'refused') {
        s.refused += 1;
        continue;
      }
      const head = await r2HeadOutcome({ bucket: R2_BUCKETS.threadFiles, key: r.video_r2_key });
      if (head.kind !== 'absent') {
        s.unconfirmed += 1;
        continue;
      }
      const { error: markErr } = await admin
        .from('event_countdown_videos')
        .update({ video_r2_key: null, video_deleted_at: new Date().toISOString(), sent_to: [] })
        .eq('event_id', r.event_id)
        .eq('video_r2_key', r.video_r2_key);
      if (markErr) console.error('[countdown-video-sweep] mark failed:', markErr.message);
      s.deleted += 1;
    } catch (e) {
      s.failed += 1;
      console.error('[countdown-video-sweep] delete skipped this pass:', (e as Error)?.message ?? e);
    }
  }

  for (const r of plan.remind) {
    try {
      const { data: hosts, error: hostErr } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', r.event_id)
        .eq('member_type', 'couple');
      if (hostErr) throw hostErr;
      // Claim the reminder first (only if still unsent), so two runs can never tell a host twice.
      const { data: claimed, error: claimErr } = await admin
        .from('event_countdown_videos')
        .update({ reminder_sent_at: new Date().toISOString() })
        .eq('event_id', r.event_id)
        .is('reminder_sent_at', null)
        .select('event_id');
      if (claimErr) throw claimErr;
      if ((claimed ?? []).length === 0) continue;
      const lastDay = countdownVideoLastDay(r.event_date, r.event_end_date);
      const recipients = (hosts ?? []).map((h) => h.user_id as string | null).filter((id): id is string => Boolean(id));
      for (const userId of recipients) {
        await emitNotification({
          userId,
          type: 'countdown_video_expiring',
          title: 'Download your countdown video',
          body: `It is deleted after ${formatLongDate(lastDay)}. Save a copy before then.`,
          relatedUrl: countdownVideoHref(r.event_id),
          eventId: r.event_id,
        });
      }
      s.reminded += 1;
    } catch (e) {
      s.failed += 1;
      console.error('[countdown-video-sweep] reminder skipped this pass:', (e as Error)?.message ?? e);
    }
  }

  console.info(
    `[countdown-video-sweep] held ${s.held}; deleted (HEAD-confirmed) ${s.deleted}; swept ${s.swept}; ` +
      `unconfirmed ${s.unconfirmed}; refused ${s.refused}; reminded ${s.reminded}; failed ${s.failed}.`,
  );
  return s;
}

/** CRON-FREE hourly claim, fired from the admin layout's and the home page's after(). Records MEASURED deletes. */
export async function maybeRunCountdownVideoSweep(): Promise<void> {
  await runClaimedJob('countdown-video-sweep', COUNTDOWN_VIDEO_GAP_MS, async () => {
    const s = await runCountdownVideoSweep();
    if (s.failed > 0 && s.deleted === 0 && s.swept === 0 && s.reminded === 0) {
      throw new Error(`countdown video sweep: ${s.failed} failed, nothing done`);
    }
    return s.deleted + s.swept;
  });
}

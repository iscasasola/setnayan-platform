import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { runClaimedJob } from '@/lib/periodic-jobs';
import { COUNTDOWN_VIDEO_GAP_MS } from '@/lib/periodic-job-registry';
import { cleanupDelete } from '@/lib/cleanup-delete';
import { countdownVideoScope } from '@/lib/cleanup-delete-scope';
import { r2HeadOutcome, R2_BUCKETS } from '@/lib/r2';
import { emitNotification } from '@/lib/notification-emit';
import { manilaTodayISO } from '@/lib/event-board';
import { formatLongDate } from '@/lib/format-date';
import { countdownVideoHref } from '@/lib/memories-keepsakes';
import { countdownVideoLastDay } from '@/lib/countdown-video-window';
import { COUNTDOWN_VIDEO_BUCKET, planCountdownSweep, type CountdownHeldFile } from '@/lib/countdown-video-file';

/**
 * countdown-video-sweep.ts — ⏳ THE COUNTDOWN VIDEO IS KEPT ONLY UNTIL THE EVENT DAY ENDS (owner, planning session
 * 7 Dec 2026, final). The decision is `planCountdownSweep` (lib/countdown-video-file.ts, pure and tested); this file
 * binds it to the database, R2 and the notices.
 *
 *   · DELETE — once the event's last day has ended in Manila, the MP4 goes through the pinned executor (`cleanupDelete`
 *     + `countdownVideoScope`: the event's own folder only), a HEAD must answer 404, and only then is the row cleared
 *     (`video_r2_key` null, `video_deleted_at` stamped, `sent_to` emptied). Every supplier link dies with it — and every
 *     door already refuses on the day itself, so nothing waits on this run.
 *   · REMIND — from the day before the last day, once per file: each host is told in the app to download their copy
 *     (`countdown_video_expiring`, IN-APP ONLY: the email allowlist is frozen).
 *
 * CRON-FREE: an hourly claim (`COUNTDOWN_VIDEO_GAP_MS`) carried by admin AND public traffic (the home page), so a quiet
 * console cannot keep a file past its day. rows_affected = files R2 confirmed gone. Never throws.
 */

const PER_RUN = 200;

export type CountdownSweepSummary = { held: number; deleted: number; unconfirmed: number; refused: number; reminded: number; failed: number };

export async function runCountdownVideoSweep(now: Date = new Date()): Promise<CountdownSweepSummary> {
  const admin = createAdminClient();
  const today = manilaTodayISO(now);
  const s: CountdownSweepSummary = { held: 0, deleted: 0, unconfirmed: 0, refused: 0, reminded: 0, failed: 0 };

  const { data, error } = await admin
    .from('event_countdown_videos')
    .select('event_id, video_r2_key, reminder_sent_at, events!inner(event_date, event_end_date, event_date_precision)')
    .not('video_r2_key', 'is', null)
    .order('rendered_at', { ascending: true })
    .limit(PER_RUN);
  if (error) throw new Error(`countdown video files: ${error.message}`);

  const rows: CountdownHeldFile[] = ((data ?? []) as Array<Record<string, unknown>>).map((r) => {
    const ev = (Array.isArray(r.events) ? r.events[0] : r.events) as Record<string, unknown> | null;
    return {
      event_id: r.event_id as string,
      video_r2_key: r.video_r2_key as string,
      reminder_sent_at: (r.reminder_sent_at as string | null) ?? null,
      event_date: (ev?.event_date as string | null) ?? null,
      event_end_date: (ev?.event_end_date as string | null) ?? null,
      event_date_precision: (ev?.event_date_precision as string | null) ?? null,
    };
  });
  s.held = rows.length;
  const plan = planCountdownSweep(rows, today);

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
    `[countdown-video-sweep] held ${s.held}; deleted (HEAD-confirmed) ${s.deleted}; unconfirmed ${s.unconfirmed}; ` +
      `refused ${s.refused}; reminded ${s.reminded}; failed ${s.failed}.`,
  );
  return s;
}

/** CRON-FREE hourly claim, fired from the admin layout's and the home page's after(). Records MEASURED deletes. */
export async function maybeRunCountdownVideoSweep(): Promise<void> {
  await runClaimedJob('countdown-video-sweep', COUNTDOWN_VIDEO_GAP_MS, async () => {
    const s = await runCountdownVideoSweep();
    if (s.failed > 0 && s.deleted === 0 && s.reminded === 0) {
      throw new Error(`countdown video sweep: ${s.failed} failed, nothing done`);
    }
    return s.deleted;
  });
}

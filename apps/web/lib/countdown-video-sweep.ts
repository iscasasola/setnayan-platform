import 'server-only';
import { EVENT_DAYS_COLUMNS } from '@/lib/event-date-words';
import { createAdminClient } from '@/lib/supabase/admin';
import { runClaimedJob } from '@/lib/periodic-jobs';
import { COUNTDOWN_VIDEO_GAP_MS } from '@/lib/periodic-job-registry';
import { cleanupDelete } from '@/lib/cleanup-delete';
import { countdownVideoScope } from '@/lib/cleanup-delete-scope';
import { r2GetBytes, r2HeadOutcome, r2List, r2Upload, R2_BUCKETS } from '@/lib/r2';
import { emitNotification } from '@/lib/notification-emit';
import { manilaTodayISO } from '@/lib/event-board';
import { formatLongDate } from '@/lib/format-date';
import { countdownVideoHref } from '@/lib/memories-keepsakes';
import { countdownVideoFileExpired, countdownVideoLastDay } from '@/lib/countdown-video-window';
import {
  COUNTDOWN_SWEEP_LIST_PER_RUN,
  COUNTDOWN_VIDEO_BUCKET,
  countdownKeyEventId,
  countdownSweepResumeAfter,
  countdownVideoClearedFields,
  planCountdownFolderSweep,
  planCountdownSweep,
  type CountdownFolderFacts,
  type CountdownHeldFile,
} from '@/lib/countdown-video-file';

const COUNTDOWN_SWEEP_EVENT_COLUMNS =
  `event_id, ${EVENT_DAYS_COLUMNS}` as const;

/**
 * countdown-video-sweep.ts — ⏳ THE COUNTDOWN VIDEO IS KEPT ONLY UNTIL THE EVENT DAY ENDS (owner, planning session
 * 7 Dec 2026, final). The decision is `planCountdownSweep` (lib/countdown-video-file.ts, pure and tested); this file
 * binds it to the database, R2 and the notices.
 *
 *   · THE WHOLE FOLDER — R2 is listed (`events/` in thread-files, countdown folders only), so strays (an upload never
 *     finalized, a replaced file whose delete failed) and a DELETED event's files go too (`planCountdownFolderSweep`).
 *     One run lists at most `COUNTDOWN_SWEEP_LIST_PER_RUN` keys and keeps where it stopped (`RESUME_KEY`); the next run
 *     starts after it, so a bucket of any size is walked in full, a bounded piece per run.
 *   · EVERY HELD ROW — the rows that still name a file are read from the database (not only the events the listing
 *     happened to reach), so a due file is deleted on time wherever it sits in the bucket, and a row whose file is
 *     ALREADY missing from R2 (HEAD answers 404) is cleared too (`countdownVideoClearedFields`).
 *   · DELETE — once the event's last day has ended in Manila (or it no longer has a set day), the MP4 goes through the pinned executor (`cleanupDelete`
 *     + `countdownVideoScope`: the event's own folder only), a HEAD must answer 404, and only then is the row cleared
 *     (`video_r2_key` null, `video_deleted_at` stamped, `sent_to` emptied). Every supplier link dies with it — and every
 *     door already refuses on the day itself, so nothing waits on this run.
 *   · REMIND — from the day before the last day, once per file: each host is told in the app to download their copy
 *     (`countdown_video_expiring`, IN-APP ONLY: the email allowlist is frozen).
 *
 * CRON-FREE: an hourly claim (`COUNTDOWN_VIDEO_GAP_MS`) carried by admin AND public traffic (the home page), so a quiet
 * console cannot keep a file past its day. rows_affected = files R2 confirmed gone + rows cleared. Never throws.
 */

/** Rows and events are read in chunks of this many ids. */
const CHUNK = 100;
/** Held rows are read this many at a time, in event-id order. */
const HELD_PAGE = 500;
/** The most held rows one run reads; past it the log says so (held rows are Event Ultra files awaiting their day). */
const HELD_PER_RUN = 10000;
/**
 * Where the last run's listing stopped: a small text object in the same private bucket, OUTSIDE `events/` (so the
 * listing never meets it and no event's delete scope reaches it). Empty or missing = start from the beginning.
 */
const RESUME_KEY = 'jobs/countdown-video-sweep/resume-after.txt';

export type CountdownSweepSummary = {
  held: number;
  deleted: number;
  unconfirmed: number;
  refused: number;
  reminded: number;
  failed: number;
  /** Objects removed from a folder that were not (or no longer) the row's file: strays, closed and deleted events. */
  swept: number;
  /** Due rows whose file was already missing from R2 (HEAD 404): the row is cleared, nothing to delete. */
  cleared: number;
};

type HeldRow = { event_id: string; video_r2_key: string | null; reminder_sent_at: string | null };
type EventDates = { event_id: string; event_date: string | null; event_end_date: string | null; event_date_precision: string | null };

/** The key the last run stopped at, or null (start from the beginning). A failed read starts over — never skips. */
async function readResume(): Promise<string | null> {
  try {
    const { bytes } = await r2GetBytes({ bucket: R2_BUCKETS.threadFiles, key: RESUME_KEY });
    const key = new TextDecoder().decode(bytes).trim();
    return key && key.length <= 1024 ? key : null;
  } catch {
    return null;
  }
}

/** Keep where this run stopped (empty = the next run starts from the beginning). A failed write only repeats a lap. */
async function writeResume(after: string | null): Promise<void> {
  try {
    await r2Upload({ bucket: R2_BUCKETS.threadFiles, key: RESUME_KEY, body: after ?? '', contentType: 'text/plain' });
  } catch (e) {
    console.warn('[countdown-video-sweep] could not keep where the listing stopped:', (e as Error)?.message ?? e);
  }
}

/**
 * Every row that still names a file, from the database (`event_countdown_videos_held_idx`), in event-id order —
 * whether or not this run's listing reached its folder.
 */
async function readHeldRows(admin: ReturnType<typeof createAdminClient>): Promise<HeldRow[]> {
  const out: HeldRow[] = [];
  let after: string | null = null;
  while (out.length < HELD_PER_RUN) {
    let q = admin
      .from('event_countdown_videos')
      .select('event_id, video_r2_key, reminder_sent_at')
      .not('video_r2_key', 'is', null)
      .order('event_id', { ascending: true })
      .limit(HELD_PAGE);
    if (after) q = q.gt('event_id', after);
    const { data, error } = await q;
    if (error) throw new Error(`countdown video held files: ${error.message}`);
    const page = (data ?? []) as HeldRow[];
    out.push(...page);
    const last = page.at(-1);
    if (page.length < HELD_PAGE || !last) return out;
    after = last.event_id;
  }
  console.warn(`[countdown-video-sweep] read the first ${HELD_PER_RUN} held files; the rest wait for the next run.`);
  return out;
}

function chunks<T>(xs: readonly T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

export async function runCountdownVideoSweep(now: Date = new Date()): Promise<CountdownSweepSummary> {
  const admin = createAdminClient();
  const today = manilaTodayISO(now);
  const s: CountdownSweepSummary = { held: 0, deleted: 0, unconfirmed: 0, refused: 0, reminded: 0, failed: 0, swept: 0, cleared: 0 };

  // ⏳ WHAT R2 ACTUALLY HOLDS, not only what a row names (controller review of #8846, 9 Dec 2026): every object under
  // `events/<id>/countdown-video/` — so a file never finalized, a replaced file whose delete failed, and the files of an
  // event deleted since (its row cascaded away) are all found. Only the countdown folders are kept from the listing.
  // One bounded piece per run: start after where the last run stopped, list at most COUNTDOWN_SWEEP_LIST_PER_RUN.
  const resumeFrom = await readResume();
  const listing = await r2List({
    bucket: R2_BUCKETS.threadFiles,
    prefix: 'events/',
    maxKeys: COUNTDOWN_SWEEP_LIST_PER_RUN,
    startAfter: resumeFrom,
  });
  const resumeNext = countdownSweepResumeAfter(listing);
  const objects = listing.objects.filter((o) => countdownKeyEventId(o.key) !== null);
  const listedIds = [...new Set(objects.map((o) => countdownKeyEventId(o.key) as string))];

  // Every row that still names a file — read from the database, so a due file is found wherever it sits in the bucket
  // (and a file already missing from R2 still has its row cleared below).
  const rowsById = new Map<string, HeldRow>();
  for (const r of await readHeldRows(admin)) rowsById.set(r.event_id, r);
  const ids = [...new Set([...listedIds, ...rowsById.keys()])];

  // Only the events that hold files are read, in chunks — never "the 200 oldest". A listed event with no held row is
  // asked for its row too (it may name no file, or sit past the held read's cap): its current key is what keeps a
  // live file from being judged a stray.
  const unheldListed = listedIds.filter((id) => !rowsById.has(id));
  const events = new Map<string, EventDates>();
  for (const part of chunks(ids, CHUNK)) {
    const evRes = await admin
      .from('events')
      .select(COUNTDOWN_SWEEP_EVENT_COLUMNS)
      .in('event_id', part);
    if (evRes.error) throw new Error(`countdown video events: ${evRes.error.message}`);
    for (const e of (evRes.data ?? []) as EventDates[]) events.set(e.event_id, e);
  }
  for (const part of chunks(unheldListed, CHUNK)) {
    const rowRes = await admin.from('event_countdown_videos').select('event_id, video_r2_key, reminder_sent_at').in('event_id', part);
    if (rowRes.error) throw new Error(`countdown video files: ${rowRes.error.message}`);
    for (const r of (rowRes.data ?? []) as HeldRow[]) rowsById.set(r.event_id, r);
  }

  const facts = new Map<string, CountdownFolderFacts>();
  for (const id of listedIds) {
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

  const clearRow = async (r: CountdownHeldFile): Promise<boolean> => {
    const { error: markErr } = await admin
      .from('event_countdown_videos')
      .update(countdownVideoClearedFields(new Date().toISOString()))
      .eq('event_id', r.event_id)
      .eq('video_r2_key', r.video_r2_key);
    if (markErr) console.error('[countdown-video-sweep] mark failed:', markErr.message);
    return !markErr;
  };

  for (const r of plan.remove) {
    try {
      // ALREADY GONE: R2 answers 404 for the row's file (deleted by hand, a lifecycle rule, a delete whose row update
      // failed). Nothing to delete — the row is cleared so it stops naming a file that is not there.
      const before = await r2HeadOutcome({ bucket: R2_BUCKETS.threadFiles, key: r.video_r2_key });
      if (before.kind === 'absent') {
        if (await clearRow(r)) s.cleared += 1;
        continue;
      }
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
      await clearRow(r);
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

  // Where the next run starts — kept only once this run's work is done, so a run that threw lists the same piece again.
  await writeResume(resumeNext);

  console.info(
    `[countdown-video-sweep] listed ${listing.objects.length}${resumeNext ? ' (resumes next run)' : ' (to the end)'}; ` +
      `held ${s.held}; deleted (HEAD-confirmed) ${s.deleted}; already missing, cleared ${s.cleared}; swept ${s.swept}; ` +
      `unconfirmed ${s.unconfirmed}; refused ${s.refused}; reminded ${s.reminded}; failed ${s.failed}.`,
  );
  return s;
}

/** CRON-FREE hourly claim, fired from the admin layout's and the home page's after(). Records MEASURED deletes. */
export async function maybeRunCountdownVideoSweep(): Promise<void> {
  await runClaimedJob('countdown-video-sweep', COUNTDOWN_VIDEO_GAP_MS, async () => {
    const s = await runCountdownVideoSweep();
    if (s.failed > 0 && s.deleted === 0 && s.swept === 0 && s.cleared === 0 && s.reminded === 0) {
      throw new Error(`countdown video sweep: ${s.failed} failed, nothing done`);
    }
    return s.deleted + s.swept + s.cleared;
  });
}

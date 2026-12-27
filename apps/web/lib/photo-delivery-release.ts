import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  openStoredToken,
  sealToken,
  upgradeLegacyTokens,
} from '@/lib/oauth-token-vault';
import {
  getDriveOAuthConfig,
  refreshDriveAccessToken,
} from '@/lib/papic-drive';
import { readR2Object, uploadFileToDrive } from '@/lib/drive-upload';
import { emitNotification } from '@/lib/notification-emit';
import { formatCount } from '@/lib/format-number';
import { readAllPages } from '@/lib/read-all-pages';
import { pointsAtAPreview } from '@/lib/papic-upload/tiers';
import { routes } from '@/lib/routes';

// 0009 Photo Delivery — release + tick business logic.
//
// Two entry points:
//
//   enqueueRelease({ eventId, userId })
//     - validates events.photo_delivery_status ∈ {'connected','failed'}
//     - lists undelivered papic_photos for the event (hidden_at IS NULL)
//     - creates a photo_delivery_jobs row
//     - upserts photo_delivery_artifacts (idempotent; re-releases reuse rows)
//     - flips events.photo_delivery_status='releasing' OR 'complete' if 0 files
//
//   processBatchForEvent({ eventId, batchSize })
//     - picks the newest open job for the event
//     - refreshes the Drive access_token if near expiry
//     - uploads up to batchSize artifacts via Drive's multipart endpoint
//     - per-file: success → set drive_file_id + uploaded_at; failure →
//       attempt_count++, last_error_text, last_error_at
//     - rolls up counters onto photo_delivery_jobs + progress_pct on events
//     - flips events.photo_delivery_status='complete' when no pending
//       artifacts remain, or 'failed' if every remaining artifact is at the
//       5-retry cap

const MAX_ATTEMPTS = 5;
const TOKEN_REFRESH_THRESHOLD_MS = 5 * 60 * 1000; // refresh within 5 min of expiry

type Row = Record<string, unknown>;

/**
 * A list read to its end, or an error — never the first 1,000 rows as if they were all. Each page starts after the last id
 * of the one before, so a row that comes or goes while it is read cannot push another one out of sight.
 */
async function toTheEnd(
  key: string,
  page: (after: string | null, size: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null; count: number | null }>,
): Promise<{ rows: Row[]; error: string | null }> {
  let after: string | null = null;
  const { rows, error, complete } = await readAllPages(async (from, to) => {
    const { data, error: pageErr, count } = await page(after, to - from + 1);
    after = ((data?.at(-1) as Row | undefined)?.[key] as string | undefined) ?? after;
    // `count` is what is left from here on, this page included.
    return { rows: data, error: pageErr?.message ?? null, total: typeof count === 'number' ? from + count : null };
  });
  return { rows: rows as Row[], error: error ?? (complete ? null : 'not_read_to_the_end') };
}

type Admin = ReturnType<typeof createAdminClient>;

/**
 * 🛡 WHICH PHOTOS MAY GO TO THE COUPLE'S DRIVE — one rule, asked twice: when the release is written down, and again just
 * before each photo is copied (`stillMayGo`). Screened and not taken back; and its file has arrived.
 */
const seatPhotosThatMayGo = (admin: Admin, eventId: string) =>
  admin
    .from('papic_photos')
    .select('photo_id, r2_object_key, size_bytes, thumb_r2_key', { count: 'exact' })
    .eq('event_id', eventId)
    .eq('moderation_state', 'clean')
    .is('hidden_at', null);
const guestPhotosThatMayGo = (admin: Admin, eventId: string) =>
  admin
    .from('papic_guest_captures')
    .select('capture_id, r2_object_key, orig_bytes, thumb_r2_key, tile_r2_key', { count: 'exact' })
    .eq('event_id', eventId)
    .eq('moderation_state', 'clean')
    .is('hidden_at', null)
    .not('r2_object_key', 'is', null);
const seatFileArrived = (p: Row) => !pointsAtAPreview(p.r2_object_key, [p.thumb_r2_key]);
const guestFileArrived = (p: Row) => !pointsAtAPreview(p.r2_object_key, [p.thumb_r2_key, p.tile_r2_key]);

/** The same rule for one photo, now. `null`: we could not read it — it is not sent, and asked again next time. */
async function stillMayGo(admin: Admin, eventId: string, sourceTable: string, sourceId: string): Promise<boolean | null> {
  const seat = sourceTable === 'papic_photos';
  const { data, error } = seat
    ? await seatPhotosThatMayGo(admin, eventId).eq('photo_id', sourceId).maybeSingle()
    : await guestPhotosThatMayGo(admin, eventId).eq('capture_id', sourceId).maybeSingle();
  if (error) {
    console.error('[supabase-error] lib/photo-delivery-release.ts · the photo before it is copied', error);
    return null;
  }
  return data !== null && (seat ? seatFileArrived : guestFileArrived)(data);
}

/** On a file of a release that was no longer to be sent when its turn came. Never why, never whose. */
const LEFT_OUT = 'left_out';

/** How many files of one release were left out. `null`: not read. */
export async function filesLeftOut(admin: Admin, jobId: string): Promise<number | null> {
  const { count, error } = await admin
    .from('photo_delivery_artifacts')
    .select('artifact_id', { count: 'exact', head: true })
    .eq('job_id', jobId)
    .is('drive_file_id', null)
    .eq('last_error_text', LEFT_OUT);
  if (error) console.error('[supabase-error] lib/photo-delivery-release.ts · files left out', error);
  return error ? null : (count ?? 0);
}

/** How many files one request writes down. */
const ARTIFACTS_PER_REQUEST = 500;

type EnqueueResult =
  | { ok: true; jobId: string; totalFiles: number; alreadyComplete: boolean }
  | { ok: false; reason: string };

export async function enqueueRelease(input: {
  eventId: string;
  userId: string;
}): Promise<EnqueueResult> {
  const admin = createAdminClient();

  // 1. Verify event is releasable.
  const { data: ev } = await admin
    .from('events')
    .select('event_id, photo_delivery_status, photo_delivery_folder_id')
    .eq('event_id', input.eventId)
    .maybeSingle();
  if (!ev) return { ok: false, reason: 'event_not_found' };
  if (!ev.photo_delivery_folder_id) {
    return { ok: false, reason: 'drive_not_connected' };
  }
  const status = ev.photo_delivery_status as string;
  if (!['connected', 'failed', 'complete'].includes(status)) {
    return { ok: false, reason: `not_releasable_in_status:${status}` };
  }

  // 2. List deliverable media — seat/paparazzi captures (papic_photos) AND
  //    guest-camera captures (papic_guest_captures). Papic storage PR-4 added the
  //    guest branch so a guest clip/photo original gets the same Release-to-Drive
  //    path (and is backed up before the guest-inclusive full-res drop runs);
  //    papic_guest_captures carries orig_bytes (not size_bytes) + a nullable
  //    r2_object_key, so we skip captures with no R2 object.
  //
  //    🛡 SCREENED ONLY (review 2026-10-23, major 4): the couple's Drive is
  //    "another person" — only `moderation_state = 'clean'` leaves storage, the
  //    same allowlist the gallery reads (lib/papic-gallery.ts). And a save-first
  //    row whose r2_object_key still names its phone-made THUMBNAIL (or tile) is
  //    not a deliverable yet — its display copy / original has not arrived. It
  //    is skipped, not released as a 320 px file; the next release picks it up.
  const [seatRes, guestRes, copiedRes, arrivedRes] = await Promise.all([
    toTheEnd('photo_id', (after, size) => {
      const q = seatPhotosThatMayGo(admin, input.eventId);
      return (after ? q.gt('photo_id', after) : q).order('photo_id', { ascending: true }).limit(size);
    }),
    toTheEnd('capture_id', (after, size) => {
      const q = guestPhotosThatMayGo(admin, input.eventId);
      return (after ? q.gt('capture_id', after) : q).order('capture_id', { ascending: true }).limit(size);
    }),
    // Phase 2 dedup: skip media the Drive-copy auto-sync feeder already copied
    // (both write to the same events.photo_delivery_folder_id), so a manual
    // "Release to Drive" never produces a duplicate file. Match on r2_object_key.
    // 🔒 Not read, or not to its end, NOTHING is sent: a file it does not name
    // could be in the couple's Drive already.
    toTheEnd('artifact_id', (after, size) => {
      const q = admin
        .from('drive_copy_artifacts')
        .select('artifact_id, r2_object_key', { count: 'exact' })
        .eq('event_id', input.eventId)
        .not('drive_file_id', 'is', null);
      return (after ? q.gt('artifact_id', after) : q).order('artifact_id', { ascending: true }).limit(size);
    }),
    // What an earlier release sent already is no part of this one: its counts are of the files it sends itself.
    toTheEnd('artifact_id', (after, size) => {
      const q = admin
        .from('photo_delivery_artifacts')
        .select('artifact_id, source_table, source_photo_id', { count: 'exact' })
        .eq('event_id', input.eventId)
        .not('drive_file_id', 'is', null);
      return (after ? q.gt('artifact_id', after) : q).order('artifact_id', { ascending: true }).limit(size);
    }),
  ]);
  if (seatRes.error) return { ok: false, reason: `papic_photos_query:${seatRes.error.slice(0, 64)}` };
  if (guestRes.error) return { ok: false, reason: `papic_guest_captures_query:${guestRes.error.slice(0, 64)}` };
  if (copiedRes.error) return { ok: false, reason: `drive_copy_artifacts_query:${copiedRes.error.slice(0, 64)}` };
  if (arrivedRes.error) return { ok: false, reason: `photo_delivery_artifacts_query:${arrivedRes.error.slice(0, 64)}` };
  const arrived = new Set(arrivedRes.rows.map((r) => `${r.source_table as string}:${r.source_photo_id as string}`));
  const copiedKeys = new Set(copiedRes.rows.map((r) => r.r2_object_key as string));

  // Unified deliverable list — one shape across both source tables. source_table
  // + source_id key the join row so seat and guest rows for the same event never
  // collide in the (event_id, source_table, source_photo_id) dedupe index.
  type Deliverable = {
    sourceTable: 'papic_photos' | 'papic_guest_captures';
    sourceId: string;
    r2Key: string;
    sizeBytes: number | null;
  };
  const deliverables: Deliverable[] = [
    ...(seatRes.rows
      .filter((p) => !copiedKeys.has(p.r2_object_key as string))
      .filter(seatFileArrived)
      .map((p) => ({
        sourceTable: 'papic_photos' as const,
        sourceId: p.photo_id as string,
        r2Key: p.r2_object_key as string,
        sizeBytes: (p.size_bytes as number | null) ?? null,
      }))),
    ...(guestRes.rows
      .filter((p) => !copiedKeys.has(p.r2_object_key as string))
      .filter(guestFileArrived)
      .map((p) => ({
        sourceTable: 'papic_guest_captures' as const,
        sourceId: p.capture_id as string,
        r2Key: p.r2_object_key as string,
        sizeBytes: (p.orig_bytes as number | null) ?? null,
      }))),
  ].filter((d) => !arrived.has(`${d.sourceTable}:${d.sourceId}`));

  const totalFiles = deliverables.length;
  const totalBytes = deliverables.reduce((acc, p) => acc + (Number(p.sizeBytes) || 0), 0);

  // 3. Create the job row.
  const { data: job, error: jobErr } = await admin
    .from('photo_delivery_jobs')
    .insert({
      event_id: input.eventId,
      triggered_by_user_id: input.userId,
      status: totalFiles === 0 ? 'complete' : 'queued',
      total_files: totalFiles,
      total_bytes: totalBytes,
      ...(totalFiles === 0 ? { completed_at: new Date().toISOString() } : {}),
    })
    .select('job_id')
    .single();
  if (jobErr || !job) {
    return { ok: false, reason: `job_insert:${jobErr?.message.slice(0, 64) ?? 'no_id'}` };
  }
  const jobId = job.job_id as string;

  // 4. If nothing to upload, flip event status and exit.
  if (totalFiles === 0) {
    await admin
      .from('events')
      .update({
        photo_delivery_status: 'complete',
        photo_delivery_progress_pct: 100,
        photo_delivery_started_at: new Date().toISOString(),
        photo_delivery_completed_at: new Date().toISOString(),
        photos_released_at: new Date().toISOString(),
      })
      .eq('event_id', input.eventId);
    return { ok: true, jobId, totalFiles: 0, alreadyComplete: true };
  }

  // 5. Upsert artifacts. Re-release reuses any row that already has a
  //    drive_file_id; new media (seat OR guest) get fresh rows.
  const artifactRows = deliverables.map((p) => ({
    job_id: jobId,
    event_id: input.eventId,
    source_table: p.sourceTable,
    source_photo_id: p.sourceId,
    r2_object_key: p.r2Key,
    size_bytes: p.sizeBytes,
    // A new release tries every file again, one that failed or was left out before too.
    attempt_count: 0,
    last_error_text: null,
  }));
  for (let i = 0; i < artifactRows.length; i += ARTIFACTS_PER_REQUEST) {
    const { error: artErr } = await admin
      .from('photo_delivery_artifacts')
      .upsert(artifactRows.slice(i, i + ARTIFACTS_PER_REQUEST), {
        onConflict: 'event_id,source_table,source_photo_id',
        ignoreDuplicates: false,
      });
    if (artErr) {
      // Part of the list is not a release: this one is closed, and pressing again writes the whole list.
      const { error: closeErr } = await admin.from('photo_delivery_jobs').update({ status: 'failed' }).eq('job_id', jobId);
      if (closeErr) console.error('[supabase-error] lib/photo-delivery-release.ts · from:photo_delivery_jobs.update', closeErr);
      return { ok: false, reason: `artifact_upsert:${artErr.message.slice(0, 64)}` };
    }
  }

  // 6. Flip event status + stamp release.
  const nowIso = new Date().toISOString();
  await admin
    .from('events')
    .update({
      photo_delivery_status: 'releasing',
      photo_delivery_progress_pct: 0,
      photo_delivery_started_at: nowIso,
      photo_delivery_failed_count: 0,
      photos_released_at: nowIso,
    })
    .eq('event_id', input.eventId);

  return { ok: true, jobId, totalFiles, alreadyComplete: false };
}

export async function processBatchForEvent(input: {
  eventId: string;
  batchSize?: number;
}): Promise<{
  eventId: string;
  uploaded: number;
  failed: number;
  remaining: number;
  status: 'running' | 'complete' | 'failed' | 'idle';
}> {
  const admin = createAdminClient();
  const batchSize = input.batchSize ?? 6;

  // 1. Find active job.
  const { data: job } = await admin
    .from('photo_delivery_jobs')
    .select('job_id, status, total_files, total_bytes, uploaded_files, failed_files, uploaded_bytes')
    .eq('event_id', input.eventId)
    .in('status', ['queued', 'running', 'paused'])
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!job) return { eventId: input.eventId, uploaded: 0, failed: 0, remaining: 0, status: 'idle' };
  const jobId = job.job_id as string;

  // 2. Pull pending artifacts (drive_file_id IS NULL AND attempt_count < cap).
  const { data: artifacts } = await admin
    .from('photo_delivery_artifacts')
    .select('artifact_id, source_table, source_photo_id, r2_object_key, size_bytes, attempt_count')
    .eq('event_id', input.eventId)
    .is('drive_file_id', null)
    .lt('attempt_count', MAX_ATTEMPTS)
    .order('attempt_count', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(batchSize);

  if (!artifacts || artifacts.length === 0) {
    // Nothing pending. Either everything is done, or all remaining are at
    // the retry cap. Inspect the residual to decide final status.
    return await finalizeJob({ eventId: input.eventId, jobId });
  }

  // 3. Load OAuth grant + ensure access token is fresh.
  const accessToken = await ensureFreshAccessToken({ eventId: input.eventId });
  if (!accessToken) {
    // Drive grant gone or refresh failed — surface as job failure.
    await admin
      .from('photo_delivery_jobs')
      .update({ status: 'failed', last_error_text: 'access_token_unavailable', last_error_at: new Date().toISOString() })
      .eq('job_id', jobId);
    await admin
      .from('events')
      .update({ photo_delivery_status: 'failed' })
      .eq('event_id', input.eventId);
    return { eventId: input.eventId, uploaded: 0, failed: 0, remaining: artifacts.length, status: 'failed' };
  }

  // 4. Read the folder id once.
  const { data: folderRow } = await admin
    .from('events')
    .select('photo_delivery_folder_id')
    .eq('event_id', input.eventId)
    .maybeSingle();
  const folderId = folderRow?.photo_delivery_folder_id as string | undefined;
  if (!folderId) {
    return { eventId: input.eventId, uploaded: 0, failed: 0, remaining: artifacts.length, status: 'failed' };
  }

  // 5. Mark job running while we work.
  if (job.status !== 'running') {
    await admin.from('photo_delivery_jobs').update({ status: 'running' }).eq('job_id', jobId);
  }

  // 6. Process each artifact sequentially. (Concurrency would help, but
  //    keeps memory bounded for Vercel's 1GB function ceiling at high
  //    photo sizes; can revisit once we measure real-world batch latency.)
  let uploaded = 0;
  let failed = 0;
  // Files given up on in this batch, not tries: the couple reads this number.
  let gaveUp = 0;
  let uploadedBytesDelta = 0;
  let unread = false;

  for (const art of artifacts) {
    const r2Key = art.r2_object_key as string;
    const sourcePhotoId = art.source_photo_id as string;
    // 🛡 Its state now, not at the press: taken back or held back since, it does not go.
    const go = await stillMayGo(admin, input.eventId, art.source_table as string, sourcePhotoId);
    if (go === null) {
      unread = true;
      break;
    }
    if (!go) {
      const { error: outErr } = await admin
        .from('photo_delivery_artifacts')
        .update({ attempt_count: MAX_ATTEMPTS, last_error_text: LEFT_OUT, last_error_at: new Date().toISOString() })
        .eq('artifact_id', art.artifact_id);
      if (outErr) console.error('[supabase-error] lib/photo-delivery-release.ts · from:photo_delivery_artifacts.update', outErr);
      continue;
    }
    try {
      const bytes = await readR2Object(r2Key);
      const driveFileId = await uploadFileToDrive({
        accessToken,
        folderId,
        fileName: deriveFileNameFromKey(r2Key, sourcePhotoId),
        body: bytes,
      });
      await admin
        .from('photo_delivery_artifacts')
        .update({
          drive_file_id: driveFileId,
          uploaded_at: new Date().toISOString(),
        })
        .eq('artifact_id', art.artifact_id);
      uploaded++;
      uploadedBytesDelta += bytes.byteLength;
    } catch (e) {
      failed++;
      if ((art.attempt_count as number) + 1 >= MAX_ATTEMPTS) gaveUp++;
      const msg = (e as Error).message.slice(0, 500);
      await admin
        .from('photo_delivery_artifacts')
        .update({
          attempt_count: (art.attempt_count as number) + 1,
          last_error_text: msg,
          last_error_at: new Date().toISOString(),
        })
        .eq('artifact_id', art.artifact_id);
    }
  }

  // 7. Roll job counters + event progress.
  const newUploadedFiles = (job.uploaded_files as number) + uploaded;
  const newFailedFiles = (job.failed_files as number) + gaveUp;
  const newUploadedBytes = (job.uploaded_bytes as number) + uploadedBytesDelta;
  const total = (job.total_files as number) || 1;
  const progressPct = Math.min(100, Math.floor((newUploadedFiles / total) * 100));

  await admin
    .from('photo_delivery_jobs')
    .update({
      uploaded_files: newUploadedFiles,
      failed_files: newFailedFiles,
      uploaded_bytes: newUploadedBytes,
    })
    .eq('job_id', jobId);

  await admin
    .from('events')
    .update({
      photo_delivery_status: 'uploading',
      photo_delivery_progress_pct: progressPct,
      photo_delivery_failed_count: newFailedFiles,
    })
    .eq('event_id', input.eventId);

  // A photo's state could not be read: nothing more now. The release stays open and the next run goes on.
  if (unread) return { eventId: input.eventId, uploaded, failed, remaining: artifacts.length, status: 'idle' };

  // 8. If the batch was smaller than batchSize, we're at the tail —
  //    finalize to either 'complete' or 'failed' depending on residual.
  if (artifacts.length < batchSize) {
    return await finalizeJob({ eventId: input.eventId, jobId });
  }

  return {
    eventId: input.eventId,
    uploaded,
    failed,
    remaining: artifacts.length,
    status: 'running',
  };
}

async function finalizeJob(input: {
  eventId: string;
  jobId: string;
}): Promise<{
  eventId: string;
  uploaded: number;
  failed: number;
  remaining: number;
  status: 'running' | 'complete' | 'failed' | 'idle';
}> {
  const admin = createAdminClient();
  const { count: pendingCount } = await admin
    .from('photo_delivery_artifacts')
    .select('artifact_id', { count: 'exact', head: true })
    .eq('event_id', input.eventId)
    .is('drive_file_id', null)
    .lt('attempt_count', MAX_ATTEMPTS);

  if ((pendingCount ?? 0) > 0) {
    return { eventId: input.eventId, uploaded: 0, failed: 0, remaining: pendingCount ?? 0, status: 'running' };
  }

  const { count: terminalFails } = await admin
    .from('photo_delivery_artifacts')
    .select('artifact_id', { count: 'exact', head: true })
    .eq('event_id', input.eventId)
    .is('drive_file_id', null)
    .gte('attempt_count', MAX_ATTEMPTS);

  // A file left out is not a failure; one of an earlier release is counted there.
  const { count: leftOutHere } = await admin
    .from('photo_delivery_artifacts')
    .select('artifact_id', { count: 'exact', head: true })
    .eq('event_id', input.eventId)
    .is('drive_file_id', null)
    .eq('last_error_text', LEFT_OUT);
  const failedFiles = Math.max(0, (terminalFails ?? 0) - (leftOutHere ?? 0));

  const status: 'complete' | 'failed' = failedFiles > 0 ? 'failed' : 'complete';
  const nowIso = new Date().toISOString();
  await admin
    .from('photo_delivery_jobs')
    .update({ status, completed_at: nowIso })
    .eq('job_id', input.jobId);
  await admin
    .from('events')
    .update({
      photo_delivery_status: status,
      photo_delivery_completed_at: nowIso,
      photo_delivery_failed_count: failedFiles,
      ...(status === 'complete' ? { photo_delivery_progress_pct: 100 } : {}),
    })
    .eq('event_id', input.eventId);

  // Fire couple-side notifications + emails once per job. notification_sent_at
  // is the idempotency guard — repeated finalizeJob calls (e.g. on every
  // empty-batch tick after a job already finalized) won't fan out again.
  await fanOutFinalizationNotice({ eventId: input.eventId, jobId: input.jobId, finalStatus: status, failedCount: failedFiles });

  return { eventId: input.eventId, uploaded: 0, failed: 0, remaining: 0, status };
}

/** "2 were left out. " — the count alone; nothing when none were. */
export const leftOutWords = (n: number) => (n > 0 ? `${formatCount(n)} ${n === 1 ? 'was' : 'were'} left out. ` : '');

async function fanOutFinalizationNotice(input: {
  eventId: string;
  jobId: string;
  finalStatus: 'complete' | 'failed';
  failedCount: number;
}): Promise<void> {
  const admin = createAdminClient();

  // Idempotency: only emit if notification_sent_at is still NULL.
  const { data: jobRow } = await admin
    .from('photo_delivery_jobs')
    .select('notification_sent_at, total_files, uploaded_files')
    .eq('job_id', input.jobId)
    .maybeSingle();
  if (!jobRow || jobRow.notification_sent_at) return;

  // Stamp first so a concurrent ticker won't re-emit. Race is fine: at
  // worst two ticks both write the same timestamp; the followup
  // emitNotification call below still only runs from this path.
  await admin
    .from('photo_delivery_jobs')
    .update({ notification_sent_at: new Date().toISOString() })
    .eq('job_id', input.jobId);

  const { data: ev } = await admin
    .from('events')
    .select('display_name, photo_delivery_folder_name')
    .eq('event_id', input.eventId)
    .maybeSingle();
  const displayName = (ev?.display_name as string | undefined) ?? 'your event';
  const folderName = (ev?.photo_delivery_folder_name as string | undefined) ?? '';

  const { data: couples } = await admin
    .from('event_members')
    .select('user_id')
    .eq('event_id', input.eventId)
    .eq('member_type', 'couple');
  const recipients = (couples ?? []).map((r) => r.user_id as string);

  const relatedUrl = routes.dashboard.addOns.photoDelivery(input.eventId);

  if (input.finalStatus === 'complete') {
    const uploaded = (jobRow.uploaded_files as number) ?? 0;
    const total = (jobRow.total_files as number) ?? uploaded;
    const title = 'Photos delivered to your Google Drive';
    const body =
      `${formatCount(uploaded)} of ${formatCount(total)} photo${total === 1 ? '' : 's'} uploaded to ` +
      (folderName ? `“${folderName}” in ` : '') +
      `your Drive. ` +
      leftOutWords((await filesLeftOut(admin, input.jobId)) ?? 0) +
      `Open the panel to see the folder link or push a re-delivery if more photos come in.`;
    for (const userId of recipients) {
      await emitNotification({
        userId,
        type: 'photo_delivery_complete',
        title,
        body,
        relatedUrl,
      });
    }
  } else {
    const title = 'Photo delivery hit a snag';
    const body =
      `${formatCount(input.failedCount)} photo${input.failedCount === 1 ? '' : 's'} couldn’t be uploaded for ${displayName} after 5 retries. ` +
      leftOutWords((await filesLeftOut(admin, input.jobId)) ?? 0) +
      `Open the panel to review the failures, redeliver, or disconnect and reconnect Drive.`;
    for (const userId of recipients) {
      await emitNotification({
        userId,
        type: 'photo_delivery_failed',
        title,
        body,
        relatedUrl,
      });
    }
  }
}

async function ensureFreshAccessToken(input: {
  eventId: string;
}): Promise<string | null> {
  const admin = createAdminClient();
  // Phase 0: Photo Delivery now reads the single unified Drive grant
  // (provider='drive'), shared with Papic + the drive-copy layer.
  const { data: grant } = await admin
    .from('oauth_grants')
    .select('grant_id, refresh_token, access_token, access_token_expires_at, revoked_at')
    .eq('event_id', input.eventId)
    .eq('provider', 'drive')
    .maybeSingle();
  if (!grant || grant.revoked_at) return null;

  const expiresAt = grant.access_token_expires_at
    ? new Date(grant.access_token_expires_at as string).getTime()
    : 0;
  if (grant.access_token && expiresAt > Date.now() + TOKEN_REFRESH_THRESHOLD_MS) {
    /*
      The stored access token, opened. A row written before sealing existed
      still holds plaintext — `openStoredToken` passes that through, and the
      best-effort upgrade below seals it in place so the next read finds an
      envelope. A value that IS our envelope but cannot be opened returns
      null, and we fall through to a refresh rather than sending ciphertext
      to Google as a bearer token.
    */
    const cached = openStoredToken(grant.access_token as string | null);
    if (cached) {
      await upgradeLegacyTokens(
        {
          access_token: grant.access_token as string | null,
          refresh_token: grant.refresh_token as string | null,
        },
        async (patch) => {
          /*
            Awaited HERE, and the rows are counted. Returning the builder made
            this a Promise-shaped thing that was not a Promise (TS2739) — and
            the tempting fix, casting the type, would have hidden the row count
            the helper needs to tell a real re-seal from one that matched
            nothing.
          */
          const { data, error } = await admin
            .from('oauth_grants')
            .update(patch)
            .eq('grant_id', grant.grant_id)
            .select('grant_id');
          return { error, rows: data?.length ?? 0 };
        },
      );
      return cached;
    }
  }

  const cfg = await getDriveOAuthConfig();
  if (!cfg.ready) return null;

  /*
    🔒 THE REFRESH TOKEN IS THE LONG-LIVED ONE — it is the credential the
    filing is really about. Unopenable means the key is missing or has
    rotated past its fallback; refusing is the only safe move, because a
    refresh attempt with ciphertext would make Google revoke the grant.
  */
  const refreshToken = openStoredToken(grant.refresh_token as string | null);
  if (!refreshToken) return null;

  try {
    const refreshed = await refreshDriveAccessToken({
      refreshToken,
      clientId: cfg.clientId,
      clientSecret: cfg.clientSecret,
    });
    const newExpiresAt = new Date(Date.now() + refreshed.expires_in * 1000).toISOString();
    await admin
      .from('oauth_grants')
      .update({
        access_token: sealToken(refreshed.access_token),
        access_token_expires_at: newExpiresAt,
        last_refreshed_at: new Date().toISOString(),
        // Successful refresh — clear any prior needs_reauth on the shared grant.
        connection_health: 'ok',
      })
      .eq('grant_id', grant.grant_id);
    return refreshed.access_token;
  } catch {
    // Google rejected the refresh_token — flag the shared grant so the couple
    // sees the "needs reconnect" banner. The release job still surfaces as
    // failed (access_token_unavailable) and resumes once they reconnect.
    await admin
      .from('oauth_grants')
      .update({ connection_health: 'needs_reauth' })
      .eq('grant_id', grant.grant_id);
    return null;
  }
}

// readR2Object + uploadToDrive moved to lib/drive-upload.ts (as readR2Object +
// uploadFileToDrive) on 2026-06-03 — shared verbatim with the universal
// Drive-copy layer (lib/drive-copy.ts) so there is one R2→Drive path, not two.

function deriveFileNameFromKey(r2Key: string, fallbackId: string): string {
  const parts = r2Key.split('/');
  const last = parts[parts.length - 1];
  return last && last.length > 0 ? last : `${fallbackId}.bin`;
}

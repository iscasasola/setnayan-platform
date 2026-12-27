'use server';

import { revalidatePath } from 'next/cache';
import { readWhole } from '@/lib/read-whole';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { findPatiktokTemplate } from '@/lib/patiktok';
import { planAutoTags, type EnrollmentVec } from '@/lib/face-match-core';
import { isDataPrivacyControlActive } from '@/lib/data-privacy-controls';
import { resolveFaceTagging } from '@/lib/face-tagging-gate';
import { presignDisplayUrl, displayUrlForStoredAsset } from '@/lib/uploads';
import { parseClientRef, patiktokClipPolicy } from '@/lib/r2-client-ref';
import { isR2Configured, R2_BUCKETS } from '@/lib/r2';
import { sendPatiktokReelReadyEmail } from '@/lib/patiktok-reel-emails';
import { patiktokActionAllowed, PATIKTOK_SAVE_REFUSAL } from '@/lib/patiktok-access';
import { patiktokSaveUnlocked } from '@/lib/patiktok-save-gate';
import {
  PATIKTOK_BOOTH_COOKIE_MAX_AGE,
  patiktokBoothCookieName,
  patiktokBoothLegacyCookieName,
  patiktokBoothCookiePath,
  resolveBoothTemplates,
  serializeBoothTemplates,
} from '@/lib/patiktok-booth-templates';
import { refuseLimitedHelper } from '@/lib/host-gate';
import { viewerHostsThisEvent } from '@/lib/event-entitlement-client.server';
import { someoneStillAsks } from '@/lib/let-in-first';

// Iteration 0017 Phase 2 — Patiktok render-job submission.
//
// Replaces the client-side mock in render-form.tsx with a real INSERT into
// `patiktok_render_jobs` (table created in the Phase 1 migration). The job
// row starts at status='queued'. The render itself runs IN THE GUEST'S BROWSER
// (WebCodecs / MediaRecorder) and the job is closed out by
// `finalizePatiktokRenderJob` below — the only writer that may set
// status='completed' on a Patiktok job. There is deliberately NO server-side
// queue-draining worker: the stub that used to sit at
// `app/api/internal/patiktok/process-job` was deleted because it marked jobs
// completed with a placeholder output_url, i.e. it destroyed real jobs.
// Guarded by `lib/patiktok-render-completion-writer.test.ts`.
//
// Submission wiring is intentionally minimal: validate the input, confirm the
// caller is a couple on the event, insert the row.

export async function submitPatiktokRender(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'photos');
  const eventId = formData.get('event_id');
  const templateSlug = formData.get('template_slug');
  const durationRaw = formData.get('duration_sec');
  const performerCountRaw = formData.get('performer_count');
  const musicTrackSlugRaw = formData.get('music_track_slug');

  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('event_id required');
  }
  if (typeof templateSlug !== 'string' || templateSlug.length === 0) {
    throw new Error('template_slug required');
  }
  // Validate the slug against the catalogue so we can't insert rows that
  // reference templates the UI can't render. Phase 2 keeps the catalogue
  // hard-coded; Phase 5+ moves it to DB-backed.
  if (!findPatiktokTemplate(templateSlug)) {
    throw new Error(`Unknown patiktok template: ${templateSlug}`);
  }
  if (typeof durationRaw !== 'string') throw new Error('duration_sec required');
  const durationSec = Number(durationRaw);
  if (!Number.isFinite(durationSec) || durationSec < 1 || durationSec > 30) {
    throw new Error('duration_sec must be 1–30');
  }
  const performerCount =
    typeof performerCountRaw === 'string' && performerCountRaw.length > 0
      ? Math.max(1, Math.floor(Number(performerCountRaw)))
      : 1;
  const musicTrackSlug =
    typeof musicTrackSlugRaw === 'string' && musicTrackSlugRaw.length > 0
      ? musicTrackSlugRaw
      : null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Validate music track if provided. RLS-scoped read; we trust the policy
  // (anyone_reads_active_tracks WHERE is_active = TRUE) to surface only
  // legitimate choices.
  if (musicTrackSlug) {
    const { data: track } = await supabase
      .from('reel_music_tracks')
      .select('track_slug')
      .eq('track_slug', musicTrackSlug)
      .eq('is_active', true)
      .maybeSingle();
    if (!track) {
      throw new Error(`Unknown patiktok music track: ${musicTrackSlug}`);
    }
  }

  const { data, error } = await supabase
    .from('patiktok_render_jobs')
    .insert({
      event_id: eventId,
      template_slug: templateSlug,
      requested_by: user.id,
      duration_sec: Math.round(durationSec),
      performer_count: performerCount,
      music_track_slug: musicTrackSlug,
      status: 'queued',
    })
    .select('job_id')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Could not queue render job');
  }

  revalidatePath(`/dashboard/${eventId}/studio/patiktok`);
  redirect(
    `/dashboard/${eventId}/studio/patiktok?queued=${data.job_id}`,
  );
}

/**
 * Iteration 0017 PR2 — record a booth-captured clip.
 *
 * Called by the client booth-capture component AFTER it has PUT the recorded
 * blob direct-to-R2 via the presigned URL from `/api/patiktok/upload`. Inserts
 * a `patiktok_source_clips` row pointing at the uploaded object. Uses the
 * cookie-scoped client (NOT the admin client) so RLS enforces event membership
 * on the INSERT — a non-member's row is rejected at the database.
 *
 * Returns the new clip_id so the component can track the session's captures.
 */
const TAG_SOURCES = [
  'guest_select',
  'qr_scan',
  'table_qr',
  'manual_text',
  'auto_face',
] as const;
type PatiktokTagSource = (typeof TAG_SOURCES)[number];

export async function recordPatiktokClip(input: {
  eventId: string;
  templateSlug?: string | null;
  r2Bucket?: string | null;
  r2Key: string;
  mimeType?: string | null;
  durationSec?: number | null;
  width?: number | null;
  height?: number | null;
  sizeBytes?: number | null;
  performerLabel?: string | null;
  guestId?: string | null;
  tableId?: string | null;
  tagSource?: string | null;
}): Promise<{ clipId: string }> {
  await refuseLimitedHelper(input.eventId, 'photos');
  if (typeof input.eventId !== 'string' || input.eventId.length === 0) {
    throw new Error('eventId required');
  }
  if (typeof input.r2Key !== 'string' || input.r2Key.length === 0) {
    throw new Error('r2Key required');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // SEC-1: r2Bucket + r2Key are raw client input that gets presigned later
  // (claimPatiktokRenderJob → presignDisplayUrl on r2_object_key). Storing them
  // unvalidated made this a write-now/read-later cross-tenant oracle. Pin to
  // the prefix /api/patiktok/upload actually mints for this event.
  const clipRef = parseClientRef(
    `r2://${input.r2Bucket || R2_BUCKETS.media}/${input.r2Key}`,
    patiktokClipPolicy(input.eventId),
  );
  if (!clipRef) throw new Error('That clip reference isn’t valid for this event.');

  // Resolve the tag. guest_id / table_id are validated against THIS event via
  // the RLS-scoped client so a clip can never be attributed to a guest/table
  // from another event (the .eq('event_id') is belt-and-braces over RLS).
  let guestId: string | null = null;
  if (typeof input.guestId === 'string' && input.guestId.length > 0) {
    const { data: g } = await supabase
      .from('guests')
      .select('guest_id, entry_source')
      .eq('guest_id', input.guestId)
      .eq('event_id', input.eventId)
      .maybeSingle();
    guestId = g && !someoneStillAsks([g]) ? (g.guest_id as string) : null;
  }
  let tableId: string | null = null;
  if (typeof input.tableId === 'string' && input.tableId.length > 0) {
    const { data: t } = await supabase
      .from('event_tables')
      .select('table_id')
      .eq('table_id', input.tableId)
      .eq('event_id', input.eventId)
      .maybeSingle();
    tableId = t ? (t.table_id as string) : null;
  }
  const performerLabel =
    typeof input.performerLabel === 'string' && input.performerLabel.trim()
      ? input.performerLabel.trim()
      : null;
  // Only stamp tag_source when a tag actually resolved; drop a stale source
  // (e.g. a guest_id that failed validation) so the column never lies.
  let tagSource: PatiktokTagSource | null =
    typeof input.tagSource === 'string' &&
    (TAG_SOURCES as readonly string[]).includes(input.tagSource)
      ? (input.tagSource as PatiktokTagSource)
      : null;
  if (!guestId && !tableId) {
    tagSource = performerLabel ? 'manual_text' : null;
  }

  const { data, error } = await supabase
    .from('patiktok_source_clips')
    .insert({
      event_id: input.eventId,
      template_slug: input.templateSlug ?? null,
      captured_by: user.id,
      r2_bucket: clipRef.bucket,
      r2_object_key: clipRef.key,
      mime_type: input.mimeType || 'video/webm',
      duration_sec:
        typeof input.durationSec === 'number' && input.durationSec > 0
          ? input.durationSec
          : null,
      width: input.width ?? null,
      height: input.height ?? null,
      size_bytes: input.sizeBytes ?? null,
      performer_label: performerLabel,
      guest_id: guestId,
      table_id: tableId,
      tag_source: tagSource,
      status: 'uploaded',
    })
    .select('clip_id')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Could not record clip');
  }

  revalidatePath(`/dashboard/${input.eventId}/studio/patiktok/booth`);
  return { clipId: data.clip_id as string };
}

/**
 * Iteration 0017 Phase B — face pre-fill for the booth tag.
 *
 * Given face descriptors embedded IN THE BROWSER (lib/face-embed `embedFaces`,
 * on-device dlib — vectors never leave as imagery), match them against THIS
 * event's consented, non-revoked guest face enrollments and return the single
 * best candidate. Reuses the Papic matcher (`planAutoTags`, dlib Euclidean —
 * auto ≤0.50 / suggest 0.50–0.60). Writes NOTHING — the booth decides whether to
 * auto-fill (kind='auto') or surface a "Looks like…?" confirm (kind='suggest').
 *
 * Per-event scoped (the vector store is never reused across weddings) and gated
 * to the event's hosts. Never throws — returns null on any miss so the booth simply
 * falls back to manual / QR tagging.
 */
export async function matchPatiktokFace(input: {
  eventId: string;
  faceVectors: number[][];
}): Promise<{ guestId: string; name: string; kind: 'auto' | 'suggest' } | null> {
  if (typeof input.eventId !== 'string' || input.eventId.length === 0) return null;
  if (!Array.isArray(input.faceVectors) || input.faceVectors.length === 0) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  // Hosts only — the same question the booth page asks. A guest's membership row is not enough to match faces.
  if (!(await viewerHostsThisEvent(input.eventId))) return null;

  // FAIL-CLOSED BIOMETRIC GATES (One-Pool spec §3.4), same backstop as the Papic
  // matcher (lib/face-match.ts): the /admin/data-privacy 'face_enrollment'
  // control must be ACTIVE, and the event must resolve to mode_a (christening/
  // debut forced to mode_b). Either off → no enrollment vector is ever read or
  // matched, even against a crafted probe.
  if (!(await isDataPrivacyControlActive('face_enrollment'))) return null;

  // Admin read of the enrollment vectors (RLS keeps them out of client reach).
  const admin = createAdminClient();
  if ((await resolveFaceTagging(admin, input.eventId)).mode !== 'mode_a') return null;
  const { data: enr, error: enrError } = await readWhole(() =>
    admin
      .from('guest_face_enrollments')
      .select('guest_id, face_vector', { count: 'exact' })
      .eq('event_id', input.eventId)
      .is('revoked_at', null)
      .not('consent_at', 'is', null)
      .not('face_vector', 'is', null)
      .order('id'),
  );
  if (enrError) console.error('[supabase-error] patiktok/actions.ts · from:guest_face_enrollments.select', enrError);

  const enrollments: EnrollmentVec[] = [];
  for (const r of enr ?? []) {
    const v = r.face_vector as unknown;
    if (Array.isArray(v) && v.length > 0) {
      enrollments.push({ guestId: r.guest_id as string, vector: v as number[] });
    }
  }
  if (enrollments.length === 0) return null;

  const plan = planAutoTags({ faceVectors: input.faceVectors, enrollments });
  const closest = (ms: { guestId: string; distance: number }[]) =>
    ms.reduce<{ guestId: string; distance: number } | null>(
      (best, m) => (best === null || m.distance < best.distance ? m : best),
      null,
    );
  const auto = closest(plan.autoTags);
  const suggest = auto ? null : closest(plan.suggestions);
  const best = auto
    ? { guestId: auto.guestId, kind: 'auto' as const }
    : suggest
      ? { guestId: suggest.guestId, kind: 'suggest' as const }
      : null;
  if (!best) return null;

  const { data: g } = await admin
    .from('guests')
    .select('display_name, first_name, last_name')
    .eq('guest_id', best.guestId)
    .maybeSingle();
  if (!g) return null;
  const name =
    ((g.display_name as string | null)?.trim() ||
      `${(g.first_name as string | null) ?? ''} ${(g.last_name as string | null) ?? ''}`.trim()) ||
    'Guest';

  return { guestId: best.guestId, name, kind: best.kind };
}

/**
 * Iteration 0017 PR3 — claim a render job for the CLIENT-SIDE renderer.
 *
 * The browser (WebCodecs) does the actual encoding, so this server action just
 * (1) confirms the caller can see the job (RLS-scoped read = event membership),
 * (2) gathers the event's captured clips as presigned GET URLs the browser can
 * decode, (3) resolves the chosen music track, and (4) flips the job to
 * `processing` via the service role (couples never write the queue directly).
 *
 * Returns everything the renderer needs. Throws (with a couple-readable
 * message) when there are no clips yet or R2 isn't configured.
 */
export async function claimPatiktokRenderJob(jobId: string): Promise<{
  eventId: string;
  templateSlug: string;
  durationSec: number;
  musicUrl: string | null;
  clips: Array<{ clipId: string; url: string; durationSec: number | null }>;
  /**
   * 💎 The server's measured answer to "may this reel be saved?" (paid
   * PATIKTOK_COMPILER). false ⇒ the browser renders a watermarked PREVIEW and
   * never uploads it; the upload + finalize refuse it server-side anyway.
   */
  saveUnlocked: boolean;
}> {
  if (typeof jobId !== 'string' || jobId.length === 0) {
    throw new Error('jobId required');
  }
  if (!isR2Configured()) {
    throw new Error('Storage is not configured yet — renders are unavailable.');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // RLS-scoped read: only an event member can see this row, so a successful
  // read is also the authorization check.
  const { data: job, error: jobError } = await supabase
    .from('patiktok_render_jobs')
    .select('job_id, event_id, template_slug, duration_sec, music_track_slug, status')
    .eq('job_id', jobId)
    .maybeSingle();
  if (jobError) throw new Error(jobError.message);
  if (!job) throw new Error('Render job not found.');
  await refuseLimitedHelper(job.event_id, 'photos');

  // Gather the event's captured clips (oldest first → chronological reel).
  const { data: clipRows, error: clipError } = await supabase
    .from('patiktok_source_clips')
    .select('clip_id, r2_bucket, r2_object_key, duration_sec')
    .eq('event_id', job.event_id)
    .in('status', ['uploaded', 'included'])
    .order('captured_at', { ascending: true });
  if (clipError) throw new Error(clipError.message);
  if (!clipRows || clipRows.length === 0) {
    throw new Error('No booth clips captured yet — record at the booth first.');
  }

  const clips = await Promise.all(
    clipRows.map(async (c) => ({
      clipId: c.clip_id as string,
      // Patiktok clips live in the public media bucket; presign a working GET
      // URL the browser can decode (24h TTL).
      url: await presignDisplayUrl(R2_BUCKETS.media, c.r2_object_key as string),
      durationSec: (c.duration_sec as number | null) ?? null,
    })),
  );

  // Resolve the reel's backing track.
  //
  // PRIORITY — the couple's delivered Pakanta song (0036). When
  // `events.pakanta_song_r2_key` is non-null the couple owns a delivered, paid
  // Pakanta song; that song becomes the backing track for every Setnayan render
  // at their wedding, reels included. Presign it (R2 ref → working GET URL) and
  // hand it to the renderer in the same `musicUrl` slot it already consumes.
  //
  // FALLBACK — the chosen `reel_music_tracks` catalogue track (if any). Used
  // only when the couple has no Pakanta song yet.
  //
  // Graceful-degrade: the column is applied to prod, but if it's missing
  // (42703) or the table is gone (42P01) we behave exactly as before
  // (catalogue-only). RLS lets the event member read their own event row.
  let musicUrl: string | null = null;

  let pakantaSongKey: string | null = null;
  try {
    const { data: eventRow, error: eventErr } = await supabase
      .from('events')
      .select('pakanta_song_r2_key')
      .eq('event_id', job.event_id)
      .maybeSingle();
    // 42703 = undefined_column, 42P01 = undefined_table — treat as "no song".
    if (eventErr && eventErr.code !== '42703' && eventErr.code !== '42P01') {
      throw new Error(eventErr.message);
    }
    pakantaSongKey =
      (eventRow?.pakanta_song_r2_key as string | null | undefined) ?? null;
  } catch (err) {
    // Defensive: a PostgREST schema-cache miss can surface the missing column
    // as a thrown error rather than an error code. Don't fail the render —
    // fall through to the catalogue path.
    const code = (err as { code?: string } | null)?.code;
    if (code && code !== '42703' && code !== '42P01') throw err;
    pakantaSongKey = null;
  }

  if (pakantaSongKey) {
    // displayUrlForStoredAsset handles both `r2://bucket/key` refs and legacy
    // URLs, and returns null when storage can't presign — in which case we fall
    // back to the catalogue track below.
    musicUrl = await displayUrlForStoredAsset(pakantaSongKey);
  }

  // Catalogue fallback (may also be null — owned catalogue isn't ingested yet).
  if (!musicUrl && job.music_track_slug) {
    const { data: track } = await supabase
      .from('reel_music_tracks')
      .select('source_url')
      .eq('track_slug', job.music_track_slug)
      .maybeSingle();
    musicUrl = (track?.source_url as string | null) ?? null;
  }

  // 💎 Previewing is FREE (owner 2026-09-29: "yes use for free. but pay to
  // save and share") — this action never refuses on payment. It only reports
  // whether the reel may be SAVED, so the browser knows to watermark it.
  const saveUnlocked = patiktokActionAllowed('save_reel', {
    saveUnlocked: await patiktokSaveUnlocked(job.event_id as string),
  });

  // Flip to processing (service role — the couple never writes the queue).
  // Only for a render that will be SAVED: an unpaid preview is never uploaded
  // or finalized, so flipping it would strand the job on "Rendering" forever.
  // It stays `queued` — the reel waiting for the couple to add Patiktok.
  if (saveUnlocked) {
    const admin = createAdminClient();
    await admin
      .from('patiktok_render_jobs')
      .update({ status: 'processing', started_at: new Date().toISOString() })
      .eq('job_id', jobId)
      .neq('status', 'completed');
  }

  return {
    eventId: job.event_id as string,
    templateSlug: job.template_slug as string,
    durationSec: (job.duration_sec as number) ?? 10,
    musicUrl,
    clips,
    saveUnlocked,
  };
}

/**
 * Iteration 0017 PR3 — finalize a render job after the browser uploaded the MP4.
 *
 * Marks the job complete with the R2 output pointer, records which clips were
 * stitched (the job→clip junction), and flips those clips to `included`. All
 * writes are service-role; membership is re-verified via an RLS-scoped read.
 * Returns a presigned download URL for the just-rendered reel.
 */
export async function finalizePatiktokRenderJob(input: {
  jobId: string;
  bucket: string;
  key: string;
  bytes: number;
  durationSec: number;
  renderMode: 'client_webcodecs' | 'client_mediarecorder';
  clipIds: string[];
}): Promise<
  | { ok: true; downloadUrl: string }
  | { ok: false; needsPurchase: true; error: string }
> {
  if (typeof input.jobId !== 'string' || input.jobId.length === 0) {
    throw new Error('jobId required');
  }
  if (typeof input.key !== 'string' || input.key.length === 0) {
    throw new Error('output key required');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Membership re-check via RLS-scoped read.
  const { data: job } = await supabase
    .from('patiktok_render_jobs')
    .select('job_id, event_id, template_slug')
    .eq('job_id', input.jobId)
    .maybeSingle();
  if (!job) throw new Error('Render job not found.');
  await refuseLimitedHelper(job.event_id, 'photos');

  // 💎 PAY TO SAVE (owner 2026-09-29). Finalizing is what makes a reel a KEPT
  // reel — a stored copy, a download link, the "reel ready" email, a row the
  // recap shows. Refused, before any of it, for an event without an
  // admin-approved PATIKTOK_COMPILER. The job is left untouched (still waiting).
  if (
    !patiktokActionAllowed('save_reel', {
      saveUnlocked: await patiktokSaveUnlocked(job.event_id as string),
    })
  ) {
    return { ok: false, needsPurchase: true, error: PATIKTOK_SAVE_REFUSAL };
  }

  // SEC-1: `input.key` used to be signed verbatim — membership was checked on
  // `input.jobId` and then a completely unrelated, caller-chosen key was signed
  // for SEVEN DAYS. Any signed-in user with one render job of their own could
  // name any object and get a URL back.
  //
  // The key is fully derivable server-side: /api/patiktok/upload mints exactly
  // `patiktok/renders/{eventId}/{jobId}.mp4`, and BOTH ids come from the job
  // row we just read under RLS — never from `input`. So we derive the key and
  // ignore the client's value entirely: nothing to validate, nothing to bypass.
  const bucket = R2_BUCKETS.media;
  const objectKey = `patiktok/renders/${job.event_id as string}/${job.job_id as string}.mp4`;
  // TTL cut 7d → 1h: this URL is for the download that happens right now, and
  // it gets persisted in `output_url`. The durable pointer is
  // output_object_key, which the delivery surface re-presigns on demand.
  const downloadUrl = await presignDisplayUrl(bucket, objectKey, 60 * 60);

  const admin = createAdminClient();
  const { error: updErr } = await admin
    .from('patiktok_render_jobs')
    .update({
      status: 'completed',
      output_bucket: bucket,
      // SEC-1: persist the DERIVED key, not `input.key`. Storing the client's
      // value would launder it — the delivery surface re-presigns
      // output_object_key on demand, so a foreign key written here would be
      // signed again later, outside this function's gate.
      output_object_key: objectKey,
      output_bytes: Number.isFinite(input.bytes) ? Math.round(input.bytes) : null,
      output_url: downloadUrl,
      render_mode: input.renderMode,
      completed_at: new Date().toISOString(),
    })
    .eq('job_id', input.jobId);
  if (updErr) throw new Error(updErr.message);

  const clipIds = Array.isArray(input.clipIds) ? input.clipIds.slice(0, 250) : [];
  if (clipIds.length > 0) {
    await admin.from('patiktok_render_job_clips').upsert(
      clipIds.map((clipId, i) => ({
        job_id: input.jobId,
        clip_id: clipId,
        sort_order: i,
      })),
      { onConflict: 'job_id,clip_id', ignoreDuplicates: true },
    );
    await admin
      .from('patiktok_source_clips')
      .update({ status: 'included' })
      .in('clip_id', clipIds)
      .eq('status', 'uploaded');
  }

  // Deliver the "reel ready" email after the response (cron-free, non-blocking).
  const eventId = job.event_id as string;
  const templateName = findPatiktokTemplate(job.template_slug as string)?.name ?? null;
  after(async () => {
    await sendPatiktokReelReadyEmail({ eventId, jobId: input.jobId, templateName });
  });

  revalidatePath(`/dashboard/${eventId}/studio/patiktok`);
  return { ok: true, downloadUrl };
}

/**
 * Iteration 0017 PR3 — mark a render job failed (browser render/upload error).
 */
export async function failPatiktokRenderJob(input: {
  jobId: string;
  reason: string;
}): Promise<void> {
  if (typeof input.jobId !== 'string' || input.jobId.length === 0) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: job } = await supabase
    .from('patiktok_render_jobs')
    .select('job_id, event_id')
    .eq('job_id', input.jobId)
    .maybeSingle();
  if (!job) return;
  await refuseLimitedHelper(job.event_id, 'photos');

  const admin = createAdminClient();
  await admin
    .from('patiktok_render_jobs')
    .update({
      status: 'failed',
      failure_reason: (input.reason || 'Render failed').slice(0, 500),
      completed_at: new Date().toISOString(),
    })
    .eq('job_id', input.jobId);
}

/**
 * Phase 3.0.1 — couple-initiated TikTok grant revocation.
 *
 * Soft-revokes the active patiktok_oauth_grants row for the event (sets
 * revoked_at + revoked_reason='couple_disconnected'). The render worker
 * checks revoked_at before posting, so future renders won't reach TikTok
 * via this grant.
 *
 * Note this does NOT call TikTok's revoke endpoint — the access token stays
 * technically valid until it expires naturally (~24h). Couples who want a
 * harder revocation should also remove Setnayan from TikTok Settings →
 * Privacy → Manage apps and websites. The privacy policy documents both
 * paths.
 */
export async function disconnectPatiktokTiktok(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'photos');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('event_id required');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Verify the caller is the couple on this event. RLS on patiktok_oauth_grants
  // already restricts reads to event members, but only couples should be able
  // to revoke. Service role write bypasses RLS so we must check authorization
  // ourselves.
  const { data: membership } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!membership || membership.member_type !== 'couple') {
    throw new Error('Only the couple can disconnect TikTok for this event');
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('patiktok_oauth_grants')
    .update({
      // ⚠ THE FIFTH LEAKING DISCONNECT PATH. The four Google routes were fixed
      // on 2026-08-07 to erase the credential on disconnect; this TikTok one was
      // missed, because the guard added alongside them scanned `oauth_grants`
      // and `live_studio_channel_grants` and this table is neither. It set
      // revoked_at alone, so we kept a live TikTok refresh token after the
      // couple pressed Disconnect — and the privacy notice, corrected in the
      // same breath, now tells them we erase it. That made the notice false for
      // one provider.
      // '' not null: the column is NOT NULL, matching the Google routes.
      access_token: null,
      refresh_token: '',
      revoked_at: new Date().toISOString(),
      revoked_reason: 'couple_disconnected',
      updated_at: new Date().toISOString(),
    })
    .eq('event_id', eventId)
    .is('revoked_at', null);
  if (error) throw new Error(error.message);

  revalidatePath(`/dashboard/${eventId}/studio/patiktok`);
  redirect(
    `/dashboard/${eventId}/studio/patiktok?tiktok_disconnected=1`,
  );
}

/**
 * SAVE the booth's primary + backup template pick (audit 2026-09-29: the choice
 * "never saved" — the gallery ignored `?role=&other=`). Called by the gallery's
 * "Use as primary / backup" button and the booth's swap button. Kept in a
 * per-event cookie on this device — see lib/patiktok-booth-templates.ts for why
 * not a column. Membership-checked so the booth pages stay event-scoped.
 */
export async function savePatiktokBoothTemplates(formData: FormData) {
  await refuseLimitedHelper(formData.get('event_id'), 'photos');
  const eventId = formData.get('event_id');
  if (typeof eventId !== 'string' || eventId.length === 0) {
    throw new Error('event_id required');
  }
  const primaryRaw = formData.get('primary');
  const backupRaw = formData.get('backup');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: member } = await supabase
    .from('event_members')
    .select('user_id')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!member) throw new Error('Only people on this event can set up its booth.');

  // Resolve through the catalogue — an unknown slug can never be stored. A slot
  // the form left empty keeps what this device had saved for it.
  const jar = await cookies();
  const { primary, backup } = resolveBoothTemplates({
    primaryParam: typeof primaryRaw === 'string' ? primaryRaw : null,
    backupParam: typeof backupRaw === 'string' ? backupRaw : null,
    saved: jar.get(patiktokBoothCookieName(eventId))?.value ?? jar.get(patiktokBoothLegacyCookieName(eventId))?.value ?? null,
  });

  jar.set(patiktokBoothCookieName(eventId), serializeBoothTemplates(primary.slug, backup.slug), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: patiktokBoothCookiePath(eventId),
    maxAge: PATIKTOK_BOOTH_COOKIE_MAX_AGE,
  });

  // 🏠 Picked on Home's Video booth card — land back on Home (a fixed word picks a fixed path, never a URL).
  if (formData.get('return_to') === 'home') redirect(`/dashboard/${eventId}`);
  redirect(`/dashboard/${eventId}/studio/patiktok/booth?saved=1`);
}

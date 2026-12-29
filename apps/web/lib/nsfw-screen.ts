// NSFW / objectionable-content screening engine — iteration 0012 Papic.
//
// Completes Apple guideline 1.2 (UGC: filter + report + block). Report + block
// shipped in PR #1230; this is the FILTER. Corpus hard constraint: "NSFW filter
// is on by default and CANNOT be disabled" — there is intentionally no event-
// level or account-level toggle anywhere in this module.
//
// Architecture (locked for this PR — NO schema changes):
//   * Classifier: nsfwjs (quantized MobileNetV2-mid graph model) on
//     @tensorflow/tfjs, on the engine lib/tf-server-engine.ts picks (WASM, else pure JS). NOT
//     @tensorflow/tfjs-node — native bindings break on Vercel serverless.
//   * Model files are SELF-HOSTED (OSS/self-host preference): committed under
//     apps/web/models/nsfw/ and read with node:fs via a custom tf.io.IOHandler.
//     `outputFileTracingIncludes` in next.config.ts traces them into the
//     serverless bundle. The load is cached module-level so each lambda
//     instance pays the ~4.4 MB model load once.
//   * Decode: sharp (already a dependency, serverExternalPackages) turns the
//     JPEG into a raw 224×224 RGB tensor — no DOM, no canvas.
//   * Verdicts land in the EXISTING `moderation_state` column on both capture
//     tables (migration 20261104000959): 'unscreened' → 'clean' | 'nsfw_blocked'.
//     The UPDATE only matches rows still 'unscreened', so a couple's manual
//     override (moderation page "Approve — show this photo") is never clobbered
//     by a late-finishing background screen.
//   * FAIL-OPEN: on ANY error (model load, R2 fetch, decode, video input) the
//     row stays 'unscreened' — captures are never lost to a classifier hiccup.
//     'unscreened' rows remain visible on guest/public surfaces (the display
//     gates exclude only the explicit *_blocked / *_withheld states); the
//     couple's moderation surface always sees everything.
//
// Heavy imports (tf, nsfwjs, sharp, fs, supabase, r2) are all DYNAMIC so the
// pure decision function below stays importable from node:test (tsx) without a
// server context, and so the model/tf graph never loads on requests that don't
// screen anything.

import type { Tensor3D } from '@tensorflow/tfjs';
import type { NSFWJS } from 'nsfwjs';
import { leaveWasm, tfOnServerEngine } from '@/lib/tf-server-engine';

// ─────────────────────────────────────────────────────────────────────────
// Decision thresholds (named exports so tests + future tuning reference one
// source of truth). Weddings are full of dancing, gowns, and beachwear —
// "Sexy" alone NEVER blocks; only explicit-content classes do.
// ─────────────────────────────────────────────────────────────────────────

/** Block when the Porn class probability is at or above this. */
export const NSFW_PORN_THRESHOLD = 0.7;
/** Block when the Hentai class probability is at or above this. */
export const NSFW_HENTAI_THRESHOLD = 0.75;
/** Block when Porn + Hentai combined are at or above this. */
export const NSFW_COMBINED_THRESHOLD = 0.8;

export type NsfwDecision = 'clean' | 'nsfw_blocked';

/**
 * Pure decision function over nsfwjs class probabilities
 * {Drawing, Hentai, Neutral, Porn, Sexy}. Missing classes count as 0.
 *
 * Blocks when:  Porn ≥ 0.7  OR  Hentai ≥ 0.75  OR  (Porn + Hentai) ≥ 0.8.
 * "Sexy" alone never blocks (false-positive magnet at weddings).
 */
export function decideNsfw(scores: Record<string, number>): NsfwDecision {
  const porn = scores.Porn ?? 0;
  const hentai = scores.Hentai ?? 0;
  if (porn >= NSFW_PORN_THRESHOLD) return 'nsfw_blocked';
  if (hentai >= NSFW_HENTAI_THRESHOLD) return 'nsfw_blocked';
  if (porn + hentai >= NSFW_COMBINED_THRESHOLD) return 'nsfw_blocked';
  return 'clean';
}

// ─────────────────────────────────────────────────────────────────────────
// Model loading — custom node:fs IOHandler over the committed graph-model
// files, cached module-level so a warm lambda loads once.
// ─────────────────────────────────────────────────────────────────────────

const MODEL_INPUT_SIZE = 224;

let modelPromise: Promise<NSFWJS> | null = null;

async function loadNsfwModel(): Promise<NSFWJS> {
  if (modelPromise) return modelPromise;
  modelPromise = (async () => {
    const [, { NSFWJS: NsfwjsClass }, fs, path] = await Promise.all([
      tfOnServerEngine(),
      import('nsfwjs'),
      import('node:fs/promises'),
      import('node:path'),
    ]);
    const dir = path.join(process.cwd(), 'models', 'nsfw');
    const ioHandler = {
      load: async () => {
        const modelJson = JSON.parse(
          await fs.readFile(path.join(dir, 'model.json'), 'utf8'),
        ) as {
          format?: string;
          generatedBy?: string;
          convertedBy?: string;
          modelTopology: object;
          weightsManifest: Array<{ paths: string[]; weights: object[] }>;
        };
        const weightSpecs: object[] = [];
        const shards: Buffer[] = [];
        for (const group of modelJson.weightsManifest) {
          for (const shardPath of group.paths) {
            shards.push(await fs.readFile(path.join(dir, shardPath)));
          }
          weightSpecs.push(...group.weights);
        }
        const weightData = new Uint8Array(
          shards.reduce((sum, b) => sum + b.byteLength, 0),
        );
        let offset = 0;
        for (const shard of shards) {
          weightData.set(shard, offset);
          offset += shard.byteLength;
        }
        return {
          modelTopology: modelJson.modelTopology,
          format: modelJson.format,
          generatedBy: modelJson.generatedBy,
          convertedBy: modelJson.convertedBy,
          weightSpecs,
          weightData: weightData.buffer,
        };
      },
    };

    const model = new NsfwjsClass(
      // The IOHandler shape matches tf.io.IOHandler; nsfwjs re-exports the
      // same tf types (same @tensorflow/tfjs instance via peerDependency).
      ioHandler as ConstructorParameters<typeof NsfwjsClass>[0],
      { size: MODEL_INPUT_SIZE, type: 'graph' },
    );
    await model.load();
    return model;
  })();
  // A failed load must not poison every later attempt on this instance.
  modelPromise.catch(() => {
    modelPromise = null;
  });
  return modelPromise;
}

/**
 * Classify raw image bytes (any sharp-decodable format). Returns the nsfwjs
 * class-probability map. Throws on undecodable input (caller fail-opens).
 */
export async function classifyImageBytes(
  bytes: Uint8Array,
): Promise<Record<string, number>> {
  const { default: sharp } = await import('sharp');
  const raw = await sharp(Buffer.from(bytes))
    .resize(MODEL_INPUT_SIZE, MODEL_INPUT_SIZE, { fit: 'cover' })
    .removeAlpha()
    .raw()
    .toBuffer();
  const { engine } = await tfOnServerEngine();
  try {
    return await classifyPixels(raw);
  } catch (err) {
    if (engine !== 'wasm') throw err;
    // The picture decoded, so the engine is what failed. A WASM engine that broke stays broken for the life of the
    // instance: leave it, load the model afresh, and ask once more. A second failure is the caller's to handle.
    console.warn('[nsfw-screen] wasm failed; this instance uses cpu:', err instanceof Error ? err.message : String(err));
    leaveWasm();
    modelPromise = null;
    return classifyPixels(raw);
  }
}

async function classifyPixels(raw: Buffer): Promise<Record<string, number>> {
  const model = await loadNsfwModel();
  const { tf } = await tfOnServerEngine();
  const tensor = tf.tensor3d(
    new Int32Array(raw),
    [MODEL_INPUT_SIZE, MODEL_INPUT_SIZE, 3],
    'int32',
  ) as Tensor3D;
  try {
    const predictions = await model.classify(tensor, 5);
    const scores: Record<string, number> = {};
    for (const p of predictions) scores[p.className] = p.probability;
    // The five add up to 1. Anything else (NaN above all) is a broken engine, and `decideNsfw` would read it as clean.
    const sum = Object.values(scores).reduce((t, p) => t + p, 0);
    if (!(Math.abs(sum - 1) < 0.01)) throw new Error(`the screen gave no usable scores (sum ${sum})`);
    return scores;
  } finally {
    tensor.dispose();
  }
}

// ─────────────────────────────────────────────────────────────────────────
// screenCapture — the background hook (called from after()).
// ─────────────────────────────────────────────────────────────────────────

export type ScreenCaptureTable = 'papic_guest_captures' | 'papic_photos';

const TABLE_ID_COLUMN: Record<ScreenCaptureTable, string> = {
  papic_guest_captures: 'capture_id',
  papic_photos: 'photo_id',
};

/** Parse a stored `r2://<bucket>/<key>` ref into bucket + bare key. */
export function parseR2Ref(ref: string): { bucket: string | null; key: string } {
  const match = /^r2:\/\/([^/]+)\/(.+)$/.exec(ref);
  if (!match) return { bucket: null, key: ref };
  return { bucket: match[1] ?? null, key: match[2] ?? ref };
}

/**
 * Screen one capture and persist the verdict.
 *
 * 1. Confirms the row exists and is still 'unscreened'.
 * 2. Classifies the bytes (provided, or fetched back from R2 by the stored
 *    `r2://bucket/key` ref). VIDEO CLIPS (papic_photos.photo_type='clip')
 *    are classified by their POSTER FRAME (poster_r2_key — one JPEG the
 *    client extracted at capture time); nsfwjs is image-only and the lambda
 *    has no ffmpeg, so the poster is the clip's screening proxy. A clip with
 *    no poster (legacy rows, extraction failure) stays 'unscreened' — every
 *    guest-facing surface excludes clips structurally, so it never projects.
 * 3. UPDATEs moderation_state ONLY where it is still 'unscreened' — never
 *    clobbers a couple's override or a concurrent consent/faceblock verdict.
 *
 * FAIL-OPEN: any error leaves the row 'unscreened' with one console.warn.
 * Never throws — safe to fire-and-forget from after().
 */
export async function screenCapture(opts: {
  table: ScreenCaptureTable;
  r2ObjectKey: string;
  bytes?: Uint8Array;
}): Promise<void> {
  try {
    const { createAdminClient } = await import('@/lib/supabase/admin');
    const admin = createAdminClient();
    const idColumn = TABLE_ID_COLUMN[opts.table];

    // papic_photos flags clips via photo_type; papic_guest_captures via
    // media_type (Option A — guest-recorded clips). Both are the screen's signal
    // to classify the POSTER frame, not the video bytes.
    // `event_id` is carried for the known-hash record below (both capture
    // tables have it — reScreenStuckCaptures already filters on it).
    const selectCols =
      opts.table === 'papic_photos'
        ? `${idColumn}, moderation_state, event_id, photo_type`
        : `${idColumn}, moderation_state, event_id, media_type`;
    let row: Record<string, unknown> | null = null;
    {
      const { data, error: rowError } = await admin
        .from(opts.table)
        .select(selectCols)
        .eq('r2_object_key', opts.r2ObjectKey)
        .maybeSingle();
      if (rowError) {
        console.error(
          `[supabase-error] lib/nsfw-screen.ts · from:${opts.table}.select (screenCapture row fetch)`,
          rowError,
        );
        // A pre-migration guest-captures env (no media_type column) fails the
        // select — retry without it so the photo path still screens. Clips on
        // that env stay 'unscreened' (excluded from guest surfaces) until the
        // migration lands.
        if (opts.table === 'papic_guest_captures') {
          const { data: retry } = await admin
            .from(opts.table)
            .select(`${idColumn}, moderation_state, event_id`)
            .eq('r2_object_key', opts.r2ObjectKey)
            .maybeSingle();
          row = (retry as Record<string, unknown> | null) ?? null;
        }
      } else {
        row = (data as Record<string, unknown> | null) ?? null;
      }
    }
    if (!row) return; // row gone / pre-migration env — nothing to do
    const record = row;
    if (record.moderation_state !== 'unscreened') return; // already decided

    // Clips: swap the classification target to the poster frame. Queried
    // separately (not in selectCols) so an env without the poster_r2_key
    // migration degrades to clip-skip without disturbing the photo path.
    let classifyRef = opts.r2ObjectKey;
    let bytes = opts.bytes;
    const isClip =
      (opts.table === 'papic_photos' && record.photo_type === 'clip') ||
      (opts.table === 'papic_guest_captures' && record.media_type === 'clip');
    if (isClip) {
      const { data: posterRow, error: posterError } = await admin
        .from(opts.table)
        .select('poster_r2_key')
        .eq('r2_object_key', opts.r2ObjectKey)
        .maybeSingle();
      if (posterError) console.error(`[supabase-error] lib/nsfw-screen.ts · from:${opts.table}.select`, posterError);
      const posterRef =
        !posterError && typeof posterRow?.poster_r2_key === 'string'
          ? posterRow.poster_r2_key.trim()
          : '';
      if (!posterRef) return; // no poster → clip stays 'unscreened' (guest surfaces exclude clips)
      classifyRef = posterRef;
      bytes = undefined; // opts.bytes would be the VIDEO bytes — never classify those
    }

    if (!bytes) {
      const { readR2Object } = await import('@/lib/drive-upload');
      const { R2_BUCKETS } = await import('@/lib/r2');
      const { bucket, key } = parseR2Ref(classifyRef);
      bytes = await readR2Object(key, bucket ?? R2_BUCKETS.media);
    }

    // ── CSAM known-hash check (lib/known-hash-match.ts) ────────────────────
    // Runs on the SAME still the classifier is about to read, which is why it
    // lives here rather than at the two capture call sites: every route that
    // reaches a capture reaches screenCapture, so none can skip it and none can
    // be added that does.
    //
    // ⚠ INERT TODAY. No provider is enrolled, so this records 'not_enrolled'
    // (or nothing at all while the flag is off) and the upload proceeds under
    // the NSFW classifier alone — today's behaviour, unchanged. It is NOT a
    // pass; `hashCheckBlocksMedia` is false for every non-match status and the
    // recorded row says plainly that nothing was checked.
    let hashBlocked = false;
    try {
      const { recordKnownHashCheck, hashCheckBlocksMedia } = await import(
        '@/lib/known-hash-match'
      );
      const outcome = await recordKnownHashCheck({
        subjectTable: opts.table,
        r2ObjectKey: opts.r2ObjectKey,
        eventId: typeof record.event_id === 'string' ? record.event_id : null,
        bytes,
      });
      hashBlocked = hashCheckBlocksMedia(outcome.status);
    } catch {
      // Never let the hook cost a capture. The absence of a record is itself
      // visible in the console (an object with no row was not checked).
    }

    // A positive match is terminal and does not wait on the classifier. It
    // reuses the shipped `nsfw_blocked` state rather than inventing one, so
    // every existing display gate (which allowlists 'clean') already withholds
    // it — no surface has to learn a new value to be safe.
    if (hashBlocked) {
      await admin
        .from(opts.table)
        .update({ moderation_state: 'nsfw_blocked' })
        .eq('r2_object_key', opts.r2ObjectKey)
        .eq('moderation_state', 'unscreened');
      return;
    }

    const scores = await classifyImageBytes(bytes);
    const decision = decideNsfw(scores);

    // Persist — but only over 'unscreened'. A couple override (or any other
    // concurrent verdict) wins over this background result.
    await admin
      .from(opts.table)
      .update({ moderation_state: decision })
      .eq('r2_object_key', opts.r2ObjectKey)
      .eq('moderation_state', 'unscreened');
  } catch (err) {
    console.warn(
      `[nsfw-screen] screening skipped (fail-open, row stays unscreened) — table=${opts.table}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// Re-screen grace + bound. The grace keeps a freshly-captured row (whose
// first screenCapture may still be in flight) out of the sweep; the limit
// keeps each opportunistic pass cheap.
const RESCREEN_GRACE_MS = 15 * 60_000; // 15 min
const RESCREEN_LIMIT = 10; // per table, per sweep

/**
 * Heal captures stuck in 'unscreened'. screenCapture() runs fail-open AND
 * fire-and-forget from the capture after() hook — so if it drops (an R2 hiccup,
 * a cold lambda, a killed request) the row stays 'unscreened' FOREVER. That row
 * is then permanently invisible on every guest-facing allowlist surface
 * (guest-live-gallery + the Live Wall show only moderation_state='clean') even
 * though the couple's own private gallery still shows it — a silent screening
 * gap, not just a tag-leg issue. This bounded, never-throwing, cron-free sweep
 * re-runs the screen on rows 'unscreened' past the grace window, across BOTH
 * capture tables. screenCapture re-fetches the bytes from R2, re-decides, and
 * writes ONLY where still 'unscreened' — fully idempotent + safe to re-run.
 * Fire from after() on a Papic surface. Returns how many rows it re-screened.
 */
export async function reScreenStuckCaptures(eventId: string): Promise<number> {
  try {
    const { createAdminClient } = await import('@/lib/supabase/admin');
    const admin = createAdminClient();
    const cutoff = new Date(Date.now() - RESCREEN_GRACE_MS).toISOString();
    const tables: ScreenCaptureTable[] = ['papic_photos', 'papic_guest_captures'];
    let healed = 0;
    for (const table of tables) {
      // Exclude poster-LESS clips: screenCapture() classifies a clip by its
      // poster frame and BAILS without writing state when there's no poster, so
      // such rows sit 'unscreened' forever. In a fixed RESCREEN_LIMIT window with
      // no order they'd re-fill it every run and starve genuinely-screenable
      // photos (which then stay dark on every guest surface). Keep a row iff it's
      // NOT a clip OR it has a poster; order oldest-first so the window advances.
      const clipCol = table === 'papic_photos' ? 'photo_type' : 'media_type';
      const { data: stuck, error } = await admin
        .from(table)
        .select('r2_object_key')
        .eq('event_id', eventId)
        .eq('moderation_state', 'unscreened')
        .lt('created_at', cutoff)
        .or(`${clipCol}.is.null,${clipCol}.neq.clip,poster_r2_key.not.is.null`)
        .order('created_at', { ascending: true })
        .limit(RESCREEN_LIMIT);
      if (error) console.error(`[supabase-error] lib/nsfw-screen.ts · from:${table}.select`, error);
      // Pre-migration (missing column → 42703) or any read error → skip this
      // table, never the whole sweep.
      if (error) {
        console.error(
          `[supabase-error] lib/nsfw-screen.ts · from:${table}.select (reScreenStuckCaptures)`,
          error,
        );
      }
      if (error || !stuck || stuck.length === 0) continue;
      for (const row of stuck) {
        const key = (row as { r2_object_key: string | null }).r2_object_key;
        if (!key) continue;
        await screenCapture({ table, r2ObjectKey: key });
        healed += 1;
      }
    }
    return healed;
  } catch {
    return 0;
  }
}

// ─────────────────────────────────────────────────────────────────────────
// Periodic GLOBAL heal — reScreenAllStuckCaptures.
//
// reScreenStuckCaptures() above is only fired from TWO after() sites, and both
// are COUPLE-SIDE (the Papic moderation page + the Life-Flash account page). So
// if a capture's first screenCapture() drops (fail-open leaves it 'unscreened')
// AND no couple ever opens either page, the row stays 'unscreened' FOREVER —
// permanently dark on every guest-facing allowlist surface (guest-live-gallery
// + Live Wall show only moderation_state='clean'), a safe photo lost to a screen
// hiccup with nothing to heal it. Guest surfaces fail CLOSED, so this is bounded
// (an unscreened row never *projects*) but it never self-heals absent a couple.
//
// This sweep closes the hole WITHOUT a couple visit: it discovers the events
// that still have grace-aged 'unscreened' captures and re-runs the existing
// per-event heal on each. It is fired cron-free from admin traffic (the central
// periodic-job site, alongside the Papic full-res drop that works these same
// tables) via maybeRunPapicNsfwRescreen() — see lib/papic-nsfw-rescreen-sweep.ts.
// ─────────────────────────────────────────────────────────────────────────

/** Cap on events healed per global sweep — keeps one opportunistic pass cheap;
 *  a larger backlog drains over successive sweeps (fully idempotent). */
export const RESCREEN_SWEEP_MAX_EVENTS = 25;
/** Rows scanned per table when discovering stuck events (partial-index-backed). */
const RESCREEN_SWEEP_SCAN_LIMIT = 500;

/**
 * PURE: from raw (event_id, created_at) capture rows, pick the DISTINCT events
 * that have at least one capture older than the grace window — deduped,
 * oldest-first (input order preserved), capped at maxEvents. Extracting the
 * selection keeps the grace-window guard unit-testable without a DB: a row only
 * seconds old (its first screen may still be in flight) must NOT pull its event
 * into the sweep, so we never fight a normal async screen that's still running.
 */
export function selectStuckEventIds(
  rows: ReadonlyArray<{ event_id?: string | null; created_at?: string | null }>,
  opts: { nowMs: number; graceMs: number; maxEvents: number },
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const eventId = row.event_id;
    if (typeof eventId !== 'string' || eventId.length === 0) continue;
    if (seen.has(eventId)) continue;
    const createdMs = row.created_at ? Date.parse(row.created_at) : NaN;
    if (!Number.isFinite(createdMs)) continue; // unparseable timestamp → skip (never sweep blind)
    // Strictly older than the grace window — matches the DB discovery query's
    // `.lt('created_at', now - graceMs)`, so a row exactly at the edge (or newer,
    // its first screen possibly still in flight) is NOT swept.
    if (opts.nowMs - createdMs <= opts.graceMs) continue;
    seen.add(eventId);
    out.push(eventId);
    if (out.length >= opts.maxEvents) break;
  }
  return out;
}

/**
 * GLOBAL cron-free heal. Discovers every Papic event that still has a grace-aged
 * 'unscreened' capture (across BOTH capture tables), then runs the existing
 * per-event reScreenStuckCaptures on each. Bounded (RESCREEN_SWEEP_MAX_EVENTS)
 * and never-throwing; the discovery query is served by a partial index over the
 * transient 'unscreened' set (migration `papic_captures_unscreened_sweep_idx`).
 * The per-event heal is idempotent (UPDATEs only rows still 'unscreened'), so
 * this is safe to re-run and safe to race the couple-side after() sites.
 * Returns how many events it swept.
 */
export async function reScreenAllStuckCaptures(): Promise<number> {
  try {
    const { createAdminClient } = await import('@/lib/supabase/admin');
    const admin = createAdminClient();
    const nowMs = Date.now();
    const cutoff = new Date(nowMs - RESCREEN_GRACE_MS).toISOString();
    const tables: ScreenCaptureTable[] = ['papic_photos', 'papic_guest_captures'];
    const rows: Array<{ event_id?: string | null; created_at?: string | null }> = [];
    for (const table of tables) {
      // Same poster-less-clip exclusion as reScreenStuckCaptures — otherwise an
      // event whose ONLY unscreened rows are unscreenable clips looks "stuck"
      // forever and this sweep re-picks it every run for a no-op per-event heal.
      const clipCol = table === 'papic_photos' ? 'photo_type' : 'media_type';
      const { data, error } = await admin
        .from(table)
        .select('event_id, created_at')
        .eq('moderation_state', 'unscreened')
        .lt('created_at', cutoff)
        .or(`${clipCol}.is.null,${clipCol}.neq.clip,poster_r2_key.not.is.null`)
        .order('created_at', { ascending: true })
        .limit(RESCREEN_SWEEP_SCAN_LIMIT);
      if (error) console.error(`[supabase-error] lib/nsfw-screen.ts · from:${table}.select`, error);
      // Pre-migration (missing column → 42703) or any read error → skip this
      // table, never the whole sweep.
      if (error) {
        console.error(
          `[supabase-error] lib/nsfw-screen.ts · from:${table}.select (reScreenAllStuckCaptures)`,
          error,
        );
      }
      if (error || !data) continue;
      rows.push(
        ...(data as Array<{ event_id?: string | null; created_at?: string | null }>),
      );
    }
    const eventIds = selectStuckEventIds(rows, {
      nowMs,
      graceMs: RESCREEN_GRACE_MS,
      maxEvents: RESCREEN_SWEEP_MAX_EVENTS,
    });
    let swept = 0;
    for (const eventId of eventIds) {
      await reScreenStuckCaptures(eventId);
      swept += 1;
    }
    return swept;
  } catch {
    return 0;
  }
}

/**
 * Screen one editorial_vendor_media row (the "From Your Vendors" submissions)
 * and persist the verdict. Mirrors screenCapture() but for the editorial table,
 * which is keyed by `media_id` and screened by its `still_r2_key` JPEG — the
 * photo itself OR a clip's freeze-still (nsfwjs is image-only, so the still is
 * the screening proxy for both photo and clip submissions).
 *
 * Same value-set + UPDATE-only-over-'unscreened' guarantee as screenCapture.
 * FAIL-OPEN: any error leaves the row 'unscreened' (one console.warn). Never
 * throws — safe to fire-and-forget from after(). The PUBLIC editorial render
 * excludes 'unscreened' for vendor media (fail-CLOSED on the public surface),
 * so an unscreened row simply doesn't show until the verdict lands.
 */
export async function screenEditorialVendorMedia(opts: {
  mediaId: string;
  stillR2Key: string;
}): Promise<void> {
  try {
    const { createAdminClient } = await import('@/lib/supabase/admin');
    const admin = createAdminClient();

    const { data: row, error: rowError } = await admin
      .from('editorial_vendor_media')
      .select('media_id, moderation_state')
      .eq('media_id', opts.mediaId)
      .maybeSingle();
    if (rowError) {
      console.error('[supabase-error] lib/nsfw-screen.ts · from:editorial_vendor_media.select', rowError, {
        media_id: opts.mediaId,
      });
    }
    if (rowError || !row) return; // row gone / pre-migration env
    if ((row as Record<string, unknown>).moderation_state !== 'unscreened') return;

    const { readR2Object } = await import('@/lib/drive-upload');
    const { R2_BUCKETS } = await import('@/lib/r2');
    const { bucket, key } = parseR2Ref(opts.stillR2Key);
    const bytes = await readR2Object(key, bucket ?? R2_BUCKETS.media);

    // CSAM known-hash check on the same still — see screenCapture above. Inert
    // until enrolment; a match is terminal and skips the classifier.
    let hashBlocked = false;
    try {
      const { recordKnownHashCheck, hashCheckBlocksMedia } = await import(
        '@/lib/known-hash-match'
      );
      const outcome = await recordKnownHashCheck({
        subjectTable: 'editorial_vendor_media',
        r2ObjectKey: opts.stillR2Key,
        bytes,
      });
      hashBlocked = hashCheckBlocksMedia(outcome.status);
    } catch {
      // Never let the hook cost a submission.
    }
    if (hashBlocked) {
      await admin
        .from('editorial_vendor_media')
        .update({ moderation_state: 'nsfw_blocked' })
        .eq('media_id', opts.mediaId)
        .eq('moderation_state', 'unscreened');
      return;
    }

    const scores = await classifyImageBytes(bytes);
    const decision = decideNsfw(scores);

    await admin
      .from('editorial_vendor_media')
      .update({ moderation_state: decision })
      .eq('media_id', opts.mediaId)
      .eq('moderation_state', 'unscreened');
  } catch (err) {
    console.warn(
      `[nsfw-screen] editorial vendor media screening skipped (fail-open) — media_id=${opts.mediaId}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────
// screenStdVideo — the Save-the-Date "video island" gate (iteration 0024).
//
// The couple may close their STD film on an uploaded video. Per the platform
// NSFW lock ("on by default and CANNOT be disabled") a video plays on the
// PUBLIC /[slug] page ONLY when an `approved` verdict is BOUND to that exact
// media (stdVideoServeUrls). This is what computes that verdict.
//
// nsfwjs is image-only and the lambda has no ffmpeg, so — exactly like a Papic
// clip — the video is screened by its POSTER FRAME: one JPEG the browser
// extracted at upload time (std_media.posterKey). No poster ⇒ the screen can't
// run and the video never goes live (fail-CLOSED on the public surface; the
// gallery shows instead).
//
// ── SEC-6 (2026-07-26): WHERE THE VERDICT LIVES, AND WHAT IT IS BOUND TO ────
// The verdict used to be written back INTO events.std_media — a HOST-WRITABLE
// column. Postgres RLS is row-level, so a host could PATCH `std_media` with
// `nsfw:"approved"` through PostgREST and publish an unscreened video. The
// verdict now lands in events.std_media_nsfw, a column withheld from
// authenticated + anon (migration 20271010090000).
//
// And it is BOUND to the media it judged: both R2 keys plus a CONTENT
// fingerprint (`<etag>:<bytes>`) of each object. This is deliberately NOT the
// "preserve the old verdict on UPDATE" trigger, which would PIN an approval onto
// swapped media and make a one-off bypass permanent.
//
// The poster is fingerprinted on BOTH sides of the byte read and the two must
// agree, so the fingerprint we store always describes the bytes we classified.
//
// ── ROUND TWO: A CLEAN DECISION *SEALS* THE BYTES ───────────────────────────
// Binding a verdict to a MUTABLE key is not enough, because the key stays
// writable: the couple holds a 5-minute presigned PUT and can re-PUT different
// bytes seconds after approval, and a presigned GET cannot be conditioned on an
// ETag. So on 'clean' this function COPIES the classified objects, server-side
// and conditioned on their ETags, into events/{id}/std-screened/… — a prefix
// /api/upload refuses to presign — and records those sealed keys in the verdict.
// The public page is served the seal. A later swap of the couple's upload lands
// on an object no guest reads.
//
// A seal that cannot be completed is NOT an approval: the verdict stays
// undecided and the opportunistic heal retries. There is no "approved but
// unsealed" state that shows anything to a guest.
//
// ── ROUND THREE: THIS FUNCTION CAN NO LONGER APPROVE A VIDEO ────────────────
// The classifier reads the POSTER. It never downloads, decodes or looks at a
// single frame of the video — it cannot, because nsfwjs is image-only and there
// is no server-side video processing anywhere in this stack (see
// lib/video-compress.ts: "Vercel can't run ffmpeg; everything video is done in
// the browser"). And `posterKey` arrives from the client with no derivation
// proof: the poster is grabbed in the browser and uploaded as an independent
// object, so "dirty video + clean unrelated poster" was — for two rounds — a
// complete bypass that produced a real, bound, sealed `approved`.
//
// Sealing did not fix that and could not: it guarantees the served bytes are
// the bytes we froze, not that anyone examined them.
//
// So this screen is now a REJECT-ONLY PRE-FILTER. Its outcomes are:
//
//   'nsfw_blocked' → 'rejected'   — terminal. A dirty poster is reason enough to
//                                   refuse the video beside it; refusing needs no
//                                   examination of the video, only evidence.
//   'clean'        → 'in_review'  — seals both objects and records ONE
//                                   examination: the poster's, by 'nsfwjs-image',
//                                   over the exact bytes it downloaded. The video
//                                   is sealed but unexamined, so it does not play.
//                                   A human then watches the SEALED video in the
//                                   Reveal Studio and their Approve is what
//                                   records the video's examination.
//
// There is no value this function can write that authorises a video, because
// `COMPETENT_EXAMINERS.video` does not contain 'nsfwjs-image' (lib/std-media.ts).
// That is deliberate: the fix must be a property of the model, not a rule this
// file remembers to follow.
//
// ⚠ WHEN SERVER-SIDE FRAME EXTRACTION LANDS, this is the seam. Decode the
// SEALED video's own bytes, classify N frames, and record an examination with
// `by: 'frame-extract'` after adding it to COMPETENT_EXAMINERS.video. The human
// gate then comes off by itself. Until then it stays on: the platform lock says
// the NSFW filter cannot be disabled, and an unexamined video reaching a guest
// page is that lock being false.
//
// FAIL-OPEN in the sense that an error never throws and never loses the upload —
// but the RESULT is fail-CLOSED: with no examination the video does not play.
// ─────────────────────────────────────────────────────────────────────────

/**
 * Screen one Save-the-Date video by its poster frame and persist a bound
 * verdict to events.std_media_nsfw. Safe to fire-and-forget from after().
 *
 * Writes are conditional on the row STILL carrying this exact video + poster
 * (a PostgREST filter on the JSONB, so it is a single atomic statement) — a
 * late-finishing screen can never decide for media the couple has since
 * replaced. And even if it somehow did, the binding makes the result inert.
 */
/**
 * WHAT THE AUTOMATIC SCREEN IS ALLOWED TO CONCLUDE — pure, and exported so the
 * "it can reject but never approve a video" rule is a test rather than a
 * property of the surrounding I/O.
 *
 * `screenStdVideo` below does the I/O and then calls exactly this. Keeping the
 * decision separable is what makes the guarantee auditable in one place: there
 * is no branch in this module that reaches 'approved' for a video without a
 * `grandfathered` marker, and lib/nsfw-screen.test.ts proves it exhaustively.
 */
export type StdScreenOutcome = {
  /** The status to persist. */
  status: 'rejected' | 'in_review' | 'approved';
  /** Whether to record a poster examination (by the classifier that read it). */
  examinePoster: boolean;
  /**
   * The examiner to record for the VIDEO, or null for "nobody examined it".
   * `'legacy-poster-screen'` is reachable ONLY by carrying an existing
   * service-role marker forward — this function cannot mint one.
   */
  videoExaminer: 'legacy-poster-screen' | null;
  /** Whether the cutover marker survives this outcome. */
  keepGrandfather: boolean;
};

export function stdScreenOutcome(args: {
  decision: NsfwDecision;
  /** True when the row already carries the SEC-6 cutover marker. */
  grandfathered: boolean;
}): StdScreenOutcome {
  if (args.decision !== 'clean') {
    // Rejection needs no examination of the video — a dirty poster is evidence
    // enough to refuse the thing beside it. It also ENDS any carry-over: the row
    // was grandfathered on a poster that now classifies dirty.
    return {
      status: 'rejected',
      examinePoster: false,
      videoExaminer: null,
      keepGrandfather: false,
    };
  }
  // Clean. The classifier examined the POSTER and nothing else, so it may vouch
  // for the poster and for nothing else. Without a marker that leaves the video
  // unexamined, which is `in_review` — waiting on a human, not on more compute.
  return {
    status: args.grandfathered ? 'approved' : 'in_review',
    examinePoster: true,
    videoExaminer: args.grandfathered ? 'legacy-poster-screen' : null,
    keepGrandfather: args.grandfathered,
  };
}

export async function screenStdVideo(opts: {
  eventId: string;
  /** The video this screen is for — guards against approving a superseded upload. */
  videoKey: string;
  /** R2 ref of the client-extracted poster frame to classify. */
  posterR2Key: string;
}): Promise<void> {
  try {
    if (!opts.posterR2Key) return; // no poster → nothing screenable, never goes live
    const { createAdminClient } = await import('@/lib/supabase/admin');
    const { resolveStdMedia, resolveStdNsfwVerdict, stdVideoNeedsScreen } = await import(
      '@/lib/std-media'
    );
    const { sealScreenedMedia, stdSourceFingerprints, retireSupersededSeals } = await import(
      '@/lib/std-video-gate'
    );
    const { parseClientRef, stdVideoPosterPolicy } = await import('@/lib/r2-client-ref');
    const admin = createAdminClient();

    const { data: row, error: rowError } = await admin
      .from('events')
      .select('std_media, std_media_nsfw')
      .eq('event_id', opts.eventId)
      .maybeSingle();
    if (rowError) console.error('[supabase-error] lib/nsfw-screen.ts · from:events.select', rowError);
    if (rowError || !row) return; // event gone / pre-migration env
    const record = row as Record<string, unknown>;
    // Strict resolve — a ref that is not this event's own r2:// upload is not a
    // video at all, so nothing below can be tricked into screening a decoy.
    const media = resolveStdMedia(record.std_media, opts.eventId);
    let current = resolveStdNsfwVerdict(record.std_media_nsfw);
    // Only screen the video this call was fired for…
    if (media.videoKey !== opts.videoKey || media.posterKey !== opts.posterR2Key) return;
    // …and only when it actually needs one (undecided, outside the retry window).
    if (!stdVideoNeedsScreen(media, current, opts.eventId)) return;

    /**
     * The SEC-6 cutover marker, if this row carries one. Service-role written by
     * one migration for one event; the screen can CARRY IT FORWARD but has no
     * way to mint one, which is what keeps `legacy-poster-screen` from becoming
     * a general-purpose approval. See GRANDFATHERED_VIDEO_EXAMINERS.
     */
    const grandfathered = current.grandfathered;

    /**
     * UPDATE the verdict only while the row still holds this exact media, then
     * delete any sealed objects the OUTGOING verdict owned and the incoming one
     * does not. Sealing writes a second permanent copy into the public media
     * bucket; without this it would be write-only, so a rejected video would stay
     * fetchable forever and every re-screen would strand a 200 MB orphan.
     *
     * Deletion is gated on the UPDATE actually landing (`.select()` returns the
     * affected rows) — a conditional write that matched nothing must not take the
     * live seals down with it — and `current` advances on every success so a
     * two-step screen (pending → decision) diffs against what is really there.
     */
    const writeVerdict = async (verdict: Record<string, unknown>): Promise<boolean> => {
      const { data } = await admin
        .from('events')
        .update({ std_media_nsfw: verdict })
        .eq('event_id', opts.eventId)
        .filter('std_media->>videoKey', 'eq', opts.videoKey)
        .filter('std_media->>posterKey', 'eq', opts.posterR2Key)
        .select('event_id');
      if (!data || data.length === 0) return false;
      const next = resolveStdNsfwVerdict(verdict);
      await retireSupersededSeals({ eventId: opts.eventId, previous: current, next });
      current = next;
      return true;
    };

    // Fields every verdict this function writes carries identically.
    const base = {
      videoKey: opts.videoKey,
      posterKey: opts.posterR2Key,
    };

    // Record the ATTEMPT first, so a crash / timeout past this point still
    // throttles the opportunistic heal instead of re-loading the model forever.
    const attemptedAt = new Date().toISOString();
    await writeVerdict({
      ...base,
      status: 'pending',
      videoFingerprint: null,
      posterFingerprint: null,
      sealed: null,
      video: null,
      poster: null,
      grandfathered,
      screenedAt: null,
      attemptedAt,
    });

    // Fingerprint the poster, read it, fingerprint it again. If the bytes moved
    // under us mid-read we do not know what we classified — bail (stays pending).
    const before = await stdSourceFingerprints(media, opts.eventId);
    if (!before.poster || !before.video) return;

    // Read through the SAME parse the fingerprint used — one parser, one object.
    const posterObj = parseClientRef(media.posterKey, stdVideoPosterPolicy(opts.eventId));
    if (!posterObj) return;
    const { readR2Object } = await import('@/lib/drive-upload');
    const bytes = await readR2Object(posterObj.key, posterObj.bucket);

    const after = await stdSourceFingerprints(media, opts.eventId);
    if (after.poster !== before.poster) return;
    // The VIDEO is never downloaded (it can be hundreds of MB) but it IS
    // fingerprinted, and the seal below is conditioned on that same ETag.
    if (after.video !== before.video) return;

    // CSAM known-hash check. Recorded against the VIDEO key (the media object)
    // while hashing the POSTER bytes — the same convention screenCapture uses
    // for a clip, since the poster is the only still this stack can decode.
    // That inherits the poster's limitation too: a hash match on the poster is
    // evidence enough to reject, but a non-match vouches for nothing about the
    // video, which is exactly why the human gate below stays on.
    let hashBlocked = false;
    try {
      const { recordKnownHashCheck, hashCheckBlocksMedia } = await import(
        '@/lib/known-hash-match'
      );
      const hashOutcome = await recordKnownHashCheck({
        subjectTable: 'event_std_video',
        r2ObjectKey: opts.videoKey,
        eventId: opts.eventId,
        bytes,
      });
      hashBlocked = hashCheckBlocksMedia(hashOutcome.status);
    } catch {
      // Never let the hook strand an upload — the verdict stays pending and the
      // opportunistic heal retries, exactly as for any other failure here.
    }

    // A match rejects outright and needs no classifier run; otherwise fall
    // through to the existing poster classification unchanged.
    const outcome = stdScreenOutcome({
      decision: hashBlocked ? 'nsfw_blocked' : decideNsfw(await classifyImageBytes(bytes)),
      grandfathered: grandfathered !== null,
    });

    if (outcome.status === 'rejected') {
      await writeVerdict({
        ...base,
        status: 'rejected',
        videoFingerprint: before.video,
        posterFingerprint: before.poster,
        sealed: null,
        video: null,
        poster: null,
        // A rejection RETIRES the cutover marker. The row was carried across on
        // the strength of a poster that now classifies dirty; there is nothing
        // left to grandfather, and leaving the marker on would let a later
        // re-screen resurrect the legacy authorisation.
        grandfathered: null,
        screenedAt: new Date().toISOString(),
        attemptedAt,
      });
      return;
    }

    // CLEAN → seal the exact bytes we judged into the un-writable prefix, and
    // only then record what was examined. If the seal fails (source moved under
    // us, R2 refused the conditional copy, the copy landed with different bytes)
    // the verdict stays at the `pending` written above and the heal retries after
    // the throttle window. An unsealed decision is never recorded.
    const sealed = await sealScreenedMedia({
      eventId: opts.eventId,
      media,
      videoFingerprint: before.video,
      posterFingerprint: before.poster,
    });
    if (!sealed) return;

    const at = new Date().toISOString();

    /**
     * The POSTER's examination — legitimate, and the only one this function may
     * write. `classifyImageBytes` ran over `bytes`, and `sealObject` refused to
     * return unless the sealed copy read back the identical `<etag>:<bytes>`, so
     * the SHA-256 of what we classified is also the SHA-256 of what a guest gets.
     * It is recorded because the fingerprint's ETag is body MD5 for a single PUT
     * (lib/r2.ts) and MD5 is not collision-resistant — where we hold the bytes we
     * should not be leaning on it.
     */
    const { createHash } = await import('node:crypto');
    const posterExamination = outcome.examinePoster
      ? {
          ref: sealed.posterRef,
          fingerprint: sealed.posterFingerprint,
          digest: createHash('sha256').update(bytes).digest('hex'),
          by: 'nsfwjs-image' as const,
          at,
        }
      : null;

    /**
     * The VIDEO's examination — NULL, except on the one grandfathered row.
     *
     * This function cannot examine a video. nsfwjs is image-only, there is no
     * ffmpeg on Vercel, and `posterKey` arrives from the client with no
     * derivation proof, so "dirty video + clean unrelated poster" is a real and
     * trivial input. A clean poster therefore parks the row at `in_review` and a
     * human examines the SEALED video in the Reveal Studio.
     *
     * The single exception carries an existing marker forward and NAMES what
     * authorised it — `legacy-poster-screen`, which is not in
     * COMPETENT_EXAMINERS.video and only counts while the marker is on the row.
     * It cannot be reached without a marker, and nothing here writes one.
     */
    const videoExamination = outcome.videoExaminer
      ? {
          ref: sealed.videoRef,
          fingerprint: sealed.videoFingerprint,
          digest: null,
          by: outcome.videoExaminer,
          at,
        }
      : null;

    await writeVerdict({
      ...base,
      status: outcome.status,
      videoFingerprint: before.video,
      posterFingerprint: before.poster,
      sealed: {
        videoRef: sealed.videoRef,
        videoFingerprint: sealed.videoFingerprint,
        posterRef: sealed.posterRef,
        posterFingerprint: sealed.posterFingerprint,
      },
      video: videoExamination,
      poster: posterExamination,
      grandfathered: outcome.keepGrandfather ? grandfathered : null,
      // `in_review` is not a terminal decision, so it does not stamp screenedAt.
      screenedAt: outcome.status === 'approved' ? at : null,
      attemptedAt,
    });
  } catch (err) {
    console.warn(
      `[nsfw-screen] STD video screening skipped (stays unapproved, video will not play) — event_id=${opts.eventId}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

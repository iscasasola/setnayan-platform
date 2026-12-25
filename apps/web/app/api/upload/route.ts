import { chatFileLimitFor } from '@/lib/chat-file-rules';
import { CHAT_ATTACHMENT_MIME } from '@/lib/chat-attachment-limits';
import { randomUUID } from 'node:crypto';
import {
  isAdminOnlyUploadPrefix,
  tenancyForPathPrefix,
  UPLOAD_TENANCY_REFUSAL,
} from '@/lib/upload-prefix-tenancy';
import { NextResponse, after, type NextRequest } from 'next/server';
import * as Sentry from '@sentry/nextjs';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { enforceRateLimit } from '@/lib/with-rate-limit';
import { R2_BUCKETS, isR2Configured, type R2BucketKey } from '@/lib/r2';
import { pathPrefixIsAcceptable, privateBucketRootIsAllowed } from '@/lib/r2-client-ref';
import {
  encodeR2Ref,
  presignDisplayUrl,
  presignUploadUrl,
} from '@/lib/uploads';
import {
  papicPerCameraTier,
  isPaidCameraTier,
  papicCameraOrderPaid,
  papicCaptureCost,
  papicSeatCaptureSource,
  papicClipCostFloor,
  PAPIC_COUNTDOWN_FOLDER,
  resolvePointsGate,
  type PointsGateVerdict,
} from '@/lib/papic-cameras';
import { papicManualUploadsClosed } from '@/lib/papic-uploads-open';
import { combinePointsGates } from '@/lib/papic-event-pool';
import { countdownPricedUploadAllowed } from '@/lib/countdown-video-upload.server';
import {
  PAPIC_POOL_NOT_BINDING,
  exhaustionDetail,
  exhaustionHeadline,
  resolveExhaustionCause,
} from '@/lib/papic-exhaustion-truth';
import { papicGuestBuyEnabled } from '@/lib/papic-guest-buy-flag';
import { tellTheCouplePapicPoolIsSpent } from '@/lib/papic-pool-spent-notice';
import { captureWindowState, seatWindowRefusal } from '@/lib/papic-window';
import { COUPLE_MEDIA_FULL_CODE, coupleMediaFullMessage, isCoupleMediaMeterPath } from '@/lib/couple-media-allowance';
import { reserveCoupleMediaBytes } from '@/lib/couple-media-allowance.server';
import {
  STORAGE_CHECK_FAILED,
  STORAGE_FULL_CODE,
  STORAGE_UPGRADE_HREF,
  isEvidenceUpload,
  isMediaContentType,
  uploadIsLedgered,
} from '@/lib/supplier-storage';
import { checkSupplierStorage, recordShopUpload } from '@/lib/supplier-storage.server';
import { hubMusicUploadRefusal, hubMusicUploadRule } from '@/lib/hub-music';
import { isAdminProfile } from '@/lib/admin/admin-predicate';
import { mayActForEvent } from '@/lib/event-upload-access';

/**
 * Presigned-URL endpoint used by `<FileUpload>` to upload files directly to
 * Cloudflare R2 without round-tripping the bytes through Next.js.
 *
 * Flow:
 *   1. Client POSTs `{ bucket, pathPrefix, filename, contentType, sizeBytes }`.
 *   2. We auth via the Supabase session cookie. Anonymous callers get 401.
 *   3. We whitelist the bucket key, sanitize the filename, validate the size,
 *      validate the MIME type, and pin the object key to a UUID so two users
 *      uploading the same filename can't collide.
 *   4. We hand back:
 *        • `uploadUrl`  — presigned PUT URL (5-minute TTL)
 *        • `r2Key`      — the object key we picked
 *        • `r2Ref`      — the `r2://bucket/key` value to persist via the
 *                         parent form (see `lib/uploads.ts` for the format)
 *        • `displayUrl` — presigned GET URL (24h TTL) for the preview after
 *                         a successful PUT
 *
 * The client is expected to PUT the file body with `Content-Type` matching
 * the value it sent in step 1 — the signature binds that header.
 *
 * Errors are surfaced as plain JSON `{ error: string }`. Anything unexpected
 * gets `Sentry.captureException` so we see uploads breaking before users do.
 */

type RequestBody = {
  bucket?: string;
  pathPrefix?: string;
  filename?: string;
  contentType?: string;
  sizeBytes?: number;
  /**
   * Papic seat capture path. When present, the bucket + object prefix are
   * derived SERVER-SIDE from the seat this token resolves to (and the caller
   * must be its claimer) — the client never chooses `bucket`/`pathPrefix` for a
   * seat upload. Closes the open "any signed-in user presigns into media root
   * with a free-form prefix" hole that login-free (anonymous) claim widens.
   */
  papicSeatToken?: string;
  /**
   * 📤 With `papicSeatToken`: this file was ADDED BY HAND (Memories' "Add photos") rather than shot. Counted only on
   * a host camera's seat, where it prices the gate at the upload rate — the same answer the record step charges with
   * (`papicSeatCaptureSource`; owner 2026-11-22: a host's live shot costs the camera price).
   */
  papicAdded?: boolean;
  /**
   * ⏳ With `papicSeatToken` + `papicAdded`: this photo is uploaded FOR THE COUNTDOWN VIDEO (owner 8 Dec 2026: 1 credit,
   * `PAPIC_COUNTDOWN_PHOTO_COST`). Taken only for a host camera's hand-added PHOTO while the event's countdown is open
   * (`countdownUploadsOpen`); the file then goes in the seat's `countdown/` folder, which is what the record prices by.
   */
  papicFor?: 'countdown';
};

// Papic seat captures are images (photo / clip poster) + short clips only. A
// 10-second 1440p clip at the client's bounded ~10 Mbps encode is ~12.5 MB
// (10 Mbps × 10 s ÷ 8) — so the seat path uses TIGHT per-object ceilings (well
// below the generic 10 MB image / 200 MB video caps) as the real backstop
// against a leaked-link storage-abuse / long-clip attempt.
const PAPIC_SEAT_IMAGE_MAX_BYTES = 12 * 1024 * 1024; // 12 MB
const PAPIC_SEAT_VIDEO_MAX_BYTES = 48 * 1024 * 1024; // 48 MB — ~3.8× a ~12.5 MB 10s/1440p clip; headroom for VBR overshoot + audio (was 40 MB, sized for a 5s clip)

const BUCKET_KEYS: ReadonlySet<R2BucketKey> = new Set([
  'media',
  'threadFiles',
  'vendorContracts',
  'samples',
  'vendorVerification',
]);

// Aliases the client sends ("thread-files") map to the internal R2BucketKey
// ("threadFiles"). Keeps the API ergonomic for callers while preserving the
// camelCase typed-object in lib/r2.ts.
const BUCKET_ALIASES: Record<string, R2BucketKey> = {
  media: 'media',
  'thread-files': 'threadFiles',
  threadFiles: 'threadFiles',
  'vendor-contracts': 'vendorContracts',
  vendorContracts: 'vendorContracts',
  samples: 'samples',
  'vendor-verification': 'vendorVerification',
  vendorVerification: 'vendorVerification',
};

// Per-bucket hard caps. The component-level cap is an additional sanity
// check; this one stops a hostile client from claiming `sizeBytes: 5` and
// then PUTting 100 MB because `Content-Length` IS signed (presignUploadUrl
// adds `content-length` to the signed headers set).
const BUCKET_MAX_BYTES: Record<R2BucketKey, number> = {
  media: 10 * 1024 * 1024, // 10 MB — covers logos (small) and portfolio photos
  threadFiles: 20 * 1024 * 1024, // 20 MB — force-majeure evidence + PDF receipts
  vendorContracts: 25 * 1024 * 1024, // 25 MB — signed PDF contracts
  samples: 10 * 1024 * 1024,
  vendorVerification: 15 * 1024 * 1024, // 15 MB — DTI, BIR 2303, Mayor's Permit, etc.
};

// MIME type whitelist — same union the existing `lib/storage.ts` accepts,
// plus PDF for force-majeure evidence and signed contracts, plus a small set
// of audio types for the AI Catalog Generator's voice-input flow (Filipino/
// Taglish service descriptions transcribed by OpenAI Whisper). Audio uploads
// go to the thread-files bucket under `vendors/{id}/voice-input/`.
const ALLOWED_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'image/avif',
  'application/pdf',
  // Wedding-website chrome (Increment B · Wedding_Website_Lifecycle_Spec §6.2):
  // a looping background song + a short hero video the couple uploads to the
  // media bucket. Size-bounded by TYPE_MAX_BYTES below (NOT the 10 MB image
  // cap) so a full-length song / a compressed clip fits while image uploads
  // stay tight. Additive — existing image/PDF flows are unchanged.
  'audio/mpeg',
  'audio/mp4',
  'audio/aac',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

// Per-MIME-prefix size overrides that take precedence over the per-bucket cap.
// Keeps the image cap tight (10 MB on `media`) while allowing the larger
// audio/video chrome uploads. Bytes. The signed content-length still binds the
// actual PUT, so a client can't claim a small size then send more.
const TYPE_MAX_BYTES: ReadonlyArray<readonly [string, number]> = [
  ['video/', 200 * 1024 * 1024], // 200 MB ceiling — a Save-the-Date clip / hero loop. The
  // STD media picker auto-compresses larger videos client-side to a web-friendly
  // target before upload; this is the hard safety net (R2 egress is free). 2026-06-19
  ['audio/', 40 * 1024 * 1024], // 40 MB — a full-length background song (covers a ~30-min onboarding track)
];

// Maximum filename length we'll preserve in the object key. Anything longer
// is truncated. (Object keys themselves can be much longer, but the
// `original-${name}` convention falls apart at some point.)
const MAX_FILENAME_LEN = 120;

// Pathprefix sanity bound. Above this is almost certainly a client bug or
// attempt to balloon storage costs by chaining unbounded segments.
const MAX_PATH_PREFIX_LEN = 256;

// MediaRecorder appends `;codecs=…`; strip parameters to get the base MIME.
// Used by the per-camera quota probe (it must decide photo-vs-clip before the
// main content-type validation block runs further down).
function baseContentTypeOf(raw: string | undefined): string {
  return (typeof raw === 'string' ? raw : '').split(';')[0]?.trim() ?? '';
}

function sanitizeFilename(raw: string): string {
  // Strip any path components — only the basename matters in the object key.
  const base = raw.split(/[\\/]/).pop() ?? raw;
  // Lowercase the extension for consistent grouping; preserve the basename
  // case so the original filename remains recognizable on download.
  const dot = base.lastIndexOf('.');
  const stem = (dot > 0 ? base.slice(0, dot) : base)
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  const ext = dot > 0 ? base.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const safeStem = stem.length > 0 ? stem : 'file';
  const composed = ext ? `${safeStem}.${ext}` : safeStem;
  return composed.slice(0, MAX_FILENAME_LEN);
}

function sanitizePathPrefix(raw: string): string {
  // Trim leading/trailing slashes, collapse repeats, drop `..` segments —
  // standard defenses against an absolute or escape-y pathPrefix.
  const trimmed = raw.replace(/^\/+|\/+$/g, '');
  const segments = trimmed
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '..' && s !== '.');
  return segments.join('/');
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  // R2 is required for the presigned-PUT flow — there's no Supabase
  // Storage equivalent of "browser PUTs the bytes directly to the bucket".
  // The server-side helper `uploadPublicAsset` in `lib/storage.ts` DOES
  // fall back to Supabase Storage; surface that to the operator so they
  // know which path needs the env vars.
  if (!isR2Configured()) {
    console.warn(
      '[upload] Rejecting presign request — R2 env vars unset. ' +
        'Browser-direct uploads via /api/upload require R2. ' +
        'Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY in Vercel.',
    );
    return NextResponse.json(
      {
        error:
          'Uploads are not configured. Please contact support — the operator needs to set R2 credentials.',
      },
      { status: 503 },
    );
  }

  let body: RequestBody;
  try {
    body = (await request.json()) as RequestBody;
  } catch {
    return NextResponse.json({ error: 'Body must be JSON.' }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { error: 'You must be signed in to upload.' },
      { status: 401 },
    );
  }

  // Flood backstop, keyed on the caller; a generous ceiling no legitimate
  // capture/upload session approaches. The real protection for the seat path is
  // the server-derived prefix + tight byte caps below; this blunts a presign
  // flood from one identity.
  // 📶 DURABLE NOW (event-day L1·8): the bare in-memory limiter counted per warm
  // serverless instance, so on Vercel the same caller spread over N instances
  // got N × 120. `enforceRateLimit` keeps that in-memory layer as L1 and adds
  // the Postgres window as L2 (fails open on a database fault). Same number.
  const rl = await enforceRateLimit('upload', user.id, { limit: 120, windowSecs: 60 });
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many uploads — give it a moment and try again.' },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.max(1, rl.retryAfterSecs)) },
      },
    );
  }

  // ---- Resolve target bucket + object prefix ------------------------------
  // Two modes:
  //   • PAPIC SEAT — bucket + prefix derived SERVER-SIDE from the seat this
  //     token resolves to (caller must be its claimer + the seat live). The
  //     client never picks the prefix, so a leaked link can only ever write
  //     into its own seat's space, bounded by reissue.
  //   • GENERIC — the existing client-chosen bucket + pathPrefix (dashboard
  //     uploads by event members / vendors).
  let bucketKey: R2BucketKey;
  let pathPrefix: string;
  let seatMode = false;
  /*
    Does THIS camera hold a balance of its own? Resolved from the pool probe the
    seat branch already makes and returned on a SUCCESSFUL presign, because the
    RECORD seam refuses without a cause of its own — and that refusal is not a
    rare race. The presign deliberately gates a clip at PAPIC_CLIP_COST_MIN (the
    cheapest band, so a shooter who can afford a short clip is not refused a
    URL), so a LONG clip routinely passes here and is refused at the record.
    Without this field the camera would have to guess which budget ran out at
    exactly the moment it most needs to be right. Null = not a seat upload, or
    unreadable.
  */
  let seatOwnCamera: boolean | null = null;
  /** ⏳ A countdown upload that passed its checks — its file goes in the seat's `countdown/` folder. */
  let countdownUpload = false;

  const papicSeatToken =
    typeof body.papicSeatToken === 'string' ? body.papicSeatToken.trim() : '';

  if (papicSeatToken) {
    // RLS (paparazzi_seats_claimer_read) returns the row only for the claimer —
    // resolving by token doubles as the auth check; we re-assert it explicitly.
    const { data: seat } = await supabase
      .from('paparazzi_seats')
      .select(
        'seat_id, event_id, revoked_at, claimer_user_id, tier, sku_code, paid_order_id, valid_from, valid_until, seat_index',
      )
      .eq('claim_qr_token', papicSeatToken)
      .maybeSingle();
    if (!seat || seat.claimer_user_id !== user.id || seat.revoked_at) {
      return NextResponse.json(
        { error: 'This seat isn’t yours to upload to.' },
        { status: 403 },
      );
    }

    // "MAY PHOTOS BE ADDED BY HAND?" — the couple's switch, read on the SERVER.
    // The record layer is the door (recordSeatCapture asks the same helper); this
    // is the orphan-byte leak guard, exactly like the window and payment probes
    // below: no URL ⇒ no bytes uploaded for a capture that is going to be
    // refused. Only the Uploads camera is affected — every other seat is a real
    // camera and the switch has no opinion about it.
    // ⚠ THE `code` IS LOAD-BEARING. Without it the picker turns a code-less 403
    // into a generic failure and tells somebody their connection is at fault.
    {
      let uploadsClosed = false;
      try {
        uploadsClosed = await papicManualUploadsClosed(
          createAdminClient(),
          seat.event_id as string,
          (seat as { seat_index?: number | null }).seat_index ?? null,
        );
      } catch {
        uploadsClosed = false;
      }
      if (uploadsClosed) {
        return NextResponse.json(
          {
            error: 'Adding photos by hand is switched off for this event.',
            code: 'uploads_closed',
          },
          { status: 403 },
        );
      }
    }
    // Every camera that can shoot is a per-camera seat (sku_code PAPIC_CAMERA_*),
    // metered below. null = a seat from the retired PAPIC_SEATS pack, which
    // shot UNMETERED while its event owned the pack. The pack is gone (owner
    // 2026-11-05: "no one. remove both"), so such a seat is refused outright —
    // the same refusal it already got from an event that did not own the pack,
    // which is every event today. Never a free shot.
    const cameraTier = papicPerCameraTier(
      (seat as { sku_code?: string | null }).sku_code ?? null,
      (seat as { tier?: string | null }).tier ?? null,
    );
    if (!cameraTier) {
      return NextResponse.json(
        { error: 'This Papic pack is no longer active.' },
        { status: 403 },
      );
    }

    // PER-CAMERA presign gate (per-camera model · PR3): for a per-camera seat,
    // refuse the URL when its order isn't paid yet or its daily capture-points
    // budget is spent — no URL ⇒ no orphan bytes. The record-layer points
    // reserve RPC is the authoritative backstop.
    if (cameraTier) {
      // 📤 ADDED BY HAND (the Uploads camera) = the camera price × PAPIC_UPLOAD_MULTIPLIER (= 1, owner 14 Dec 2026) — the
      // source is the seat this route resolved from the token, the same answer the record step charges with. Asked
      // once, here: the window gate (a hand-added file is not held by the window start) and the price both read it.
      const captureSource = papicSeatCaptureSource(seat.seat_index as number | null, body.papicAdded === true);
      // Capture WINDOW gate (owner 2026-06-26): refuse the URL outside the
      // event's chosen window (no URL ⇒ no orphan bytes). Mirrors the
      // record-layer gate in app/papic/actions.ts. Fail-OPEN on null bounds
      // (legacy seats) so a pre-window camera is never broken.
      {
        // ⚠ USE THE SHARED HELPER. This used to Date.parse() the DATE columns
        // directly, which reads "2026-09-19" as midnight UTC = 08:00 Manila —
        // collapsing a one-day window to a single instant. See
        // captureWindowState() for the full story.
        const vf = (seat as { valid_from?: string | null }).valid_from;
        const vu = (seat as { valid_until?: string | null }).valid_until;
        const windowState = captureWindowState(vf, vu);
        // 📤 A hand-added file is not held back by the window's START (owner 13 Dec 2026) — the record step asks the
        // same `seatWindowRefusal`, so the URL and the record can never disagree.
        const windowRefused = seatWindowRefusal(windowState, captureSource);
        if (windowRefused) {
          // ⚠ THE `code` IS LOAD-BEARING, not decoration. Without it the client
          // cannot tell a refusal from a network failure: papic-seat-capture
          // turns a code-less 403 into a generic Error('presign'), which is not
          // in PAPIC_TERMINAL_ERRORS, so the shot goes to the durable OFFLINE
          // QUEUE and the counter still increments. The photographer is told
          // nothing and believes the photo was taken.
          return NextResponse.json(
            {
              error:
                windowState === 'not_started'
                  ? 'This camera’s capture window hasn’t opened yet.'
                  : 'This camera’s capture window has closed.',
              code: windowState === 'not_started' ? 'capture_not_started' : 'capture_window_closed',
              // Echoed so the client can say WHEN it opens instead of just
              // that it hasn't — the same 'YYYY-MM-DD' this gate itself
              // compared against, never re-derived on the client. See
              // lib/papic-seat-capture-refusal-copy.ts.
              windowStartsAt: vf ?? null,
            },
            { status: 403 },
          );
        }
      }
      const admin = createAdminClient();
      // 🛑 NO UNLOCK PASS. The "Unlock all of Papic" pass used to skip both the
      // paid-gate and the credits probe here, and its two umbrellas freed paid
      // camera rungs. It is retired (owner 2026-11-05: "no one. remove both"),
      // so every camera is metered and every paid rung needs its own paid order.
      // Every PAID rung (mini · legacy roll · ltd · unlimited) is gated; only the
      // free tier skips. Expressed as "not free" so a new rung can never slip
      // through the paid-gate by being missing from an allow-list.
      if (isPaidCameraTier(cameraTier)) {
        let paid = false;
        try {
          paid = await papicCameraOrderPaid(
            admin,
            (seat as { paid_order_id?: string | null }).paid_order_id ?? null,
          );
        } catch {
          paid = false;
        }
        if (!paid) {
          return NextResponse.json(
            {
              error: 'This camera activates once your payment is confirmed.',
              code: 'awaiting_payment',
            },
            { status: 402 },
          );
        }
      }
      // Capture-CREDITS presign gate: the price comes from papicCaptureCost and
      // the balance is the camera's own credits (if any) plus the event's ONE
      // shared pool — there is no per-day budget (retired, owner 5 Nov 2026).
      // At 0 remaining we refuse the URL — no URL ⇒ no orphan
      // R2 bytes; the record-layer reserve (papic/actions) is the authoritative
      // backstop. Fail-CLOSED on any RPC failure EXCEPT function-not-found
      // (resolvePointsGate — the seam-cutover carve-out), so a metering outage
      // can never silently un-meter a camera.
      {
        const cameraKind = baseContentTypeOf(body.contentType).startsWith(
          'video/',
        )
          ? 'clip'
          : 'photo';
        // ⚠ THE CHEAPEST CLIP, NOT THE DEAREST — and this is a real decision,
        // not a rounding choice. No file exists at presign time, so the length
        // is unknowable here; billing it at the top band would mean a shooter
        // with 3 credits left is refused a URL for a two-second clip that
        // costs 2 and that they can plainly afford. Refusing a shot somebody
        // CAN pay for is a user-facing defect; the cost of gating at the floor
        // is a rare orphan object when someone with 2-7 credits shoots long,
        // and the authoritative reserve (app/papic/actions) still refuses it.
        //
        // This seam's stated job has always been "no URL ⇒ no orphan R2 bytes",
        // never "decide the price". It now refuses only when the camera cannot
        // afford ANY clip at all.
        // 📤 ADDED BY HAND: `captureSource`, resolved above (before the window gate, which asks it too).
        let cost =
          cameraKind === 'clip'
            ? papicClipCostFloor(captureSource)
            : papicCaptureCost(cameraKind, null, captureSource);
        // ⏳ FOR THE COUNTDOWN VIDEO: a host camera's hand-added PHOTO, while the countdown is open → its own price
        // (owner 8 Dec 2026, "1 credit"). Anything else that asks is refused with a code, never quietly priced as a countdown photo.
        if (body.papicFor === 'countdown') {
          if (captureSource !== 'upload' || cameraKind !== 'photo') {
            return NextResponse.json(
              { error: 'Only photos you add yourself can go in the countdown video.', code: 'countdown_photos_only' },
              { status: 400 },
            );
          }
          // Open AND room left at the countdown price (≤ COUNTDOWN_PHOTOS_ASKED per event, counted from what was charged).
          const open = await countdownPricedUploadAllowed(seat.event_id as string);
          if (open !== 'open') {
            return NextResponse.json(
              open === 'unread'
                ? { error: 'We couldn’t check your countdown video just now. Nothing was used. Try again.', code: 'countdown_unread' }
                : open === 'full'
                  ? { error: 'Your countdown already has all its photos at the countdown price. Nothing was used.', code: 'countdown_full' }
                  : { error: 'The countdown video isn’t open for this event right now.', code: 'countdown_closed' },
              { status: open === 'unread' ? 503 : 403 },
            );
          }
          countdownUpload = true;
          cost = papicCaptureCost(cameraKind, null, 'countdown');
        }
        let seatGate: PointsGateVerdict = 'allow';
        {
          try {
            // ⚠ BOTH BALANCES, not the camera's own bucket alone. Asking only
            // the bucket is what refused an upload URL to a camera that had
            // spent its dedicated credits while the shared pot behind it was
            // full — the ceiling-not-floor defect, showing up one seam earlier
            // than the reserve did (owner 2026-08-11).
            const { data: remaining, error: remErr } = await admin.rpc(
              'papic_capture_points_available',
              { p_seat_id: seat.seat_id as string, p_event_id: seat.event_id as string },
            );
            seatGate = resolvePointsGate(
              remErr ? (remErr.code ?? 'unknown') : null,
              typeof remaining === 'number' ? remaining >= cost : null,
            );
          } catch {
            seatGate = 'blocked'; // thrown ≠ identifiable fn-not-found → fail-CLOSED
          }
        }
        // EVENT-SCOPED capture fence (lib/papic-event-pool.ts): the event's ONE
        // shared pool. (The flat-pass sizing this comment used to describe went
        // with the Unlock pass, 20271309535584.) Same fail-CLOSED posture as
        // the seat gate.
        //
        // ..._FOR_SEAT (owner-locked 2026-07-29): a PAPIC ONE camera holds its
        // OWN unshared balance, which the seat probe above already read, so the
        // shared pool must not bound it — the RPC returns MAXINT for a dedicated
        // seat. Without this, a One camera would be refused a presigned URL the
        // moment the event's free 50-pt pool ran dry, despite having its own
        // credits left, and the two budgets would be co-enforced instead of
        // separate.
        let eventGate: PointsGateVerdict;
        // 🔑 KEPT, because it is the ONE probe that can tell the two refusals
        // apart. `papic_event_points_remaining_for_seat` returns
        // PAPIC_POOL_NOT_BINDING (INT4_MAX) if and only if
        // `papic_seat_dedicated_points(seat) > 0` — i.e. this camera holds a
        // balance of its own. Null when the RPC could not be read.
        let poolRemainingForSeat: number | null = null;
        try {
          const { data: poolLeft, error: poolErr } = await admin.rpc(
            'papic_event_points_remaining_for_seat',
            {
              p_event_id: seat.event_id as string,
              p_seat_id: seat.seat_id as string,
            },
          );
          if (typeof poolLeft === 'number') {
            poolRemainingForSeat = poolLeft;
            seatOwnCamera = poolLeft === PAPIC_POOL_NOT_BINDING;
          }
          eventGate = resolvePointsGate(
            poolErr ? (poolErr.code ?? 'unknown') : null,
            typeof poolLeft === 'number' ? poolLeft >= cost : null,
          );
        } catch {
          eventGate = 'blocked';
        }
        // The TIGHTER of the two budgets wins.
        const gate = combinePointsGates(seatGate, eventGate);
        if (gate === 'exhausted') {
          /*
            ⛔ THE 409 AND THE CODE ARE UNCHANGED. The client treats
            `camera_points_exhausted` as a terminal cap — no retry, no orphan
            bytes — and every consumer (papic-seat-capture, add-to-library, the
            offline drain) keys off `code`. Only the SENTENCE moves, plus one
            new field the screen can actually read.

            🛑 WHAT WAS HERE, AND WHY IT WAS A LIE TWICE OVER.

              "This camera has used today's shots — it refills tomorrow."

            (1) NOTHING REFILLS A SEAT. Measured against production 2026-09-16:
                papic_capture_points_available = papic_seat_dedicated_points
                − papic_seat_point_usage.points_used + pool.remaining_points.
                No date, no day boundary, no reset, no now() in any of them;
                papic_seat_point_usage has no period column to hold one; the
                only functions that REDUCE points_used are release paths
                (a failed capture, a returned split), none scheduled — cron.job
                is empty and no job key in cron_job_runs touches seat usage.
                The ceiling is CUMULATIVE.
            (2) THE BRANCH DID NOT ASK THE QUESTION IT LOOKED LIKE IT ASKED.
                `papic_capture_points_available` ALREADY ADDS THE POOL IN, so
                `seatGate === 'exhausted'` means "her own balance and the pot
                together are short" — true for a pool guest who never owned a
                single credit of her own. That branch therefore fired for the
                common case and told her about a camera she does not have.

            🔑 A FALSE REASSURANCE IS WORSE THAN A REFUSAL. She reads "it
            refills tomorrow", stops asking, does not tell the couple, does not
            buy more — and the wedding ends that night. A refusal gets
            escalated; a reassurance ends the conversation.
          */
          const cause = resolveExhaustionCause(poolRemainingForSeat);
          // Same boolean that decides whether the "add more shots" panel is
          // mounted on the page below (app/papic/seat/[token]/page.tsx), so the
          // sentence can never name a control that is not on the screen.
          const buyOffered = papicGuestBuyEnabled();
          // 🛑 NO PER-DAY BUDGET. Owner, 5 Nov 2026, on the per-seat daily
          // budget: "retire. we do not have papic seat anymore" (DECISION_LOG
          // 2026-09-16 "ONE POOL OF CREDITS, SHARED BY EVERYBODY"). This used to
          // read `papic_tier_config.points_per_day` for this seat's tier to decide
          // whether to mention a daily allowance. Nothing enforced that allowance
          // (both of its readers were dropped), so the sentence has nothing to
          // look up: what ran out stays spent until somebody adds credits.
          // Guard: lib/papic-no-daily-budget.test.ts.
          // ⬇ AND TELL THE COUPLE, who are the only people who can act on a
          // spent pot. Only for the POOL cause: a guest whose OWN camera is
          // spent is not the couple's problem to solve, and a notice that fires
          // for both would be noise that teaches them to ignore the one that
          // matters. Deduped inside; `after()` so the refusal is not delayed.
          if (cause === 'event_pool') {
            after(async () => {
              await tellTheCouplePapicPoolIsSpent(seat.event_id as string);
            });
          }
          return NextResponse.json(
            {
              error: `${exhaustionHeadline(cause)} ${exhaustionDetail(cause, { buyOffered })}`,
              code: 'camera_points_exhausted',
              // 🔑 A LOG LINE NEVER CHANGED A PIXEL. Every consumer of this
              // route reads `code` and throws `error` away, so the sentence
              // above could never reach a screen on its own. This field is the
              // machine-readable half the camera renders from.
              reason: cause,
            },
            { status: 409 },
          );
        }
        if (gate === 'blocked') {
          return NextResponse.json(
            {
              error:
                'We couldn’t check this camera’s remaining shots — try again in a moment.',
              code: 'camera_points_unavailable',
            },
            { status: 503 },
          );
        }
      }
    }

    bucketKey = 'media';
    // Seat captures are permanent — written under the `papic/` prefix.
    // event-/seat-scoped, server-derived (sanitized — UUIDs only, but defensive).
    pathPrefix = sanitizePathPrefix(
      `papic/event-${seat.event_id}/seat-${seat.seat_id}${countdownUpload ? `/${PAPIC_COUNTDOWN_FOLDER}` : ''}`,
    );
    seatMode = true;
  } else {
    // ---- Generic path (existing client-chosen bucket + prefix) ----
    const bucketRaw = typeof body.bucket === 'string' ? body.bucket : '';
    const resolvedBucket = BUCKET_ALIASES[bucketRaw];
    if (!resolvedBucket || !BUCKET_KEYS.has(resolvedBucket)) {
      return NextResponse.json(
        {
          error: `Unknown bucket "${bucketRaw}". Use one of: media, thread-files, vendor-contracts, samples.`,
        },
        { status: 400 },
      );
    }
    bucketKey = resolvedBucket;

    const pathPrefixRaw =
      typeof body.pathPrefix === 'string' ? body.pathPrefix : '';
    if (pathPrefixRaw.length === 0 || pathPrefixRaw.length > MAX_PATH_PREFIX_LEN) {
      return NextResponse.json(
        { error: 'pathPrefix is required and must be 1–256 chars.' },
        { status: 400 },
      );
    }
    const sanitized = sanitizePathPrefix(pathPrefixRaw);
    if (sanitized.length === 0) {
      return NextResponse.json(
        { error: 'pathPrefix must contain at least one non-empty segment.' },
        { status: 400 },
      );
    }
    pathPrefix = sanitized;
  }
  // SEC-6 — two structural refusals on the final prefix, for EVERY branch.
  //
  //  • A RESERVED segment (`std-screened`) holds the sealed copies the public
  //    guest page serves. Those objects carry an `approved` NSFW verdict and are
  //    supposed to be un-writable; a client that could presign a PUT there would
  //    overwrite screened bytes at an already-approved key, which is the whole
  //    bypass wearing a different hat. This route is the only client-driven
  //    presigner for the media bucket, so refusing here is what makes
  //    "immutable" true rather than aspirational (lib/std-video-gate.ts).
  //
  //  • A `:` in any segment makes the KEY URL-SHAPED. `sanitizePathPrefix` drops
  //    `.`/`..` and collapses slashes but happily keeps a scheme segment, so
  //    `pathPrefix: "http://evil.example/v"` minted a real R2 object at
  //    `http:/evil.example/v/<uuid>-clip.mp4` — a string the verify side read as
  //    an object key and the browser resolved to a foreign origin. The read path
  //    no longer accepts such a ref; this stops the decoy being mintable at all.
  //
  // Deliberately non-specific message (lib/r2-client-ref.ts house style): the
  // caller learns their prefix was refused, not which rule caught them.
  if (!pathPrefixIsAcceptable(pathPrefix)) {
    return NextResponse.json(
      { error: 'That upload location isn’t allowed.' },
      { status: 400 },
    );
  }

  // SEC-1 lane #1 — YOU MAY NOT NAME AN ID YOU DO NOT HOLD.
  //
  // The generic branch above lets the client choose the prefix. The bucket is
  // whitelisted, the prefix sanitised, and the final key carries a server-side
  // randomUUID() — so this was never disclosure and never overwrite. It WAS
  // cross-tenant write pollution: any signed-in user could presign a PUT under
  // `deposit-proof/<another-couple's-event>` or `chat/<someone-else's-thread>`,
  // landing bytes in a space the victim's own surfaces read from.
  //
  // The check is shape-based (a UUID segment), not a prefix allowlist, because
  // `<FileUpload>` takes pathPrefix as a PROP — the caller set is open-ended, and
  // an allowlist built by grep would be a guess whose failure mode is a broken
  // upload on a surface nobody tested. A new `receipts/<eventId>` surface is
  // covered the day it ships, with no registry to update.
  //
  // RLS IS THE TENANCY CHECK, not a second bespoke rule: the read below runs on
  // the CALLER's client, so it returns a row only if they may already read that
  // event / thread. Same pattern lib/r2-client-ref.ts documents. Seat mode is
  // exempt — its prefix is derived server-side from the seat, so there is no
  // client-named id to verify.
  // Set below, only for the couple's OWN media-bucket upload against an event
  // they hold — the per-event allowance (DECISION_LOG 2026-09-25; Free 10 MB /
  // Pro 500 MB since 2026-10-15) counts
  // exactly this population and nothing else (never Papic/guest captures,
  // never a vendor's own uploads, never a chat/order attachment).
  let coupleMediaEventId: string | null = null;
  // 💾 Set below for EVERY upload into a shop's own folders (`vendors/`, `vendor-payment-qr/`, `vendor-originals/`,
  // `supplier-files/` — lib/supplier-storage.ts SHOP_UPLOAD_ROOTS) and for a file the SHOP sends in its chat: the meter
  // counts everything the shop owns (owner 2026-11-23, DECISION_LOG "THE SUPPLIER STORAGE METER COUNTS EVERYTHING").
  let supplierStorageShopId: string | null = null;
  if (!seatMode) {
    const tenancy = tenancyForPathPrefix(pathPrefix);
    // ── `profile-photo/<authUserId>` is answered WITHOUT a query ─────────────
    // The prefix names a person, and we already know who is calling, so the
    // tenancy question is just "is that you?". Deliberately not a read against
    // `users`: a row there is created by a trigger, and a check that depends on
    // that row existing would refuse the very first upload of a brand-new
    // account — trading one silent refusal for a rarer, harder one. Comparing
    // ids is stricter, needs no RLS, and cannot be wrong.
    if (tenancy?.kind === 'user') {
      if (tenancy.id !== user.id) {
        return NextResponse.json({ error: UPLOAD_TENANCY_REFUSAL }, { status: 403 });
      }
    } else if (tenancy) {
      // Each kind is checked against ITS OWN table, through the caller's own
      // client so RLS decides. An order id checked against `events` can only
      // ever come back empty — that is the live break this branch fixes, and
      // it is why the third arm exists rather than a widened default.
      // An event is the exception to "may they read it": more people can open an
      // event than may add to its folders, so that kind asks who may act for it.
      const { data: owned } =
        tenancy.kind === 'event'
          ? { data: (await mayActForEvent(supabase, user.id, tenancy.id)) ? { event_id: tenancy.id } : null }
          : tenancy.kind === 'order'
            ? await supabase
                .from('orders')
                .select('order_id')
                .eq('order_id', tenancy.id)
                .maybeSingle()
            : tenancy.kind === 'vendor'
              ? // A vendor's own shop. Same principle as the other three: the
                // read runs on the CALLER's client, so RLS is the tenancy check
                // — a vendor reaches their own row, an admin reaches any, and a
                // stranger naming someone else's shop id gets nothing back and
                // the same non-specific refusal. Without this arm the id was
                // checked against `events`, which it can never match, so every
                // vendor upload — logo, portfolio, payment QR, booth poster and
                // the verification documents themselves — was refused 403.
                await supabase
                  .from('vendor_profiles')
                  .select('vendor_profile_id')
                  .eq('vendor_profile_id', tenancy.id)
                  .maybeSingle()
              : tenancy.kind === 'community'
                ? // A samahan the caller belongs to — RLS on `communities`
                  // admits members only, so a stranger naming someone else's
                  // group id gets nothing back and the same refusal.
                  await supabase
                    .from('communities')
                    .select('community_id')
                    .eq('community_id', tenancy.id)
                    .maybeSingle()
                : await supabase
                    .from('chat_threads')
                    .select('thread_id')
                    .eq('thread_id', tenancy.id)
                    .maybeSingle();
      if (!owned) {
        // Non-specific on purpose (r2-client-ref house style): a caller must not
        // be able to use this endpoint to learn whether an id exists.
        return NextResponse.json({ error: UPLOAD_TENANCY_REFUSAL }, { status: 403 });
      }
      if (tenancy.kind === 'event' && bucketKey === 'media' && isCoupleMediaMeterPath(pathPrefix, tenancy.id)) {
        coupleMediaEventId = tenancy.id;
      }
      if (tenancy.kind === 'vendor') {
        supplierStorageShopId = tenancy.id;
      }
      // A file sent in a chat by the SHOP's side counts for the shop (chat_messages.attachment_size_bytes); a file the
      // couple sends counts for the couple. Its own shops come from the caller's session (current_vendor_profile_ids).
      if (tenancy.kind === 'thread') {
        const { data: thread } = await supabase
          .from('chat_threads')
          .select('vendor_profile_id')
          .eq('thread_id', tenancy.id)
          .maybeSingle();
        const threadShop = (thread as { vendor_profile_id: string | null } | null)?.vendor_profile_id ?? null;
        if (threadShop) {
          const { data: mine } = await supabase.rpc('current_vendor_profile_ids');
          if (((mine as string[] | null) ?? []).includes(threadShop)) supplierStorageShopId = threadShop;
        }
      }
    }
  }
  const bucketName = R2_BUCKETS[bucketKey];

  // SEC-1 lane #1 — a PRIVATE bucket may only be written under a root segment
  // that belongs to it. Keys are minted server-side so nothing is overwritable;
  // what this stops is write POLLUTION across flows — arbitrary bytes landing in
  // `vendors/…/verification/` (which an admin reviews to approve a business) or in
  // `thread-files` (dispute evidence) from an unrelated surface. Public media is
  // deliberately untouched: see the note on PRIVATE_BUCKET_ROOTS for why a
  // fail-closed allowlist over its long prefix tail would be the riskier change.
  //
  // Containment, not tenancy: this proves the prefix family fits the bucket, not
  // that the caller owns the id inside it. Same deliberately non-specific refusal.
  if (!privateBucketRootIsAllowed(bucketName, pathPrefix)) {
    return NextResponse.json(
      { error: 'That upload location isn’t allowed.' },
      { status: 400 },
    );
  }

  const filenameRaw = typeof body.filename === 'string' ? body.filename : '';
  if (filenameRaw.length === 0) {
    return NextResponse.json(
      { error: 'filename is required.' },
      { status: 400 },
    );
  }
  const filename = sanitizeFilename(filenameRaw);

  const contentType = typeof body.contentType === 'string' ? body.contentType : '';
  // MediaRecorder sometimes appends `;codecs=opus` (or similar) to the MIME
  // — strip parameters before checking the whitelist so `audio/webm;codecs=opus`
  // matches `audio/webm`. We preserve the original value for the presign so
  // R2 stores the full content-type header the browser sent.
  const baseContentType = contentType.split(';')[0]?.trim() ?? '';
  // A conversation accepts its OWN list (Word/Excel/text too) — the one the
  // send re-checks (`CHAT_ATTACHMENT_MIME`), so the picker, this route and the
  // send cannot disagree about a chat file's type.
  const isChatPrefix = !seatMode && pathPrefix.startsWith('chat/');
  const typeAllowed = isChatPrefix
    ? (CHAT_ATTACHMENT_MIME as readonly string[]).includes(baseContentType)
    : ALLOWED_MIME_TYPES.has(baseContentType);
  if (!typeAllowed) {
    return NextResponse.json(
      { error: `Unsupported file type "${contentType || 'unknown'}".` },
      { status: 400 },
    );
  }
  // The seat path only ever uploads JPEG photos/posters + short clips — never
  // PDF/audio. Constrain it so a seat token can't be used to stash other types.
  if (
    seatMode &&
    !baseContentType.startsWith('image/') &&
    !baseContentType.startsWith('video/')
  ) {
    return NextResponse.json(
      { error: 'Papic captures must be a photo or a clip.' },
      { status: 400 },
    );
  }

  const sizeBytes = typeof body.sizeBytes === 'number' ? body.sizeBytes : NaN;
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return NextResponse.json(
      { error: 'sizeBytes must be a positive integer.' },
      { status: 400 },
    );
  }
  // Per-type override (audio/video chrome) takes precedence over the bucket
  // cap; otherwise the bucket's own cap applies. The Papic seat path uses its
  // OWN tight ceilings (a 10s clip is small) regardless of the generic overrides.
  let maxBytes: number;
  if (seatMode) {
    maxBytes = baseContentType.startsWith('video/')
      ? PAPIC_SEAT_VIDEO_MAX_BYTES
      : PAPIC_SEAT_IMAGE_MAX_BYTES;
  } else {
    const typeOverride = TYPE_MAX_BYTES.find(([prefix]) =>
      baseContentType.startsWith(prefix),
    )?.[1];
    maxBytes = typeOverride ?? BUCKET_MAX_BYTES[bucketKey];
  }
  // 🔒 A CHAT FILE IS JUDGED BY THE CHAT RULE (owner 2026-10-28, CHAT FILES):
  // video ≤ 50 MB, document/photo ≤ 20 MB, after the phone compressed it — in
  // the owner's words. The generic 200 MB video override above is for a
  // Save-the-Date clip, not for a conversation. The send re-measures the stored
  // object too (`judgeStoredChatFile`), so this is the first refusal, not the only one.
  if (isChatPrefix) {
    // 🔒 Only into the caller's OWN folder — `chat/<thread>/<own uid>` — the one
    // place the database will accept a chat file from them
    // (tg_chat_messages_guard_end_user_write). Thread membership was checked above.
    const seg = pathPrefix.split('/');
    if (seg.length !== 3 || seg[2] !== user.id) {
      return NextResponse.json({ error: UPLOAD_TENANCY_REFUSAL }, { status: 403 });
    }
    const chatLimit = chatFileLimitFor(baseContentType);
    if (sizeBytes > chatLimit.maxBytes) {
      return NextResponse.json({ error: chatLimit.tooLargeMessage }, { status: 413 });
    }
  }
  if (sizeBytes > maxBytes) {
    return NextResponse.json(
      {
        error: `File is ${(sizeBytes / 1024 / 1024).toFixed(1)} MB — max for this bucket is ${(maxBytes / 1024 / 1024).toFixed(0)} MB.`,
      },
      { status: 413 },
    );
  }

  // ── EVENT HUB MUSIC IS AN ADMIN'S FOLDER (owner 2026-10-08) ────────────────
  // `hub-music/` holds the tracks every couple is offered in Look › Music, so a
  // presign there is the one flat prefix that asks WHO is calling: an admin,
  // one of three audio kinds, 20 MB. The rule and its sentences are
  // `lib/hub-music.ts`; the admin test is the console's own `isAdminProfile`.
  // What is INSIDE the file (an .m4a can hold Opus, which is silent on some
  // iPhones) is read from the stored bytes when the track is added —
  // app/admin/hub-music/actions.ts.
  // ── THE SITE'S OWN FOLDERS ARE AN ADMIN'S TOO (final check 25 Nov, A8·G-4) ──
  // `homepage-bg/` and `onboarding/` are presigned from admin screens and name no id, so the
  // tenancy rule above has nothing to assert; without this any signed-in account could put a
  // file there. Same admin test as hub music, same non-specific refusal.
  if (!seatMode && isAdminOnlyUploadPrefix(pathPrefix)) {
    const { data: me } = await supabase
      .from('users')
      .select('is_internal, is_team_member, account_type')
      .eq('user_id', user.id)
      .maybeSingle();
    if (!isAdminProfile(me)) {
      return NextResponse.json({ error: UPLOAD_TENANCY_REFUSAL }, { status: 403 });
    }
  }

  if (!seatMode && hubMusicUploadRule(pathPrefix)) {
    const { data: me } = await supabase
      .from('users')
      .select('is_internal, is_team_member, account_type')
      .eq('user_id', user.id)
      .maybeSingle();
    const refusal = hubMusicUploadRefusal({
      bucketKey,
      isAdmin: isAdminProfile(me),
      contentType: baseContentType,
      sizeBytes,
    });
    if (refusal) {
      return NextResponse.json({ error: refusal.error }, { status: refusal.status });
    }
  }

  // ── THE ALLOWANCE IS A CAP, AND IT FOLLOWS THE PLAN ────────────────────────
  // DECISION_LOG 2026-09-25: "they can only upload a total of 100MB compressed
  // files"; owner FINAL 2026-10-15: Free 10 MB · Event Pro 500 MB — the
  // reservation reads the plan itself (lib/couple-media-allowance.server.ts).
  // `sizeBytes` is the COMPRESSED length — the client ran `compressImageForWeb`/`compressVideoForWeb`
  // before calling this route — and the signed content-length binds the PUT to
  // it. Reserved BEFORE the PUT is signed, atomically, so an upload that would
  // take the event over its allowance is refused here and never reaches storage.
  // A refusal first settles the counter (a removed photo frees its bytes there —
  // lib/couple-media-allowance.server.ts). Counted at the reservation: the bytes
  // are on the counter the moment the couple may PUT them.
  if (coupleMediaEventId) {
    const reservation = await reserveCoupleMediaBytes(coupleMediaEventId, sizeBytes);
    if (reservation.kind === 'full') {
      return NextResponse.json(
        {
          error: coupleMediaFullMessage(reservation.usedBytes, sizeBytes, reservation.plan),
          code: COUPLE_MEDIA_FULL_CODE,
        },
        { status: 413 },
      );
    }
    if (reservation.kind === 'unavailable') {
      // Fail CLOSED: a cap that waves uploads through whenever it cannot read
      // itself is not a cap. Plain reason + try again (INTERACTION_RULES).
      return NextResponse.json(
        { error: 'We couldn’t check your event’s upload allowance just now. Try again in a moment.' },
        { status: 503 },
      );
    }
  }

  // ── 💾 THE PLAN HOLDS STORAGE (owner 2026-11-13; counts everything since 2026-11-23) ─────────────────────────
  // Asked BEFORE the PUT is signed, so a file past the allowance never reaches storage. The shop was proven the
  // caller's by the tenancy check above. Nothing stored is touched; the database's backstop
  // (`enforce_supplier_storage_allowance`) refuses the same file on every other path. Fail CLOSED when blind.
  // One number per plan: only photos and video past it wait. A document and EVIDENCE (verification papers,
  // contracts) are counted and never refused (owner 23 Nov, the chat & documents room dropped).
  const shopUploadKind = { media: isMediaContentType(baseContentType), evidence: isEvidenceUpload(bucketKey) };
  if (supplierStorageShopId) {
    const room = await checkSupplierStorage(createAdminClient(), supplierStorageShopId, sizeBytes, shopUploadKind);
    if (room.kind === 'full') {
      return NextResponse.json(
        { error: room.message, code: STORAGE_FULL_CODE, upgradeHref: STORAGE_UPGRADE_HREF },
        { status: 413 },
      );
    }
    if (room.kind === 'unavailable') {
      return NextResponse.json({ error: STORAGE_CHECK_FAILED }, { status: 503 });
    }
  }

  // ---- Build object key + presign ----------------------------------------

  // The UUID prefix guarantees uniqueness even when two users upload a file
  // with the same original name. We keep the original (sanitized) filename in
  // the suffix so downloads land with a recognizable name.
  const objectKey = `${pathPrefix}/${randomUUID()}-${filename}`;

  try {
    const [uploadUrl, displayUrl] = await Promise.all([
      presignUploadUrl({
        bucket: bucketName,
        key: objectKey,
        contentType,
        sizeBytes,
      }),
      presignDisplayUrl(bucketName, objectKey),
    ]);
    // 🧾 The size of a shop upload no other table records (lib/supplier-storage.ts SHOP_UPLOAD_ROOTS: `ledger`). The
    // signed content-length binds the PUT to `sizeBytes`, so this is the real size. Never fails the upload.
    if (supplierStorageShopId && uploadIsLedgered(pathPrefix)) {
      await recordShopUpload(createAdminClient(), {
        vendorProfileId: supplierStorageShopId,
        objectRef: encodeR2Ref(bucketName, objectKey),
        bytes: sizeBytes,
        contentType: baseContentType,
        evidence: shopUploadKind.evidence,
      });
    }

    return NextResponse.json(
      {
        uploadUrl,
        r2Key: objectKey,
        r2Bucket: bucketName,
        r2Ref: encodeR2Ref(bucketName, objectKey),
        displayUrl,
        // Seat uploads only (null elsewhere). Not a balance and not the
        // couple's money — PRIV-1 keeps the pot's FIGURE off this wire and this
        // is a boolean about the claimer's own camera, which they already know.
        // It exists so the record seam's refusal can still name the right cause.
        ...(seatOwnCamera === null ? {} : { ownCamera: seatOwnCamera }),
      },
      { status: 200 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown presign error';
    // Server-side log + Sentry. Sentry init is no-op when SENTRY_DSN is
    // unset, so this is safe in dev.
    console.error('[upload] presign failed', {
      bucket: bucketName,
      key: objectKey,
      error: message,
    });
    Sentry.captureException(err, {
      tags: { route: 'api/upload', bucket: bucketName },
      extra: { objectKey, contentType, sizeBytes, userId: user.id },
    });
    return NextResponse.json(
      { error: 'Could not generate upload URL. Please try again.' },
      { status: 500 },
    );
  }
}

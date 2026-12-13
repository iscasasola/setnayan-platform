// lib/papic-upload/vendor-lane.server.ts — the SUPPLIER camera's sign · record · attach (moved here unchanged from
// app/api/vendor/papic-capture/route.ts so the cookie-less /api/papic/landed runs the SAME code; app 1.1 PR 2,
// build-sessions/next-app-version-plan-2026-12-08/PLAN.md § 2.2). The route's header says what each op does.
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse, after } from 'next/server';
import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { createAdminClient } from '@/lib/supabase/admin';
import { recordUnderStagedClaim } from '@/lib/papic-upload/staged-claim.server';
import { isR2Configured } from '@/lib/r2';
import { fetchVendorEventCaptureAllowance } from '@/lib/vendor-papic-grants';
import { canCapture, captureLimitLine } from '@/lib/vendor-papic-tier';
import { checkSupplierStorage } from '@/lib/supplier-storage.server';
import { STORAGE_CHECK_FAILED, STORAGE_FULL_CODE, STORAGE_UPGRADE_HREF } from '@/lib/supplier-storage';
import { eventClockOf } from '@/lib/event-clock.server';
import { readClientCaptureId, CLIENT_CAPTURE_ID_FIELD } from '@/lib/papic-client-capture-id';
import {
  discardPromoted,
  dropStagingObjects,
  newAttemptTag,
  eventKeepsFullRes,
  loadUploadedTiers,
  promoteTier,
  readCaptureIntents,
  screenTierBytes,
  settleCaptureIntents,
  signCaptureTierPut,
  type IntentRow,
} from '@/lib/papic-upload-intents.server';
import { isCaptureTier, refHoldsTier, type CaptureTier } from '@/lib/papic-upload/tiers';
import { judgedShotInstant } from '@/lib/papic-upload/shot-time';
import { ownerTagMatches } from '@/lib/papic-upload/owner-tag.server';
import { maybeRunPapicUploadSweep } from '@/lib/papic-upload-sweep';
import { maybeRunPapicNsfwRescreen } from '@/lib/papic-nsfw-rescreen-sweep';

// 10-SECOND CLIP CAP — owner override 2026-07-22 · §0. Mirrors the guest route;
// the DB CHECK on vendor_papic_captures was relaxed to 10000 in the same PR.
const MAX_CLIP_MS = 10000;

type Admin = ReturnType<typeof createAdminClient>;
type Body = Record<string, unknown>;
const json = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status });

type VendorRow = {
  capture_id: string;
  media_type: string | null;
  r2_object_key: string | null;
  poster_r2_key: string | null;
  display_r2_key: string | null;
  tile_r2_key: string | null;
  thumb_r2_key: string | null;
};

// ── THE WINDOW ────────────────────────────────────────────────────────────
// Owner 2026-08-28: *"they get to use it until event day."* A supplier's
// camera documents their own work, so it is open through the celebration and
// shut once the celebration is over.
//
// 🔑 IT REUSES THE ONE RESOLVER RATHER THAN DEFINING "OVER" A SECOND TIME.
// `getMenuLifecyclePhase` already answers it for the whole product — 06:00 in
// the VENUE's clock on the day after `COALESCE(event_end_date, event_date)`,
// or the moment the host presses "Close out the day".
//
// ⚠ FAILS OPEN, deliberately. An unreadable event, a missing date or an
// unrecognised timezone leaves the phase at 'plan' and the lane open.
// 🕐 Judged by the SHUTTER, not arrival (review 2026-10-23, blocker 1).
async function eventOver(admin: Admin, eventId: string, shotAtMs: number): Promise<boolean> {
  const { data: eventRow, error: eventErr } = await admin
    .from('events')
    .select(`${EVENT_CLOCK_COLUMNS}`)
    .eq('event_id', eventId)
    .maybeSingle();
  if (eventErr) console.error('[supabase-error] lib/papic-upload/vendor-lane.server.ts · from:events.select(window)', eventErr);
  const ev = eventRow;
  if (!ev) return false;
  // ⏱ The one clock (lib/event-clock.ts) — the row's first and LAST day, the host's close-out and the VENUE's zone
  // (from its coordinates), asked at the moment the shot was taken.
  return eventClockOf(ev, { nowMs: shotAtMs }).menu === 'after';
}

// 📸 THE PLAN'S EVENT LIMIT (owner 2026-11-23) — per (shop, event): Free · Verified 10 photos and no videos, Plus ·
// Pro · Ultra no limit. Read from TIER_CAPS through `fetchVendorEventCaptureAllowance` — the same read the supplier's
// own camera draws from, so what they SEE and what they GET cannot drift. A supplier's capture spends NOTHING: not
// its own credits, and never the couple's Papic credits (this lane never touches the event pool).
// 🔒 An unread plan or count on a limited plan refuses as a retry — a limit blind to its count is no limit.
async function limitRefusal(
  admin: Admin,
  vendorProfileId: string,
  eventId: string,
  mediaType: 'photo' | 'clip',
): Promise<NextResponse | null> {
  const { plan, allowance } = await fetchVendorEventCaptureAllowance(admin, vendorProfileId, eventId);
  if (plan === null) return json({ error: 'lookup_failed' }, 503);
  const check = canCapture(allowance.rule, allowance.photosTaken, mediaType);
  if (check.ok) return null;
  if (check.reason === 'count_unread') return json({ error: 'lookup_failed' }, 503);
  return json(
    { error: check.reason, message: captureLimitLine(allowance), href: STORAGE_UPGRADE_HREF },
    check.reason === 'video_not_allowed' ? 403 : 409,
  );
}

// 💾 THE SHOP'S STORAGE — the only ceiling on a plan with no count. The same question /api/upload asks before any bytes
// move (`checkSupplierStorage`); full answers with the way up, and a check that could not be made refuses (a retry).
async function storageRefusal(admin: Admin, vendorProfileId: string, sizeBytes: number): Promise<NextResponse | null> {
  const room = await checkSupplierStorage(admin, vendorProfileId, Number.isFinite(sizeBytes) ? sizeBytes : 0);
  if (room.kind === 'fits') return null;
  if (room.kind === 'full') return json({ error: STORAGE_FULL_CODE, message: room.message, href: STORAGE_UPGRADE_HREF }, 413);
  return json({ error: 'storage_unchecked', message: STORAGE_CHECK_FAILED }, 503);
}

// The tier's OPEN upload — a settled intent is never promoted twice (review
// 2026-10-23, major 3: a late re-PUT after record lands in staging, nowhere else).
const intentFor = (intents: readonly IntentRow[], tier: CaptureTier) =>
  intents.find((i) => i.tier === tier && i.settled_at === null);
type Loaded = Awaited<ReturnType<typeof loadUploadedTiers>>['loaded'][number];

async function loadOrRedo(
  intents: readonly IntentRow[],
  tiers: readonly CaptureTier[],
): Promise<{ ok: true; byTier: Map<CaptureTier, Loaded> } | { ok: false; res: NextResponse }> {
  const missing = tiers.filter((t) => !intentFor(intents, t));
  if (missing.length > 0) return { ok: false, res: json({ error: 'object_missing', missing }, 409) };
  const { loaded, redo } = await loadUploadedTiers(tiers.map((t) => intentFor(intents, t)!));
  if (redo.length > 0) return { ok: false, res: json({ error: 'object_rejected', missing: redo }, 409) };
  return { ok: true, byTier: new Map(loaded.map((l) => [l.intent.tier, l])) };
}

async function promoteAll(admin: Admin, byTier: Map<CaptureTier, Loaded>): Promise<Map<CaptureTier, string> | null> {
  try {
    // One attempt tag per call: its copies are its OWN keys (review major 3).
    const attempt = newAttemptTag();
    const out = new Map<CaptureTier, string>();
    for (const [tier, loaded] of byTier) out.set(tier, await promoteTier(admin, loaded, attempt));
    return out;
  } catch (err) {
    console.error('[papic-upload] vendor promote failed', err instanceof Error ? err.message : err);
    return null;
  }
}

// ── THE COUPLE'S COPY GOES OUT BEFORE THE ORIGINAL CAN GO AWAY ────────────
// 🔑 THE INVERSE COMES FIRST. Compression is destructive: after the retention
// window the full-res original is deleted and the web copy becomes the
// photograph. Drive is the ONLY way a couple keeps originals, so the sweep
// refuses to drop anything whose key is not confirmed in the couple's Drive
// copy (`isDriveDeferred`). A supplier's captures land in the COUPLE'S gallery,
// so they belong in the couple's hand-off like any other photograph in it.
// Best-effort: a hand-off that fails leaves the key unconfirmed, which makes the
// sweep DEFER rather than drop. Handed off ONCE, with the final full copy.
async function handOffToDrive(eventId: string, captureId: string, ref: string, isClip: boolean): Promise<void> {
  try {
    // 🧼 Only a shot the screen PASSED (and nobody took down) leaves for Drive.
    const { data: row } = await createAdminClient()
      .from('vendor_papic_captures')
      .select('nsfw_checked, hidden_at')
      .eq('capture_id', captureId)
      .maybeSingle();
    const r = row as { nsfw_checked?: boolean; hidden_at?: string | null } | null;
    if (r?.nsfw_checked !== true || r.hidden_at) return;
    const { enqueueDriveCopy, runDriveCopyBatch } = await import('@/lib/drive-copy');
    await enqueueDriveCopy({
      eventId,
      artifactType: 'papic',
      files: [
        {
          r2ObjectKey: ref,
          fileName: ref.split('/').pop() || (isClip ? 'capture.mp4' : 'capture.jpg'),
          mimeType: isClip ? 'video/mp4' : 'image/jpeg',
          sourceTable: 'vendor_papic_captures',
          sourceRef: captureId,
        },
      ],
    });
    after(() => runDriveCopyBatch({ eventId }).catch(() => {}));
  } catch {
    // best-effort — an unconfirmed key makes the sweep defer, never drop.
  }
}

/** The screen's verdict on a still, written the way this lane always wrote it. */
async function writeVerdict(admin: Admin, captureId: string, bytes: Uint8Array | null, ref: string, eventId: string) {
  // A capture only surfaces once nsfw_checked=TRUE; a block also soft-hides it.
  // Fail-open: a classifier error leaves nsfw_checked=false (excluded), never
  // surfacing an unscreened photo. The clean verdict only records that the
  // screen RAN — the takedown switch is not its to move (TD-1, 2026-09-14).
  if (!bytes) return;
  const verdict = await screenTierBytes({ subjectTable: 'vendor_papic_captures', ref, eventId, bytes });
  if (verdict === 'error') return;
  const patch: { nsfw_checked: true; hidden_at?: string } = { nsfw_checked: true };
  if (verdict === 'nsfw_blocked') patch.hidden_at = new Date().toISOString();
  const { error } = await admin
    .from('vendor_papic_captures')
    .update(patch)
    .eq('capture_id', captureId)
    .eq('nsfw_checked', false);
  // Unwritten verdict = the capture stays hidden (nsfw_checked false) and attach
  // re-screens it — the safe direction — but it is said out loud.
  if (error) console.error('[supabase-error] lib/papic-upload/vendor-lane.server.ts · from:vendor_papic_captures.update(verdict)', error);
}

/** WHO is shooting, said by the caller. */
export interface VendorActor {
  /** The shop: the profile the signed-in person owns or works for (the route), or the staged row's (a landed shot). */
  resolveProfileId: () => Promise<string | null>;
  /** The client the row is inserted with: the supplier's own session (the insert policy is the gate), or — for a
   *  landed shot, which carries no session — the service role, after `landedGate`. */
  db: SupabaseClient;
  /** A landed shot only: the insert policy's two questions, asked again of the database. */
  landedGate?: (eventId: string) => Promise<NextResponse | null>;
}

/** What a caller other than the web may ask of the lane. The web's own calls pass nothing. */
export interface VendorLaneOptions {
  /** A background stage's longer URL life (APP_BACKGROUND_PUT_TTL_SECONDS). Omitted = CAPTURE_PUT_TTL_SECONDS. */
  putTtlSeconds?: number;
  /** A background stage of the display phase behind this shot's staged record. */
  recordStaged?: boolean;
  /**
   * The caller already holds this shot's staged claim (lib/papic-upload/staged-claim.server.ts): /api/papic/landed and
   * the upload sweep, and this lane calling itself under the claim. The web never passes it.
   */
  stagedClaimHeld?: boolean;
}

/**
 * 🔑 THE SUPPLIER LANE'S ONE RECORD FUNCTION — sign, record and attach for one shot. The capture route calls it with
 * the supplier's session; /api/papic/landed and the upload sweep call it with the staged row's identity
 * (lib/papic-upload/landed.server.ts). The same window, plan limit, screen and insert — there is no second recorder.
 */
export async function runVendorCaptureOp(actor: VendorActor, body: Body, opts: VendorLaneOptions = {}): Promise<NextResponse> {
  const eventId = typeof body.event_id === 'string' ? body.event_id.trim() : '';
  if (!eventId) return json({ error: 'no_event' }, 400);
  const clientCaptureId = readClientCaptureId(body[CLIENT_CAPTURE_ID_FIELD]);
  if (!clientCaptureId) return json({ error: 'bad_request' }, 400);
  const mediaType = body.media_type === 'clip' ? 'clip' : 'photo';
  const isClip = mediaType === 'clip';

  // 3. Guest-consent attestation (RA 10173). The controller's consent gate sends
  // consent=true; absent → refuse. The lawful basis is recorded on the row.
  if (body.consent !== true) {
    return json({ error: 'consent_required' }, 403);
  }
  if (!isR2Configured()) {
    return json({ error: 'uploads_unavailable' }, 503);
  }

  // 4. Resolve the vendor profile the caller owns/admins (a landed shot: the staged row's, asked again).
  const vendorProfileId = await actor.resolveProfileId();
  if (!vendorProfileId) return json({ error: 'no_vendor' }, 403);
  // 🔒 ONE CLAIM: a record takes the shot's staged claim first, as the ping and the sweep do (a no-op for a shot that
  // was never staged), so the phone and /api/papic/landed never record one shot at the same moment.
  if (body.op === 'record' && !opts.stagedClaimHeld) {
    return recordUnderStagedClaim({ lane: 'vendor', ownerId: vendorProfileId, clientCaptureId }, () =>
      runVendorCaptureOp({ ...actor, resolveProfileId: async () => vendorProfileId }, body, { ...opts, stagedClaimHeld: true }),
    );
  }

  const admin = createAdminClient();
  const { data: priorRow, error: priorErr } = await admin
    .from('vendor_papic_captures')
    .select('capture_id, media_type, r2_object_key, poster_r2_key, display_r2_key, tile_r2_key, thumb_r2_key')
    .eq('vendor_profile_id', vendorProfileId)
    .eq('client_capture_id', clientCaptureId)
    .maybeSingle();
  if (priorErr) {
    console.error('[supabase-error] lib/papic-upload/vendor-lane.server.ts · from:vendor_papic_captures.select(client_capture_id)', priorErr);
    return json({ error: 'record_failed' }, 503);
  }
  const prior = (priorRow as VendorRow | null) ?? null;
  const op = body.op;
  // 🔒 The shot's own supplier (review 2026-10-23, blocker 2): a shared phone
  // now signed in as another supplier answers `other_owner`; the shot waits.
  if (!ownerTagMatches(body.owner_tag, 'vendor', vendorProfileId, eventId)) {
    return json({ error: 'other_owner' }, 409);
  }
  const shotAtMs = judgedShotInstant(body.captured_at_ms, Date.now());

  // ── sign ──────────────────────────────────────────────────────────────────
  if (op === 'sign') {
    const tier = body.tier;
    // A supplier's clip has no web copy here (vendor_papic_captures carries no
    // clip_web column): poster + the clip itself.
    const allowed: CaptureTier[] = isClip ? ['poster', 'clip_raw'] : ['thumb', 'tile', 'display', 'original'];
    if (!isCaptureTier(tier) || !allowed.includes(tier)) return json({ error: 'bad_tier' }, 400);
    if (prior) {
      if (tier === 'thumb' || tier === 'poster' || tier === 'clip_raw') return json({ status: 'ok', already: true });
      if ((tier === 'tile' && prior.tile_r2_key) || (tier === 'display' && prior.display_r2_key)) {
        return json({ status: 'ok', already: true });
      }
      if (tier === 'original') {
        if (refHoldsTier(prior.r2_object_key, 'original')) return json({ status: 'ok', already: true });
        if (!(await eventKeepsFullRes(admin, eventId))) return json({ error: 'full_not_wanted' }, 409);
      }
    } else {
      if (tier === 'tile' || tier === 'display') {
        // 📲 Never before the record — except a background stage whose shot's RECORD phase is already staged
        // (lib/papic-upload/stage.server.ts): that stage asked every question below, and the piece still only ever
        // attaches once the record lands. The web never sets it.
        if (!opts.recordStaged) return json({ error: 'not_recorded_yet' }, 409);
      } else {
        // A supplier may only upload toward an event they are BOOKED on — the
        // same set the insert policy checks at record. Asked here too so an
        // unbooked caller cannot fill storage with uploads that will never record.
        // Fails OPEN on a read error: the insert policy is still the hard gate.
        {
          const { data: booked, error: bookedErr } = await actor.db.rpc('current_vendor_booked_event_ids');
          if (bookedErr) console.error('[supabase-error] lib/papic-upload/vendor-lane.server.ts · rpc:current_vendor_booked_event_ids', bookedErr);
          // SETOF uuid: PostgREST answers a list of scalars; read either shape.
          const ids = Array.isArray(booked)
            ? (booked as unknown[]).map((x) => (typeof x === 'string' ? x : Object.values((x ?? {}) as object)[0]))
            : null;
          if (!bookedErr && ids && !ids.includes(eventId)) {
            return json({ error: 'not_allowed' }, 403);
          }
        }
        if (await eventOver(admin, eventId, shotAtMs)) return json({ error: 'event_over' }, 403);
        const refused = await limitRefusal(admin, vendorProfileId, eventId, mediaType);
        if (refused) return refused;
      }
    }
    const sizeBytes = typeof body.size_bytes === 'number' ? body.size_bytes : NaN;
    const full = await storageRefusal(admin, vendorProfileId, sizeBytes);
    if (full) return full;
    const signed = await signCaptureTierPut(admin, {
      lane: 'vendor',
      eventId,
      ownerId: vendorProfileId,
      clientCaptureId,
      tier,
      contentType: typeof body.content_type === 'string' ? body.content_type : '',
      sizeBytes,
      // The web's own sign: CAPTURE_PUT_TTL_SECONDS. A background stage only: APP_BACKGROUND_PUT_TTL_SECONDS.
      ttlSeconds: opts.putTtlSeconds,
    });
    if (!signed.ok) {
      return json({ error: signed.error }, signed.error === 'sign_failed' ? 503 : signed.error === 'too_large' ? 413 : 400);
    }
    return json({ status: 'ok', uploadUrl: signed.uploadUrl, expiresIn: signed.expiresInSeconds });
  }

  // ── record ────────────────────────────────────────────────────────────────
  if (op === 'record') {
    // 🧹 Keep the upload sweep moving from the camera itself (at most hourly).
    after(() => maybeRunPapicUploadSweep());
    // 🔁 And the stuck-screen heal (at most every ~20 min, claimed): a shot whose first screen dropped stays hidden
    // from the live wall and the couple until it is re-screened, and on the day no one opens /admin.
    after(() => maybeRunPapicNsfwRescreen().catch(() => {}));
    if (prior) {
      // 🔁 THIS SHUTTER ALREADY LANDED — answer with the first row, count nothing.
      return json({
        status: 'ok',
        duplicate: true,
        captureId: prior.capture_id,
        wantFull: await eventKeepsFullRes(admin, eventId),
      });
    }
    if (await eventOver(admin, eventId, shotAtMs)) return json({ error: 'event_over' }, 403);
    const refused = await limitRefusal(admin, vendorProfileId, eventId, mediaType);
    if (refused) return refused;
    // 📲 A LANDED shot is inserted on the service role (no cookie came with it), which the insert policy does not
    // fence — so its two questions are asked here first: still booked on this event, still this shop's person.
    // The web's own call has no landedGate: its insert below goes in under the supplier's session, as always.
    if (actor.landedGate) {
      const notNow = await actor.landedGate(eventId);
      if (notNow) return notNow;
    }

    let durationMs: number | null = null;
    if (isClip) {
      const n = Number(body.duration_ms);
      if (Number.isFinite(n) && n > 0) {
        if (n > MAX_CLIP_MS) return json({ error: 'too_long' }, 400);
        durationMs = Math.round(n);
      }
    }
    const deviceModel = typeof body.device_model === 'string' ? body.device_model.slice(0, 120) : null;

    const intents = await readCaptureIntents(admin, vendorProfileId, clientCaptureId);
    if (!intents) return json({ error: 'record_failed' }, 503);
    const photoFirst: CaptureTier = intentFor(intents, 'thumb') ? 'thumb' : 'original';
    const needed: CaptureTier[] = isClip ? ['poster', 'clip_raw'] : [photoFirst];
    const checked = await loadOrRedo(intents, needed);
    if (!checked.ok) return checked.res;
    const finals = await promoteAll(admin, checked.byTier);
    if (!finals) return json({ error: 'record_failed' }, 503);
    const r2Ref = finals.get(isClip ? 'clip_raw' : photoFirst)!;
    const posterRef = isClip ? finals.get('poster')! : null;

    // 7. Record the capture under the vendor's RLS client. The insert policy
    // (vendor_papic_captures_vendor_insert) is the authoritative gate: it requires
    // event_id IN current_vendor_booked_event_ids() AND the caller's own vendor
    // profile — so an unbooked event or a non-owner is rejected here (42501).
    const { data: inserted, error: insErr } = await actor.db
      .from('vendor_papic_captures')
      .insert({
        vendor_profile_id: vendorProfileId,
        event_id: eventId,
        r2_object_key: r2Ref,
        poster_r2_key: posterRef,
        media_type: mediaType,
        clip_duration_ms: isClip ? durationMs : null,
        device_model: deviceModel,
        consent_basis: 'event_consent',
        nsfw_checked: false,
        client_capture_id: clientCaptureId,
      })
      .select('capture_id')
      .maybeSingle();
    if (insErr?.code === '23505') {
      // The same shutter raced past the read above: the first row stands.
      // The first row points at ITS copies; this attempt's are nobody's.
      await discardPromoted(admin, needed.map((t) => intentFor(intents, t)!), finals);
      const { data: again, error: againErr } = await admin
        .from('vendor_papic_captures')
        .select('capture_id')
        .eq('vendor_profile_id', vendorProfileId)
        .eq('client_capture_id', clientCaptureId)
        .maybeSingle();
      if (againErr) console.error('[supabase-error] lib/papic-upload/vendor-lane.server.ts · from:vendor_papic_captures.select(duplicate)', againErr);
      return json({ status: 'ok', duplicate: true, captureId: again?.capture_id ?? null, wantFull: await eventKeepsFullRes(admin, eventId) });
    }
    if (insErr || !inserted) {
      // RLS rejection (not booked / not your profile) → 403; anything else → 500.
      const rls = insErr?.code === '42501';
      if (rls) {
        // A DEFINITE refusal — the policy wrote nothing: this attempt's copies go.
        await discardPromoted(admin, needed.map((t) => intentFor(intents, t)!), finals);
      }
      // ⚠ Anything else is UNCLEAR (review 2026-10-24, major 3): the row may have
      // committed with its reply lost. The copies stay; the retry answers
      // `duplicate`, and only a copy no row names is ever removed.
      return json({ error: rls ? 'not_allowed' : 'record_failed' }, rls ? 403 : 500);
    }
    const captureId = (inserted as { capture_id: string }).capture_id;
    const sizeOf = (t: CaptureTier) => checked.byTier.get(t)?.size ?? null;
    const { error: firstPieceErr } = await admin
      .from('vendor_papic_captures')
      .update(
        isClip
          ? { display_r2_key: posterRef, display_bytes: sizeOf('poster') }
          : photoFirst === 'thumb'
            ? { thumb_r2_key: r2Ref, thumb_bytes: sizeOf('thumb') }
            : { orig_bytes: sizeOf('original') },
      )
      .eq('capture_id', captureId);
    if (firstPieceErr) console.error('[supabase-error] lib/papic-upload/vendor-lane.server.ts · from:vendor_papic_captures.update(first piece)', firstPieceErr);
    await settleCaptureIntents(admin, needed.map((t) => intentFor(intents, t)!.r2_ref));
    await dropStagingObjects(needed.map((t) => intentFor(intents, t)!));

    // 8. Always-on NSFW screen, BEFORE answering now that this call is off the
    // shutter (the phone's queue makes it). The photo's thumbnail, or a clip's
    // poster — never the video bytes.
    const proxy = checked.byTier.get(isClip ? 'poster' : photoFirst);
    await writeVerdict(admin, captureId, proxy?.bytes ?? null, proxy?.intent.r2_ref ?? r2Ref, eventId);

    // ── THE COMPRESSED WEB COPY (owner 2026-08-24: "compress it as well") ──────
    // The phone now makes the display/tile/thumbnail itself (attach, below). The
    // SAME shared generator stays the FALLBACK — a clip's still, and a photo that
    // arrived with its original only. Best-effort by contract: a failure leaves
    // `display_r2_key` NULL, the row is never a drop candidate, and the original
    // is simply kept.
    after(async () => {
      try {
        const { generatePhotoDerivatives, generateClipThumb } = await import(
          '@/lib/papic-derivatives'
        );
        if (isClip) {
          if (posterRef) {
            await generateClipThumb(
              posterRef,
              'vendor_papic_captures',
              'capture_id',
              captureId,
            );
          }
        } else if (photoFirst === 'original') {
          await generatePhotoDerivatives(
            r2Ref,
            'vendor_papic_captures',
            'capture_id',
            captureId,
          );
        }
      } catch {
        // Best-effort: no web copy means the original is kept, never dropped.
      }
    });
    const wantFull = await eventKeepsFullRes(admin, eventId);
    if (isClip || photoFirst === 'original') await handOffToDrive(eventId, captureId, r2Ref, isClip);

    return json({
      status: 'ok',
      captureId,
      mediaType,
      wantFull,
    });
  }

  // ── attach ────────────────────────────────────────────────────────────────
  if (op === 'attach') {
    if (!prior) return json({ error: 'not_recorded_yet' }, 409);
    if (prior.media_type === 'clip') return json({ error: 'bad_tier' }, 400);
    const asked = Array.isArray(body.tiers) ? (body.tiers as unknown[]).filter(isCaptureTier) : [];
    const wanted = asked.filter((t): t is CaptureTier => t === 'tile' || t === 'display' || t === 'original');
    if (wanted.length === 0) return json({ error: 'bad_tier' }, 400);
    // A piece the row ALREADY has is never written again (review minor 8).
    const has = (t: CaptureTier) =>
      t === 'tile' ? !!prior.tile_r2_key : t === 'display' ? !!prior.display_r2_key : refHoldsTier(prior.r2_object_key, t);
    const tiers = wanted.filter((t) => !has(t));
    if (tiers.length === 0) return json({ status: 'ok', already: true });
    // The record's own screen must have RUN before more of this shot is accepted
    // (a classifier outage leaves nsfw_checked false — hidden from the couple);
    // the phone's retry of this call is what heals it.
    {
      const { data: v } = await admin
        .from('vendor_papic_captures')
        .select('nsfw_checked, hidden_at')
        .eq('capture_id', prior.capture_id)
        .maybeSingle();
      const verdictRow = v as { nsfw_checked?: boolean; hidden_at?: string | null } | null;
      if (verdictRow?.hidden_at) return json({ status: 'ok', blocked: true });
      if (verdictRow?.nsfw_checked !== true && prior.r2_object_key) {
        const { readCaptureObject } = await import('@/lib/papic-upload-intents.server');
        const bytes = await readCaptureObject(prior.r2_object_key);
        await writeVerdict(admin, prior.capture_id, bytes, prior.r2_object_key, eventId);
        const { data: v2 } = await admin
          .from('vendor_papic_captures')
          .select('nsfw_checked, hidden_at')
          .eq('capture_id', prior.capture_id)
          .maybeSingle();
        const after2 = v2 as { nsfw_checked?: boolean; hidden_at?: string | null } | null;
        if (after2?.nsfw_checked !== true) return json({ error: 'screen_unavailable' }, 503);
        if (after2.hidden_at) return json({ status: 'ok', blocked: true });
      }
    }
    const intents = await readCaptureIntents(admin, vendorProfileId, clientCaptureId);
    if (!intents) return json({ error: 'attach_failed' }, 503);
    const checked = await loadOrRedo(intents, tiers);
    if (!checked.ok) return checked.res;

    // 🧼 SCREEN EVERY STILL BEFORE ITS KEY IS WRITTEN — a display copy or an
    // original is a different file from the thumbnail the record screened.
    for (const tier of tiers) {
      const loaded = checked.byTier.get(tier)!;
      const verdict = await screenTierBytes({
        subjectTable: 'vendor_papic_captures',
        ref: loaded.intent.r2_ref,
        eventId,
        bytes: loaded.bytes!,
      });
      if (verdict === 'error') return json({ error: 'screen_unavailable' }, 503);
      if (verdict === 'nsfw_blocked') {
        const { error: blockErr } = await admin
          .from('vendor_papic_captures')
          .update({ nsfw_checked: true, hidden_at: new Date().toISOString() })
          .eq('capture_id', prior.capture_id);
        if (blockErr) {
          console.error('[supabase-error] lib/papic-upload/vendor-lane.server.ts · from:vendor_papic_captures.update(blocked)', blockErr);
          return json({ error: 'persist_failed' }, 500);
        }
        await settleCaptureIntents(admin, tiers.map((t) => intentFor(intents, t)!.r2_ref));
        return json({ status: 'ok', blocked: true });
      }
    }
    const finals = await promoteAll(admin, checked.byTier);
    if (!finals) return json({ error: 'attach_failed' }, 503);
    const sizeOf = (t: CaptureTier) => checked.byTier.get(t)?.size ?? null;
    const patch: Record<string, unknown> = {};
    if (tiers.includes('tile')) {
      patch.tile_r2_key = finals.get('tile');
      patch.tile_bytes = sizeOf('tile');
    }
    if (tiers.includes('display')) {
      patch.display_r2_key = finals.get('display');
      patch.display_bytes = sizeOf('display');
      if (!prior.r2_object_key || prior.r2_object_key === prior.thumb_r2_key) {
        patch.r2_object_key = finals.get('display');
      }
    }
    if (tiers.includes('original')) {
      patch.r2_object_key = finals.get('original');
      patch.orig_bytes = sizeOf('original');
    }
    // Compare-and-set on what this call read; a concurrent attach that got
    // there first wins and this attempt's own copies are discarded.
    let cas = admin
      .from('vendor_papic_captures')
      .update(patch)
      .eq('capture_id', prior.capture_id)
      .eq('vendor_profile_id', vendorProfileId);
    cas = prior.r2_object_key ? cas.eq('r2_object_key', prior.r2_object_key) : cas.is('r2_object_key', null);
    if (tiers.includes('tile')) cas = cas.is('tile_r2_key', null);
    if (tiers.includes('display')) cas = cas.is('display_r2_key', null);
    const { data: updated, error: updErr } = await cas.select('capture_id');
    if (updErr) {
      console.error('[supabase-error] lib/papic-upload/vendor-lane.server.ts · from:vendor_papic_captures.update(attach)', updErr);
      // ⚠ UNCLEAR (review 2026-10-24, major 3): the update may have committed.
      // The copies stay; the retry answers `already`, and only a copy no row
      // names is ever removed (deleteFinalIfUnreferenced).
      return json({ error: 'persist_failed' }, 500);
    }
    if (!updated || updated.length === 0) {
      await discardPromoted(admin, tiers.map((t) => intentFor(intents, t)!), finals);
      return json({ status: 'ok', already: true });
    }
    await settleCaptureIntents(admin, tiers.map((t) => intentFor(intents, t)!.r2_ref));
    await dropStagingObjects(tiers.map((t) => intentFor(intents, t)!));
    const wantFull = await eventKeepsFullRes(admin, eventId);
    if (tiers.includes('display') && !tiers.includes('tile') && !prior.tile_r2_key) {
      const displayRef = finals.get('display')!;
      after(async () => {
        try {
          const { generateTileDerivative } = await import('@/lib/papic-derivatives');
          await generateTileDerivative(displayRef, 'vendor_papic_captures', 'capture_id', prior.capture_id);
        } catch {
          // best-effort
        }
      });
    }
    if (tiers.includes('display') && !wantFull) await handOffToDrive(eventId, prior.capture_id, finals.get('display')!, false);
    if (tiers.includes('original')) await handOffToDrive(eventId, prior.capture_id, finals.get('original')!, false);
    return json({ status: 'ok' });
  }

  return json({ error: 'bad_request' }, 400);
}

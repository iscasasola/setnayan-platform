// lib/papic-upload/guest-lane.server.ts — the GUEST camera's sign · record · attach (moved here unchanged from
// app/api/papic/guest-capture/route.ts so the cookie-less /api/papic/landed runs the SAME code; app 1.1 PR 2,
// build-sessions/next-app-version-plan-2026-12-08/PLAN.md § 2.2). The route's header says what each op does.
import { knownEventDay } from '@/lib/event-date-words';
import 'server-only';
import { NextResponse, after } from 'next/server';
import { tellTheCouplePapicPoolIsSpent } from '@/lib/papic-pool-spent-notice';
import { eventAcceptsNewCaptures } from '@/lib/event-accepts-captures';
import { createAdminClient } from '@/lib/supabase/admin';
import { recordUnderStagedClaim } from '@/lib/papic-upload/staged-claim.server';
import { isR2Configured } from '@/lib/r2';
import { enforceRateLimit, rateLimited429 } from '@/lib/with-rate-limit';
import {
  PAPIC_SEAT_BURST,
  PAPIC_SEAT_BURST_WINDOW_S,
} from '@/lib/papic-capture-ceiling';
import { guestCaptureGate, GUEST_CAPTURE_GATE_COLUMNS } from '@/lib/papic-guest-window';
import { beforePapicFloor, papicCaptureFloor, papicMonthsSpan } from '@/lib/papic-window';
import { ingestToWall } from '@/lib/live-wall';
import { completeMissionWithShot, readMissionId } from '@/lib/papic-games';
import { papicCaptureCost } from '@/lib/papic-cameras';
import { papicEventPoolPreCheckExhausted } from '@/lib/papic-event-pool-gate';
import { resolveGuestOwnCamera } from '@/lib/papic-guest-own-camera';
import { enqueueDriveCopy, runDriveCopyBatch } from '@/lib/drive-copy';
import { screenCapture } from '@/lib/nsfw-screen';
import { clipWebKeyDistinct } from '@/lib/papic-display-ref';
import { capturedAtIso, parseCapturedAtMs } from '@/lib/papic-capture-minute';
import { CLIENT_CAPTURE_ID_FIELD, readClientCaptureId } from '@/lib/papic-client-capture-id';
import {
  eventKeepsFullRes,
  readCaptureIntents,
  screenTierBytes,
  settleCaptureIntents,
  signCaptureTierPut,
  discardPromoted,
  dropStagingObjects,
  newAttemptTag,
  probeMp4DurationMs,
  loadUploadedTiers,
  promoteTier,
  type IntentRow,
} from '@/lib/papic-upload-intents.server';
import { isCaptureTier, refHoldsTier, tiersFor, type CaptureTier } from '@/lib/papic-upload/tiers';
import { judgedShotInstant } from '@/lib/papic-upload/shot-time';
import { recordedClipNeedsRaw, webCopyPlayable } from '@/lib/papic-upload/mp4';
import { ownerTagMatches } from '@/lib/papic-upload/owner-tag.server';
import { maybeRunPapicUploadSweep } from '@/lib/papic-upload-sweep';
import { maybeRunPapicNsfwRescreen } from '@/lib/papic-nsfw-rescreen-sweep';
import { papicChapterCaptureDecision, readChapterId } from '@/lib/papic-chapter';
import { linkCaptureToChapter, papicChapterRefusal } from '@/lib/papic-chapter.server';
import { eventDaysOf, phoneShotOnEventDay } from '@/lib/papic-phone-uploads';
import { AFTER_THE_DAY_ADD_COLUMNS, addsStillTaken, afterTheDayAdds } from '@/lib/after-the-day-adds';
import { readGuestShareChoice } from '@/lib/papic-share-choice';

// 10-SECOND CLIP CAP — owner 2026-07-22 · §0. The route rejects a client that
// stamps a longer duration; the RPC ALSO clamps with LEAST(ms,10000).
const MAX_CLIP_MS = 10000;

/** WHO is shooting: the guest's pass (the capture route) or the staged row (a landed shot — lib/papic-upload/landed.server.ts). */
export type GuestSession = { guest_id: string; event_id: string };
type Admin = ReturnType<typeof createAdminClient>;

type CaptureRow = {
  capture_id: string;
  /** 📲 Guest upload v2: NULL for a camera shot; 'waiting' for a phone upload held for the couple's check. */
  phone_upload?: string | null;
  media_type: string | null;
  r2_object_key: string | null;
  poster_r2_key: string | null;
  display_r2_key: string | null;
  tile_r2_key: string | null;
  thumb_r2_key: string | null;
  clip_web_r2_key: string | null;
  moderation_state: string | null;
};

type Body = Record<string, unknown>;

const json = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status });

// ── WHEN may this guest shoot? (owner 2026-08-07) ──────────────────────────
// Default: the event day only. If the host pressed "let guests shoot now",
// the event's whole Papic window. Guests previously had NO time gate at all —
// the pass check asks only WHETHER the event has guest cameras, never WHEN —
// so someone who redeemed their invite months early could shoot into the
// couple's gallery on any random Tuesday.
//
// 🔑 THIS IS THE ENFORCEMENT. The guest page hides the camera too, but a page
// is a courtesy: this route is reachable directly and the RPC behind it checks
// ownership and quota, never time.
//
// ⚠ Asked for a NEW shot only (sign before record, and record). A piece that
// follows a shot we already accepted (attach, or a sign after record) is never
// refused because the day has since rolled over — that would strand the row
// with no display copy.
//
// 🕐 JUDGED BY THE SHUTTER, NOT BY ARRIVAL (review 2026-10-23, blocker 1): a
// shot taken inside the window and sent after it closed is IN the window
// (`judgedShotInstant`, lib/papic-upload/shot-time.ts — bounded by the server's
// clock, so a phone cannot claim tomorrow).
async function windowRefusal(session: GuestSession, admin: Admin, shotAtMs: number): Promise<NextResponse | null> {
  const { data: gateRow, error: gateErr } = await admin
    .from('events')
    .select(GUEST_CAPTURE_GATE_COLUMNS)
    .eq('event_id', session.event_id)
    .maybeSingle();
  if (gateErr) console.error('[supabase-error] lib/papic-upload/guest-lane.server.ts · from:events.select', gateErr);

  // ⚠ Supabase RESOLVES with { error }, it does not throw. A phantom column
  // here would return null and read exactly like "no event" — so an unreadable
  // row must not be treated as a refusal. Fail OPEN on a read failure: the
  // pass check and the quota still bound this, and silently refusing a guest
  // at a live wedding is the worse outcome.
  if (!gateErr && gateRow) {
    const gate = guestCaptureGate({
      earlyAllowed: gateRow.papic_guest_capture_early,
      eventDate: gateRow.event_date,
      eventDatePrecision: gateRow.event_date_precision,
      eventEndDate: gateRow.event_end_date,
      dateMode: gateRow.date_mode,
      dateMonths: gateRow.date_months,
      windowStart: gateRow.papic_window_start,
      windowEnd: gateRow.papic_window_end,
      nowMs: shotAtMs,
    });
    if (gate.state !== 'open') {
      return json(
        {
          error: gate.state === 'not_open_yet' ? 'guest_capture_not_open_yet' : 'guest_capture_closed',
          // The day the camera OPENS — the event day, or the six-month floor when the host opened it early (owner
          // 13 Dec 2026). The phone says "opens <day>" from this, so it names the gate's own day.
          eventDay: gate.opensDay ?? gate.eventDay,
        },
        403,
      );
    }
  }
  return null;
}

/** 📅 Refuse a shot taken before the six-month floor (`papicCaptureFloor`, the ONE resolver). null = let it through. */
async function floorRefusal(session: GuestSession, admin: Admin, shotAtMs: number): Promise<NextResponse | null> {
  const { data: row, error } = await admin.from('events').select('event_date, date_mode, date_months').eq('event_id', session.event_id).maybeSingle();
  if (error) console.error('[supabase-error] lib/papic-upload/guest-lane.server.ts · from:events.select(floor)', error);
  const eventDate = row?.event_date ?? papicMonthsSpan({ eventDate: null, dateMode: row?.date_mode, dateMonths: row?.date_months })?.first ?? null;
  if (error || !beforePapicFloor(eventDate, shotAtMs)) return null;
  return json({ error: 'guest_capture_not_open_yet', eventDay: papicCaptureFloor(eventDate)?.day ?? null }, 403);
}

// ── 📷 THE CHAPTER THE CAMERA SHOWED (owner 2026-11-01, "THE PAPIC CARD ON HOME SHOOTS INTO A CHAPTER") ──────
// A shot carries `chapter_id` when its camera showed one. The DATABASE answers whether THIS guest may shoot into it
// at THE SHUTTER (`papic_chapter_capture_refusal` — its window, its photo rule), BEFORE a credit moves:
//   yes                    → the chapter IS the time gate (a meeting before the day turns Papic on at its start)
//                            and the shot is linked to it once recorded;
//   no, camera open anyway → recorded event-wide (Unsorted), exactly as before chapters — a shot is never lost;
//   no, chapter was the only way in → refused with the chapter's reason (the phone keeps the shot).
// No `chapter_id` → the event-day gate alone, unchanged. `papicChapterCaptureDecision` (lib/papic-chapter.ts) is the
// one place that decides; held by lib/papic-chapter.test.ts and tests/db/papic-shoots-into-a-chapter.db.test.ts.
async function chapterGate(
  session: GuestSession,
  admin: Admin,
  body: Body,
  shotAtMs: number,
): Promise<{ res: NextResponse | null; into: string | null }> {
  // 📲 A photo added from the phone is asked of the window at ITS OWN taken-time (the event day it was admitted on —
  // `phoneUploadGate` ran first), not at a camera queue's 8-day bound: weeks after the day that bound reads "now", and
  // the closed camera would refuse the very photos the owner gave guests 30 days to add (20 Dec 2026).
  if (isPhoneUpload(body)) shotAtMs = phoneShotInstant(body);
  const chapterId = readChapterId(body.chapter_id);
  if (!chapterId) return { res: await windowRefusal(session, admin, shotAtMs), into: null };
  // 📅 THE SIX-MONTH FLOOR HOLDS A CHAPTER TOO (owner 13 Dec 2026: *"Papic can only run 6 months before the target event
  // date"*). A chapter can open the camera by itself (a meeting before the day), so it is asked here, before the
  // chapter's own answer. Fails open on a read failure, as `windowRefusal` does.
  const floorRes = await floorRefusal(session, admin, shotAtMs);
  if (floorRes) return { res: floorRes, into: null };
  const verdict = await papicChapterRefusal(admin, {
    blockId: chapterId,
    eventId: session.event_id,
    guestId: session.guest_id,
    atMs: shotAtMs,
  });
  const laneRes = verdict === null ? null : await windowRefusal(session, admin, shotAtMs);
  const decision = papicChapterCaptureDecision({ chapterId, verdict, laneOpen: laneRes === null });
  if (decision.kind === 'into') return { res: null, into: decision.blockId };
  if (decision.kind === 'refuse') {
    return { res: json({ error: decision.error }, decision.error === 'chapter_unread' ? 503 : 403), into: null };
  }
  return { res: laneRes, into: null };
}

// UGC moderation pre-checks (Apple 1.2 / Google Play UGC) — cheap reads that
// keep R2 free of objects we'd only reject. The capture RPC re-checks both
// authoritatively (it's the real gate).
async function moderationRefusal(session: GuestSession, admin: Admin): Promise<NextResponse | null> {
  const [{ data: blockRow }, { data: guestRow }] = await Promise.all([
    admin
      .from('event_blocked_users')
      .select('id')
      .eq('event_id', session.event_id)
      .eq('blocked_guest_id', session.guest_id)
      .maybeSingle(),
    admin.from('guests').select('ugc_terms_accepted_at').eq('guest_id', session.guest_id).maybeSingle(),
  ]);
  if (blockRow) return json({ status: 'blocked' }, 403);
  if (!guestRow?.ugc_terms_accepted_at) return json({ status: 'terms_required' }, 403);
  return null;
}

// ── PUT AWAY = the shutter stops (owner 2026-08-16) ────────────────────────
// Fails OPEN on an unreadable row — see the helper for why a read failure must
// never stop a live celebration's cameras.
//
// ── DOES THIS GUEST HOLD SHOTS THEY BOUGHT? (2026-08-02) ───────────────────
// A guest who bought their own shots has a camera of their own with a
// dedicated balance. Resolved here for the pre-check only: which ledger a shot
// is BOOKED against is decided inside the one-transaction record.
//
// ⚠ Gated on `dedicated > 0` and nothing else: a guest whose camera holds
// nothing of her own left draws the pot like everyone else.
async function creditRefusal(
  session: GuestSession,
  admin: Admin,
  cost: number,
): Promise<NextResponse | null> {
  if (!(await eventAcceptsNewCaptures(admin, session.event_id))) {
    return json({ status: 'event_put_away' }, 409);
  }
  const ownCamera = await resolveGuestOwnCamera(admin, session.event_id, session.guest_id);
  const spendOwn = (ownCamera?.dedicated ?? 0) > 0;
  // Skipped for a guest spending their OWN points: the shared pool being
  // empty is exactly the situation they bought their way out of.
  if (
    !spendOwn &&
    (await papicEventPoolPreCheckExhausted(admin, session.event_id, cost))
  ) {
    // ⬇ THE COUPLE ARE THE ONLY PEOPLE WHO CAN ACT ON THIS. Deduped inside;
    // after() so the refusal is not delayed.
    after(async () => {
      await tellTheCouplePapicPoolIsSpent(session.event_id);
    });
    return json({ status: 'camera_points_exhausted' }, 409);
  }
  return null;
}

// ── 📲 ADDED FROM THE PHONE'S GALLERY (guest upload v2 — owner 2026-11-13; rulings 2026-11-14, #7607) ───────────────
// A phone upload is an ordinary guest capture with three differences, all decided HERE (the sheet is a courtesy):
//   · it costs the UPLOAD price — `papicCaptureCost(kind, ms, 'upload')`, the camera price × PAPIC_UPLOAD_MULTIPLIER (= 1);
//   · it may only be a photo TAKEN on the event's day(s) — judged by the shot instant the phone read off the file
//     (`judgedShotInstant`, bounded by this server's clock), in Manila;
//   · the couple's `papic_uploads_open` must be on ("gate the write, not the button" — 20271170068924), and their
//     `papic_phone_uploads_held` decides whether the row is born shown ('live') or hidden until they check it
//     ('waiting' + hidden_at — the shipped Hide; hiding never refunds, which is ruling 4).
function isPhoneUpload(body: Body): boolean {
  return body.source === 'phone';
}

/**
 * 📲 The instant a PHONE UPLOAD is judged by: the file's own taken-time, however old (owner 20 Dec 2026 — the day's
 * photos go in for 30 days after it). A camera shot keeps the queue's bound (`judgedShotInstant`'s default); here the
 * event-day rule and the server-clocked 30 days in `phoneUploadGate` are what bound it. Never tomorrow, as ever.
 */
function phoneShotInstant(body: Body): number {
  return judgedShotInstant(body.captured_at_ms, Date.now(), Number.POSITIVE_INFINITY);
}

/** The capture's price: the camera price for a camera shot, the upload price for a phone upload. */
function shotCost(body: Body, mediaType: 'photo' | 'clip', durationMs: number | null): number {
  return papicCaptureCost(mediaType, durationMs, isPhoneUpload(body) ? 'upload' : 'camera');
}

/**
 * For a NEW phone upload: refused (uploads off · not the event day) or allowed, with whether it is held. Fails CLOSED
 * on an unreadable row — unlike the camera's window, nothing is lost: the file is still in the guest's gallery and the
 * phone keeps the queued copy (`kept`), so a refusal here costs a retry, never a photograph.
 */
async function phoneUploadGate(
  session: GuestSession,
  admin: Admin,
  shotAtMs: number,
): Promise<{ res: NextResponse | null; held: boolean }> {
  const { data, error } = await admin
    .from('events')
    .select(`${AFTER_THE_DAY_ADD_COLUMNS}, papic_uploads_open, papic_phone_uploads_held`)
    .eq('event_id', session.event_id)
    .maybeSingle();
  if (error || !data) {
    if (error) console.error('[supabase-error] lib/papic-upload/guest-lane.server.ts · from:events.select(phone upload)', error);
    return { res: json({ error: 'record_failed' }, 503), held: false };
  }
  const row = data as {
    event_date: string | null;
    event_date_precision: string | null;
    event_end_date: string | null;
    archived: boolean | null;
    papic_uploads_open: boolean | null;
    papic_phone_uploads_held: boolean | null;
  };
  if (row.papic_uploads_open === false) return { res: json({ error: 'uploads_closed' }, 403), held: false };
  // 📅 THIRTY DAYS AFTER THE DAY, THEN NO MORE (owner 20 Dec 2026: "yes give guests 30 days for phone photos"). Asked of
  // the SERVER's clock (Manila's day), never the file's — the ONE gate every door reads (lib/after-the-day-adds.ts).
  const adds = afterTheDayAdds({ eventDate: row.event_date, eventDatePrecision: row.event_date_precision, eventEndDate: row.event_end_date, archived: row.archived });
  if (!addsStillTaken(adds)) {
    return { res: json(adds.state === 'put_away' ? { status: 'event_put_away' } : { error: 'uploads_closed' }, adds.state === 'put_away' ? 409 : 403), held: false };
  }
  if (!phoneShotOnEventDay(shotAtMs, eventDaysOf(knownEventDay(row.event_date, row.event_date_precision), row.event_end_date))) {
    return { res: json({ error: 'not_event_day' }, 403), held: false };
  }
  return { res: null, held: row.papic_phone_uploads_held === true };
}

function parseDuration(body: Body): { ok: true; ms: number | null } | { ok: false } {
  const raw = body.duration_ms;
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number.parseInt(raw, 10) : NaN;
  if (!Number.isFinite(n) || n <= 0) return { ok: true, ms: null };
  if (n > MAX_CLIP_MS) return { ok: false };
  return { ok: true, ms: Math.round(n) };
}

/**
 * The tier's OPEN upload. A settled intent was already promoted and recorded —
 * a late re-PUT on its still-valid URL lands in staging and is never promoted
 * again (review 2026-10-23, major 3); the sweep removes it.
 */
function intentFor(intents: readonly IntentRow[], tier: CaptureTier): IntentRow | undefined {
  return intents.find((i) => i.tier === tier && i.settled_at === null);
}

type Loaded = Awaited<ReturnType<typeof loadUploadedTiers>>['loaded'][number];

/**
 * Read + check the pieces the phone says it uploaded, or a 409 naming the ones
 * it must PUT (again). Nothing is promoted here — the caller screens first.
 */
async function loadOrRedo(
  intents: readonly IntentRow[],
  tiers: readonly CaptureTier[],
): Promise<{ ok: true; byTier: Map<CaptureTier, Loaded> } | { ok: false; res: NextResponse }> {
  const missing = tiers.filter((t) => !intentFor(intents, t));
  if (missing.length > 0) {
    return { ok: false, res: json({ error: 'object_missing', missing }, 409) };
  }
  const { loaded, redo } = await loadUploadedTiers(tiers.map((t) => intentFor(intents, t)!));
  if (redo.length > 0) {
    return { ok: false, res: json({ error: 'object_rejected', missing: redo }, 409) };
  }
  return { ok: true, byTier: new Map(loaded.map((l) => [l.intent.tier, l])) };
}

/** Promote every loaded piece to its final key; answers tier → final ref. */
async function promoteAll(
  admin: Admin,
  byTier: Map<CaptureTier, Loaded>,
): Promise<Map<CaptureTier, string> | null> {
  try {
    // One attempt tag for this call: its copies are ITS OWN keys (major 3).
    const attempt = newAttemptTag();
    const out = new Map<CaptureTier, string>();
    for (const [tier, loaded] of byTier) out.set(tier, await promoteTier(admin, loaded, attempt));
    return out;
  } catch (err) {
    console.error('[papic-upload] promote failed', err instanceof Error ? err.message : err);
    return null;
  }
}

// ── sign ────────────────────────────────────────────────────────────────────
async function handleSign(
  session: GuestSession,
  admin: Admin,
  body: Body,
  clientCaptureId: string,
  mediaType: 'photo' | 'clip',
  prior: CaptureRow | null,
  opts: GuestLaneOptions,
): Promise<NextResponse> {
  const tier = body.tier;
  if (!isCaptureTier(tier) || !tiersFor(mediaType).includes(tier)) {
    return json({ error: 'bad_tier' }, 400);
  }
  const contentType = typeof body.content_type === 'string' ? body.content_type : '';
  const sizeBytes = typeof body.size_bytes === 'number' ? body.size_bytes : NaN;

  if (prior) {
    // A piece that FOLLOWS an accepted shot: no window, no credits — the shot
    // is already paid for. Only what is still missing on the row may be signed;
    // a piece the row already shows can never be overwritten (it was screened).
    if (tier === 'thumb' || tier === 'poster' || tier === 'clip_web') {
      return json({ status: 'ok', already: true });
    }
    if ((tier === 'tile' && prior.tile_r2_key) || (tier === 'display' && prior.display_r2_key)) {
      return json({ status: 'ok', already: true });
    }
    if (tier === 'original' || tier === 'clip_raw') {
      if (refHoldsTier(prior.r2_object_key, tier)) return json({ status: 'ok', already: true });
      // A clip whose web copy is not a verified playable MP4 always wants its raw
      // (Guard A, review 2026-10-23 major 5).
      const rawNeeded = tier === 'clip_raw' && (await rowNeedsRaw(prior));
      if (!rawNeeded && !(await eventKeepsFullRes(admin, session.event_id))) {
        return json({ error: 'full_not_wanted' }, 409);
      }
    }
  } else {
    if (tier === 'tile' || tier === 'display') {
      // Never before the record: these pieces attach to a row. (An ORIGINAL may
      // come first — that is a phone that could not make a thumbnail, and its
      // original is the record's piece; see phaseOf in lib/papic-upload/tiers.ts.)
      // 📲 The one exception is a background stage whose shot's RECORD phase is already staged
      // (lib/papic-upload/stage.server.ts): that stage ran every gate below, and the piece still only ever
      // attaches once the record lands. The web never sets it.
      if (!opts.recordStaged) return json({ error: 'not_recorded_yet' }, 409);
    } else {
      const duration = parseDuration(body);
      const refused =
        (isPhoneUpload(body)
          ? (await phoneUploadGate(session, admin, phoneShotInstant(body))).res
          : null) ??
        (await chapterGate(session, admin, body, judgedShotInstant(body.captured_at_ms, Date.now()))).res ??
        (await moderationRefusal(session, admin)) ??
        (await creditRefusal(session, admin, shotCost(body, mediaType, duration.ok ? duration.ms : null)));
      if (refused) return refused;
    }
  }

  const signed = await signCaptureTierPut(admin, {
    lane: 'guest',
    eventId: session.event_id,
    ownerId: session.guest_id,
    clientCaptureId,
    tier,
    contentType,
    sizeBytes,
    // The web's own sign: CAPTURE_PUT_TTL_SECONDS. A background stage only: APP_BACKGROUND_PUT_TTL_SECONDS.
    ttlSeconds: opts.putTtlSeconds,
  });
  if (!signed.ok) {
    return json({ error: signed.error }, signed.error === 'sign_failed' ? 503 : signed.error === 'too_large' ? 413 : 400);
  }
  return json({ status: 'ok', uploadUrl: signed.uploadUrl, expiresIn: signed.expiresInSeconds });
}

// ── record ──────────────────────────────────────────────────────────────────
/**
 * 🛡 Does a RECORDED clip still need its raw from the phone? Yes until the row
 * names a web copy the server itself has read as a real, playable MP4 — or while
 * the row names the raw already (nothing to ask). Guard A on the phone (review
 * 2026-10-23 major 5; 2026-10-24: the replayed-record answer asks the same
 * question, so a lost first answer cannot make the phone let go of the raw).
 */
async function rowNeedsRaw(prior: CaptureRow): Promise<boolean> {
  return recordedClipNeedsRaw(prior, (ref) => probeMp4DurationMs(ref, Number.MAX_SAFE_INTEGER));
}

/**
 * 🏆 A shot that carries a challenge (`mission_id`) counts it here, once its row exists. The answer says whether it was
 * counted; the shot is recorded either way. A body without one (every other shot, an older page) asks nothing.
 */
async function missionAnswer(
  session: GuestSession,
  admin: Admin,
  body: Body,
  captureId: string | null,
): Promise<{ missionDone?: boolean }> {
  const missionId = readMissionId(body.mission_id);
  if (!missionId || !captureId) return {};
  return { missionDone: await completeMissionWithShot(admin, { guestId: session.guest_id, missionId, captureId }) };
}

async function handleRecord(
  session: GuestSession,
  admin: Admin,
  body: Body,
  clientCaptureId: string,
  mediaType: 'photo' | 'clip',
  prior: CaptureRow | null,
): Promise<NextResponse> {
  // 🧹 Keep the upload sweep moving from the camera itself (at most hourly —
  // a claimed window), so a quiet admin console cannot stall it.
  after(() => maybeRunPapicUploadSweep());
  // 🔁 And the stuck-screen heal (at most every ~20 min, claimed): a shot whose first screen dropped stays hidden
  // from the live wall and the couple until it is re-screened, and on the day no one opens /admin.
  after(() => maybeRunPapicNsfwRescreen().catch(() => {}));
  // 🔁 THIS SHUTTER ALREADY LANDED. The phone never heard "saved" (the answer
  // was lost on bad signal) and sent the record again. Answer with the first
  // row — asked of the RPC with the same id, which replies `duplicate` with the
  // guest's current figures and charges nothing — BEFORE any booking. A
  // duplicate that races past this read is caught again inside the RPC's lock.
  if (prior?.capture_id) {
    const { data: again } = await admin.rpc('papic_record_guest_capture', {
      p_guest_id: session.guest_id,
      p_client_capture_id: clientCaptureId,
    });
    return json({
      ...((again ?? {}) as Record<string, unknown>),
      status: 'ok',
      duplicate: true,
      captureId: prior.capture_id,
      // The SAME answer the first record gave: keep-full-res OR a web copy not
      // (yet) verified playable — never the event's setting alone.
      wantFull: (await eventKeepsFullRes(admin, session.event_id)) || (await rowNeedsRaw(prior)),
      ...(await missionAnswer(session, admin, body, prior.capture_id)),
    });
  }

  const isClip = mediaType === 'clip';
  const duration = parseDuration(body);
  if (!duration.ok) return json({ error: 'too_long' }, 400);
  const durationMs = isClip ? duration.ms : null;

  const shotAtMs = judgedShotInstant(body.captured_at_ms, Date.now());
  // 📲 A phone upload: the couple's switch and the event day, before anything else is asked.
  const phone = isPhoneUpload(body) ? await phoneUploadGate(session, admin, phoneShotInstant(body)) : null;
  if (phone?.res) return phone.res;
  const held = phone?.held === true;
  const chapter = await chapterGate(session, admin, body, shotAtMs);
  const refusedEarly = chapter.res ?? (await moderationRefusal(session, admin));
  if (refusedEarly) return refusedEarly;

  // ⏱ THE SAME PER-CAMERA CEILING, on the guest door. Keyed on the guest, not
  // the event: 250 captures/second across an event is the product working; 12
  // from one phone is a loop. See PAPIC_SEAT_BURST for the reasoning.
  const burst = await enforceRateLimit('papic_guest_capture', session.guest_id, {
    limit: PAPIC_SEAT_BURST,
    windowSecs: PAPIC_SEAT_BURST_WINDOW_S,
  });
  if (!burst.ok) return rateLimited429(burst.retryAfterSecs);

  // The capture's point cost (1 photo · 7 clip) — the ONE currency the shared
  // event pool meters. An absent or unparseable duration falls to the top band.
  // 📲 A phone upload pays the upload price (× PAPIC_UPLOAD_MULTIPLIER, = 1 since 14 Dec 2026) — `shotCost`.
  const cost = papicCaptureCost(isClip ? 'clip' : 'photo', durationMs, isPhoneUpload(body) ? 'upload' : 'camera');
  const refused = await creditRefusal(session, admin, cost);
  if (refused) return refused;

  // ── WHAT LANDED ────────────────────────────────────────────────────────
  const intents = await readCaptureIntents(admin, session.guest_id, clientCaptureId);
  if (!intents) return json({ error: 'record_failed' }, 503);
  const playable: CaptureTier = intentFor(intents, 'clip_web') ? 'clip_web' : 'clip_raw';
  // A photo records with its thumbnail — or, from a phone that could not make
  // one, with its original (the server then makes the copies, as it always did).
  const photoFirst: CaptureTier = intentFor(intents, 'thumb') ? 'thumb' : 'original';
  const needed: CaptureTier[] = isClip ? ['poster', playable] : [photoFirst];
  const checked = await loadOrRedo(intents, needed);
  if (!checked.ok) return checked.res;
  // Written to the FINAL keys before the row exists — the row is born pointing
  // at copies no presigned URL can reach (lib/papic-upload/tiers.ts).
  const finals = await promoteAll(admin, checked.byTier);
  if (!finals) return json({ error: 'record_failed' }, 503);
  const objectTier: CaptureTier = isClip ? playable : photoFirst;
  const r2Ref = finals.get(objectTier)!;
  const posterRef = isClip ? finals.get('poster')! : null;
  const sizeOf = (t: CaptureTier) => checked.byTier.get(t)?.size ?? null;

  // GUEST public-sharing opt-in (Alaala orb gate · RA 10173 explicit consent).
  // 🔒 CAPPED BY THE SAVED ANSWER (owner 5 Dec 2026, "asked once"): the phone sends what the guest had chosen when the
  // shot was TAKEN, and an offline queue may replay it later — after the guest turned featuring off. So a shot is
  // featurable only when the phone asked for it AND the guest's saved answer is yes NOW (lib/papic-share-choice.ts).
  // Never answered, private, or a failed read → not featured. A seat camera sends false, so it is never read there.
  const sharePublicly =
    body.share_publicly === true && (await readGuestShareChoice(admin, session.guest_id)) === true;
  // 🏷 Did the PHONE burn the event's mark into the copies it sent (lib/papic-upload/prepare.ts)?
  // When it did not, the copies the server makes below carry it instead (owner 2026-10-24).
  const copiesMarked = body.copies_marked === true;

  // 🕐 THE SHUTTER — read on ingest, never asked and never surfaced (owner,
  // 2026-09-07). The camera stamps it at the grab and the queue replays it, so
  // a shot that spent six hours waiting for signal is still filed under the
  // minute it was taken rather than the minute it landed.
  const capturedAtIsoValue = capturedAtIso(parseCapturedAtMs(body.captured_at_ms));

  // Optional on-device face descriptors (mode_a only, best-effort). A
  // malformed field just disables auto-tag for this shot.
  let faceVectors: number[][] = [];
  if (Array.isArray(body.face_vectors)) {
    faceVectors = (body.face_vectors as unknown[]).filter(
      (v): v is number[] => Array.isArray(v) && v.length > 0 && v.every((n) => typeof n === 'number'),
    );
  }
  let subjectCenterX: number | null = null;
  let subjectCenterY: number | null = null;
  {
    const c = body.subject_center as { x?: unknown; y?: unknown } | null | undefined;
    const sx = Number(c?.x);
    const sy = Number(c?.y);
    if (c && Number.isFinite(sx) && Number.isFinite(sy) && sx >= 0 && sx <= 1 && sy >= 0 && sy <= 1) {
      subjectCenterX = sx;
      subjectCenterY = sy;
    }
  }

  // ── ONE CALL: BOOK THE POINTS AND WRITE THE ROW — OR NEITHER ─────────────
  // (20271276810836.) papic_record_guest_capture_and_spend books the shared
  // pot / the guest's own camera and writes the row inside one transaction: they
  // commit together or neither happens. A repeat of a shutter that already
  // landed books nothing at all.
  //
  // ⚠ NO SIGNATURE-FALLBACK LADDER, deliberately: deploy-prod applies migrations
  // BEFORE it triggers the deploy, and if the function were ever missing the
  // error below answers 500, which the phone's queue retries (keyed by the
  // shutter id, so the retry lands once).
  //
  // ⚠ SERVICE-ROLE ONLY — `admin` is the service-role client.
  const { data, error } = await admin.rpc('papic_record_guest_capture_and_spend', {
    p_guest_id: session.guest_id,
    p_r2_object_key: r2Ref,
    p_consent_to_public: sharePublicly,
    p_media_type: mediaType,
    p_duration_ms: durationMs,
    p_poster_r2_key: posterRef,
    p_points_cost: cost,
    p_captured_at: capturedAtIsoValue,
    p_client_capture_id: clientCaptureId,
  });
  const neededIntents = needed.map((t) => intentFor(intents, t)!);
  if (error) {
    // Nothing was spent: the transaction rolled back with the error.
    console.error('[supabase-error] lib/papic-upload/guest-lane.server.ts · rpc:papic_record_guest_capture_and_spend', error);
    // ⚠ UNCLEAR, not a refusal (review 2026-10-24, major 3): the database may
    // have committed the row and only the reply was lost. The promoted copies
    // STAY — the intent remembers them (final_ref); the phone's retry answers
    // `duplicate` against that row, and a copy no row names is removed by the
    // next attempt or the sweep (deleteFinalIfUnreferenced, never a named key).
    return json({ error: 'record_failed' }, 500);
  }

  const recordStatus = (data as { status?: string } | null)?.status;
  if (recordStatus === 'camera_points_exhausted') {
    // The authoritative refusal — the pot is short, so the couple is told.
    await discardPromoted(admin, neededIntents, finals);
    after(async () => {
      await tellTheCouplePapicPoolIsSpent(session.event_id);
    });
    return json({ status: 'camera_points_exhausted' }, 409);
  }
  const result = (data ?? {}) as {
    status?: string;
    total?: number;
    used?: number;
    remaining?: number;
    // Which limit refused, when `status` is `quota_exhausted`:
    // `guest_spend_ceiling` — the COUPLE's per-guest ceiling (migration
    // 20271184624871); `per_guest_credits` — the platform's own 150. What the
    // guest's SCREEN says is the thing that has to split, and this lets it.
    reason?: string;
    // The couple's ceiling on this guest in credits, or null when none binds.
    ceiling?: number | null;
  };
  if (result.status !== 'ok') {
    await discardPromoted(admin, neededIntents, finals);
    return json(result, result.status === 'quota_exhausted' ? 409 : 400);
  }
  // 🔁 A `duplicate` answer is a success that spent nothing.
  const recordDuplicate = (data as { duplicate?: boolean } | null)?.duplicate === true;

  let captureId: string | null =
    typeof (data as { capture_id?: unknown } | null)?.capture_id === 'string'
      ? (data as { capture_id: string }).capture_id
      : null;
  if (!captureId) {
    const { data: capRow } = await admin
      .from('papic_guest_captures')
      .select('capture_id')
      .eq('guest_id', session.guest_id)
      .eq('client_capture_id', clientCaptureId)
      .maybeSingle();
    captureId = (capRow?.capture_id as string | undefined) ?? null;
  }
  // 🛡 GUARD A ON THE PHONE (review 2026-10-23, major 5): a clip recorded with
  // its WEB COPY lets the phone forget the raw only when that web copy is a
  // real, playable MP4 — its own `mvhd` says how long it runs. Otherwise the
  // raw is wanted, whatever the event keeps.
  let webVerified = true;
  if (isClip && playable === 'clip_web') {
    const web = checked.byTier.get('clip_web');
    webVerified = webCopyPlayable(web ? await probeMp4DurationMs(web.intent.r2_ref, web.size) : null);
  }
  const wantFull = (await eventKeepsFullRes(admin, session.event_id)) || !webVerified;
  // 📷 Into the chapter the camera showed — the link's trigger asks the same refusal again (judged by the row's own
  // shutter). After the answer: a link that fails leaves the shot event-wide, never unrecorded.
  if (chapter.into && captureId) {
    const into = chapter.into;
    const cid = captureId;
    after(async () => {
      await linkCaptureToChapter(admin, into, { guestCaptureId: cid });
    });
  }
  if (recordDuplicate) {
    // Another attempt of this shutter won the race: the row points at ITS
    // copies, so this attempt's are nobody's (major 3).
    await discardPromoted(admin, neededIntents, finals);
    return json({ ...result, captureId, wantFull, ...(await missionAnswer(session, admin, body, captureId)) });
  }

  // The first piece's own columns: a photo's thumbnail IS its thumb_r2_key; a
  // clip's poster is its display still (lib/papic-derivatives.ts sets
  // display = poster for clips). Plus the dominant-face center (Tier-2 reframe).
  if (captureId) {
    const patch: Record<string, unknown> = isClip
      ? { display_r2_key: posterRef, display_bytes: sizeOf('poster') }
      : photoFirst === 'thumb'
        ? { thumb_r2_key: r2Ref, thumb_bytes: sizeOf('thumb') }
        : { orig_bytes: sizeOf('original') };
    if (subjectCenterX !== null && subjectCenterY !== null) {
      patch.subject_center_x = subjectCenterX;
      patch.subject_center_y = subjectCenterY;
    }
    // 📲 Marked, and — when the couple chose "After I check" — born HIDDEN, in this same write, before the screen
    // runs and before any surface (the wall included) is offered the row.
    if (phone) {
      patch.phone_upload = held ? 'waiting' : 'live';
      // 📅 Its taken date is its own (EXIF / the video's mvhd — the route admitted it on that date, as `captured_at`):
      // the album says so (owner 13 Dec 2026, migration 20271387412785). The trigger already copied the instant.
      patch.taken_at_source = 'exif';
      if (held) patch.hidden_at = new Date().toISOString();
    }
    const { error: patchErr } = await admin.from('papic_guest_captures').update(patch).eq('capture_id', captureId);
    if (patchErr) console.error('[supabase-error] lib/papic-upload/guest-lane.server.ts · from:papic_guest_captures.update(first piece)', patchErr);
  }
  await settleCaptureIntents(admin, neededIntents.map((i) => i.r2_ref));
  await dropStagingObjects(neededIntents);

  // Always-on NSFW screen (Apple 1.2 filter · corpus hard constraint) — run
  // BEFORE answering now that this call is off the shutter path (the phone's
  // queue makes it). screenCapture classifies the photo's thumbnail, or a
  // clip's poster (the video bytes are never classified); a classifier error
  // leaves the row 'unscreened' and every shared surface keeps it hidden until
  // the re-screen sweep (lib/papic-nsfw-rescreen-sweep.ts) heals it.
  await screenCapture({ table: 'papic_guest_captures', r2ObjectKey: r2Ref }).catch(() => {});

  after(async () => {
    // FACE auto-tag (best-effort) — match the on-device descriptors against the
    // event's CONSENTED enrollments. The small vectors never leave our server.
    if (captureId && faceVectors.length > 0) {
      try {
        const { autoTagCapture } = await import('@/lib/face-match');
        await autoTagCapture({
          eventId: session.event_id,
          sourceTable: 'papic_guest_captures',
          photoId: captureId,
          faceVectors,
        });
      } catch {
        // best-effort — face tagging never affects the saved photo
      }
    }
    if (!captureId) return;
    if (!isClip && photoFirst === 'thumb') return; // the display copy follows (attach)
    // Complete at record: a clip (poster + playable), or a photo that came with
    // its original only. The SERVER derivation — the fallback the phone's own
    // copies replaced — makes the stills, then the wall gate.
    try {
      const { generatePhotoDerivatives, generateClipThumb } = await import('@/lib/papic-derivatives');
      // 🏷 THE SAME MARK ON THE SERVER'S COPIES: a photo that came with its original
      // only (the phone made no copies), or a clip whose poster came unmarked.
      // Asked only here, on the fallback; a failed read is the Setnayan mark.
      const needsMark = isClip ? !copiesMarked : true;
      const { serverPhotoMarkFor } = await import('@/lib/papic-photo-mark.server');
      const mark = needsMark ? await serverPhotoMarkFor(admin, session.event_id) : null;
      if (isClip) {
        if (posterRef) await generateClipThumb(posterRef, 'papic_guest_captures', 'capture_id', captureId, { mark });
      } else {
        await generatePhotoDerivatives(r2Ref, 'papic_guest_captures', 'capture_id', captureId, { mark });
      }
    } catch {
      // best-effort — derivatives never break a capture
    }
    // 📲 A held phone upload never goes to the wall — the couple has not seen it yet.
    if (!held) await afterVisible(session, captureId);
  });
  if (isClip && (!wantFull || playable === 'clip_raw')) {
    await handOffToDrive(session, r2Ref, 'video/mp4', captureId);
  } else if (!isClip && photoFirst === 'original') {
    await handOffToDrive(session, r2Ref, 'image/jpeg', captureId);
  }

  return json({ ...result, captureId, wantFull, ...(await missionAnswer(session, admin, body, captureId)) });
}

/** FaceBlock bake, then the wall gate (the wall is an allowlist — only 'clean'). */
async function afterVisible(session: GuestSession, captureId: string): Promise<void> {
  try {
    // P2 FaceBlock bake sits between the screen and the wall gate: on a
    // FaceBlock event the ingest withholds un-baked rows. FAILS CLOSED.
    const { bakeFaceBlurForCapture } = await import('@/lib/face-blur');
    await bakeFaceBlurForCapture({ table: 'papic_guest_captures', sourceId: captureId });
    await ingestToWall('papic_guest_captures', captureId);
  } catch {
    // best-effort — the wall reconcile never blocks a capture
  }
  void session;
}

// Auto-sync this guest capture into the couple's Google Drive (Phase 2),
// cron-free: enqueue, then copy in the BACKGROUND. No-op until Drive is
// connected; best-effort; dedup is per drive_copy_artifacts.r2_object_key.
// Handed off ONCE, with the shot's final full copy (display, or the original).
async function handOffToDrive(session: GuestSession, r2Ref: string, mimeType: string, captureId: string | null): Promise<void> {
  try {
    // 🧼 Only a shot the screen PASSED leaves for the couple's Drive.
    if (!captureId) return;
    const { data: row } = await createAdminClient()
      .from('papic_guest_captures')
      .select('moderation_state')
      .eq('capture_id', captureId)
      .maybeSingle();
    if ((row as { moderation_state?: string } | null)?.moderation_state !== 'clean') return;
    await enqueueDriveCopy({
      eventId: session.event_id,
      artifactType: 'papic',
      files: [
        {
          r2ObjectKey: r2Ref,
          fileName: r2Ref.split('/').pop() || 'papic',
          mimeType,
          sourceTable: 'papic_photos',
        },
      ],
    });
    after(() => runDriveCopyBatch({ eventId: session.event_id }).catch(() => {}));
  } catch {
    // best-effort
  }
}

// ── attach ──────────────────────────────────────────────────────────────────
async function handleAttach(
  session: GuestSession,
  admin: Admin,
  body: Body,
  clientCaptureId: string,
  prior: CaptureRow | null,
): Promise<NextResponse> {
  if (!prior) return json({ error: 'not_recorded_yet' }, 409);
  const isClip = prior.media_type === 'clip';
  const asked = Array.isArray(body.tiers) ? (body.tiers as unknown[]).filter(isCaptureTier) : [];
  const allowed: CaptureTier[] = isClip ? ['clip_raw'] : ['tile', 'display', 'original'];
  const wanted = asked.filter((t) => allowed.includes(t));
  if (wanted.length === 0) return json({ error: 'bad_tier' }, 400);
  if (prior.moderation_state === 'nsfw_blocked') return json({ status: 'ok', blocked: true });
  // A piece the row ALREADY has is never written again (review 2026-10-23,
  // minor 8) — a replayed attach answers ok and changes nothing.
  const has = (t: CaptureTier) =>
    t === 'tile' ? !!prior.tile_r2_key : t === 'display' ? !!prior.display_r2_key : refHoldsTier(prior.r2_object_key, t);
  const tiers = wanted.filter((t) => !has(t));
  if (tiers.length === 0) return json({ status: 'ok', already: true });

  // The record's own screen must have RUN before more of this shot is accepted.
  // A classifier outage at record leaves the row 'unscreened' (hidden from every
  // other person); the phone's retry of this call is what heals it — and until
  // it does, the phone keeps the pieces and says it is still sending.
  if (prior.moderation_state === 'unscreened' && prior.r2_object_key) {
    await screenCapture({ table: 'papic_guest_captures', r2ObjectKey: prior.r2_object_key }).catch(() => {});
    const { data: again } = await admin
      .from('papic_guest_captures')
      .select('moderation_state')
      .eq('capture_id', prior.capture_id)
      .maybeSingle();
    const state = (again as { moderation_state?: string } | null)?.moderation_state;
    if (state === 'unscreened') return json({ error: 'screen_unavailable' }, 503);
    if (state === 'nsfw_blocked') return json({ status: 'ok', blocked: true });
  }

  const intents = await readCaptureIntents(admin, session.guest_id, clientCaptureId);
  if (!intents) return json({ error: 'attach_failed' }, 503);
  const checked = await loadOrRedo(intents, tiers);
  if (!checked.ok) return checked.res;

  // 🧼 SCREEN EVERY STILL BEFORE ITS KEY IS WRITTEN. A row's thumbnail was
  // screened at record; a display copy or an original is a DIFFERENT file and
  // could be a different picture. The bytes screened here are the bytes
  // promoted below — nothing points at a file that has not passed.
  for (const tier of tiers) {
    const loaded = checked.byTier.get(tier)!;
    if (!loaded.bytes) continue; // a clip's raw: video bytes are never classified
    const verdict = await screenTierBytes({
      subjectTable: 'papic_guest_captures',
      ref: loaded.intent.r2_ref,
      eventId: session.event_id,
      bytes: loaded.bytes,
    });
    if (verdict === 'error') return json({ error: 'screen_unavailable' }, 503);
    if (verdict === 'nsfw_blocked') {
      const { error: blockErr } = await admin
        .from('papic_guest_captures')
        .update({ moderation_state: 'nsfw_blocked' })
        .eq('capture_id', prior.capture_id)
        .in('moderation_state', ['unscreened', 'clean']);
      if (blockErr) {
        // The verdict did not land: answer so the phone retries — never "ok".
        console.error('[supabase-error] lib/papic-upload/guest-lane.server.ts · from:papic_guest_captures.update(blocked)', blockErr);
        return json({ error: 'persist_failed' }, 500);
      }
      await settleCaptureIntents(admin, tiers.map((t) => intentFor(intents, t)!.r2_ref));
      return json({ status: 'ok', blocked: true });
    }
  }
  const finals = await promoteAll(admin, checked.byTier);
  if (!finals) return json({ error: 'attach_failed' }, 503);
  const refOf = (t: CaptureTier) => finals.get(t)!;
  const sizeOf = (t: CaptureTier) => checked.byTier.get(t)?.size ?? null;

  const patch: Record<string, unknown> = {};
  if (tiers.includes('tile')) {
    patch.tile_r2_key = refOf('tile');
    patch.tile_bytes = sizeOf('tile');
  }
  if (tiers.includes('display')) {
    patch.display_r2_key = refOf('display');
    patch.display_bytes = sizeOf('display');
    // The row was born pointing at its thumbnail; the display copy is now the
    // photograph (unless an original already arrived).
    if (!prior.r2_object_key || prior.r2_object_key === prior.thumb_r2_key) {
      patch.r2_object_key = refOf('display');
    }
  }
  if (tiers.includes('original')) {
    patch.r2_object_key = refOf('original');
    patch.orig_bytes = sizeOf('original');
  }
  if (tiers.includes('clip_raw')) {
    // The web copy the row was born with becomes clip_web_r2_key; the raw is
    // the original. Never let the two be the same object (the poster trap).
    const web = prior.r2_object_key;
    const raw = refOf('clip_raw');
    if (!web || !clipWebKeyDistinct(web, { poster_r2_key: prior.poster_r2_key, display_r2_key: prior.display_r2_key, r2_object_key: raw })) {
      return json({ error: 'key_collision' }, 409);
    }
    patch.clip_web_r2_key = web;
    patch.clip_web_bytes = intentFor(intents, 'clip_web')?.size_bytes ?? null;
    patch.r2_object_key = raw;
  }

  // Compare-and-set on what this call read: a concurrent attach that got there
  // first wins, and THIS attempt's copies (its own keys) are discarded.
  let cas = admin
    .from('papic_guest_captures')
    .update(patch)
    .eq('capture_id', prior.capture_id)
    .eq('guest_id', session.guest_id)
    .eq('event_id', session.event_id);
  cas = prior.r2_object_key ? cas.eq('r2_object_key', prior.r2_object_key) : cas.is('r2_object_key', null);
  if (tiers.includes('tile')) cas = cas.is('tile_r2_key', null);
  if (tiers.includes('display')) cas = cas.is('display_r2_key', null);
  const { data: updated, error: updErr } = await cas.select('capture_id');
  if (updErr) {
    console.error('[supabase-error] lib/papic-upload/guest-lane.server.ts · from:papic_guest_captures.update(attach)', updErr);
    // ⚠ UNCLEAR, not a refusal (review 2026-10-24, major 3): the database may
    // have committed the row and only the reply was lost. The promoted copies
    // STAY — the intent remembers them (final_ref); the phone's retry answers
    // `duplicate` against that row, and a copy no row names is removed by the
    // next attempt or the sweep (deleteFinalIfUnreferenced, never a named key).
    return json({ error: 'persist_failed' }, 500);
  }
  if (!updated || updated.length === 0) {
    await discardPromoted(admin, tiers.map((t) => intentFor(intents, t)!), finals);
    return json({ status: 'ok', already: true });
  }
  await settleCaptureIntents(admin, tiers.map((t) => intentFor(intents, t)!.r2_ref));
  await dropStagingObjects(tiers.map((t) => intentFor(intents, t)!));

  const wantFull = await eventKeepsFullRes(admin, session.event_id);
  if (tiers.includes('display')) {
    const captureId = prior.capture_id;
    const displayRef = refOf('display');
    after(async () => {
      // Server derivation stays the FALLBACK: a phone that sent no tile gets one
      // made from the display copy.
      if (!tiers.includes('tile') && !prior.tile_r2_key) {
        try {
          const { generateTileDerivative } = await import('@/lib/papic-derivatives');
          await generateTileDerivative(displayRef, 'papic_guest_captures', 'capture_id', captureId);
        } catch {
          // best-effort
        }
      }
      // 📲 A phone upload still waiting for the couple's check never goes to the wall.
      if (prior.phone_upload !== 'waiting') await afterVisible(session, captureId);
    });
    if (!wantFull) await handOffToDrive(session, displayRef, 'image/webp', captureId);
  }
  if (tiers.includes('original')) await handOffToDrive(session, refOf('original'), 'image/jpeg', prior.capture_id);
  if (tiers.includes('clip_raw')) await handOffToDrive(session, refOf('clip_raw'), 'video/mp4', prior.capture_id);

  return json({ status: 'ok' });
}

/** What a caller other than the web may ask of the lane. The web's own calls pass nothing. */
export interface GuestLaneOptions {
  /** A background stage's longer URL life (APP_BACKGROUND_PUT_TTL_SECONDS). Omitted = CAPTURE_PUT_TTL_SECONDS. */
  putTtlSeconds?: number;
  /** A background stage of the display phase behind this shot's staged record (see handleSign). */
  recordStaged?: boolean;
  /**
   * The caller already holds this shot's staged claim (lib/papic-upload/staged-claim.server.ts): /api/papic/landed and
   * the upload sweep, and this lane calling itself under the claim. The web never passes it.
   */
  stagedClaimHeld?: boolean;
}

/**
 * 🔑 THE GUEST LANE'S ONE RECORD FUNCTION — sign, record and attach for one shot, after the caller has said WHO is
 * shooting. The capture route calls it with the guest's pass; /api/papic/landed and the upload sweep call it with the
 * identity a background stage wrote down (lib/papic-upload/landed.server.ts). Both reach the SAME checks, the same
 * one-transaction record and the same screen before anything is shown — there is no second recorder.
 */
export async function runGuestCaptureOp(session: GuestSession, body: Body, opts: GuestLaneOptions = {}): Promise<NextResponse> {
  // …and the shot's own guest: a shared phone now holding someone else's pass
  // answers `other_owner`, and the shot waits for its own camera.
  if (!ownerTagMatches(body.owner_tag, 'guest', session.guest_id, session.event_id)) {
    return json({ error: 'other_owner' }, 409);
  }

  const clientCaptureId = readClientCaptureId(body[CLIENT_CAPTURE_ID_FIELD]);
  if (!clientCaptureId) return json({ error: 'bad_request' }, 400);
  const mediaType = body.media_type === 'clip' ? 'clip' : 'photo';
  if (!isR2Configured()) {
    return NextResponse.json({ error: 'uploads_unavailable' }, { status: 503 });
  }
  // 🔒 ONE CLAIM: a record takes the shot's staged claim first, as the ping and the sweep do (a no-op for a shot that
  // was never staged), so the phone and /api/papic/landed never record one shot at the same moment.
  if (body.op === 'record' && !opts.stagedClaimHeld) {
    return recordUnderStagedClaim({ lane: 'guest', ownerId: session.guest_id, clientCaptureId }, () =>
      runGuestCaptureOp(session, body, { ...opts, stagedClaimHeld: true }),
    );
  }

  const admin = createAdminClient();
  const { data: priorRow, error: priorErr } = await admin
    .from('papic_guest_captures')
    .select('capture_id, media_type, r2_object_key, poster_r2_key, display_r2_key, tile_r2_key, thumb_r2_key, clip_web_r2_key, moderation_state, phone_upload')
    .eq('guest_id', session.guest_id)
    .eq('client_capture_id', clientCaptureId)
    .maybeSingle();
  if (priorErr) {
    console.error('[supabase-error] lib/papic-upload/guest-lane.server.ts · from:papic_guest_captures.select(client_capture_id)', priorErr);
    return json({ error: 'record_failed' }, 503);
  }
  const prior = (priorRow as CaptureRow | null) ?? null;

  switch (body.op) {
    case 'sign':
      return handleSign(session, admin, body, clientCaptureId, mediaType, prior, opts);
    case 'record':
      return handleRecord(session, admin, body, clientCaptureId, mediaType, prior);
    case 'attach':
      return handleAttach(session, admin, body, clientCaptureId, prior);
    default:
      return json({ error: 'bad_request' }, 400);
  }
}

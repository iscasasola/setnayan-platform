import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { dayReach } from '@/lib/vendor-role';
import { isVendorPapicCaptureEnabled } from '@/lib/vendor-dayof-flags';
import { runVendorCaptureOp, type VendorActor } from '@/lib/papic-upload/vendor-lane.server';
import { hasBackgroundSend } from '@/lib/papic-upload/background-send';
import { stageCapturePhase } from '@/lib/papic-upload/stage.server';

// POST /api/vendor/papic-capture
//
// The vendor ON-THE-DAY Papic capture lane (owner-locked 2026-07-18). A signed-in
// vendor working a booked event shoots photos (and, on Plus and up, ≤10s clips) into
// their OWN capture lane (public.vendor_papic_captures). validate → enforce the
// PLAN's event limit (owner 2026-11-23: Free · Verified 10 photos, no videos;
// Plus · Pro · Ultra no limit) and the shop's storage → the phone PUTs straight to R2 → insert the row
// under the vendor's RLS client (the insert policy is the hard booked/own-profile
// gate) → NSFW-screen.
//
// ── 🚫 NO FILE BYTES COME THROUGH HERE (2026-10-23) ─────────────────────────
// This lane took the photo as a multipart POST and PUT it to R2 itself — the
// same shape that answered 413 FUNCTION_PAYLOAD_TOO_LARGE on the guest lane in
// production (Vercel refuses request bodies over 4.5 MB before our code runs;
// a supplier's clip was allowed up to 25 MB). It now takes a small JSON body
// with three ops, exactly like /api/papic/guest-capture:
//   sign   — check the gate, the window, the consent and the budget, then mint
//            one presigned PUT for one piece of one shot (lib/papic-upload/).
//   record — the shot's first piece landed: check it, write the row ONCE per
//            shutter (client_capture_id, migration 20271285508020), screen it.
//   attach — a later piece (tile + display, the original) landed: check it,
//            SCREEN it, then write its key.
//
// ⚠️ THIS SURFACE IS LIVE. It is gated by isVendorPapicCaptureEnabled() (the
// admin Data Privacy control `vendor_papic_capture`), and that control has been
// **ACTIVE IN PRODUCTION SINCE 2026-07-16 04:51 UTC**, approved by the owner.
// A privacy control's state lives in the DATABASE; a comment describing it is
// a claim with an expiry date. Geo is never stored; the 10s clip cap is a
// product lock; NSFW is always-on.
//
// ⏱ AND THE LANE CLOSES WITH THE CELEBRATION — owner 2026-08-28: *"they get
// to use it until event day."* See THE WINDOW below.
//
// ── 📲 RECORD WHEN IT LANDS (app 1.1, PR 2) ────────────────────────────────
// The ops run in lib/papic-upload/vendor-lane.server.ts (`runVendorCaptureOp`), the ONE supplier recorder this route
// and the cookie-less /api/papic/landed share. A fourth op, `stage`, exists only for a build that announces
// `SetnayanBackgroundSend/1` (lib/papic-upload/background-send.ts): without it `stage` is an unknown op, as before.

export const runtime = 'nodejs';
// ⏱ Ends before a staged phase's lease runs out (PENDING_RECORD_LEASE_MS, 2 minutes; lib/papic-upload/staged-claim.ts):
// a recorder stalled past its lease could otherwise record beside the next holder. A literal, for Next to read.
export const maxDuration = 60;

const MAX_JSON_BYTES = 16_000;

type Body = Record<string, unknown>;
const json = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status });

export async function POST(req: Request) {
  // 1. Auth — the vendor is a signed-in Supabase user.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'no_session' }, { status: 401 });
  }

  // 2. Counsel gate — fail-closed. No capture surface runs until the DPO ruling.
  if (!(await isVendorPapicCaptureEnabled())) {
    return NextResponse.json({ error: 'disabled' }, { status: 403 });
  }

  // 🚫 JSON ONLY — see the header.
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return json({ error: 'bytes_not_accepted' }, 415);
  }
  let body: Body;
  try {
    const raw = await req.text();
    if (raw.length > MAX_JSON_BYTES) return json({ error: 'bad_request' }, 413);
    body = JSON.parse(raw) as Body;
    if (!body || typeof body !== 'object') throw new Error('shape');
  } catch {
    return json({ error: 'bad_request' }, 400);
  }

  const vendorProfileId = (await fetchOwnVendorProfile(supabase, user.id))?.vendor_profile_id ?? null;
  // Part of this is written with the server's rights: who may work this event's day is asked first.
  const eventId = typeof body.event_id === 'string' ? body.event_id.trim() : '';
  if (vendorProfileId && eventId && !(await dayReach(supabase, user.id, vendorProfileId, eventId))) return json({ error: 'not_allowed' }, 403);
  const actor: VendorActor = { resolveProfileId: async () => vendorProfileId, db: supabase };
  // 📲 A background stage — only for a build whose plugin can finish the send without the page.
  if (body.op === 'stage' && hasBackgroundSend(req.headers.get('user-agent'))) {
    if (!vendorProfileId) return json({ error: 'no_vendor' }, 403);
    return stageCapturePhase({
      lane: 'vendor',
      eventId,
      ownerId: vendorProfileId,
      actorUserId: user.id,
      body,
      sign: (signBody, opts) => runVendorCaptureOp(actor, signBody, opts),
    });
  }
  return runVendorCaptureOp(actor, body);
}

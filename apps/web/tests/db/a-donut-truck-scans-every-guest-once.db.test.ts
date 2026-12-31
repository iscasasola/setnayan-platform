/**
 * 🍩 THE DONUT TRUCK ON THE DAY: EVERY GUEST GETS ONE, WALKED IN SQL AS EACH PERSON, UNDER RLS
 * (owner, 13 Dec 2026, for the first real event on 18 Dec: "suppliers must be able to use the guest-QR scanner to claim
 * stubs … the truck's staff scan each guest's QR, and each guest gets exactly one donut").
 *
 * `a-self-added-supplier-scans-on-the-day.db.test.ts` walks the happy order (the couple records a payment, THEN
 * approves). This file walks what a real day throws at it:
 *
 *   1 · the couple APPROVES FIRST and records the payment AFTER. Their screens read Booked from the payment
 *       (`lib/booked-by-payment.ts`); the scanner and the day-of room read the stored status. Both must agree.
 *   2 · the truck's STAFF scan: a team member the shop switched on scans; the owner scanning the same guest is "already"; a PAUSED seat
 *       (`vendor_team_members.deactivated_at`, "not in the shop until it returns") is refused.
 *   3 · a day-of helper (the launcher's per-event grant) scans; once the grant is revoked, refused.
 *   4 · TWO suppliers on one event: each has its own count; a guest gets one of each; neither scans the other's service.
 *   5 · a lost answer (the phone sent it, the signal dropped, the offline queue sends it again): "already", one claim.
 *   6 · a guest QR from ANOTHER event: "not a guest", nothing written, no number spent.
 *   7 · a ROTATED QR: the old code is dead; the new code still knows the guest already had one. A removed guest: refused.
 *   8 · the couple sees the count (their own RLS); the supplier never reads the claim rows; another couple sees none.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

async function setAuthRole(role: string | null): Promise<void> {
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role ?? '']);
}
async function asOwner(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
  await setAuthRole(null);
}
async function asUser(uid: string): Promise<void> {
  await asOwner();
  await setAuthUid(db, uid);
  await setAuthRole('authenticated');
  await db.exec(`SET ROLE authenticated`);
}
async function asServer(): Promise<void> {
  await asOwner();
  await setAuthRole('service_role');
}
async function signUp(email: string, accountType: 'vendor' | 'customer'): Promise<string> {
  await asOwner();
  return (
    await db.query<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id`,
      [email, accountType],
    )
  ).rows[0]!.id;
}

const F = {
  host: '',
  otherHost: '',
  truck: '',
  staff: '',
  paused: '',
  helper: '',
  booth: '',
  eventId: '',
  otherEventId: '',
  rowId: '',
  linkToken: '',
  shop: '',
  boothShop: '',
  ask: '',
  cov: 0,
  boothCov: 0,
  guests: [] as { id: string; token: string }[],
  otherToken: '',
};

type Answer = { outcome?: string; number?: number; claimed?: number; total?: number };

async function scan(uid: string, token: string, cov = F.cov, eventId = F.eventId): Promise<Answer | string> {
  await asUser(uid);
  const r = await db
    .query<{ a: Answer }>(`SELECT public.supplier_scan_claim($1, $2, $3, 'supplier_qr') AS a`, [eventId, cov, token])
    .then(
      (x) => x.rows[0]!.a,
      (e: Error) => `refused: ${e.message}`,
    );
  await asOwner();
  return r;
}

function outcome(a: Answer | string): string {
  return typeof a === 'string' ? a : String(a.outcome);
}

async function claimRows(cov: number): Promise<number> {
  await asOwner();
  const r = await db.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM public.supplier_scan_claims WHERE event_id = $1 AND coverage_id = $2`,
    [F.eventId, cov],
  );
  return r.rows[0]!.n;
}

async function lastNumber(cov: number): Promise<number> {
  await asOwner();
  const r = await db.query<{ n: number }>(
    `SELECT COALESCE(MAX(last_number), 0)::int AS n FROM public.supplier_scan_counters WHERE event_id = $1 AND coverage_id = $2`,
    [F.eventId, cov],
  );
  return r.rows[0]!.n;
}

async function storedStatus(): Promise<string> {
  await asOwner();
  return (await db.query<{ s: string }>(`SELECT status::text AS s FROM public.event_vendors WHERE vendor_id = $1`, [F.rowId])).rows[0]!.s;
}

/** The guests' stubs (`event_claim_stub_services`, read by the server for each guest's Event Hub): the coverages listed. */
async function stubCoverages(): Promise<number[]> {
  await asServer();
  const r = await db.query<{ c: string }>(`SELECT coverage_id::text AS c FROM public.event_claim_stub_services($1)`, [F.eventId]);
  await asOwner();
  return r.rows.map((x) => Number(x.c));
}

/** `readApprovedClaimEventVendorIds`, statement for statement (service role) — copied from the self-added walk. */
async function arm4Rows(shop: string): Promise<string[]> {
  await asServer();
  const r = await db.query<{ v: string }>(
    `SELECT DISTINCT r.event_vendor_id AS v
       FROM public.event_access_requests r
      WHERE r.vendor_profile_id = $1 AND r.kind = 'claim' AND r.status = 'answered' AND r.decisions->>'access' = 'granted'
        AND EXISTS (SELECT 1 FROM public.vendor_event_unlocks u WHERE u.vendor_profile_id = $1 AND u.event_id = r.event_id)
        AND (r.requester_user_id IN (SELECT tm.user_id FROM public.vendor_team_members tm WHERE tm.vendor_profile_id = $1)
             OR r.requester_user_id = (SELECT vp.user_id FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = $1))
        AND EXISTS (SELECT 1 FROM public.vendor_invites i JOIN public.event_vendors rec ON rec.vendor_id = i.vendor_id
                     WHERE i.status = 'claimed' AND i.claimed_vendor_profile_id = $1
                       AND i.claimed_by_user_id = r.requester_user_id AND rec.event_id = r.event_id)
        AND EXISTS (SELECT 1 FROM public.event_vendors ev WHERE ev.vendor_id = r.event_vendor_id AND ev.marketplace_vendor_id = $1
                     AND ev.status::text = ANY (public.booked_event_vendor_statuses()) AND ev.archived_at IS NULL)`,
    [shop],
  );
  await asOwner();
  return r.rows.map((x) => x.v);
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  F.host = await signUp('host@donut-day.test', 'customer');
  F.otherHost = await signUp('other-host@donut-day.test', 'customer');
  F.truck = await signUp('truck@donut-day.test', 'vendor');
  F.staff = await signUp('staff@donut-day.test', 'vendor');
  F.paused = await signUp('paused@donut-day.test', 'vendor');
  F.helper = await signUp('helper@donut-day.test', 'customer');
  F.booth = await signUp('booth@donut-day.test', 'vendor');
  await asOwner();
  const mkEvent = async (name: string) =>
    (
      await db.query<{ e: string }>(
        `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision)
         VALUES ($1, 'wedding', 'catholic', 'banquet_hall', DATE '2099-12-18', 'day') RETURNING event_id AS e`,
        [name],
      )
    ).rows[0]!.e;
  F.eventId = await mkEvent('Sample Wedding');
  F.otherEventId = await mkEvent('Another Wedding');
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [F.eventId, F.host]);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [
    F.otherEventId,
    F.otherHost,
  ]);

  for (let i = 0; i < 5; i++) {
    F.guests.push(
      (
        await db.query<{ id: string; token: string }>(
          `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status)
           VALUES ($1, $2, 'Sample', 'bride', 'friends', 'attending') RETURNING guest_id AS id, qr_token AS token`,
          [F.eventId, `Guest${i}`],
        )
      ).rows[0]!,
    );
  }
  F.otherToken = (
    await db.query<{ t: string }>(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status)
       VALUES ($1, 'Elsewhere', 'Sample', 'bride', 'friends', 'attending') RETURNING qr_token AS t`,
      [F.otherEventId],
    )
  ).rows[0]!.t;

  // The couple adds the truck by hand and shares the link (their own session, RLS on).
  await asUser(F.host);
  const card = await db.query<{ id: string }>(
    `INSERT INTO public.event_manual_vendors (event_id, business_name, contact_person, contact_number)
     VALUES ($1, 'Sample Donut Truck', 'Tita Lorna', '09170000000') RETURNING manual_vendor_id AS id`,
    [F.eventId],
  );
  F.rowId = (
    await db.query<{ id: string }>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, manual_vendor_id, status, source)
       VALUES ($1, 'catering', 'Sample Donut Truck', $2, 'considering', 'host_manual') RETURNING vendor_id AS id`,
      [F.eventId, card.rows[0]!.id],
    )
  ).rows[0]!.id;
  F.linkToken = `donut-${Math.random().toString(36).slice(2)}`;
  await db.query(
    `INSERT INTO public.vendor_invites
       (vendor_id, invited_by_user_id, email, business_name, service_category, claim_token, status, source, expires_at)
     VALUES ($1, $2, NULL, 'Sample Donut Truck', 'catering', $3, 'pending', 'auto_share_link', now() + interval '90 days')`,
    [F.rowId, F.host, F.linkToken],
  );

  // The truck joins from the link: finalize's own steps (service role), then the shop-side unlock on its own session.
  await asServer();
  F.shop = (await db.query<{ s: string }>(`SELECT public.claim_ready_the_shop($1, $2) AS s`, [F.truck, F.linkToken])).rows[0]!.s;
  await db.query(
    `UPDATE public.vendor_invites SET status = 'claimed', claimed_at = now(), claimed_by_user_id = $2, claimed_vendor_profile_id = $3
      WHERE claim_token = $1 AND status = 'pending'`,
    [F.linkToken, F.truck, F.shop],
  );
  F.ask = (await db.query<{ a: string }>(`SELECT public.claim_ask_for_access($1, $2, $3) AS a`, [F.rowId, F.shop, F.truck])).rows[0]!.a;
  await asUser(F.truck);
  await db.query(`SELECT public.unlock_vendor_event_free($1, $2)`, [F.shop, F.eventId]);

  // The truck's one service, its scanner on (once per guest), set by the shop through its own RLS.
  await asOwner();
  F.cov = Number(
    (
      await db.query<{ id: string }>(
        `INSERT INTO public.vendor_coverages (vendor_profile_id, canonical_service) VALUES ($1, 'food_cart') RETURNING id`,
        [F.shop],
      )
    ).rows[0]!.id,
  );
  await asUser(F.truck);
  await db.query(`INSERT INTO public.supplier_scan_settings (coverage_id, enabled, mode) VALUES ($1, TRUE, 'once')`, [F.cov]);

  // The truck's staff: one live seat, one paused seat (a smaller plan, owner 21 Nov).
  await asOwner();
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'viewer')`, [F.shop, F.staff]);
  await db.query(
    `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, deactivated_at) VALUES ($1, $2, 'viewer', now())`,
    [F.shop, F.paused],
  );
});
after(async () => {
  await db?.close();
});

test('1 · the couple approves first, with no payment yet: Approve alone books it (migration 20271386296117, 13 Dec)', async () => {
  // Owner, via the controller (13 Dec): Approve must be enough for the day to work. The approval books a hand-added
  // record paid or not; the payment catch-up below stays for records approved before that change.
  await asServer();
  const ans = (
    await db.query<{ r: { granted: boolean; booked: boolean } }>(`SELECT public.answer_claim_access_request($1, $2, TRUE, '{}'::jsonb) AS r`, [
      F.ask,
      F.host,
    ])
  ).rows[0]!.r;
  await asOwner();
  assert.equal(ans.granted, true);
  assert.equal(ans.booked, true, 'Approve alone must book a hand-added record');
  assert.equal(await storedStatus(), 'contracted');
  assert.deepEqual(await arm4Rows(F.shop), [F.rowId], 'the day-of room does not admit the approved truck');
  assert.deepEqual(await stubCoverages(), [F.cov], 'the guests have no stub for the approved truck');
});

test('2 · the couple records the payment AFTER approving: booked everywhere, the room opens and the truck scans', async () => {
  await asUser(F.host);
  await db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, method) VALUES ($1, $2, 1000, 'GCash')`, [
    F.eventId,
    F.rowId,
  ]);
  await asOwner();
  // The couple's screens read Booked from the payment (lib/booked-by-payment.ts); the stored status must say the same,
  // because the day-of room (arm 4) and the scanner read the stored status.
  assert.equal(await storedStatus(), 'contracted', 'the couple sees Booked, the scanner sees not booked');
  assert.deepEqual(await arm4Rows(F.shop), [F.rowId], 'the day-of room does not admit the truck');
  // Each guest's Event Hub now shows the truck's stub ("To claim · Show your QR at the booth").
  assert.deepEqual(await stubCoverages(), [F.cov], 'the guests have no stub for the truck');
  const a = await scan(F.truck, F.guests[0]!.token);
  assert.equal(outcome(a), 'claimed', JSON.stringify(a));
  assert.equal(typeof a === 'object' && a.number, 1);
});

test('2b · a payment on a shop the couple found on Setnayan (not hand-added) never books it by itself', async () => {
  const foundOwner = await signUp('found@donut-day.test', 'vendor');
  await asServer();
  const foundShop = (
    await db.query<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, 'Sample Found Shop', 'Manila', ARRAY['photographer']::text[])
       ON CONFLICT (user_id) DO UPDATE SET business_name = 'Sample Found Shop' RETURNING vendor_profile_id AS v`,
      [foundOwner],
    )
  ).rows[0]!.v;
  await asOwner();
  const found = (
    await db.query<{ id: string }>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, source)
       VALUES ($1, 'photographer', 'Sample Found Shop', 'shortlisted', $2, 'marketplace') RETURNING vendor_id AS id`,
      [F.eventId, foundShop],
    )
  ).rows[0]!.id;
  await asUser(F.host);
  await db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, method) VALUES ($1, $2, 500, 'GCash')`, [
    F.eventId,
    found,
  ]);
  await asOwner();
  const s = (await db.query<{ s: string }>(`SELECT status::text AS s FROM public.event_vendors WHERE vendor_id = $1`, [found])).rows[0]!.s;
  assert.equal(s, 'shortlisted', 'a payment alone booked a Setnayan-found shop (only the lock handshake may)');
  await db.query(`DELETE FROM public.event_vendor_payments WHERE vendor_id = $1`, [found]);
  await db.query(`DELETE FROM public.event_vendors WHERE vendor_id = $1`, [found]);
});

test('3 · the truck’s staff scan: a seat switched on for the event claims; the owner scanning the same guest is "already"; a paused seat is refused', async () => {
  // A teammate scans once the shop switched them on for this event (Hub, Crew), which its owner can do for an event the
  // couple added by hand as for any other.
  assert.match(outcome(await scan(F.staff, F.guests[1]!.token)), /not_your_booking/);
  await asUser(F.truck);
  await db.query(
    `INSERT INTO public.vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id, granted_by) VALUES ($1, $2, $3, $4)`,
    [F.shop, F.eventId, F.staff, F.truck],
  );
  const s = await scan(F.staff, F.guests[1]!.token);
  assert.equal(outcome(s), 'claimed', JSON.stringify(s));
  assert.equal(typeof s === 'object' && s.number, 2);
  const again = await scan(F.truck, F.guests[1]!.token);
  assert.equal(outcome(again), 'already', JSON.stringify(again));
  assert.equal(typeof again === 'object' && again.number, 2, 'the owner sees the number the staff gave');

  const p = await scan(F.paused, F.guests[2]!.token);
  assert.match(outcome(p), /not_your_booking/, `a paused seat scanned: ${JSON.stringify(p)}`);
  await asUser(F.paused);
  const listed = await db.query(`SELECT * FROM public.supplier_scan_services($1)`, [F.eventId]);
  await asOwner();
  assert.equal(listed.rows.length, 0, 'a paused seat still sees the scanner');
  assert.equal(await lastNumber(F.cov), 2, 'a refused scan spent a number');
});

test('4 · a day-of helper with the shop’s grant scans; once the grant is revoked, refused', async () => {
  await asOwner();
  await db.query(
    `INSERT INTO public.vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id, granted_by) VALUES ($1, $2, $3, $4)`,
    [F.shop, F.eventId, F.helper, F.truck],
  );
  const h = await scan(F.helper, F.guests[2]!.token);
  assert.equal(outcome(h), 'claimed', JSON.stringify(h));
  assert.equal(typeof h === 'object' && h.number, 3);
  await asOwner();
  await db.query(`UPDATE public.vendor_event_access_grants SET revoked_at = now() WHERE grantee_user_id = $1`, [F.helper]);
  assert.match(outcome(await scan(F.helper, F.guests[3]!.token)), /not_your_booking/);
  // A grant for this event opens nothing at another event.
  assert.match(outcome(await scan(F.truck, F.otherToken, F.cov, F.otherEventId)), /not_your_booking/);
});

test('5 · two suppliers on one event: each has its own count, a guest gets one of each, neither scans the other’s', async () => {
  await asServer();
  F.boothShop = (
    await db.query<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, 'Sample Photo Booth', 'Manila', ARRAY['photo_video']::text[])
       ON CONFLICT (user_id) DO UPDATE SET business_name = 'Sample Photo Booth' RETURNING vendor_profile_id AS v`,
      [F.booth],
    )
  ).rows[0]!.v;
  await asOwner();
  // A booked row naming the booth (written as the database owner: the lock handshake is walked elsewhere).
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, source)
     VALUES ($1, 'photographer', 'Sample Photo Booth', 'contracted', $2, 'marketplace')`,
    [F.eventId, F.boothShop],
  );
  F.boothCov = Number(
    (
      await db.query<{ id: string }>(
        `INSERT INTO public.vendor_coverages (vendor_profile_id, canonical_service) VALUES ($1, 'photo_booth') RETURNING id`,
        [F.boothShop],
      )
    ).rows[0]!.id,
  );
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`, [
    F.boothShop,
    F.booth,
  ]);
  await asUser(F.booth);
  await db.query(`INSERT INTO public.supplier_scan_settings (coverage_id, enabled, mode) VALUES ($1, TRUE, 'once')`, [F.boothCov]);
  await asOwner();

  const b = await scan(F.booth, F.guests[0]!.token, F.boothCov);
  assert.equal(outcome(b), 'claimed', JSON.stringify(b));
  assert.equal(typeof b === 'object' && b.number, 1, 'the booth’s count starts at its own #1');
  assert.match(outcome(await scan(F.booth, F.guests[3]!.token, F.cov)), /not_your_booking/, 'the booth scanned on the truck’s service');
  assert.match(outcome(await scan(F.staff, F.guests[3]!.token, F.boothCov)), /not_your_booking/, 'truck staff scanned on the booth');
  assert.equal(await claimRows(F.cov), 3);
  assert.equal(await claimRows(F.boothCov), 1);

  // Each supplier's tally is its own.
  await asUser(F.truck);
  const t = (await db.query<{ t: { claimed: number; total: number } }>(`SELECT public.supplier_scan_tally($1, $2) AS t`, [F.eventId, F.cov])).rows[0]!.t;
  await asUser(F.booth);
  const tb = (await db.query<{ t: { claimed: number } }>(`SELECT public.supplier_scan_tally($1, $2) AS t`, [F.eventId, F.boothCov])).rows[0]!.t;
  await asOwner();
  assert.equal(t.claimed, 3);
  assert.equal(t.total, 5, 'of the five attending guests');
  assert.equal(tb.claimed, 1);
});

test('6 · a lost answer sent again by the offline queue: "already", one claim, no number spent', async () => {
  // The phone sent guest 3's scan, the signal dropped before the answer came back, so the queue kept it and sends it again.
  const first = await scan(F.truck, F.guests[3]!.token);
  assert.equal(outcome(first), 'claimed');
  const replayed = await scan(F.truck, F.guests[3]!.token);
  assert.equal(outcome(replayed), 'already', JSON.stringify(replayed));
  assert.equal(typeof replayed === 'object' && replayed.number, typeof first === 'object' ? first.number : -1);
  assert.equal(await claimRows(F.cov), 4, 'a replay wrote a second claim');
  assert.equal(await lastNumber(F.cov), 4, 'a replay spent a number');
});

test('7 · a guest QR from another event: not a guest here; nothing written, no number spent', async () => {
  const before = await lastNumber(F.cov);
  const a = await scan(F.truck, F.otherToken);
  assert.equal(outcome(a), 'not_guest', JSON.stringify(a));
  assert.equal(await claimRows(F.cov), 4);
  assert.equal(await lastNumber(F.cov), before);
});

test('8 · a rotated QR: the old code is dead, the new code still knows; a removed guest is refused', async () => {
  // Guest 0 already had a donut. The couple re-issues their pass.
  await asUser(F.host);
  const rot = (await db.query<{ r: { ok: boolean; qr_token: string } }>(`SELECT public.rotate_guest_qr_token($1) AS r`, [F.guests[0]!.id]))
    .rows[0]!.r;
  await asOwner();
  assert.equal(rot.ok, true, JSON.stringify(rot));
  assert.equal(outcome(await scan(F.truck, F.guests[0]!.token)), 'not_guest', 'the old pass still claims');
  const fresh = await scan(F.truck, rot.qr_token);
  assert.equal(outcome(fresh), 'already', 'a new pass gave a second donut');
  assert.equal(typeof fresh === 'object' && fresh.number, 1);

  // Guest 4 never claimed; their pass is re-issued before the truck sees them.
  await asUser(F.host);
  const rot4 = (await db.query<{ r: { ok: boolean; qr_token: string } }>(`SELECT public.rotate_guest_qr_token($1) AS r`, [F.guests[4]!.id]))
    .rows[0]!.r;
  await asOwner();
  assert.equal(outcome(await scan(F.truck, F.guests[4]!.token)), 'not_guest');
  const g4 = await scan(F.truck, rot4.qr_token);
  assert.equal(outcome(g4), 'claimed', JSON.stringify(g4));
  assert.equal(typeof g4 === 'object' && g4.number, 5);

  // A guest the couple removed from the list.
  await asOwner();
  const gone = (
    await db.query<{ t: string; id: string }>(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status)
       VALUES ($1, 'Removed', 'Sample', 'bride', 'friends', 'attending') RETURNING qr_token AS t, guest_id AS id`,
      [F.eventId],
    )
  ).rows[0]!;
  await db.query(`UPDATE public.guests SET deleted_at = now() WHERE guest_id = $1`, [gone.id]);
  assert.equal(outcome(await scan(F.truck, gone.t)), 'not_guest');
  assert.equal(await lastNumber(F.cov), 5);
});

test('9 · the couple sees the count; the supplier never reads the claim rows; another couple sees none', async () => {
  const count = async (uid: string) => {
    await asUser(uid);
    const r = await db.query<{ cov: string; n: number }>(
      `SELECT coverage_id::text AS cov, COUNT(*)::int AS n FROM public.supplier_scan_claims WHERE event_id = $1 GROUP BY coverage_id`,
      [F.eventId],
    );
    await asOwner();
    return Object.fromEntries(r.rows.map((x) => [x.cov, x.n]));
  };
  assert.deepEqual(await count(F.host), { [String(F.cov)]: 5, [String(F.boothCov)]: 1 });
  assert.deepEqual(await count(F.otherHost), {}, 'another couple read this event’s claims');
  assert.deepEqual(await count(F.truck), {}, 'a supplier read the claim rows (it sees counts only)');
  assert.deepEqual(await count(F.staff), {});
  // Every guest once, never twice, at the truck.
  await asOwner();
  const dup = await db.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM (SELECT guest_id FROM public.supplier_scan_claims WHERE event_id = $1 AND coverage_id = $2
      GROUP BY guest_id HAVING COUNT(*) > 1) d`,
    [F.eventId, F.cov],
  );
  assert.equal(dup.rows[0]!.n, 0);
});

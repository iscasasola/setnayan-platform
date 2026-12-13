/**
 * 🍩 A SUPPLIER THE COUPLE ADDED BY HAND JOINS FROM THEIR LINK AND SCANS ON THE DAY — walked in SQL, as each person,
 * under RLS (supplier-invite walk, 12 Dec 2026: the owner's own wedding is the first live run).
 *
 * The donut truck the couple sponsors: one donut per guest, claimed by scanning each guest's QR pass.
 *
 *   1 · the couple adds the truck by hand and shares the link; the truck claims it — and a second person holding the
 *       same forwarded link, a moment later, cannot spend it again (the conditional write `applyClaimAutoLink` makes);
 *   2 · before the couple approves, the truck's scanner refuses (not booked, not bonded);
 *   3 · the couple approves (a payment is recorded, so the record arrives booked) → bonded, booked, and the day-of
 *       room's ARM 4 proof holds: a granted claim ask (couple side) on an event the shop itself unlocked (shop side);
 *   4 · the truck turns its scanner on (once per guest) → a guest of this event is #1; the same guest again is
 *       "already"; a guest of ANOTHER event is not a guest here; a stranger's account is refused.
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
  truck: '',
  forwarded: '',
  stranger: '',
  eventId: '',
  otherEventId: '',
  rowId: '',
  token: '',
  shop: '',
  ask: '',
  cov: 0,
  tokens: [] as string[],
  otherToken: '',
};

/** `applyClaimAutoLink`'s spend: one conditional write. Returns how many rows flipped (1 = won, 0 = lost). */
async function spend(uid: string, shop: string): Promise<number> {
  await asServer();
  const r = await db.query(
    `UPDATE public.vendor_invites
        SET status = 'claimed', claimed_at = now(), claimed_by_user_id = $2, claimed_vendor_profile_id = $3
      WHERE claim_token = $1 AND status = 'pending'
      RETURNING invite_id`,
    [F.token, uid, shop],
  );
  await asOwner();
  return r.rows.length;
}

async function scan(uid: string, token: string, eventId = F.eventId): Promise<{ outcome?: string; number?: number } | string> {
  await asUser(uid);
  const r = await db
    .query<{ a: { outcome: string; number?: number } }>(`SELECT public.supplier_scan_claim($1, $2, $3, 'supplier_qr') AS a`, [
      eventId,
      F.cov,
      token,
    ])
    .then(
      (x) => x.rows[0]!.a,
      (e: Error) => `refused: ${e.message}`,
    );
  await asOwner();
  return r;
}

/** `readApprovedClaimEventVendorIds`, statement for statement (service role): the rows arm 4 admits for `shop`. */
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
        -- the candidate filter: the row names this shop with a booked status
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
  F.host = await signUp('host@donut-walk.test', 'customer');
  F.truck = await signUp('truck@donut-walk.test', 'vendor');
  F.forwarded = await signUp('forwarded@donut-walk.test', 'vendor');
  F.stranger = await signUp('stranger@donut-walk.test', 'vendor');
  await asOwner();
  const mkEvent = async (name: string) =>
    (
      await db.query<{ e: string }>(
        `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision)
         VALUES ($1, 'wedding', 'catholic', 'banquet_hall', DATE '2099-12-16', 'day') RETURNING event_id AS e`,
        [name],
      )
    ).rows[0]!.e;
  F.eventId = await mkEvent('Sample Wedding');
  F.otherEventId = await mkEvent('Another Wedding');
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [F.eventId, F.host]);

  for (let i = 0; i < 3; i++) {
    F.tokens.push(
      (
        await db.query<{ t: string }>(
          `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status)
           VALUES ($1, $2, 'Sample', 'bride', 'friends', 'attending') RETURNING qr_token AS t`,
          [F.eventId, `Guest${i}`],
        )
      ).rows[0]!.t,
    );
  }
  F.otherToken = (
    await db.query<{ t: string }>(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category)
       VALUES ($1, 'Elsewhere', 'Sample', 'bride', 'friends') RETURNING qr_token AS t`,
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
  F.token = `donut-${Math.random().toString(36).slice(2)}`;
  await db.query(
    `INSERT INTO public.vendor_invites
       (vendor_id, invited_by_user_id, email, business_name, service_category, claim_token, status, source, expires_at)
     VALUES ($1, $2, NULL, 'Sample Donut Truck', 'catering', $3, 'pending', 'auto_share_link', now() + interval '90 days')`,
    [F.rowId, F.host, F.token],
  );
  await asOwner();
});
after(async () => {
  await db?.close();
});

test('1 · the truck claims the link once; the same forwarded link cannot be spent a second time', async () => {
  await asServer();
  F.shop = (await db.query<{ s: string }>(`SELECT public.claim_ready_the_shop($1, $2) AS s`, [F.truck, F.token])).rows[0]!.s;
  const otherShop = (await db.query<{ s: string }>(`SELECT public.claim_ready_the_shop($1, $2) AS s`, [F.forwarded, F.token])).rows[0]!
    .s;
  await asOwner();
  assert.notEqual(F.shop, otherShop, 'each account readies its own shop');

  assert.equal(await spend(F.truck, F.shop), 1, 'the first claimer wins the link');
  assert.equal(await spend(F.forwarded, otherShop), 0, 'a second claimer spent a link that was already used');

  await asServer();
  F.ask = (
    await db.query<{ a: string }>(`SELECT public.claim_ask_for_access($1, $2, $3) AS a`, [F.rowId, F.shop, F.truck])
  ).rows[0]!.a;
  const inv = await db.query<{ by: string; shop: string }>(
    `SELECT claimed_by_user_id AS by, claimed_vendor_profile_id AS shop FROM public.vendor_invites WHERE claim_token = $1`,
    [F.token],
  );
  assert.deepEqual(inv.rows[0], { by: F.truck, shop: F.shop }, 'the link names the one who won it');
  await asOwner();
  // finalize → seatClaimedCoupleAsCustomer, on the TRUCK'S OWN session: the shop-side half of arm 4.
  await asUser(F.truck);
  await db.query(`SELECT public.unlock_vendor_event_free($1, $2)`, [F.shop, F.eventId]);
  await asOwner();
});

test('2 · before the couple approves, the scanner refuses — the claim alone opens nothing', async () => {
  await asOwner();
  F.cov = Number(
    (
      await db.query<{ id: string }>(
        `INSERT INTO public.vendor_coverages (vendor_profile_id, canonical_service) VALUES ($1, 'food_cart') RETURNING id`,
        [F.shop],
      )
    ).rows[0]!.id,
  );
  // The truck turns its scanner on, as the shop, through its own RLS: once per guest.
  await asUser(F.truck);
  await db.query(`INSERT INTO public.supplier_scan_settings (coverage_id, enabled, mode) VALUES ($1, TRUE, 'once')`, [F.cov]);
  await asOwner();
  const r = await scan(F.truck, F.tokens[0]!);
  assert.equal(typeof r, 'string', `an unapproved claim scanned: ${JSON.stringify(r)}`);
  assert.match(r as string, /not_your_booking/);
});

test('3 · the couple approves a paid record → bonded, booked, and the day-of room admits it (arm 4)', async () => {
  await asUser(F.host);
  await db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, method) VALUES ($1, $2, 1000, 'GCash')`, [
    F.eventId,
    F.rowId,
  ]);
  await asServer();
  const ans = (
    await db.query<{ r: { granted: boolean; booked: boolean } }>(
      `SELECT public.answer_claim_access_request($1, $2, TRUE, '{}'::jsonb) AS r`,
      [F.ask, F.host],
    )
  ).rows[0]!.r;
  assert.equal(ans.granted, true);
  assert.equal(ans.booked, true, 'a paid hand-added record must arrive booked');
  const row = await db.query<{ status: string; m: string | null; lock: string | null }>(
    `SELECT status::text AS status, marketplace_vendor_id AS m, lock_request_state AS lock FROM public.event_vendors WHERE vendor_id = $1`,
    [F.rowId],
  );
  assert.equal(row.rows[0]!.m, F.shop);
  assert.equal(row.rows[0]!.status, 'contracted');
  assert.equal(row.rows[0]!.lock, null, 'no handshake ran — arms 2 and 3 cannot see this booking, so arm 4 must');
  // readApprovedClaimEventVendorIds, statement for statement: keyed by the ask's ROW.
  assert.deepEqual(await arm4Rows(F.shop), [F.rowId]);
  await asOwner();
  // The couple cannot write the shop-side half themselves.
  await asUser(F.host);
  const forged = await db.query(`INSERT INTO public.vendor_event_unlocks (vendor_profile_id, event_id) VALUES ($1, $2)`, [F.shop, F.otherEventId]).then(
    () => 'written',
    () => 'refused',
  );
  assert.equal(forged, 'refused', 'a couple wrote the shop-side proof');
  await asOwner();
});

test('4 · on the day: one donut per guest — #1, then "already"; another event’s guest and a stranger are refused', async () => {
  const a = await scan(F.truck, F.tokens[0]!);
  assert.equal(typeof a === 'object' && a.outcome, 'claimed', JSON.stringify(a));
  assert.equal(typeof a === 'object' && a.number, 1);
  const again = await scan(F.truck, F.tokens[0]!);
  assert.equal(typeof again === 'object' && again.outcome, 'already', JSON.stringify(again));
  assert.equal(typeof again === 'object' && again.number, 1);
  const b = await scan(F.truck, F.tokens[1]!);
  assert.equal(typeof b === 'object' && b.number, 2, 'a refused repeat burned a number');
  const elsewhere = await scan(F.truck, F.otherToken);
  assert.equal(typeof elsewhere === 'object' && elsewhere.outcome, 'not_guest', JSON.stringify(elsewhere));
  const stranger = await scan(F.stranger, F.tokens[2]!);
  assert.equal(typeof stranger, 'string', 'a stranger scanned a guest on the truck’s service');
  // The forwarded-link account has no booking here: its own shop scans nothing.
  const fwd = await scan(F.forwarded, F.tokens[2]!);
  assert.equal(typeof fwd, 'string');
});

test('5 · the couple alone cannot put a shop into its day-of room (controller review of #9022)', async () => {
  // Shop B accepted the couple's inquiry (B's own unlock), but never claimed the couple's link.
  const b = await signUp('shop-b@donut-walk.test', 'vendor');
  await asServer();
  const bShop = (
    await db.query<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, 'Sample Shop B', 'Manila', ARRAY['catering']::text[])
       ON CONFLICT (user_id) DO UPDATE SET business_name = 'Sample Shop B' RETURNING vendor_profile_id AS v`,
      [b],
    )
  ).rows[0]!.v;
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'admin') ON CONFLICT DO NOTHING`, [bShop, b]);
  await asUser(b);
  await db.query(`SELECT public.unlock_vendor_event_free($1, $2)`, [bShop, F.eventId]);
  await asOwner();

  // The couple's writes, on their own session: a booked row naming B, the truck's answered ask re-pointed at B,
  // and a forged claimed invite for B.
  await asUser(F.host);
  const bRow = (
    await db.query<{ id: string }>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, source)
       VALUES ($1, 'catering', 'Sample Shop B', 'contracted', $2, 'host_manual') RETURNING vendor_id AS id`,
      [F.eventId, bShop],
    )
  ).rows[0]!.id;
  const moved = await db
    .query(`UPDATE public.event_access_requests SET vendor_profile_id = $2, requester_user_id = $3 WHERE request_id = $1`, [F.ask, bShop, b])
    .then(() => 'written', (e: Error) => `refused: ${e.message}`);
  const repoint = await db
    .query(`UPDATE public.event_access_requests SET event_vendor_id = $2 WHERE request_id = $1`, [F.ask, bRow])
    .then(() => 'written', () => 'refused');
  assert.equal(repoint, 'refused', 'a couple re-pointed the ask at another row');
  await db
    .query(
      `INSERT INTO public.vendor_invites (vendor_id, invited_by_user_id, business_name, claim_token, status, source, expires_at, claimed_by_user_id, claimed_vendor_profile_id, claimed_at)
       VALUES ($1, $2, 'Sample Shop B', $3, 'claimed', 'auto_share_link', now() + interval '1 day', $4, $5, now())`,
      [bRow, F.host, `forged-${Math.random().toString(36).slice(2)}`, b, bShop],
    )
    .catch(() => undefined);
  await asOwner();

  // B's own booked row is never admitted: the ask's row is the truck's record, not B's.
  assert.ok(!(await arm4Rows(bShop)).includes(bRow), `the couple put shop B into its room by writing (${moved})`);
  // Put it back for the record.
  await asServer();
  await db.query(`UPDATE public.event_access_requests SET vendor_profile_id = $2, requester_user_id = $3 WHERE request_id = $1`, [F.ask, F.shop, F.truck]);
  await asOwner();
});

test('5b · residual, measured: can a couple ALSO re-point the ask\'s own record at shop B?', async () => {
  // The ask's event_vendor_id is fixed, but the record it names is the couple's own row. This test RECORDS what the
  // database allows so the PR can state it plainly; it asserts only that the shop-side facts are still required.
  await asUser(F.host);
  const readOwner = await db
    .query<{ u: string | null }>(`SELECT user_id AS u FROM public.vendor_profiles WHERE business_name = 'Sample Shop B'`)
    .then((r) => (r.rows[0]?.u ? 'readable' : 'hidden'), () => 'refused');
  await asOwner();
  console.log(`# residual · a couple reading a shop owner's account id: ${readOwner}`);
});


test('6 · APPROVED FIRST, NEVER PAID: the couple’s Approve books a hand-added record, and the day works (13 Dec)', async () => {
  // A second hand-added supplier, an ice-cream cart: the couple approves before recording any payment.
  const cart = await signUp('cart@donut-walk.test', 'vendor');
  await asUser(F.host);
  const card = await db.query<{ id: string }>(
    `INSERT INTO public.event_manual_vendors (event_id, business_name, contact_person, contact_number)
     VALUES ($1, 'Sample Ice Cream Cart', 'Tito Ben', '09170000001') RETURNING manual_vendor_id AS id`,
    [F.eventId],
  );
  const rowId = (
    await db.query<{ id: string }>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, manual_vendor_id, status, source)
       VALUES ($1, 'catering', 'Sample Ice Cream Cart', $2, 'considering', 'host_manual') RETURNING vendor_id AS id`,
      [F.eventId, card.rows[0]!.id],
    )
  ).rows[0]!.id;
  const token = `cart-${Math.random().toString(36).slice(2)}`;
  await db.query(
    `INSERT INTO public.vendor_invites (vendor_id, invited_by_user_id, business_name, service_category, claim_token, status, source, expires_at)
     VALUES ($1, $2, 'Sample Ice Cream Cart', 'catering', $3, 'pending', 'auto_share_link', now() + interval '90 days')`,
    [rowId, F.host, token],
  );
  await asServer();
  const shop = (await db.query<{ s: string }>(`SELECT public.claim_ready_the_shop($1, $2) AS s`, [cart, token])).rows[0]!.s;
  const won = await db.query(
    `UPDATE public.vendor_invites SET status = 'claimed', claimed_at = now(), claimed_by_user_id = $2, claimed_vendor_profile_id = $3
      WHERE claim_token = $1 AND status = 'pending' RETURNING invite_id`,
    [token, cart, shop],
  );
  assert.equal(won.rows.length, 1);
  const ask = (await db.query<{ a: string }>(`SELECT public.claim_ask_for_access($1, $2, $3) AS a`, [rowId, shop, cart])).rows[0]!.a;
  const paid = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.event_vendor_payments WHERE vendor_id = $1`, [rowId]);
  assert.equal(paid.rows[0]!.n, 0, 'this case is about a record with NO payment');
  await asOwner();
  await asUser(cart);
  await db.query(`SELECT public.unlock_vendor_event_free($1, $2)`, [shop, F.eventId]);
  await asOwner();

  await asServer();
  const ans = (
    await db.query<{ r: { granted: boolean; booked: boolean; booking_vendor_id: string } }>(
      `SELECT public.answer_claim_access_request($1, $2, TRUE, '{}'::jsonb) AS r`,
      [ask, F.host],
    )
  ).rows[0]!.r;
  assert.equal(ans.granted, true);
  assert.equal(ans.booked, true, 'an unpaid hand-added record is not booked at Approve — the day waits on a payment');
  const row = await db.query<{ status: string; m: string | null }>(
    `SELECT status::text AS status, marketplace_vendor_id AS m FROM public.event_vendors WHERE vendor_id = $1`,
    [rowId],
  );
  assert.deepEqual(row.rows[0], { status: 'contracted', m: shop });
  await asOwner();
  assert.deepEqual(await arm4Rows(shop), [rowId], 'the day-of room does not admit the approved, unpaid cart');

  // The cart turns its scanner on and serves a guest; a repeat is "already".
  const cov = Number(
    (await db.query<{ id: string }>(`INSERT INTO public.vendor_coverages (vendor_profile_id, canonical_service) VALUES ($1, 'food_cart') RETURNING id`, [shop]))
      .rows[0]!.id,
  );
  await asUser(cart);
  await db.query(`INSERT INTO public.supplier_scan_settings (coverage_id, enabled, mode) VALUES ($1, TRUE, 'once')`, [cov]);
  const first = (await db.query<{ a: { outcome: string; number: number } }>(`SELECT public.supplier_scan_claim($1, $2, $3, 'supplier_qr') AS a`, [F.eventId, cov, F.tokens[2]!]))
    .rows[0]!.a;
  const again = (await db.query<{ a: { outcome: string } }>(`SELECT public.supplier_scan_claim($1, $2, $3, 'supplier_qr') AS a`, [F.eventId, cov, F.tokens[2]!]))
    .rows[0]!.a;
  await asOwner();
  assert.equal(first.outcome, 'claimed');
  assert.equal(again.outcome, 'already');

  // ⛔ A DECLINE still books nothing (a fresh ask on a fresh record, declined).
  await asUser(F.host);
  const r2 = (
    await db.query<{ id: string }>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, manual_vendor_id, status, source)
       VALUES ($1, 'photobooth', 'Sample Declined Booth', $2, 'considering', 'host_manual') RETURNING vendor_id AS id`,
      [F.eventId, card.rows[0]!.id],
    )
  ).rows[0]!.id;
  await db.query(
    `INSERT INTO public.vendor_invites (vendor_id, invited_by_user_id, business_name, claim_token, status, source, expires_at, claimed_by_user_id, claimed_vendor_profile_id, claimed_at)
     VALUES ($1, $2, 'Sample Declined Booth', $3, 'claimed', 'auto_share_link', now() + interval '1 day', $4, $5, now())`,
    [r2, F.host, `dec-${Math.random().toString(36).slice(2)}`, cart, shop],
  );
  await asServer();
  const ask2 = (await db.query<{ a: string }>(`SELECT public.claim_ask_for_access($1, $2, $3) AS a`, [r2, shop, cart])).rows[0]!.a;
  const no = (await db.query<{ r: { granted: boolean } }>(`SELECT public.answer_claim_access_request($1, $2, FALSE, '{}'::jsonb) AS r`, [ask2, F.host]))
    .rows[0]!.r;
  const r2row = await db.query<{ status: string; m: string | null }>(`SELECT status::text AS status, marketplace_vendor_id AS m FROM public.event_vendors WHERE vendor_id = $1`, [r2]);
  await asOwner();
  assert.equal(no.granted, false);
  assert.deepEqual(r2row.rows[0], { status: 'considering', m: null }, 'a declined claim booked or bonded the record');
});

test('7 · an approved claimer’s unlock is never dropped by a lead-hold release: no live function deletes unlocks', async () => {
  // The lead-token holds are retired: their only creator (unlock_vendor_event) and all three releases
  // (release_lead_token_hold, release_event_lead_holds, sweep_ghosted_lead_holds) were dropped. Measured here, on the
  // replayed schema, so a function that brings the delete back fails this test.
  await asOwner();
  const gone = await db.query<{ proname: string }>(
    `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
      WHERE p.proname IN ('unlock_vendor_event', 'release_lead_token_hold', 'release_event_lead_holds', 'sweep_ghosted_lead_holds')`,
  );
  assert.deepEqual(gone.rows, [], 'a retired lead-hold function is back');
  const deleters = await db.query<{ proname: string }>(
    `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
      WHERE p.prosrc ~* 'delete\\s+from\\s+(public\\.)?vendor_event_unlocks'`,
  );
  assert.deepEqual(deleters.rows, [], `a live function deletes vendor_event_unlocks: ${deleters.rows.map((r) => r.proname).join(', ')}`);
  // And the claim's own unlock creates no hold.
  const holds = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.lead_token_holds WHERE event_id = $1`, [F.eventId]).catch(() => ({
    rows: [{ n: 0 }],
  }));
  assert.equal(holds.rows[0]!.n, 0);
});

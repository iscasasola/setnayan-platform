/**
 * 🎟 A GUEST SEES THE STUBS THEY CAN CLAIM — asserted against the DATABASE (migration 20271381536499; owner 2026-12-07
 * "OK all" on `qr_ticket_and_event_day_2026-12-07_fable.html`: "whichever scanner they choose, [each guest] gets virtual
 * claim stubs").
 *
 *   1 · the guests' list is every BOOKED service with its scanner ON — a booking that names its services admits only
 *       those, a booking that names none admits the shop's every service; a shop only being considered, and a scanner
 *       switched off, are not on it. Each row carries its mode, its shop and its booking (for the schedule's end time),
 *       and the shop's own logo with its saved crop (owner 2026-12-08, tickets drawing: the stub wears the logo) — a
 *       shop with none answers NULL, and the stub draws the service's icon (owner answer 5).
 *   2 · server only: anon and a signed-in person cannot call it, nor the rule it asks.
 *   3 · the supplier's scanner answers exactly as before — the rule moved, it was not changed: the booked shop's own
 *       service → its shop; the service the booking did not name, a stranger, a shop only considered → NULL.
 *   4 · ✍ the supplier's one line (owner 2026-12-08, `supplier_scan_settings.stub_line`): the shop writes its own
 *       service's line through the scanner's own RLS; a stranger's write touches nothing; the CHECK holds it to one
 *       stub line (1–23 characters after trimming — what fits at 320 px), and blank is refused (empty is NULL); the
 *       guests' list carries it, and NULL where none is written.
 *
 * Sabotage (recorded in the PR): drop `AND s.enabled` → 1 red; return NULL for `stub_line` → 4 red; widen the CHECK
 * to 24 → 4 red; return NULL for `logo_url` → 1 red; GRANT the list to authenticated → 2 red; make
 * `supplier_scan_shop_for` skip its caller check → 3 red.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];

async function asUser(uid: string | null, role: 'authenticated' | 'anon' = 'authenticated'): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
  await db.exec(`SET ROLE ${role}`);
}
async function asOwner(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
}
async function asService(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'service_role', false)`);
  await db.exec(`SET ROLE service_role`);
}

const F = {
  eventId: '',
  booth: '',
  boothVp: '',
  boothCov: 0,
  mirrorCov: 0,
  souvenirVp: '',
  souvenirCov: 0,
  foodCov: 0,
  offCov: 0,
  considered: '',
  consideredCov: 0,
  stranger: '',
  boothBooking: '',
  souvenirBooking: '',
};

type Stub = {
  coverage_id: string;
  canonical_service: string;
  mode: string;
  vendor_profile_id: string;
  shop_name: string | null;
  event_vendor_id: string | null;
  logo_url: string | null;
  logo_focal_x: number | null;
  logo_focal_y: number | null;
  logo_zoom: number | null;
  stub_line: string | null;
};

async function stubs(): Promise<Stub[]> {
  await asService();
  try {
    return (await db.query<Stub>(`SELECT * FROM public.event_claim_stub_services($1)`, [F.eventId])).rows;
  } finally {
    await asOwner();
  }
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await asOwner();
  const mkUser = async (email: string): Promise<string> =>
    (
      await db.query<{ id: string }>(
        `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
        [email],
      )
    ).rows[0]!.id;
  F.booth = await mkUser('booth@stubs.test');
  const souvenir = await mkUser('souvenir@stubs.test');
  F.considered = await mkUser('considered@stubs.test');
  F.stranger = await mkUser('stranger@stubs.test');

  F.eventId = (
    await db.query<{ event_id: string }>(
      `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision)
       VALUES ('Sample Wedding','wedding','catholic','banquet_hall', DATE '2099-12-18', 'day') RETURNING event_id`,
    )
  ).rows[0]!.event_id;

  const profile = async (uid: string, name: string, cat: string): Promise<string> =>
    (
      await db.query<{ vendor_profile_id: string }>(
        `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
         VALUES ($1,$2,'Manila',ARRAY[$3]::text[],'verified', NOW(), 'verified') RETURNING vendor_profile_id`,
        [uid, name, cat],
      )
    ).rows[0]!.vendor_profile_id;
  const coverage = async (vp: string, canonical: string): Promise<number> =>
    Number(
      (
        await db.query<{ id: string }>(
          `INSERT INTO public.vendor_coverages (vendor_profile_id, canonical_service) VALUES ($1,$2) RETURNING id`,
          [vp, canonical],
        )
      ).rows[0]!.id,
    );
  F.boothVp = await profile(F.booth, 'Sample Booth', 'photo_booth');
  F.boothCov = await coverage(F.boothVp, 'photo_booth');
  // The booth has a logo with a saved crop; the souvenir shop has none.
  await db.query(`UPDATE public.vendor_profiles SET logo_url = $2, logo_focal_x = 40, logo_focal_y = 60, logo_zoom = 120 WHERE vendor_profile_id = $1`, [
    F.boothVp,
    'vendors/booth/logo.png',
  ]);
  F.mirrorCov = await coverage(F.boothVp, 'mirror_booth');
  F.souvenirVp = await profile(souvenir, 'Sample Souvenirs', 'souvenirs_giveaways');
  F.souvenirCov = await coverage(F.souvenirVp, 'souvenirs_giveaways');
  F.foodCov = await coverage(F.souvenirVp, 'food_cart');
  F.offCov = await coverage(F.souvenirVp, 'photo_prints');
  const consideredVp = await profile(F.considered, 'Sample Considered', 'photo_booth');
  F.consideredCov = await coverage(consideredVp, 'photo_booth');

  // The booth's booking names ONE service card (photo_booth); its mirror booth was not booked.
  const card = (
    await db.query<{ vendor_service_id: string }>(
      `INSERT INTO public.vendor_services (vendor_profile_id, category, starting_price_php, is_active, primary_photo_r2_key, coverage_id)
       VALUES ($1,'photo_booth',10000,FALSE,'samples/booth.jpg',$2) RETURNING vendor_service_id`,
      [F.boothVp, F.boothCov],
    )
  ).rows[0]!.vendor_service_id;
  F.boothBooking = (
    await db.query<{ vendor_id: string }>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id, requested_service_ids)
       VALUES ($1,'photobooth','Sample Booth','contracted',10000,$2,ARRAY[$3]::uuid[]) RETURNING vendor_id`,
      [F.eventId, F.boothVp, card],
    )
  ).rows[0]!.vendor_id;
  // The souvenir shop's booking names no services — every service of the shop is admitted.
  F.souvenirBooking = (
    await db.query<{ vendor_id: string }>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id)
       VALUES ($1,'gifts_and_giveaways','Sample Souvenirs','deposit_paid',5000,$2) RETURNING vendor_id`,
      [F.eventId, F.souvenirVp],
    )
  ).rows[0]!.vendor_id;
  // Only being considered: not booked.
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id)
     VALUES ($1,'photobooth','Sample Considered','considering',10000,$2)`,
    [F.eventId, consideredVp],
  );

  // Each shop sets its own scanners, through its own RLS. The prints scanner is switched OFF.
  for (const [uid, cov, enabled, mode] of [
    [F.booth, F.boothCov, true, 'unlimited'],
    [F.booth, F.mirrorCov, true, 'once'],
    [souvenir, F.souvenirCov, true, 'once'],
    [souvenir, F.foodCov, true, 'once'],
    [souvenir, F.offCov, false, 'ordered_received'],
    [F.considered, F.consideredCov, true, 'once'],
  ] as const) {
    await asUser(uid);
    await db.query(`INSERT INTO public.supplier_scan_settings (coverage_id, enabled, mode) VALUES ($1, $2, $3)`, [cov, enabled, mode]);
  }
  await asOwner();
});

after(async () => {
  await replay?.db.close();
});

test('1 · every booked service with its scanner on — its mode, shop and booking; nothing considered, nothing off', async () => {
  const rows = await stubs();
  const byCov = new Map(rows.map((r) => [Number(r.coverage_id), r]));
  assert.deepEqual(
    [...byCov.keys()].sort((a, b) => a - b),
    [F.boothCov, F.souvenirCov, F.foodCov].sort((a, b) => a - b),
    'the list is the booked services with the scanner on: not the mirror booth the booking did not name, not the prints switched off, not the shop only considered',
  );
  assert.equal(byCov.get(F.boothCov)!.mode, 'unlimited');
  assert.equal(byCov.get(F.boothCov)!.vendor_profile_id, F.boothVp);
  assert.equal(byCov.get(F.boothCov)!.shop_name, 'Sample Booth', 'the shop’s name rides along (one read for the stub)');
  assert.equal(byCov.get(F.boothCov)!.event_vendor_id, F.boothBooking, 'the booking rides along, for the schedule’s end time');
  assert.equal(byCov.get(F.souvenirCov)!.canonical_service, 'souvenirs_giveaways');
  assert.equal(byCov.get(F.foodCov)!.event_vendor_id, F.souvenirBooking);
  const booth = byCov.get(F.boothCov)!;
  assert.deepEqual(
    [booth.logo_url, booth.logo_focal_x, booth.logo_focal_y, booth.logo_zoom],
    ['vendors/booth/logo.png', 40, 60, 120],
    'the shop’s own logo and its saved crop ride along — the stub wears it (one read)',
  );
  assert.equal(byCov.get(F.souvenirCov)!.logo_url, null, 'a shop with no logo answers NULL — the stub draws the service’s icon');
});

test('2 · server only: anon and a signed-in person cannot call the list, nor the rule it asks', async () => {
  for (const [uid, role] of [
    [null, 'anon'],
    [F.booth, 'authenticated'],
  ] as const) {
    await asUser(uid, role);
    await assert.rejects(db.query(`SELECT * FROM public.event_claim_stub_services($1)`, [F.eventId]), /permission denied/i, `${role} read the guests' list`);
    await asUser(uid, role);
    await assert.rejects(
      db.query(`SELECT public.supplier_scan_service_booked($1, $2)`, [F.eventId, F.boothCov]),
      /permission denied/i,
      `${role} called the internal rule`,
    );
  }
  await asOwner();
});

test('3 · the supplier’s scanner answers as before — the rule moved, it did not change', async () => {
  const shopFor = async (uid: string, cov: number): Promise<string | null> => {
    await asUser(uid);
    try {
      return (await db.query<{ v: string | null }>(`SELECT public.supplier_scan_shop_for($1, $2) AS v`, [F.eventId, cov])).rows[0]!.v;
    } finally {
      await asOwner();
    }
  };
  assert.equal(await shopFor(F.booth, F.boothCov), F.boothVp, 'the booked shop’s booked service');
  assert.equal(await shopFor(F.booth, F.mirrorCov), null, 'a service the booking did not name');
  assert.equal(await shopFor(F.stranger, F.boothCov), null, 'a stranger is not the shop');
  assert.equal(await shopFor(F.considered, F.consideredCov), null, 'a shop only considered is not booked');
});

test('4 · ✍ the supplier’s one line: the shop writes its own, a stranger nothing; one stub line at most; the list carries it', async () => {
  const update = async (uid: string, cov: number, line: string | null): Promise<number> => {
    await asUser(uid);
    try {
      return (await db.query(`UPDATE public.supplier_scan_settings SET stub_line = $2 WHERE coverage_id = $1`, [cov, line])).affectedRows ?? 0;
    } finally {
      await asOwner();
    }
  };
  assert.equal(await update(F.booth, F.boothCov, 'Slow-mo spins to keep'), 1, 'the shop writes its own service’s line, through the scanner’s own RLS');
  assert.equal(await update(F.stranger, F.boothCov, 'Not my booth at all'), 0, 'a stranger’s write touches nothing');
  const twentyThree = 'x'.repeat(23);
  assert.equal(await update(F.booth, F.mirrorCov, twentyThree), 1, '23 characters — what fits on one line at 320 px — is kept');
  await asUser(F.booth);
  await assert.rejects(
    db.query(`UPDATE public.supplier_scan_settings SET stub_line = $2 WHERE coverage_id = $1`, [F.mirrorCov, 'x'.repeat(24)]),
    /supplier_scan_settings_stub_line_check/,
    'a 24th character is refused by the CHECK',
  );
  await asUser(F.booth);
  await assert.rejects(
    db.query(`UPDATE public.supplier_scan_settings SET stub_line = $2 WHERE coverage_id = $1`, [F.mirrorCov, '   ']),
    /supplier_scan_settings_stub_line_check/,
    'a blank line is refused — no line is NULL',
  );
  await asOwner();
  assert.equal(await update(F.booth, F.mirrorCov, null), 1, 'cleared to NULL');

  const byCov = new Map((await stubs()).map((r) => [Number(r.coverage_id), r]));
  assert.equal(byCov.get(F.boothCov)!.stub_line, 'Slow-mo spins to keep', 'the guests’ list carries the line (one read)');
  assert.equal(byCov.get(F.souvenirCov)!.stub_line, null, 'none written: NULL, and the stub draws nothing');
  await asOwner();
  const kept = (await db.query<{ stub_line: string | null }>(`SELECT stub_line FROM public.supplier_scan_settings WHERE coverage_id = $1`, [F.boothCov])).rows[0]!;
  assert.equal(kept.stub_line, 'Slow-mo spins to keep', 'the stranger’s write did not land');
});

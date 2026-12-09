/**
 * 🔎 THE SCANNER'S FIND BY NAME — asserted against the DATABASE (migration 20271383235140; fault B2, owner 9 Dec 2026
 * "Yes, add it", name rule "First name + last initial", short code "No, name search only").
 *
 *   1 · the booked shop finds THIS event's guests by first name: guest id + first name + last INITIAL, nothing else —
 *       no last name, no QR token, no contact column;
 *   2 · "Ana R" narrows by the last name's start; a last name alone finds nobody (a plain supplier cannot probe
 *       surnames); the typed words are text, never a LIKE pattern;
 *   3 · fewer than 2 characters is refused; at most 10 rows;
 *   4 · scope: another event's guest is never found and is 'not_guest' when claimed by id; a shop not booked, a
 *       stranger, another shop's service and a scanner switched off are refused, exactly as a scan is; anon cannot call
 *       either, and supplier_scan_find's grants mirror supplier_scan_claim's;
 *   5 · a picked guest is claimed through the SAME claim: the same number sequence, the same claim row (method
 *       supplier_manual), "already" with the same number on a repeat — by name or by QR;
 *   6 · a souvenir service writes the couple's souvenir record with method supplier_manual;
 *   7 · a made-up id or garbage is 'not_guest' and burns no number.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];

async function asUser(uid: string): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
}
async function asOwner(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
}

const F = {
  eventId: '',
  otherEventId: '',
  booth: '',
  boothCov: 0,
  boothCov2: 0,
  souvenir: '',
  souvenirCov: 0,
  unbooked: '',
  unbookedCov: 0,
  stranger: '',
  ana: { id: '', token: '' },
  andres: { id: '', token: '' },
  bea: { id: '', token: '' },
  elsewhere: '',
};

type Found = { found_guest_id: string; found_first_name: string | null; found_last_initial: string | null };
type Answer = { outcome: string; number?: number | null; claimed?: number | null; total?: number | null };

async function find(uid: string, cov: number, q: string, eventId = F.eventId): Promise<Found[]> {
  await asUser(uid);
  return (await db.query<Found>(`SELECT * FROM public.supplier_scan_find($1, $2, $3)`, [eventId, cov, q])).rows;
}
async function claim(uid: string, cov: number, token: string, method: string): Promise<Answer> {
  await asUser(uid);
  return (await db.query<{ a: Answer }>(`SELECT public.supplier_scan_claim($1, $2, $3, $4) AS a`, [F.eventId, cov, token, method]))
    .rows[0]!.a;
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
  F.booth = await mkUser('booth@find.test');
  F.souvenir = await mkUser('souvenir@find.test');
  F.unbooked = await mkUser('unbooked@find.test');
  F.stranger = await mkUser('stranger@find.test');

  const mkEvent = async (name: string) =>
    (
      await db.query<{ event_id: string }>(
        `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision)
         VALUES ($1,'wedding','catholic','banquet_hall', DATE '2099-12-18', 'day') RETURNING event_id`,
        [name],
      )
    ).rows[0]!.event_id;
  F.eventId = await mkEvent('Sample Wedding');
  F.otherEventId = await mkEvent('Another Wedding');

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
  const boothVp = await profile(F.booth, 'Sample Booth', 'photo_booth');
  F.boothCov = await coverage(boothVp, 'photo_booth');
  F.boothCov2 = await coverage(boothVp, 'mirror_booth');
  const souvenirVp = await profile(F.souvenir, 'Sample Souvenirs', 'souvenirs_giveaways');
  F.souvenirCov = await coverage(souvenirVp, 'souvenirs_giveaways');
  const unbookedVp = await profile(F.unbooked, 'Sample Unbooked', 'photo_booth');
  F.unbookedCov = await coverage(unbookedVp, 'photo_booth');

  const card = (
    await db.query<{ vendor_service_id: string }>(
      `INSERT INTO public.vendor_services (vendor_profile_id, category, starting_price_php, is_active, primary_photo_r2_key, coverage_id)
       VALUES ($1,'photo_booth',10000,FALSE,'samples/booth.jpg',$2) RETURNING vendor_service_id`,
      [boothVp, F.boothCov],
    )
  ).rows[0]!.vendor_service_id;
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id, requested_service_ids)
     VALUES ($1,'photobooth','Sample Booth','contracted',10000,$2,ARRAY[$3]::uuid[])`,
    [F.eventId, boothVp, card],
  );
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id)
     VALUES ($1,'gifts_and_giveaways','Sample Souvenirs','deposit_paid',5000,$2)`,
    [F.eventId, souvenirVp],
  );
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id)
     VALUES ($1,'photobooth','Sample Unbooked','considering',10000,$2)`,
    [F.eventId, unbookedVp],
  );

  const guest = async (eventId: string, first: string, last: string) =>
    (
      await db.query<{ guest_id: string; qr_token: string }>(
        `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status)
         VALUES ($1,$2,$3,'bride','friends','attending') RETURNING guest_id, qr_token`,
        [eventId, first, last],
      )
    ).rows[0]!;
  const a = await guest(F.eventId, 'Ana', 'Reyes');
  F.ana = { id: a.guest_id, token: a.qr_token };
  const n = await guest(F.eventId, 'Andres', 'Santos');
  F.andres = { id: n.guest_id, token: n.qr_token };
  const b = await guest(F.eventId, 'Bea', 'Ramos');
  F.bea = { id: b.guest_id, token: b.qr_token };
  // Twelve more "Zed"s for the cap.
  for (let i = 0; i < 12; i++) await guest(F.eventId, `Zed${String(i).padStart(2, '0')}`, 'Cruz');
  // Another event's Ana.
  F.elsewhere = (await guest(F.otherEventId, 'Ana', 'Elsewhere')).guest_id;

  for (const [uid, cov] of [
    [F.booth, F.boothCov],
    [F.booth, F.boothCov2],
    [F.souvenir, F.souvenirCov],
    [F.unbooked, F.unbookedCov],
  ] as const) {
    await asUser(uid);
    await db.query(`INSERT INTO public.supplier_scan_settings (coverage_id, enabled, mode) VALUES ($1, TRUE, 'once')`, [cov]);
  }
  await asOwner();
});

after(async () => {
  await replay?.db.close();
});

test('1 · the booked shop finds this event’s guests by first name — id, first name and last initial only', async () => {
  const rows = await find(F.booth, F.boothCov, 'an');
  assert.deepEqual(
    rows.map((r) => [r.found_first_name, r.found_last_initial]),
    [
      ['Ana', 'R'],
      ['Andres', 'S'],
    ],
  );
  assert.equal(rows[0]!.found_guest_id, F.ana.id);
  // The row's shape IS the rule: no last name, no QR token, no contact column can ride along.
  assert.deepEqual(Object.keys(rows[0]!).sort(), ['found_first_name', 'found_guest_id', 'found_last_initial']);
  assert.ok(!JSON.stringify(rows).includes('Reyes'), 'the last name crossed');
  assert.ok(!JSON.stringify(rows).includes(F.ana.token), 'the QR token crossed');
});

test('2 · "Ana R" narrows by the last name’s start; a last name alone finds nobody; the words are text, not a pattern', async () => {
  assert.deepEqual((await find(F.booth, F.boothCov, '  ana   r ')).map((r) => r.found_guest_id), [F.ana.id]);
  assert.deepEqual(await find(F.booth, F.boothCov, 'Reyes'), [], 'a surname alone must not be searchable');
  assert.deepEqual((await find(F.booth, F.boothCov, 'a s')).map((r) => r.found_guest_id), [F.andres.id], 'first name’s start + last name’s start');
  assert.deepEqual(await find(F.booth, F.boothCov, 'reyes ana'), [], 'the first word is the first name, never the surname');
  assert.deepEqual(await find(F.booth, F.boothCov, '%%'), [], 'a % is a character, not a wildcard');
  assert.deepEqual(await find(F.booth, F.boothCov, '__'), [], 'an _ is a character, not a wildcard');
});

test('3 · fewer than 2 characters is refused; at most 10 rows', async () => {
  await assert.rejects(find(F.booth, F.boothCov, 'a'), /short_query/);
  await assert.rejects(find(F.booth, F.boothCov, '   '), /short_query/);
  const zeds = await find(F.booth, F.boothCov, 'zed');
  assert.equal(zeds.length, 10);
  assert.equal(zeds[0]!.found_first_name, 'Zed00', 'in name order');
});

test('4 · scope: never another event’s guest; the scan’s own refusals; grants mirror the claim’s', async () => {
  const anas = await find(F.booth, F.boothCov, 'ana');
  assert.ok(!anas.some((r) => r.found_guest_id === F.elsewhere), 'another event’s guest was found');
  assert.deepEqual(await claim(F.booth, F.boothCov, F.elsewhere, 'supplier_manual'), { outcome: 'not_guest' });

  await assert.rejects(find(F.unbooked, F.unbookedCov, 'ana'), /not_your_booking/, 'a shop only considered');
  await assert.rejects(find(F.stranger, F.boothCov, 'ana'), /not_your_booking/, 'a stranger');
  await assert.rejects(find(F.booth, F.boothCov2, 'ana'), /not_your_booking/, 'a service the booking did not name');
  await assert.rejects(find(F.booth, F.unbookedCov, 'ana'), /not_your_booking/, 'another shop’s service');
  await assert.rejects(find(F.booth, F.boothCov, 'ana', F.otherEventId), /not_your_booking/, 'another event');
  await assert.rejects(claim(F.unbooked, F.unbookedCov, F.ana.id, 'supplier_manual'), /not_your_booking/);
  await assert.rejects(claim(F.stranger, F.boothCov, F.ana.id, 'supplier_manual'), /not_your_booking/);

  await asUser(F.booth);
  await db.query(`UPDATE public.supplier_scan_settings SET enabled = FALSE WHERE coverage_id = $1`, [F.boothCov]);
  await assert.rejects(find(F.booth, F.boothCov, 'ana'), /scanner_off/);
  await assert.rejects(claim(F.booth, F.boothCov, F.ana.id, 'supplier_manual'), /scanner_off/);
  await asUser(F.booth);
  await db.query(`UPDATE public.supplier_scan_settings SET enabled = TRUE WHERE coverage_id = $1`, [F.boothCov]);

  await asOwner();
  const g = await db.query<{ fa: boolean; fu: boolean; ca: boolean; cu: boolean; sd: boolean }>(
    `SELECT has_function_privilege('anon', 'public.supplier_scan_find(uuid, bigint, text)', 'EXECUTE') AS fa,
            has_function_privilege('authenticated', 'public.supplier_scan_find(uuid, bigint, text)', 'EXECUTE') AS fu,
            has_function_privilege('anon', 'public.supplier_scan_claim(uuid, bigint, text, text)', 'EXECUTE') AS ca,
            has_function_privilege('authenticated', 'public.supplier_scan_claim(uuid, bigint, text, text)', 'EXECUTE') AS cu,
            (SELECT prosecdef FROM pg_proc WHERE oid = 'public.supplier_scan_find(uuid, bigint, text)'::regprocedure) AS sd`,
  );
  assert.deepEqual(g.rows[0], { fa: false, fu: true, ca: false, cu: true, sd: true });
});

test('5 · a picked guest is claimed through the SAME claim — same number sequence, same row, same "already"', async () => {
  const a = await claim(F.booth, F.boothCov, F.ana.id, 'supplier_manual');
  assert.deepEqual(a, { outcome: 'claimed', number: 1, claimed: 1, total: 15 });
  const scanned = await claim(F.booth, F.boothCov, F.andres.token, 'supplier_qr');
  assert.deepEqual(scanned, { outcome: 'claimed', number: 2, claimed: 2, total: 15 }, 'a scan after a pick takes the next number');

  const againByName = await claim(F.booth, F.boothCov, F.ana.id.toUpperCase(), 'supplier_manual');
  assert.deepEqual(againByName, { outcome: 'already', number: 1, claimed: null, total: null });
  const againByQr = await claim(F.booth, F.boothCov, F.ana.token, 'supplier_qr');
  assert.deepEqual(againByQr, { outcome: 'already', number: 1, claimed: null, total: null }, 'one guest, one claim, either way in');
  const andresByName = await claim(F.booth, F.boothCov, F.andres.id, 'supplier_manual');
  assert.deepEqual(andresByName, { outcome: 'already', number: 2, claimed: null, total: null });

  await asOwner();
  const rows = await db.query<{ guest_id: string; scan_number: number; mode: string; state: string; method: string; scanned_by_user_id: string }>(
    `SELECT guest_id, scan_number, mode, state, method, scanned_by_user_id FROM public.supplier_scan_claims
      WHERE coverage_id = $1 ORDER BY scan_number`,
    [F.boothCov],
  );
  assert.deepEqual(rows.rows, [
    { guest_id: F.ana.id, scan_number: 1, mode: 'once', state: 'received', method: 'supplier_manual', scanned_by_user_id: F.booth },
    { guest_id: F.andres.id, scan_number: 2, mode: 'once', state: 'received', method: 'supplier_qr', scanned_by_user_id: F.booth },
  ]);
});

test('6 · a souvenir picked by name writes the couple’s souvenir record, method supplier_manual', async () => {
  const a = await claim(F.souvenir, F.souvenirCov, F.bea.id, 'supplier_manual');
  assert.equal(a.outcome, 'claimed');
  assert.equal(a.number, 1);
  await asOwner();
  const desk = await db.query<{ method: string; scan_number: number }>(
    `SELECT method, scan_number FROM public.guest_souvenir_claims WHERE event_id = $1 AND guest_id = $2`,
    [F.eventId, F.bea.id],
  );
  assert.deepEqual(desk.rows, [{ method: 'supplier_manual', scan_number: 1 }]);
});

test('7 · a made-up id or garbage is "not_guest" and burns no number; a QR token is not an id', async () => {
  assert.deepEqual(await claim(F.booth, F.boothCov, '00000000-0000-4000-8000-000000000000', 'supplier_manual'), { outcome: 'not_guest' });
  assert.deepEqual(await claim(F.booth, F.boothCov, 'ana', 'supplier_manual'), { outcome: 'not_guest' });
  assert.deepEqual(await claim(F.booth, F.boothCov, F.bea.token, 'supplier_manual'), { outcome: 'not_guest' }, 'a token by the name door');
  assert.deepEqual(await claim(F.booth, F.boothCov, F.bea.id, 'supplier_qr'), { outcome: 'not_guest' }, 'an id by the camera door');
  await asOwner();
  const k = await db.query<{ last_number: number }>(
    `SELECT last_number FROM public.supplier_scan_counters WHERE event_id = $1 AND coverage_id = $2`,
    [F.eventId, F.boothCov],
  );
  assert.equal(k.rows[0]!.last_number, 2);
});

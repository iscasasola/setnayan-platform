/**
 * 📸 A SHOT HOLDS ITS PHOTOS — asserted against the DATABASE (migration 20271410469023; plan P2, owner 27 Dec 2026).
 *
 *   1 · the shop's camera: one per person per event, below every couple camera; another shop gets none;
 *   2 · a recorded photo is tagged to everyone scanned in, and the SHOP wallet pays — never the couple's pool;
 *   3 · a guest scanned after the photo gets it too; "Not me" is never undone;
 *   4 · the same file sent twice is one photo and one spend;
 *   5 · not enough credits: refused, nothing written; a refusal after the spend takes the spend back with it;
 *   6 · a shot already closed still takes its photo; another shop's shot, a spoofed seat and someone who left do not;
 *   7 · sent and seen count what Memories shows;
 *   8 · Done never gives away the number of a shot that has a photo;
 *   9 · the browser roles cannot record, spend or write either table; the price rows are not on sale.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
type J = Record<string, unknown>;

const F = { eventId: '', shop: '', staff: '', other: '', vp: '', otherVp: '', cov: 0, otherCov: 0, guests: [] as { id: string; token: string }[] };
let seat = '';

async function as(uid: string | null): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [uid ? 'authenticated' : '']);
  if (uid) await db.exec(`SET ROLE authenticated`);
}
const one = async <T>(sql: string, args: unknown[] = []): Promise<T> => (await db.query<{ v: T }>(sql, args)).rows[0]!.v;
const call = async (uid: string, sql: string, args: unknown[]): Promise<J> => {
  await as(uid);
  const v = await one<J>(sql, args);
  await as(null);
  return v;
};
const camera = (uid = F.shop, cov = F.cov) => call(uid, `SELECT public.supplier_shot_camera($1,$2) AS v`, [F.eventId, cov]);
const open = () => call(F.shop, `SELECT public.supplier_scan_session_open($1,$2) AS v`, [F.eventId, F.cov]);
const scan = (i: number) => call(F.shop, `SELECT public.supplier_scan_claim($1,$2,$3,'supplier_qr') AS v`, [F.eventId, F.cov, F.guests[i]!.token]);
const done = (photos?: number) =>
  photos === undefined
    ? call(F.shop, `SELECT public.supplier_scan_session_done($1,$2,NULL) AS v`, [F.eventId, F.cov])
    : call(F.shop, `SELECT public.supplier_scan_session_done($1,$2,NULL,$3) AS v`, [F.eventId, F.cov, photos]);
const tally = () => call(F.shop, `SELECT public.supplier_scan_tally($1,$2) AS v`, [F.eventId, F.cov]);
const record = async (key: string, number: number, o: { seat?: string; user?: string; cov?: number; cost?: number } = {}): Promise<J> => {
  await as(null);
  return one<J>(`SELECT public.supplier_shot_record($1,$2,$3,$4,$5,$6,$7) AS v`, [
    o.seat ?? seat, F.eventId, o.user ?? F.shop, o.cov ?? F.cov, number, key, o.cost ?? 2,
  ]);
};
const balance = () => one<number>(`SELECT COALESCE(SUM(delta),0)::int AS v FROM public.shop_papic_wallet_entries WHERE vendor_profile_id=$1`, [F.vp]);
const photos = () => one<number>(`SELECT COUNT(*)::int AS v FROM public.papic_photos WHERE event_id=$1`, [F.eventId]);
const tagged = async (photo: unknown): Promise<string[]> =>
  (await db.query<{ guest_id: string }>(`SELECT guest_id FROM public.photo_tags WHERE source_table='papic_photos' AND source_id=$1 AND removed_at IS NULL`, [photo])).rows
    .map((r) => r.guest_id)
    .sort();
const ids = (...n: number[]) => n.map((i) => F.guests[i]!.id).sort();
const poolUsed = () => one<number>(`SELECT COALESCE(SUM(points_used),0)::int AS v FROM public.papic_event_pool_usage WHERE event_id=$1`, [F.eventId]);
const seatUsed = () => one<number>(`SELECT COUNT(*)::int AS v FROM public.papic_seat_point_usage WHERE seat_id=$1`, [seat]);

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await as(null);
  const user = (email: string) =>
    one<string>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id AS v`, [email]);
  F.shop = await user('booth@shot.test');
  F.staff = await user('staff@shot.test');
  F.other = await user('other@shot.test');
  F.eventId = await one(
    `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision)
     VALUES ('Sample Wedding','wedding','catholic','banquet_hall', DATE '2099-12-18', 'day') RETURNING event_id AS v`,
  );
  const shopOf = async (uid: string, name: string): Promise<[string, number]> => {
    const vp = await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1,$2,'Manila',ARRAY['photo_booth']::text[],'verified', NOW(), 'verified') RETURNING vendor_profile_id AS v`,
      [uid, name],
    );
    const cov = Number(await one<string>(`INSERT INTO public.vendor_coverages (vendor_profile_id, canonical_service) VALUES ($1,'photo_booth') RETURNING id AS v`, [vp]));
    await db.query(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id) VALUES ($1,'photobooth',$2,'contracted',10000,$3)`,
      [F.eventId, name, vp],
    );
    await as(uid);
    await db.query(`INSERT INTO public.supplier_scan_settings (coverage_id, enabled, mode) VALUES ($1, TRUE, 'group_session')`, [cov]);
    await as(null);
    return [vp, cov];
  };
  [F.vp, F.cov] = await shopOf(F.shop, 'Lumina Studio');
  [F.otherVp, F.otherCov] = await shopOf(F.other, 'Other Studio');
  await db.query(
    `INSERT INTO public.vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id, granted_by) VALUES ($1,$2,$3,$4)`,
    [F.vp, F.eventId, F.staff, F.shop],
  );
  for (let i = 0; i < 4; i++) {
    const r = await db.query<{ guest_id: string; qr_token: string }>(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status)
       VALUES ($1,$2,'Sample','bride','friends','attending') RETURNING guest_id, qr_token`,
      [F.eventId, `Guest${i}`],
    );
    F.guests.push({ id: r.rows[0]!.guest_id, token: r.rows[0]!.qr_token });
  }
  await db.query(`INSERT INTO public.shop_papic_wallet_entries (vendor_profile_id, delta, kind, note) VALUES ($1, 11, 'admin', 'test')`, [F.vp]);
});

after(async () => {
  await replay?.db.close();
});

test('1 · one camera per person of the shop, below the couple’s; another shop cannot have one', async () => {
  const a = await camera();
  seat = a.seat_id as string;
  assert.deepEqual(await camera(), a, 'asked again: the same camera');
  const b = await camera(F.staff);
  assert.notEqual(b.seat_id, a.seat_id, 'each person holds their own');
  assert.equal(b.vendor_profile_id, F.vp);
  const rows = await db.query<{ seat_index: number; sku_code: string; claimer_user_id: string }>(
    `SELECT seat_index, sku_code, claimer_user_id FROM public.paparazzi_seats WHERE event_id=$1 ORDER BY seat_index`, [F.eventId]);
  assert.ok(rows.rows.length >= 2);
  for (const r of rows.rows.filter((x) => x.sku_code === 'SUPPLIER_SHOT_CAMERA')) assert.ok(r.seat_index < 0);
  await assert.rejects(camera(F.other, F.cov), /not_your_booking/);
});

let first: unknown;
test('2 · a photo reaches everyone scanned in, and the shop’s wallet pays — never the couple’s pool', async () => {
  assert.equal((await open()).number, 1);
  await scan(0);
  await scan(1);
  const before = await poolUsed();
  const r = await record('r2://m/one.jpg', 1);
  assert.equal(r.status, 'ok');
  first = r.photo_id;
  assert.deepEqual(await tagged(first), ids(0, 1));
  assert.equal(await balance(), 9);
  assert.equal(await poolUsed(), before);
  assert.equal(await seatUsed(), 0);
  const spend = await db.query<J>(`SELECT kind, event_id, photos FROM public.shop_papic_wallet_entries WHERE delta < 0`);
  assert.deepEqual(spend.rows, [{ kind: 'event_spend', event_id: F.eventId, photos: 1 }]);
});

test('3 · a guest scanned after the photo gets it too; "Not me" stays said', async () => {
  await scan(2);
  assert.deepEqual(await tagged(first), ids(0, 1, 2));
  await db.query(`UPDATE public.photo_tags SET removed_at=NOW(), removed_by='guest' WHERE source_id=$1 AND guest_id=$2`, [first, F.guests[2]!.id]);
  await scan(2);
  assert.deepEqual(await tagged(first), ids(0, 1));
});

test('4 · the same file twice is one photo, one spend', async () => {
  const n = await photos();
  assert.equal((await record('r2://m/one.jpg', 1)).photo_id, first);
  assert.equal(await photos(), n);
  assert.equal(await balance(), 9);
});

test('5 · not enough credits writes nothing; a photo refused after the spend gives the spend back', async () => {
  const n = await photos();
  assert.deepEqual(await record('r2://m/dear.jpg', 1, { cost: 10 }), { status: 'insufficient' });
  assert.equal(await photos(), n);
  assert.equal(await balance(), 9);
  // The link row fails (a stand-in for any fault after the spend): nothing may remain.
  await db.exec(`ALTER TABLE public.supplier_shot_photos ADD CONSTRAINT sabotage CHECK (created_at < '2000-01-01') NOT VALID`);
  await assert.rejects(record('r2://m/broken.jpg', 1), /sabotage/);
  await db.exec(`ALTER TABLE public.supplier_shot_photos DROP CONSTRAINT sabotage`);
  assert.equal(await photos(), n, 'no photo without its shot');
  assert.equal(await balance(), 9, 'no spend without its photo');
});

test('6 · a closed shot still takes its photo; a stranger’s shot, a made-up seat and someone who left do not', async () => {
  assert.equal((await done()).outcome, 'done');
  assert.equal((await record('r2://m/late.jpg', 1)).status, 'ok');
  assert.equal(await balance(), 7);

  assert.equal((await record('r2://m/x.jpg', 1, { cov: F.otherCov })).status, 'no_shot');
  assert.equal((await record('r2://m/x.jpg', 99)).status, 'no_shot');
  // The couple may write seats: one dressed up as a supplier's is still not this shop's camera.
  const fake = await one<string>(
    `INSERT INTO public.paparazzi_seats (event_id, seat_index, sku_code, claim_qr_token, claimer_user_id) VALUES ($1,-90,'SUPPLIER_SHOT_CAMERA','fake-token',$2) RETURNING seat_id AS v`,
    [F.eventId, F.other]);
  assert.equal((await record('r2://m/x.jpg', 1, { seat: fake, user: F.other })).status, 'not_your_seat');
  const staffSeat = (await camera(F.staff)).seat_id as string;
  await db.query(`UPDATE public.vendor_event_access_grants SET revoked_at=NOW() WHERE grantee_user_id=$1`, [F.staff]);
  assert.equal((await record('r2://m/x.jpg', 1, { seat: staffSeat, user: F.staff })).status, 'not_your_seat');
  assert.equal(await balance(), 7);
});

test('7 · sent and seen count what Memories shows', async () => {
  const before = await tally();
  assert.deepEqual([before.sent, before.seen], [0, 0], 'not screened yet: in nobody’s Memories');
  await db.query(`UPDATE public.papic_photos SET moderation_state='clean' WHERE photo_id=$1`, [first]);
  await db.query(`UPDATE public.photo_tags SET seen_at=NOW() WHERE source_id=$1 AND guest_id=$2`, [first, F.guests[0]!.id]);
  const now = await tally();
  assert.deepEqual([now.sent, now.seen], [2, 1]);
  assert.equal(now.vendor_profile_id, F.vp);
  await as(F.shop);
  const list = (await db.query<J>(`SELECT * FROM public.supplier_shot_photo_list($1,$2,1)`, [F.eventId, F.cov])).rows;
  assert.equal(list.length, 2);
  assert.deepEqual([list.find((r) => r.photo_id === first)!.sent, list.find((r) => r.photo_id === first)!.seen], [2, 1]);
  await as(F.other);
  await assert.rejects(db.query(`SELECT * FROM public.supplier_shot_photo_list($1,$2,1)`, [F.eventId, F.cov]), /not_your_booking/);
  await as(null);
});

test('8 · Done keeps the number of a shot with a photo, and still gives back an empty one', async () => {
  assert.equal((await open()).number, 2);
  assert.equal((await done(0)).outcome, 'cancelled');
  assert.equal((await open()).number, 2, 'an empty mis-tap leaves no gap');
  assert.equal((await done(1)).outcome, 'done', 'a photo still on the phone holds the number');
  assert.equal((await record('r2://m/two.jpg', 2)).status, 'ok');
  assert.equal((await open()).number, 3);
  assert.equal((await record('r2://m/three.jpg', 3)).status, 'ok');
  assert.equal((await done()).outcome, 'done', 'a photo already in holds it too');
});

test('9 · the browser cannot record or write; the tool is not on sale', async () => {
  for (const role of ['anon', 'authenticated']) {
    assert.equal(
      await one(`SELECT has_function_privilege($1, 'public.supplier_shot_record(uuid,uuid,uuid,bigint,integer,text,integer,timestamptz)', 'EXECUTE') AS v`, [role]),
      false,
    );
    for (const t of ['supplier_shot_cameras', 'supplier_shot_photos'])
      for (const p of ['INSERT', 'UPDATE', 'DELETE'])
        assert.equal(await one(`SELECT has_table_privilege($1, $2, $3) AS v`, [role, `public.${t}`, p]), false, `${role} ${p} ${t}`);
  }
  const rows = await db.query<J>(
    `SELECT sku_code, price_php::int AS price, is_active, public.vendor_maker_sku_months(sku_code) AS months FROM public.vendor_billing_catalog WHERE sku_code LIKE 'vendor_tool_booth%' ORDER BY sku_code`);
  assert.deepEqual(rows.rows, [
    { sku_code: 'vendor_tool_booth_tool', price: 999, is_active: false, months: 1 },
    { sku_code: 'vendor_tool_booth_tool_year', price: 9990, is_active: false, months: 12 },
  ]);
  assert.equal(await one(`SELECT public.vendor_store_tool_open($1,'booth_tool',$2) AS v`, [F.vp, F.eventId]), false);
});

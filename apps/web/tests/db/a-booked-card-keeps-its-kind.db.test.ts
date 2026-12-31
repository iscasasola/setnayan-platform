/**
 * 🔒 WHAT A CLIENT BOOKED KEEPS ITS KIND (owner 19 Nov 2026). Migration `a_booked_card_keeps_its_kind`, asserted against
 * a replay of every migration: the app's lock, held where the row is written, for a card's kind and a package line's.
 * Untouched: a save that writes the same kind back, every other column, an admin, a migration, the merge of two kinds.
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
let n = 0;
before(async () => { db = (await createReplayedDb()).db; });
beforeEach(async () => { await db.exec('RESET ROLE'); await setAuthUid(db, null); });
after(async () => { await db?.close(); });

const val = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args as never[])).rows[0]?.v as T;
async function as<T>(uid: string, run: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.exec('SET ROLE authenticated');
  try { return await run(); } finally { await db.exec('RESET ROLE'); await setAuthUid(db, null); }
}
const user = (tag: string) =>
  val<string>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer'::text)) RETURNING id AS v`, [`${tag}-${++n}@what-was-booked.test`]);
async function shop(services: string[]) {
  const owner = await user('owner');
  const id = await val<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', $3::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`, [owner, `Shop ${n}`, services]);
  return { id, owner };
}
const card = (shopId: string, category: string) =>
  val<string>(`INSERT INTO public.vendor_services (vendor_profile_id, category, starting_price_php, is_active, primary_photo_r2_key)
     VALUES ($1, $2, 1000, FALSE, 'vendor-media/what-was-booked/cover.jpg') RETURNING vendor_service_id AS v`, [shopId, category]);
async function event() {
  const host = await user('host');
  const id = await val<string>(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, region)
     VALUES ('Lab day', 'birthday', '2027-06-06'::date, 'day', 'NCR') RETURNING event_id AS v`);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [id, host]);
  return { id, host };
}
type Line = { category?: string; categoryKey?: string | null; service?: string | null; asked?: string[]; role?: string | null; pack?: string | null; status?: string };
const book = (eventId: string, shopId: string | null, l: Line = {}) =>
  val<string>(`INSERT INTO public.event_vendors (event_id, category, category_key, vendor_name, status, marketplace_vendor_id, service_id, requested_service_ids, event_vendor_package_id, package_role)
     VALUES ($1, $2::public.vendor_category, $3, 'Lab line', $4::public.vendor_status, $5, $6, $7::uuid[], $8, $9) RETURNING vendor_id AS v`,
    [eventId, l.category ?? 'photographer', l.categoryKey ?? null, l.status ?? 'contracted', shopId, l.service ?? null, l.asked ?? [], l.pack ?? null, l.role ?? null]);
const fact = (line: string) => val<boolean>(`SELECT public.booking_is_a_coordinators($1) AS v`, [line]);

/** The app's server (service_role), as PostgREST sends it. */
async function server<T>(run: () => Promise<T>): Promise<T> {
  await db.exec(`SELECT set_config('request.jwt.claims', '{"role":"service_role"}', FALSE); SELECT set_config('request.jwt.claim.role', 'service_role', FALSE);`);
  await db.exec('SET ROLE service_role');
  try { return await run(); } finally {
    await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claims', '', FALSE); SELECT set_config('request.jwt.claim.role', '', FALSE);`);
  }
}
const kindOf = (id: string) => val<string>(`SELECT category AS v FROM public.vendor_services WHERE vendor_service_id = $1`, [id]);
const setKind = (id: string, kind: string) => db.query(`UPDATE public.vendor_services SET category = $2 WHERE vendor_service_id = $1 RETURNING 1`, [id, kind]);
const BOOKED = /A booked client is using this card/;
const PICKED = /A client picked this card for another service/;
const BOTH = ['photographer', 'planner_coordinator'];

test('1 · a card with an open booking keeps its kind, for the shop and for the app’s server', async () => {
  const s = await shop(BOTH);
  for (const status of ['contracted', 'deposit_paid', 'delivered']) {
    const c = await card(s.id, 'photography');
    await book((await event()).id, s.id, { service: c, status });
    await assert.rejects(() => as(s.owner, () => setKind(c, 'videography')), BOOKED, status);
    await assert.rejects(() => as(s.owner, () => setKind(c, 'day_of_coordinator')), BOOKED, status);
    await assert.rejects(() => server(() => setKind(c, 'videography')), BOOKED, `${status}, the server`);
    assert.equal(await kindOf(c), 'photography');
    // The same kind written back, and the other columns, are not this rule's.
    const same = await as(s.owner, () => db.query(`UPDATE public.vendor_services SET category = 'photography', title = 'New words' WHERE vendor_service_id = $1 RETURNING 1`, [c]));
    assert.equal(same.rows.length, 1);
    // A migration, or the database's own work, still can.
    await setKind(c, 'videography');
    assert.equal(await kindOf(c), 'videography');
  }
});

test('2 · free while nobody booked it, once it is finished; but never coordination in its place', async () => {
  const s = await shop(BOTH);
  const free = await card(s.id, 'photography');
  await book((await event()).id, s.id, { service: free, status: 'considering' });
  await as(s.owner, () => setKind(free, 'videography'));
  assert.equal(await kindOf(free), 'videography');
  await as(s.owner, () => setKind(free, 'day_of_coordinator'));
  assert.equal(await kindOf(free), 'day_of_coordinator', 'only looked at: any kind');

  const done = await card(s.id, 'photography');
  const line = await book((await event()).id, s.id, { service: done, status: 'complete' });
  await as(s.owner, () => setKind(done, 'videography'));
  assert.equal(await kindOf(done), 'videography', 'every booking on it is finished');
  await assert.rejects(() => as(s.owner, () => setKind(done, 'day_of_coordinator')), PICKED);
  await assert.rejects(() => server(() => setKind(done, 'day_of_coordinator')), PICKED);
  assert.equal(await val<boolean>(`SELECT public.booking_is_a_coordinators($1) AS v`, [line]), false);

  const asked = await card(s.id, 'photography');
  const also = await card(s.id, 'photography');
  const waiting = await book((await event()).id, s.id, { service: asked, asked: [asked, also], status: 'considering' });
  await db.query(`UPDATE public.event_vendors SET lock_request_state = 'pending', lock_requested_at = now(), lock_request_expires_at = now() + interval '1 day' WHERE vendor_id = $1`, [waiting]);
  for (const c of [asked, also]) await assert.rejects(() => as(s.owner, () => setKind(c, 'day_of_coordinator')), PICKED, 'an ask is running');
  // A finished coordination card may move within coordination, and a new card may be of any kind.
  const plan = await card(s.id, 'day_of_coordinator');
  await book((await event()).id, s.id, { service: plan, status: 'complete' });
  await as(s.owner, () => setKind(plan, 'planner_coordinator'));
  assert.ok(await as(s.owner, () => card(s.id, 'day_of_coordinator')));
});

test('3 · a card made again under the number of one a client asked for is held to the same', async () => {
  const s = await shop(BOTH);
  const c = await card(s.id, 'photography');
  await book((await event()).id, s.id, { asked: [c] });
  // The test's own replayed copy, as the shop: a card no line has as its booked card can be deleted.
  await as(s.owner, () => db.query(`DELETE FROM public.vendor_services WHERE vendor_service_id = $1`, [c]));
  const again = (kind: string) => as(s.owner, () => db.query(`INSERT INTO public.vendor_services (vendor_service_id, vendor_profile_id, category, starting_price_php, is_active) VALUES ($1, $2, $3, 1000, FALSE)`, [c, s.id, kind]));
  await assert.rejects(() => again('day_of_coordinator'), PICKED);
  await again('photography');
});

test('3b · a card keeps its number, so it does not take over one a client asked for', async () => {
  const s = await shop(BOTH);
  const plan = await card(s.id, 'day_of_coordinator');
  const c = await card(s.id, 'photography');
  await book((await event()).id, s.id, { asked: [c] });
  await as(s.owner, () => db.query(`DELETE FROM public.vendor_services WHERE vendor_service_id = $1`, [c]));
  const take = () => db.query(`UPDATE public.vendor_services SET vendor_service_id = $2 WHERE vendor_service_id = $1`, [plan, c]);
  await assert.rejects(() => as(s.owner, take), /A service card keeps its number/);
  await assert.rejects(() => server(take), /A service card keeps its number/);
  assert.equal(await kindOf(plan), 'day_of_coordinator');
});

test('3c · a card with an open booking is not deleted; the whole shop, an admin and the database itself still remove it', async () => {
  const s = await shop(BOTH);
  const c = await card(s.id, 'photography');
  const line = await book((await event()).id, s.id, { service: c });
  const remove = () => db.query(`DELETE FROM public.vendor_services WHERE vendor_service_id = $1 RETURNING 1`, [c]);
  await assert.rejects(() => as(s.owner, remove), /1 booking still open — finish it first/);
  await assert.rejects(() => server(remove), /1 booking still open — finish it first/);
  await book((await event()).id, s.id, { service: c, status: 'delivered' });
  await assert.rejects(() => as(s.owner, remove), /2 bookings still open — finish them first/);
  assert.equal(await val<string>(`SELECT service_id AS v FROM public.event_vendors WHERE vendor_id = $1`, [line]), c, 'the booking keeps its card');
  // Finished: free, as in the app.
  const done = await card(s.id, 'photography');
  await book((await event()).id, s.id, { service: done, status: 'complete' });
  assert.equal((await as(s.owner, () => db.query(`DELETE FROM public.vendor_services WHERE vendor_service_id = $1 RETURNING 1`, [done]))).rows.length, 1);
  // The whole shop, by the app's server.
  await server(() => db.query(`DELETE FROM public.vendor_profiles WHERE vendor_profile_id = $1`, [s.id]));
  assert.equal(await kindOf(c), undefined, 'its cards went with the shop');
  // The database itself, and an admin.
  for (const who of ['database', 'admin']) {
    const s2 = await shop(BOTH);
    const c2 = await card(s2.id, 'photography');
    await book((await event()).id, s2.id, { service: c2 });
    if (who === 'admin') {
      const admin = await user('admin');
      await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [admin]);
      await setAuthUid(db, admin);
    }
    assert.equal((await db.query(`DELETE FROM public.vendor_services WHERE vendor_service_id = $1 RETURNING 1`, [c2])).rows.length, 1, who);
    await setAuthUid(db, null);
  }
});

test('4 · the shop does not change what a line names: its card, the services asked for, its category', async () => {
  const s = await shop(BOTH);
  const photo = await card(s.id, 'photography');
  const plan = await card(s.id, 'day_of_coordinator');
  const line = await book((await event()).id, s.id, { service: photo });
  for (const set of [`service_id = '${plan}'`, `requested_service_ids = ARRAY['${plan}']::uuid[]`, `category = 'planner_coordinator'`, `category_key = 'coordinator'`]) {
    const r = await as(s.owner, () => db.query(`UPDATE public.event_vendors SET ${set} WHERE vendor_id = $1 RETURNING 1`, [line]));
    assert.equal(r.rows.length, 0, set);
  }
  assert.equal(await val<boolean>(`SELECT public.booking_is_a_coordinators($1) AS v`, [line]), false);
});

test('5 · a line of a booked package keeps its kind', async () => {
  const s = await shop(BOTH);
  const pack = await val<string>(`INSERT INTO public.vendor_packages (vendor_profile_id, package_name, total_price_centavos, primary_canonical_service, is_active) VALUES ($1, 'Lab set', 100000, 'photography', TRUE) RETURNING package_id AS v`, [s.id]);
  const item = await val<string>(`INSERT INTO public.vendor_package_items (package_id, canonical_service, service_description) VALUES ($1, 'photography', 'Photos') RETURNING item_id AS v`, [pack]);
  const move = (kind: string) => db.query(`UPDATE public.vendor_package_items SET canonical_service = $2 WHERE item_id = $1 RETURNING 1`, [item, kind]);
  assert.equal((await as(s.owner, () => move('videography'))).rows.length, 1, 'nobody booked it');
  const e = await event();
  const booking = await val<string>(`INSERT INTO public.event_vendor_packages (event_id, package_id, status) VALUES ($1, $2, 'locked') RETURNING booking_id AS v`, [e.id, pack]);
  const anchor = await book(e.id, s.id, { pack: booking, role: 'anchor' });
  for (const run of [() => as(s.owner, () => move('day_of_coordinator')), () => server(() => move('photography'))]) {
    await assert.rejects(run, /A client booked this package/);
  }
  // Nor does it leave the package, or take another number, to be changed there.
  const elsewhere = await val<string>(`INSERT INTO public.vendor_packages (vendor_profile_id, package_name, total_price_centavos, primary_canonical_service, is_active) VALUES ($1, 'Lab other', 100000, 'photography', TRUE) RETURNING package_id AS v`, [s.id]);
  for (const set of [`package_id = '${elsewhere}'`, `item_id = gen_random_uuid()`]) {
    await assert.rejects(() => as(s.owner, () => db.query(`UPDATE public.vendor_package_items SET ${set} WHERE item_id = $1`, [item])), /A client booked this package/, set);
  }
  const words = await as(s.owner, () => db.query(`UPDATE public.vendor_package_items SET canonical_service = 'videography', service_description = 'Film' WHERE item_id = $1 RETURNING 1`, [item]));
  assert.equal(words.rows.length, 1, 'the same kind written back');
  assert.equal(await val<boolean>(`SELECT public.booking_is_a_coordinators($1) AS v`, [anchor]), false);
});

test('6 · Setnayan’s own changes go through: an admin, and the merge of two kinds, which lets nothing through after it', async () => {
  const s = await shop(BOTH);
  const c = await card(s.id, 'photography');
  await book((await event()).id, s.id, { service: c });
  const [src, dst] = (await db.query<{ k: string }>(`SELECT canonical_service AS k FROM public.canonical_service_taxonomy WHERE merged_into IS NULL AND NOT public.services_make_a_coordinator(ARRAY[canonical_service]) AND canonical_service <> 'photography' ORDER BY 1 LIMIT 2`)).rows.map((r) => r.k);
  await setKind(c, src!);
  await db.exec('BEGIN');
  try {
    await db.exec(`SELECT set_config('request.jwt.claims', '{"role":"service_role"}', TRUE); SELECT set_config('request.jwt.claim.role', 'service_role', TRUE);`);
    await db.query(`SELECT public.merge_canonical_service($1, $2)`, [src, dst]);
    assert.equal(await kindOf(c), dst);
    await assert.rejects(() => setKind(c, 'videography'), BOOKED, 'closed again in the same transaction');
  } finally { await db.exec('ROLLBACK'); }
  const admin = await user('admin');
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [admin]);
  await setAuthUid(db, admin);
  await setKind(c, 'videography');
  assert.equal(await kindOf(c), 'videography');
});

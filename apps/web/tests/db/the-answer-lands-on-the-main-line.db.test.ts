/**
 * The shop's booking on an event is its main line: accepting a quote, scanning a booked code, a contract and a challenge
 * land there and never on a line inside the package. A package keeps its price.
 *
 * Run from apps/web: npx tsx --test tests/db/the-answer-lands-on-the-main-line.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
let n = 0;
type Row = Record<string, unknown>;
let owner: string;
let shop: string;
let card: string;

async function run<T = Row>(uid: string | null, sql: string, args: unknown[] = []): Promise<T[]> {
  const role = uid === null ? 'service_role' : 'authenticated';
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
  await db.exec(`SET ROLE ${role}`);
  try {
    return (await db.query<T>(sql, args as never[])).rows;
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
const set = async <T = Row>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args as never[])).rows;
const id = async (sql: string, args: unknown[] = []) => String(Object.values((await set(sql, args))[0]!)[0]);
const user = (email: string) => id(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [email]);

before(async () => {
  db = (await createReplayedDb()).db;
  owner = await user('shop@main-line.test');
  shop = await id(`INSERT INTO public.vendor_profiles (user_id, business_name, services, verification_state, last_verified_at, public_visibility) VALUES ($1, 'Lab Table', ARRAY['catering']::text[], 'verified'::public.vendor_verification_state, now(), 'verified') RETURNING vendor_profile_id`, [owner]);
  card = await id(`INSERT INTO public.vendor_services (vendor_profile_id, category, title, is_active, starting_price_php) VALUES ($1, 'catering', 'Lunch', false, 30000) RETURNING vendor_service_id`, [shop]);
}, { timeout: 600_000 });
after(() => db?.close());

type World = { couple: string; event: string; pkg: string; items: string[] };
const pack = async (name = 'Garden table') => {
  const pkg = await id(`INSERT INTO public.vendor_packages (vendor_profile_id, package_name, primary_canonical_service, total_price_centavos, is_active) VALUES ($1, $2, 'catering', 8000000, true) RETURNING package_id`, [shop, name]);
  const items: string[] = [];
  for (const [i, l] of ['Buffet', 'Dessert'].entries()) items.push(await id(`INSERT INTO public.vendor_package_items (package_id, canonical_service, service_description, replacement_value_centavos, display_order) VALUES ($1, 'catering', $2, 100000, $3) RETURNING item_id`, [pkg, l, i]));
  return { pkg, items };
};
async function world(): Promise<World> {
  const tag = `main${++n}`;
  const couple = await user(`${tag}@main-line.test`);
  const event = await id(`INSERT INTO public.events (display_name, event_type) VALUES ($1, 'birthday') RETURNING event_id`, [tag]);
  await set(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, couple]);
  await set(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source) VALUES ($1, $2, 'explore')`, [event, shop]);
  return { couple, event, ...(await pack()) };
}
type Said = { status: string; booking_id?: string; main_line?: string };
const lines = (items: string[]) => [
  { role: 'anchor', category: 'catering', item_id: items[0], notes: 'Package: Garden table' },
  { role: 'covered', category: 'catering', item_id: items[1], notes: 'From package: Garden table — Dessert' },
];
const press = async (w: World, { ask = true, actor = w.couple, ls = lines(w.items) as Row[], pkg = w.pkg } = {}) =>
  (await run<{ r: Said }>(null, `SELECT public.book_package($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7) AS r`, [
    actor, w.event, pkg,
    JSON.stringify({ customizations_json: { removed_item_ids: [] }, remaining_consumable_centavos: 0, total_locked_centavos: 8_000_000 }),
    JSON.stringify({ vendor_name: 'Lab Table', contact_email: null, contact_phone: null }), JSON.stringify(ls), ask,
  ]))[0]!.r;

const agree = (v: string) => run(owner, `SELECT public.vendor_agree_to_lock($1)`, [v]);
const quote = (w: World, centavos: number) =>
  id(`INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, line_items, valid_until, merge_snapshot) VALUES ($1, $2, 'Lunch', 'sent', $3, '[]'::jsonb, CURRENT_DATE + 30, '{"confirmed_guests":"90"}'::jsonb) RETURNING proposal_id`, [w.event, shop, centavos]);
const accept = (w: World, q: string) => run(w.couple, `SELECT public.respond_vendor_proposal($1, 'accepted', 'catering')`, [q]);
const quoteIs = async (q: string) => (await set<{ status: string }>(`SELECT status FROM public.vendor_proposals WHERE proposal_id = $1`, [q]))[0]!.status;
/** Every supplier row of the event, whole. */
const rows = async (w: World) => (await set<{ r: string }>(`SELECT to_jsonb(v)::text AS r FROM public.event_vendors v WHERE event_id = $1 ORDER BY vendor_id`, [w.event])).map((x) => x.r);
/** Its rows in the order that used to be read first: a line of the package before the main line. */
const bookedPackage = async ({ yes = true } = {}) => {
  const w = await world();
  const main = (await press(w)).main_line!;
  if (yes) await agree(main);
  await db.exec('BEGIN; SET LOCAL session_replication_role = replica;');
  await set(`UPDATE public.event_vendors SET created_at = created_at + interval '1 second', updated_at = now() WHERE vendor_id = $1`, [main]);
  await db.exec('COMMIT');
  return { w, main };
};

for (const yes of [true, false]) {
  test(`a quote for the total of the package ${yes ? 'they booked' : 'they asked for'} is accepted, and no supplier row changes`, async () => {
    const { w } = await bookedPackage({ yes });
    const [before, q] = [await rows(w), await quote(w, 8_000_000)];
    await accept(w, q);
    assert.equal(await quoteIs(q), 'accepted');
    assert.deepEqual(await rows(w), before);
  });

  test(`…and one for another total is refused by name: the quote stays open and the package keeps its price`, async () => {
    const { w } = await bookedPackage({ yes });
    const [before, q] = [await rows(w), await quote(w, 1_200_000)];
    await assert.rejects(accept(w, q), /PACKAGE_PRICE_STANDS/);
    assert.equal(await quoteIs(q), 'sent');
    assert.deepEqual(await rows(w), before);
  });
}

test('a shop with no package: the accepted quote prices its row, or adds one, as before', async () => {
  const w = await world();
  await accept(w, await quote(w, 3_100_000));
  const said = () => set<Row>(`SELECT status::text, total_cost_php::int AS total, pax_quote_base AS pax FROM public.event_vendors WHERE event_id = $1`, [w.event]);
  assert.deepEqual(await said(), [{ status: 'shortlisted', total: 31_000, pax: 90 }]);
  await accept(w, await quote(w, 2_900_000));
  assert.deepEqual(await said(), [{ status: 'shortlisted', total: 29_000, pax: 90 }]);
});

test('the row on the list is taken before one that was removed', async () => {
  const w = await world();
  const add = (more: string) => id(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, archived_at) VALUES ($1, 'Lab Table', 'catering', 'considering', $2, ${more}) RETURNING vendor_id`, [w.event, shop]);
  await add('now()');
  const live = await add('NULL');
  await accept(w, await quote(w, 3_100_000));
  assert.deepEqual(await set(`SELECT vendor_id FROM public.event_vendors WHERE event_id = $1 AND total_cost_php IS NOT NULL`, [w.event]), [{ vendor_id: live }]);
});

test('a package that was let go holds up no later quote: it gets its own row', async () => {
  const { w } = await bookedPackage();
  await db.exec('BEGIN; SET LOCAL session_replication_role = replica;');
  await set(`UPDATE public.event_vendors SET archived_at = now(), status = 'considering' WHERE event_id = $1`, [w.event]);
  await db.exec('COMMIT');
  const before = await rows(w);
  await accept(w, await quote(w, 3_100_000));
  const after = await rows(w);
  assert.equal(after.length, before.length + 1);
  assert.deepEqual(before.filter((r) => !after.includes(r)), []);
});

test('a booked code of the same shop writes nothing over its package, and stays unused', async () => {
  const { w } = await bookedPackage();
  const token = await id(`INSERT INTO public.vendor_locked_qr_tokens (vendor_profile_id, created_by_user_id, event_type, category, service_description, total_php, initial_paid_php, schedule_json) VALUES ($1, $2, 'birthday', 'catering', 'Lunch', 50000, 5000, '[]'::jsonb) RETURNING token`, [shop, owner]);
  const claim = async (e: World) => (await run<{ r: { status: string } }>(e.couple, `SELECT public.vendor_claim_locked_qr($1, $2) AS r`, [token, e.event]))[0]!.r.status;
  const before = await rows(w);
  assert.equal(await claim(w), 'package_here');
  assert.deepEqual(await rows(w), before);
  assert.equal(await id(`SELECT status FROM public.vendor_locked_qr_tokens WHERE token = $1`, [token]), 'pending');
  assert.equal(await claim(await world()), 'ok', 'the code no longer books an event without the package');
});

test('a contract and a challenge are the main line’s', async () => {
  const { w, main } = await bookedPackage();
  assert.equal((await run<{ r: string }>(owner, `SELECT public.resolve_event_vendor_for_contract($1, $2) AS r`, [w.event, shop]))[0]!.r, main);
  // Unlocking the tool has its own test; here the shop simply has it.
  await db.exec('BEGIN');
  try {
    await db.exec(`CREATE OR REPLACE FUNCTION public.vendor_papic_challenge_entitled(p_vendor_profile_id UUID, p_event_id UUID) RETURNS BOOLEAN LANGUAGE sql AS 'SELECT TRUE'`);
    await set(`UPDATE public.vendor_profiles SET tier_state = 'verified' WHERE vendor_profile_id = $1`, [shop]);
    const mission = (await run<{ r: string }>(owner, `SELECT public.papic_create_vendor_challenge($1, 'A photo at the table') AS r`, [w.event]))[0]!.r;
    assert.equal(await id(`SELECT vendor_id FROM public.papic_missions WHERE mission_id = $1`, [mission]), main);
  } finally {
    await db.exec('ROLLBACK; RESET ROLE');
  }
});

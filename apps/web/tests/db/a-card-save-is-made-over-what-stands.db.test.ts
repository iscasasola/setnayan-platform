/**
 * a-card-save-is-made-over-what-stands.db.test.ts — the database's half of `lib/card-merge.ts` (migration …485):
 * a card is written only over what the save was worked out from.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let shop = '';
const PACK = 'EVENT_PLUS';

const FIELDS = {
  category: 'photography', title: 'Garden buffet', pricing_basis: 'fixed', starting_price_php: 30000, includes_setnayan_gift: false,
};
type Extra = { fields?: Record<string, unknown>; addons?: unknown[] | null; schedule?: unknown[]; inclusions?: unknown[]; shopId?: string };
async function save(id: string | null, seen: string | null, x: Extra = {}) {
  const r = await db.query<{ id: string }>(
    `SELECT public.save_vendor_card($1::uuid, $2::uuid, $3::text, $4::jsonb, '[]'::jsonb, $5::jsonb, '[]'::jsonb, '[]'::jsonb, $6::jsonb, false, $7::jsonb) AS id`,
    [x.shopId ?? shop, id, seen, JSON.stringify({ ...FIELDS, ...x.fields }), JSON.stringify(x.schedule ?? []), JSON.stringify(x.inclusions ?? []), x.addons == null ? null : JSON.stringify(x.addons)],
  );
  return r.rows[0]!.id;
}
type State = { seen: string; card: Record<string, unknown>; addons: { label: string }[]; schedule: Record<string, unknown>[]; inclusions: { label: string }[] };
async function stands(id: string, shopId = shop): Promise<State | null> {
  const r = await db.query<{ v: State | null }>('SELECT public.vendor_card_as_it_stands($1::uuid, $2::uuid) AS v', [shopId, id]);
  return r.rows[0]!.v;
}
async function newShop(name: string): Promise<string> {
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${name}@cardsave.test`],
  );
  const v = await db.query<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at)
     VALUES ($1, $2, 'Manila', ARRAY['photography']::text[], 'verified', NOW()) RETURNING vendor_profile_id AS id`,
    [u.rows[0]!.id, `Card shop ${name}`],
  );
  return v.rows[0]!.id;
}
const refused = async (fn: () => Promise<unknown>) => {
  await db.exec('SAVEPOINT s');
  try {
    await fn();
    return null;
  } catch (e) {
    await db.exec('ROLLBACK TO SAVEPOINT s');
    return (e as Error).message;
  }
};

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await db.exec('BEGIN');
  shop = await newShop('one');
});
test.after(async () => {
  await db.exec('ROLLBACK');
});

test('two saves from one look: the first is written, the second is refused and changes nothing', async () => {
  const id = await save(null, null, { inclusions: [{ label: 'Tables', sort_order: 0 }] });
  const seen = (await stands(id))!.seen;
  await save(id, seen, { fields: { starting_price_php: 35000 }, inclusions: [{ label: 'Tables', sort_order: 0 }] });
  assert.equal(await refused(() => save(id, seen, { fields: { title: 'Another name' } })), 'card_moved');
  const now = (await stands(id))!;
  assert.deepEqual([now.card.starting_price_php, now.card.title, now.inclusions.length], [35000, 'Garden buffet', 1]);
  await save(id, now.seen, { fields: { starting_price_php: 35000, title: 'Another name' } });
  assert.equal((await stands(id))!.card.title, 'Another name');
});

test('a change to a list, or by somebody who is not in the maker, moves the card too; the same save twice does not', async () => {
  const id = await save(null, null);
  const a = (await stands(id))!.seen;
  await db.query('UPDATE public.vendor_services SET updated_at = now() WHERE vendor_service_id = $1', [id]);
  assert.equal((await stands(id))!.seen, a, 'a stamp alone is not a change');
  await db.query(`INSERT INTO public.vendor_service_addons (vendor_service_id, vendor_profile_id, label) VALUES ($1, $2, 'Lights')`, [id, shop]);
  assert.equal(await refused(() => save(id, a)), 'card_moved');
  const b = (await stands(id))!.seen;
  await db.query(`UPDATE public.vendor_services SET primary_photo_r2_key = NULL, showcase_photo_r2_keys = ARRAY[]::text[], description = 'x' WHERE vendor_service_id = $1`, [id]);
  assert.equal(await refused(() => save(id, b)), 'card_moved');
});

test('an edit that does not say what it saw is refused; so is a card of another shop', async () => {
  const id = await save(null, null);
  assert.match((await refused(() => save(id, null))) ?? '', /open since before an update/);
  const other = await newShop('two');
  assert.equal(await stands(id, other), null);
  const seen = (await stands(id))!.seen;
  assert.match((await refused(() => save(id, seen, { shopId: other }))) ?? '', /Service not found/);
});

test('the words, how it books, the extras and the first payment’s terms are written with the card; left out, they stay', async () => {
  const payment = { seq: 0, label: 'First payment', amount_kind: 'percent', percent_bps: 2000, due_anchor: 'on_lock', due_offset_days: 0, cancellation_terms: 'It holds your date.', downpayment_non_refundable: true, no_show_forfeit: true, refund_window_days: 7 };
  const id = await save(null, null, { fields: { description: 'Two hours', order_lead_days: 5 }, addons: [{ label: 'Lights', from_price_php: 2000, sort_order: 0 }], schedule: [payment] });
  const first = (await stands(id))!;
  assert.deepEqual([first.card.description, first.card.order_lead_days, first.addons.length], ['Two hours', 5, 1]);
  assert.deepEqual([first.schedule[0]!.cancellation_terms, first.schedule[0]!.downpayment_non_refundable, first.schedule[0]!.refund_window_days], ['It holds your date.', true, 7]);
  await save(id, first.seen, { schedule: [payment] });
  const second = (await stands(id))!;
  assert.deepEqual([second.card.description, second.addons.length], ['Two hours', 1], 'not mentioned = left alone');
  await save(id, second.seen, { fields: { description: null }, addons: [], schedule: [payment] });
  const third = (await stands(id))!;
  assert.deepEqual([third.card.description, third.addons.length, third.schedule[0]!.no_show_forfeit], [null, 0, true]);
});

test('from the shop’s own pack to the Setnayan gift in one save', async () => {
  const id = await save(null, null);
  await db.query('UPDATE public.vendor_services SET gift_pack_code = $2 WHERE vendor_service_id = $1', [id, PACK]);
  await save(id, (await stands(id))!.seen, { fields: { gift_pack_code: null, includes_setnayan_gift: true } });
  assert.deepEqual([(await stands(id))!.card.gift_pack_code, (await stands(id))!.card.includes_setnayan_gift], [null, true]);
});

test('both are the server’s: nobody signed in, and no visitor, may call them', async () => {
  const r = await db.query<{ f: string; r: string; ok: boolean }>(
    `SELECT p.proname AS f, r.rolname AS r, has_function_privilege(r.rolname, p.oid, 'EXECUTE') AS ok
       FROM pg_proc p CROSS JOIN pg_roles r
      WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('save_vendor_card', 'vendor_card_as_it_stands') AND r.rolname IN ('anon', 'authenticated', 'service_role')`,
  );
  assert.equal(r.rows.length, 6);
  for (const x of r.rows) assert.equal(x.ok, x.r === 'service_role', `${x.f} for ${x.r}`);
});

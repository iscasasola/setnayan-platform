/**
 * a-card-save-is-made-over-what-stands.db.test.ts — the database's half of `lib/card-merge.ts` (migration …485):
 * a card is written only over what the save was worked out from.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let shop = '';
const PACK = 'EVENT_PLUS';

const FIELDS = {
  category: 'photography', title: 'Garden buffet', pricing_basis: 'fixed', starting_price_php: 30000, includes_setnayan_gift: false,
};
type Extra = { fields?: Record<string, unknown>; addons?: unknown[] | null; schedule?: unknown[]; inclusions?: unknown[]; shopId?: string; publish?: boolean; plan?: Record<string, unknown> | null };
async function save(id: string | null, seen: string | null, x: Extra = {}) {
  const r = await db.query<{ id: string }>(
    `SELECT public.save_vendor_card($1::uuid, $2::uuid, $3::text, $4::jsonb, '[]'::jsonb, $5::jsonb, '[]'::jsonb, '[]'::jsonb, $6::jsonb, $8::boolean, $7::jsonb, $9::jsonb) AS id`,
    [x.shopId ?? shop, id, seen, JSON.stringify({ ...FIELDS, ...x.fields }), JSON.stringify(x.schedule ?? []), JSON.stringify(x.inclusions ?? []), x.addons == null ? null : JSON.stringify(x.addons), x.publish ?? false, x.plan == null ? null : JSON.stringify(x.plan)],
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
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY['photography']::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS id`,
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
  // The server's own seat, as the app's admin client has it.
  await db.query(`SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true), set_config('request.jwt.claim.role', 'service_role', true)`);
  shop = await newShop('one');
});
after(async () => {
  await db?.close();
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

const LIVE = { primary_photo_r2_key: 'r2://media/test-fixtures/service-cover.webp' };
const INCLUDED = [{ label: 'Tables', sort_order: 0 }];

test('the gift on a LIVE card: every switch in one save, and a new live card with the shop’s own pack', async () => {
  const live = (gift: Record<string, unknown>) => ({ publish: true, inclusions: INCLUDED, fields: { ...LIVE, ...gift } });
  const NONE = { includes_setnayan_gift: false, gift_pack_code: null };
  const SETNAYAN = { includes_setnayan_gift: true, gift_pack_code: null };
  const OWN = { includes_setnayan_gift: false, gift_pack_code: PACK };
  const id = await save(null, null, live(OWN));
  const gift = async () => {
    const c = (await stands(id))!.card;
    assert.equal(c.is_active, true);
    return { includes_setnayan_gift: c.includes_setnayan_gift, gift_pack_code: c.gift_pack_code };
  };
  assert.deepEqual(await gift(), OWN);
  for (const to of [SETNAYAN, OWN, NONE, SETNAYAN, NONE, OWN]) {
    await save(id, (await stands(id))!.seen, live(to));
    assert.deepEqual(await gift(), to);
  }
  assert.match((await refused(async () => save(id, (await stands(id))!.seen, live({ includes_setnayan_gift: true, gift_pack_code: PACK })))) ?? '', /one_gift/);
});

const pct = (label: string, share: number) => ({ label, amount_kind: 'percent', percent_bps: share * 100, amount_centavos: null, due_anchor: 'on_lock', due_offset_days: 0 });
const HALF = [pct('First half', 50), pct('Second half', 50)];
const FIFTH = [pct('Reservation', 20), pct('Balance', 80)];
const labels = async (id: string) => (await stands(id))!.schedule.map((r) => r.label);

test('the pay plan is written with the card: a new one, one followed, and one changed for every card on it', async () => {
  const one = await save(null, null);
  const two = await save(null, null);
  const late = await save(null, null);
  await save(one, (await stands(one))!.seen, { plan: { pay_plan_id: null, save_as: 'In halves', items: HALF, also: [two] } });
  const plan = (await stands(one))!.card.pay_plan_id as string;
  assert.ok(plan);
  assert.deepEqual([await labels(one), await labels(two), (await stands(two))!.card.pay_plan_id], [['First half', 'Second half'], ['First half', 'Second half'], plan]);

  // Two people change the plan from two cards, both having looked before: the second save starts over.
  const sawOne = (await stands(one))!.seen;
  const sawTwo = (await stands(two))!.seen;
  // A card that did not follow the plan yet when it was opened.
  const sawLate = (await stands(late))!.seen;
  await save(late, sawLate, { plan: { pay_plan_id: plan, also: [] } });
  await save(one, sawOne, { plan: { pay_plan_id: plan, items: FIFTH, also: [] } });
  assert.deepEqual([await labels(two), await labels(late)], [['Reservation', 'Balance'], ['Reservation', 'Balance']], 'every card on the plan');
  assert.equal(await refused(() => save(two, sawTwo, { plan: { pay_plan_id: plan, items: HALF, also: [] } })), 'card_moved');
  assert.equal(await refused(() => save(late, sawLate, { plan: { pay_plan_id: plan, items: HALF, also: [] } })), 'card_moved');
  assert.deepEqual(await labels(one), ['Reservation', 'Balance'], 'refused = the plan is not changed either');

  // The same name again: nothing of the save stays.
  const before = (await stands(late))!.seen;
  assert.match((await refused(() => save(late, before, { fields: { title: 'Not kept' }, plan: { pay_plan_id: null, save_as: 'in HALVES', items: HALF, also: [] } }))) ?? '', /live_name/);
  assert.equal((await stands(late))!.seen, before);

  await save(late, before, { schedule: [{ seq: 0, ...pct('All at once', 100) }], plan: { pay_plan_id: null } });
  assert.deepEqual([await labels(late), (await stands(late))!.card.pay_plan_id], [['All at once'], null]);
});

test('a plan or a card of another shop, or a plan taken away: never written', async () => {
  const other = await newShop('three');
  const theirs = await save(null, null, { shopId: other });
  const mine = await save(null, null);
  await save(mine, (await stands(mine))!.seen, { plan: { pay_plan_id: null, save_as: 'Only mine', items: HALF, also: [theirs] } });
  const plan = (await stands(mine))!.card.pay_plan_id;
  const t = (await stands(theirs, other))!;
  assert.deepEqual([t.schedule.length, t.card.pay_plan_id], [0, null], 'a card of another shop is passed over');
  assert.match((await refused(() => save(theirs, t.seen, { shopId: other, plan: { pay_plan_id: plan, also: [] } }))) ?? '', /not one of yours/);
  assert.match((await refused(() => save(theirs, t.seen, { shopId: other, plan: { pay_plan_id: plan, items: FIFTH, also: [] } }))) ?? '', /not one of yours/);
  await db.query('UPDATE public.vendor_pay_plans SET retired_at = now() WHERE pay_plan_id = $1', [plan]);
  const seen = (await stands(mine))!.seen;
  assert.match((await refused(() => save(mine, seen, { fields: { title: 'Not kept' }, plan: { pay_plan_id: plan, also: [] } }))) ?? '', /not one of yours/);
  assert.equal((await stands(mine))!.seen, seen);
});

test('a plan changed for all its cards: a booked card’s agreed payments stay, and a card on hold or taken down cannot stop it', async () => {
  const from = await save(null, null);
  const booked = await save(null, null);
  const held = await save(null, null);
  const down = await save(null, null);
  await save(from, (await stands(from))!.seen, { plan: { pay_plan_id: null, save_as: 'For four', items: HALF, also: [booked, held, down] } });
  const plan = (await stands(from))!.card.pay_plan_id;

  const event = (await db.query<{ id: string }>(`INSERT INTO public.events (display_name, event_type) VALUES ('plan-stays', 'birthday') RETURNING event_id AS id`)).rows[0]!.id;
  const booking = (await db.query<{ id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id, service_id)
     VALUES ($1, 'photographer', 'Card shop one', 'contracted', 100000, $2, $3) RETURNING vendor_id AS id`, [event, shop, booked])).rows[0]!.id;
  const agreed = [{ seq: 0, label: 'First half', amount_php: 50000, due_date: '2027-01-15' }, { seq: 1, label: 'Second half', amount_php: 50000, due_date: '2027-02-15' }];
  await db.query(`INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json, is_default_seeded) VALUES ($1, $2, $3::jsonb, false)`, [event, booking, JSON.stringify(agreed)]);
  await db.query(`UPDATE public.vendor_services SET plan_hold = 'held', plan_hold_was_live = true, plan_held_at = now() WHERE vendor_service_id = $1`, [held]);
  await db.query(`UPDATE public.vendor_services SET taken_down_at = now(), taken_down_reason = 'Fix the cover' WHERE vendor_service_id = $1`, [down]);

  await save(from, (await stands(from))!.seen, { plan: { pay_plan_id: plan, items: FIFTH, also: [] } });
  for (const card of [from, booked, held, down]) assert.deepEqual(await labels(card), ['Reservation', 'Balance']);
  const kept = await db.query<{ v: unknown }>('SELECT instances_json AS v FROM public.event_vendor_payment_plan WHERE event_vendor_id = $1', [booking]);
  assert.deepEqual(kept.rows[0]!.v, agreed);
});

test('a card taken down or held by the plan is still saved, again and again: never card_moved for ever', async () => {
  const id = await save(null, null, { publish: true, inclusions: INCLUDED, fields: LIVE });
  await db.query(`UPDATE public.vendor_services SET is_active = false, taken_down_at = now(), taken_down_reason = 'Fix the cover' WHERE vendor_service_id = $1`, [id]);
  for (const title of ['One', 'Two', '', 'Three']) {
    await save(id, (await stands(id))!.seen, { inclusions: INCLUDED, fields: { ...LIVE, title } });
    assert.equal((await stands(id))!.card.title !== '', true);
  }
  assert.match((await refused(async () => save(id, (await stands(id))!.seen, { publish: true, inclusions: INCLUDED, fields: LIVE }))) ?? '', /Setnayan took this card down/);
  await db.query(`UPDATE public.vendor_services SET taken_down_at = NULL, taken_down_reason = NULL, plan_hold = 'held', plan_hold_was_live = true, plan_held_at = now() WHERE vendor_service_id = $1`, [id]);
  await save(id, (await stands(id))!.seen, { inclusions: INCLUDED, fields: { ...LIVE, title: 'Held, renamed' } });
  await save(id, (await stands(id))!.seen, { inclusions: INCLUDED, fields: { ...LIVE, title: 'Held, renamed again' } });
  assert.match((await refused(async () => save(id, (await stands(id))!.seen, { publish: true, inclusions: INCLUDED, fields: LIVE }))) ?? '', /service_on_hold/);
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

/**
 * A payment plan counts what was paid on its package: a payment logged on a line of a booked package pays the main line's
 * plan down, once, by the app's own rule, so "Mark payment cleared" and the page beside it agree.
 *
 * Run from apps/web: npx tsx --test tests/db/a-plan-counts-what-its-package-was-paid.db.test.ts
 */
import { countedOnMainLine, mainLinesOf, PACKAGE_LINE_FACTS, type PackageLineFacts } from '@/lib/package-money';
import { planPaymentOf, type PlanPaymentRow } from '@/lib/plan-payments';
import { settleInstallments } from '@/lib/vendor-service-payment-schedules';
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
  owner = await user('shop@plan-counts.test');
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
  const tag = `plan${++n}`;
  const couple = await user(`${tag}@plan-counts.test`);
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


const PLAN = [
  { seq: 0, label: 'First payment', amount_php: 20_000, due_date: '2027-01-10' },
  { seq: 1, label: 'Final balance', amount_php: 60_000, due_date: '2027-03-10' },
];
type Booked = { w: World; main: string; line: string };
async function booked(): Promise<Booked> {
  const w = await world();
  const main = (await press(w)).main_line!;
  await run(owner, `SELECT public.vendor_agree_to_lock($1)`, [main]);
  const line = await id(`SELECT vendor_id FROM public.event_vendors WHERE event_id = $1 AND package_role = 'covered'`, [w.event]);
  await set(`DELETE FROM public.event_vendor_payment_plan WHERE event_vendor_id = $1`, [main]);
  await set(`INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json) VALUES ($1, $2, $3::jsonb)`, [w.event, main, JSON.stringify(PLAN)]);
  return { w, main, line };
}
type Answer = 'confirmed' | 'waiting' | 'refused';
/** As it stands in the table, however it came there: the doors that log and answer a payment have their own tests. */
const pay = async (b: Booked, on: string, amount: number, answer: Answer, { seq = null as number | null, first = false } = {}) => {
  await db.exec('BEGIN; SET LOCAL session_replication_role = replica;');
  await set(
    `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, paid_at, method, schedule_instance_seq, is_deposit_record, vendor_confirmed_at, payment_refused_at)
     VALUES ($1, $2, $3, CURRENT_DATE, 'cash', $4, $5, CASE WHEN $6 = 'confirmed' THEN now() END, CASE WHEN $6 = 'refused' AND NOT $5 THEN now() END)`,
    [b.w.event, on, amount, seq, first, answer],
  );
  if (first && answer === 'refused') await set(`UPDATE public.event_vendors SET deposit_declined_at = now() WHERE vendor_id = $1`, [on]);
  await db.exec('COMMIT');
};
const settled = async (v: string) =>
  (await set<Row>(`SELECT seq, state, received_php::float8 AS received, pending_php::float8 AS pending FROM public.plan_settlement($1) ORDER BY seq`, [v]));
/** The same plan and payments through the app's own readers. */
const appSays = async (b: Booked) => {
  const rows = await set<PackageLineFacts & { deposit_declined_at: string | null }>(`SELECT vendor_id, deposit_declined_at, ${PACKAGE_LINE_FACTS} FROM public.event_vendors WHERE event_id = $1`, [b.w.event]);
  const pays = await set<PlanPaymentRow & { vendor_id: string }>(`SELECT vendor_id, schedule_instance_seq, amount_php, is_deposit_record, vendor_confirmed_at, payment_refused_at FROM public.event_vendor_payments WHERE event_id = $1 ORDER BY paid_at, created_at`, [b.w.event]);
  const declined = new Map(rows.map((r) => [r.vendor_id, r.deposit_declined_at]));
  const counted = countedOnMainLine(pays, mainLinesOf(rows), declined).filter((p) => p.vendor_id === b.main);
  return [...settleInstallments(PLAN, counted.map((p) => planPaymentOf(p, p.logged_on ? null : declined.get(p.vendor_id) ?? null)))]
    .map(([seq, s]) => ({ seq, state: s.state, received: s.receivedPhp, pending: s.pendingPhp }))
    .sort((x, y) => x.seq - y.seq);
};
const clear = (b: Booked) => run(owner, `SELECT public.clear_vendor_payment_plan($1)`, [b.main]);
const isCleared = async (b: Booked) => (await set<{ c: boolean }>(`SELECT cleared_at IS NOT NULL AS c FROM public.event_vendor_payment_plan WHERE event_vendor_id = $1`, [b.main]))[0]!.c;

test('₱3,000 on a line, as confirmed, waiting and "Not received": the plan says what the app says', async () => {
  const want: Record<Answer, [number, number]> = { confirmed: [3_000, 0], waiting: [0, 3_000], refused: [0, 0] };
  for (const answer of ['confirmed', 'waiting', 'refused'] as const) {
    for (const first of [false, true]) {
      const b = await booked();
      await pay(b, b.main, 20_000, 'confirmed', { seq: 0 });
      await pay(b, b.line, 3_000, answer, { first });
      const got = await settled(b.main);
      const name = `${answer}${first ? ', a first payment' : ''}`;
      assert.deepEqual(got, await appSays(b), name);
      assert.deepEqual(got[0], { seq: 0, state: 'paid', received: 20_000, pending: 0 }, name);
      assert.deepEqual([got[1]!.received, got[1]!.pending], want[answer], name);
    }
  }
});

test('a line’s payment names none of the plan’s instalments, even when it carries a number', async () => {
  const b = await booked();
  await pay(b, b.line, 20_000, 'confirmed', { seq: 1 });
  const got = await settled(b.main);
  assert.deepEqual(got, await appSays(b));
  assert.deepEqual(got.map((s) => s.state), ['paid', 'due']);
});

test('paid in full, part of it on a line: "Mark payment cleared" goes through', async () => {
  const b = await booked();
  await pay(b, b.main, 20_000, 'confirmed', { seq: 0 });
  await pay(b, b.main, 57_000, 'confirmed');
  await pay(b, b.line, 3_000, 'confirmed');
  await clear(b);
  assert.equal(await isCleared(b), true);
});

test('…and is refused while the line’s part waits or never arrived', async () => {
  for (const answer of ['waiting', 'refused'] as const) {
    const b = await booked();
    await pay(b, b.main, 77_000, 'confirmed');
    await pay(b, b.line, 3_000, answer);
    await assert.rejects(clear(b), /Cannot mark cleared/, answer);
    assert.equal(await isCleared(b), false);
  }
});

test('released: a payment on a former line is that supplier’s own again', async () => {
  const b = await booked();
  const booking = await id(`SELECT event_vendor_package_id FROM public.event_vendors WHERE vendor_id = $1`, [b.main]);
  // A package is released only while no payment stands on any of its lines.
  await pay(b, b.line, 3_000, 'refused');
  const said = (await run<{ r: Said }>(null, `SELECT public.release_package($1, $2, $3) AS r`, [b.w.couple, b.w.event, booking]))[0]!.r;
  assert.equal(said.status, 'released');
  await pay(b, b.line, 5_000, 'confirmed');
  await pay(b, b.main, 20_000, 'confirmed', { seq: 0 });
  const got = await settled(b.main);
  assert.deepEqual(got, await appSays(b));
  assert.deepEqual(got.map((s) => s.received), [20_000, 0]);
});

test('a line taken off the list, and a package on another event, count nothing here', async () => {
  const [b, other] = [await booked(), await booked()];
  await pay(b, b.line, 3_000, 'confirmed');
  await pay(other, other.line, 5_000, 'confirmed');
  await db.exec('BEGIN; SET LOCAL session_replication_role = replica;');
  await set(`UPDATE public.event_vendors SET archived_at = now() WHERE vendor_id = $1`, [b.line]);
  await db.exec('COMMIT');
  assert.deepEqual((await settled(b.main)).map((s) => s.received), [0, 0]);
  assert.deepEqual((await settled(other.main)).map((s) => s.received), [5_000, 0]);
});

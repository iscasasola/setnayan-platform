/**
 * 🧾 One sheet, one row (`lib/sent-once.ts`), on the replayed schema as real `authenticated` sessions: the id a sheet makes
 * may be the row's own key, the second row of the same sheet is refused BY THAT KEY, and the row policies are unchanged.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/one-sheet-one-row.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { sentRowId } from '../../lib/sent-once';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const id: Record<string, string> = {};

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
/** As this person; a refusal is its message and leaves nothing behind. */
async function as(who: string, sql: string, args: unknown[] = []): Promise<unknown> {
  await db.exec('SAVEPOINT s');
  try {
    await setAuthUid(db, uid[who]!);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
    await db.exec('SET ROLE authenticated');
    const v = (await db.query<{ v: unknown }>(sql, args)).rows[0]?.v ?? null;
    await db.exec('RESET ROLE; RELEASE SAVEPOINT s');
    return v;
  } catch (e) {
    await db.exec('ROLLBACK TO SAVEPOINT s; RESET ROLE');
    return `refused: ${(e as Error).message}`;
  } finally {
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
  }
}
/** Each case starts from the same booking and puts everything back. */
const scene = (name: string, run: () => Promise<void>) =>
  test(name, async () => {
    await db.exec('SAVEPOINT scene');
    try {
      await run();
    } finally {
      await db.exec('ROLLBACK TO SAVEPOINT scene');
    }
  });

const SHEET = '0b7f2a52-5b1c-4c8e-9a53-6d1e6a3a7f10';
type Kind = Parameters<typeof sentRowId>[0]['kind'];
const key = (kind: Kind, who: string, place: string) => sentRowId({ kind, userId: uid[who]!, place, form: SHEET })!;

/** Each table a sheet writes, with the least row a real press writes. */
const WRITES: Array<{ table: string; kind: Kind; who: 'host' | 'supplier'; sql: string; args: () => unknown[] }> = [
  { table: 'event_vendor_payments', kind: 'payment', who: 'host', sql: `(payment_id, event_id, vendor_id, amount_php, paid_at) VALUES ($1, $2, $3, 15000, current_date)`, args: () => [id.event, id.booking] },
  { table: 'event_vendor_line_items', kind: 'expense_line', who: 'host', sql: `(line_item_id, event_id, vendor_id, label, amount_php) VALUES ($1, $2, $3, 'Flowers', 20000)`, args: () => [id.event, id.booking] },
  { table: 'event_costs', kind: 'expense', who: 'host', sql: `(cost_id, event_id, plan_group_id, label, amount_php, paid_php, created_by_user_id) VALUES ($1, $2, 'other', 'Rings', 20000, 0, $3)`, args: () => [id.event, uid.host] },
  { table: 'event_vendors', kind: 'expense_supplier', who: 'host', sql: `(vendor_id, event_id, category, vendor_name, status, source) VALUES ($1, $2, 'florist', 'Ana', 'contracted', 'host_manual')`, args: () => [id.event] },
  { table: 'event_manual_vendors', kind: 'own_supplier', who: 'host', sql: `(manual_vendor_id, event_id, business_name, contact_person, contact_number, created_by_user_id) VALUES ($1, $2, 'Ana', 'Ana', '0917', $3)`, args: () => [id.event, uid.host] },
  { table: 'vendor_change_orders', kind: 'change_order', who: 'host', sql: `(change_order_id, event_vendor_id, event_id, vendor_profile_id, raised_by, title, delta_amount_php, status, proposed_by_user_id) VALUES ($1, $2, $3, $4, 'couple', 'Extra hour', 5000, 'proposed', $5)`, args: () => [id.booking, id.event, id.shop, uid.host] },
  { table: 'vendor_change_orders', kind: 'change_order', who: 'supplier', sql: `(change_order_id, event_vendor_id, event_id, vendor_profile_id, raised_by, title, delta_amount_php, status, proposed_by_user_id) VALUES ($1, $2, $3, $4, 'vendor', 'Extra hour', 5000, 'proposed', $5)`, args: () => [id.booking, id.event, id.shop, uid.supplier] },
  { table: 'vendor_payment_asks', kind: 'payment_ask', who: 'supplier', sql: `(ask_id, event_vendor_id, event_id, vendor_profile_id, amount_php, status, asked_by_user_id) VALUES ($1, $2, $3, $4, 15000, 'open', $5)`, args: () => [id.booking, id.event, id.shop, uid.supplier] },
];
const count = (table: string) => one<number>(`SELECT count(*)::int AS v FROM public.${table}`);

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'helper', 'guest', 'supplier', 'stranger'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@guest-change.test`]))!;
  id.shop = (await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'The Shop', 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
    [uid.supplier],
  ))!;
  id.event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Guests', 'birthday', (now() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator'), ($1, $4, 'guest')`, [id.event, uid.host, uid.helper, uid.guest]);
  await db.query(
    `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, 'wedding_planner_external', now(), '{"areas":{"vendors":"edit"}}'::jsonb)`,
    [id.event, uid.helper],
  );
  id.thread = (await one<string>(
    `INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1, $2, $3, 'accepted') RETURNING thread_id AS v`,
    [id.event, id.shop, uid.host],
  ))!;
  id.booking = (await one<string>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php)
     VALUES ($1, 'photographer', 'The Shop', 'contracted', $2, 36000) RETURNING vendor_id AS v`,
    [id.event, id.shop],
  ))!;
});
after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
  await db.close();
});


for (const w of WRITES)
  scene(`${w.table} (${w.who}): the same sheet twice is one row, refused by the table’s own key`, async () => {
    const before = (await count(w.table))!;
    const press = (k: string) => as(w.who, `INSERT INTO public.${w.table} ${w.sql}`, [k, ...w.args()]);
    const k = key(w.kind, w.who, id.booking!);
    assert.equal(await press(k), null);
    assert.match(String(await press(k)), new RegExp(`^refused: .*"${w.table}_pkey"`));
    assert.equal(await count(w.table), before + 1);
  });

scene('a change order with its own key is still only for who may ask: a coordinator, a guest and a stranger may not', async () => {
  const w = WRITES.find((x) => x.table === 'vendor_change_orders' && x.who === 'host')!;
  for (const who of ['helper', 'guest', 'stranger']) {
    const said = await as(who, `INSERT INTO public.vendor_change_orders ${w.sql}`, [key('change_order', who, id.booking!), id.booking, id.event, id.shop, uid[who]]);
    assert.match(String(said), /^refused: .*(row-level security|permission denied)/, who);
  }
  assert.equal(await count('vendor_change_orders'), 0);
});

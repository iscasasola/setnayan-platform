/**
 * A package is saved in one step, a line is taken out in one step, and a host writes only their own part of a package
 * booking — the lock, the supplier's yes, the release, the save and the removal walked over the replayed schema with its
 * real rules, each with a step that fails in the middle.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/a-package-is-written-in-one-step.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';
import { countActiveBookings } from '@/lib/package-draft-loader';
import { packageItemsForSave } from '@/lib/package-save-items';
import type { DraftPackage } from '@/lib/package-authoring';
import { createReplayedDb, setAuthUid } from './replay-migrations';
import { makeAdminClient } from './supabase-over-pglite'; // also installs the `server-only` shim

let db: PGlite;
let n = 0;
type Row = Record<string, unknown>;
type Shop = { uid: string; shop: string };
let mine: Shop;
let other: Shop;

/** One statement as a signed-in person, as nobody ('anon'), or as the server (null: the service key). */
async function run<T = Row>(uid: string | null, sql: string, args: unknown[] = []): Promise<T[]> {
  const role = uid === null ? 'service_role' : uid === 'anon' ? 'anon' : 'authenticated';
  await setAuthUid(db, role === 'authenticated' ? uid : null);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
  await db.exec(`SET ROLE ${role}`);
  try {
    return (await db.query<T>(sql, args as never[])).rows;
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
/** The test's own writes, as the owner of the tables. */
const set = async <T = Row>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args as never[])).rows;
const id = async (sql: string, args: unknown[] = []) => String(Object.values((await set(sql, args))[0]!)[0]);
const user = (email: string) => id(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [email]);

/* ── the shop's save ─────────────────────────────────────────────────────── */

const line = (name: string, order: number, more: Row = {}) => ({
  canonical_service: 'catering',
  service_description: name,
  is_default_included: true,
  is_required: false,
  replacement_value_centavos: 100_000,
  display_order: order,
  options: [],
  ...more,
});
const pack = (more: Row = {}) => ({
  package_name: 'Garden table',
  total_price_centavos: 8_000_000,
  consumable_budget_centavos: 0,
  is_consumable_flexible: false,
  includes_setnayan_gift: false,
  gift_pack_code: null,
  primary_canonical_service: 'catering',
  ...more,
});
/** A menu with a choice, and a follow-up that hangs on one of its answers. */
const menu = () => [
  line('Buffet', 0, {
    options: [
      { ref: 'o1', option_label: 'Beef', price_delta_centavos: 0, is_default: true, is_available: true },
      { ref: 'o2', option_label: 'Lamb', price_delta_centavos: 500_000, is_default: false, is_available: true },
    ],
  }),
  line('Lamb sauce', 1, { parent_option_ref: 'o2', is_default_included: false }),
  line('Dessert', 2),
];
const save = async (uid: string, shop: string, packageId: string | null, row: Row, items: Row[] | null) =>
  (await run<{ r: { status: string; package_id?: string } }>(uid, `SELECT public.save_vendor_package($1, $2, $3::jsonb, $4::jsonb) AS r`, [
    shop,
    packageId,
    JSON.stringify(row),
    items && JSON.stringify(items),
  ]))[0]!.r;
const created = async () => (await save(mine.uid, mine.shop, null, pack(), menu())).package_id!;
const holds = async (packageId: string) => {
  const p = (await set<{ package_name: string; total: number; is_active: boolean }>(`SELECT package_name, total_price_centavos::int AS total, is_active FROM public.vendor_packages WHERE package_id = $1`, [packageId]))[0]!;
  const lines = await set<{ l: string }>(
    `SELECT i.service_description || COALESCE(' < ' || p.option_label, '') || COALESCE(' [' || (SELECT string_agg(o.option_label, ',' ORDER BY o.display_order) FROM public.vendor_package_item_options o WHERE o.item_id = i.item_id) || ']', '') AS l
       FROM public.vendor_package_items i LEFT JOIN public.vendor_package_item_options p ON p.option_id = i.parent_option_id
      WHERE i.package_id = $1 ORDER BY i.display_order`,
    [packageId],
  );
  return { ...p, lines: lines.map((r) => r.l) };
};
const MENU = ['Buffet [Beef,Lamb]', 'Lamb sauce < Lamb', 'Dessert'];

/* ── the couple's booking ────────────────────────────────────────────────── */

type World = { couple: string; event: string; pkg: string; booking: string; anchor: string; items: string[] };

/** The lock, written as `lockPackage` writes it: the booking by the server, the lines and the main line's id by the couple. */
async function lock(ask = false): Promise<World> {
  const pkg = await created();
  const items = (await set<{ item_id: string }>(`SELECT item_id FROM public.vendor_package_items WHERE package_id = $1 AND parent_option_id IS NULL ORDER BY display_order`, [pkg])).map((r) => r.item_id);
  const tag = `w${++n}`;
  const couple = await user(`${tag}@one-step.test`);
  const event = await id(`INSERT INTO public.events (display_name, event_type) VALUES ($1, 'birthday') RETURNING event_id`, [tag]);
  await set(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, couple]);
  await set(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source) VALUES ($1, $2, 'explore')`, [event, mine.shop]);
  const booking = (
    await run<{ booking_id: string }>(
      null,
      `INSERT INTO public.event_vendor_packages (event_id, package_id, status, customizations_json, total_locked_centavos, locked_at) VALUES ($1, $2, $3, $4::jsonb, 8000000, $5) RETURNING booking_id`,
      [event, pkg, ask ? 'considering' : 'locked', JSON.stringify({ agreed_package: { v: 1, name: 'Garden table' } }), ask ? null : new Date().toISOString()],
    )
  )[0]!.booking_id;
  const rows = await run<{ vendor_id: string; package_role: string }>(
    couple,
    `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, event_vendor_package_id, package_role, total_cost_php, package_item_id, lock_request_state, lock_requested_at, lock_requested_by_user_id)
     VALUES ($1, 'Lab Table', 'catering', $2, $3, $4, 'anchor', 80000, $5, $7, $8, $9), ($1, 'Lab Table', 'catering', $2, $3, $4, 'covered', NULL, $6, NULL, NULL, NULL)
     RETURNING vendor_id, package_role`,
    [event, ask ? 'considering' : 'contracted', mine.shop, booking, items[0], items[1], ask ? 'pending' : null, ask ? new Date().toISOString() : null, ask ? couple : null],
  );
  const anchor = rows.find((r) => r.package_role === 'anchor')!.vendor_id;
  const at = await run(couple, `UPDATE public.event_vendor_packages SET primary_event_vendor_id = $1 WHERE booking_id = $2 RETURNING booking_id`, [anchor, booking]);
  assert.equal(at.length, 1);
  return { couple, event, pkg, booking, anchor, items };
}
const standing = async (w: World) => {
  const b = (await set<{ status: string; total: number; removed: string[] | null; at: string }>(`SELECT status, total_locked_centavos::int / 100 AS total, customizations_json -> 'removed_item_ids' AS removed, updated_at::text AS at FROM public.event_vendor_packages WHERE booking_id = $1`, [w.booking]))[0];
  const lines = await set<{ l: string }>(`SELECT label || ' ' || amount_php::int AS l FROM public.event_vendor_line_items WHERE vendor_id = $1 AND is_change_delta ORDER BY created_at, amount_php`, [w.anchor]);
  const roles = await set<{ r: string }>(`SELECT package_role || ':' || status AS r FROM public.event_vendors WHERE event_vendor_package_id = $1 ORDER BY 1`, [w.booking]);
  return { ...b, changes: lines.map((r) => r.l), rows: roles.map((r) => r.r) };
};
async function takeOut(w: World, item: string, to: number, o: { actor?: string; as?: string | null; readAt?: string; custom?: Row; name?: string } = {}) {
  const b = (await set<{ c: Row; at: string }>(`SELECT customizations_json AS c, updated_at::text AS at FROM public.event_vendor_packages WHERE booking_id = $1`, [w.booking]))[0]!;
  const custom = { ...b.c, removed_item_ids: [...((b.c.removed_item_ids as string[]) ?? []), item], ...o.custom };
  return (
    await run<{ r: { status: string; floor_centavos?: number; taken_off_centavos?: number; vendor_profile_id?: string } }>(
      o.as === undefined ? null : o.as,
      `SELECT public.take_package_line_out($1, $2, $3, $4, $5, $6::timestamptz, $7::jsonb, 0, $8, NULL) AS r`,
      [o.actor ?? w.couple, w.event, w.booking, item, o.name ?? 'Dessert', o.readAt ?? b.at, JSON.stringify(custom), to * 100],
    )
  )[0]!.r;
}
const pay = (w: World) => set(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, paid_at, vendor_confirmed_at) VALUES ($1, $2, 20000, now(), now())`, [w.event, w.anchor]);
/** Makes the named write fail once, half way through whatever is running. */
async function breaking<T>(table: string, when: string, f: () => Promise<T>): Promise<void> {
  await db.exec(`CREATE OR REPLACE FUNCTION public.lab_break() RETURNS trigger LANGUAGE plpgsql AS $b$ BEGIN RAISE EXCEPTION 'lab_break'; END $b$;
    CREATE TRIGGER zz_lab_break BEFORE ${when} FOR EACH ROW EXECUTE FUNCTION public.lab_break();`);
  try {
    await assert.rejects(f(), /lab_break/);
  } finally {
    await db.exec(`DROP TRIGGER zz_lab_break ON public.${table}`);
  }
}

before(async () => {
  db = (await createReplayedDb()).db;
  const shop = async (name: string) => {
    const uid = await user(`${name}@one-step.test`);
    const s = await id(`INSERT INTO public.vendor_profiles (user_id, business_name, services, public_visibility) VALUES ($1, $2, ARRAY['catering']::text[], 'verified') RETURNING vendor_profile_id`, [uid, name]);
    return { uid, shop: s };
  };
  mine = await shop('mine');
  other = await shop('other');
});
after(async () => {
  await db?.close();
});

/* ── 1 · the save ────────────────────────────────────────────────────────── */

test('a new package lands whole, unlisted, its follow-up on the right answer', async () => {
  assert.deepEqual(await holds(await created()), { package_name: 'Garden table', total: 8_000_000, is_active: false, lines: MENU });
});

test('a save replaces the lines and keeps the package online; a name alone keeps the lines', async () => {
  const p = await created();
  await set(`UPDATE public.vendor_packages SET is_active = true WHERE package_id = $1`, [p]);
  assert.equal((await save(mine.uid, mine.shop, p, pack({ package_name: 'Hall table', total_price_centavos: 7_000_000 }), [line('Buffet', 0)])).status, 'ok');
  assert.deepEqual(await holds(p), { package_name: 'Hall table', total: 7_000_000, is_active: true, lines: ['Buffet'] });
  assert.equal(await id(`SELECT (updated_at > created_at)::text FROM public.vendor_packages WHERE package_id = $1`, [p]), 'true', 'the row does not say when it was saved');
  assert.equal((await save(mine.uid, mine.shop, p, pack({ package_name: 'Hall', total_price_centavos: 7_000_000 }), null)).status, 'ok');
  assert.deepEqual((await holds(p)).lines, ['Buffet']);
});

test('a save that fails at any step leaves the package as it was, and a new one is not there at all', async () => {
  const p = await created();
  const was = await holds(p);
  const changed = () => save(mine.uid, mine.shop, p, pack({ package_name: 'Half done' }), [line('First', 0), line('Second', 1, { options: [{ ref: 'x', option_label: 'X', price_delta_centavos: 0, is_default: true, is_available: true }] })]);
  await breaking('vendor_package_items', `INSERT ON public.vendor_package_items`, changed);
  await breaking('vendor_package_item_options', `INSERT ON public.vendor_package_item_options`, changed);
  await breaking('vendor_package_items', `DELETE ON public.vendor_package_items`, changed);
  await assert.rejects(save(mine.uid, mine.shop, p, pack(), [line('First', 0), line('Lost', 1, { parent_option_ref: 'nobody', is_default_included: false })]), /PARENT_CHOICE_MISSING/);
  await assert.rejects(save(mine.uid, mine.shop, p, pack(), []), /BAD_INPUT/);
  assert.deepEqual(await holds(p), was);
  const count = () => id(`SELECT count(*) FROM public.vendor_packages`);
  const before = await count();
  await breaking('vendor_package_item_options', `INSERT ON public.vendor_package_item_options`, created);
  assert.equal(await count(), before);
});

test('only the shop saves its package, and a follow-up is never part of the price', async () => {
  const p = await created();
  await assert.rejects(save(other.uid, mine.shop, p, pack({ package_name: 'Taken' }), menu()), /NOT_YOUR_SHOP/);
  assert.equal((await save(other.uid, other.shop, p, pack({ package_name: 'Taken' }), menu())).status, 'not_found');
  await assert.rejects(save('anon', mine.shop, p, pack(), menu()), /permission denied/);
  await assert.rejects(save(mine.uid, mine.shop, p, pack(), [menu()[0]!, line('Sauce', 1, { parent_option_ref: 'o2' })]), /followup_not_default_included/);
  const card = await id(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active) VALUES ($1, 'catering', false) RETURNING vendor_service_id`, [other.shop]);
  await assert.rejects(save(mine.uid, mine.shop, p, pack(), [line('Their card', 0, { vendor_service_id: card })]));
  assert.deepEqual((await holds(p)).lines, MENU);
});

test('a booked package takes a new name and nothing else; a declined ask and a release open it again', async () => {
  const w = await lock();
  const kept = async (uid: string) => (await run<{ c: number | null }>(uid, `SELECT public.package_bookings_to_keep($1) AS c`, [w.pkg]))[0]!.c;
  assert.equal(await kept(mine.uid), 1);
  assert.equal(await kept(other.uid), null, 'another shop is told a number');
  assert.equal(await kept(w.couple), null);
  assert.equal((await save(mine.uid, mine.shop, w.pkg, pack(), menu())).status, 'booked');
  assert.equal((await save(mine.uid, mine.shop, w.pkg, pack({ total_price_centavos: 9_000_000 }), null)).status, 'booked');
  assert.equal((await save(mine.uid, mine.shop, w.pkg, pack({ includes_setnayan_gift: true }), null)).status, 'booked');
  assert.equal((await save(mine.uid, mine.shop, w.pkg, pack({ package_name: 'New name' }), null)).status, 'ok');
  assert.deepEqual(await holds(w.pkg), { package_name: 'New name', total: 8_000_000, is_active: false, lines: MENU });
  await run(w.couple, `UPDATE public.event_vendor_packages SET status = 'released', released_at = now() WHERE booking_id = $1`, [w.booking]);
  assert.equal(await kept(mine.uid), 0);

  const asked = await lock(true);
  assert.equal((await save(mine.uid, mine.shop, asked.pkg, pack(), menu())).status, 'booked', 'an ask waiting for the answer holds the package');
  await set(`UPDATE public.event_vendors SET lock_request_state = 'declined', lock_declined_at = now() WHERE vendor_id = $1`, [asked.anchor]);
  assert.equal((await save(mine.uid, mine.shop, asked.pkg, pack(), menu())).status, 'ok');
});

/** The reads `countActiveBookings` makes, over the real database. */
const reader = (uid: string | null) =>
  ({
    from: (table: string) => {
      const where: string[] = [];
      const args: unknown[] = [];
      const q = {
        select: () => q,
        eq: (c: string, v: unknown) => (args.push(v), where.push(`${c}::text = $${args.length}`), q),
        in: (c: string, v: unknown[]) => (args.push(v), where.push(`${c}::text = ANY ($${args.length}::text[])`), q),
        maybeSingle: async () => ({ data: (await run(uid, `SELECT * FROM public.${table} WHERE ${where.join(' AND ')}`, args))[0] ?? null, error: null }),
        then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) =>
          run(uid, `SELECT * FROM public.${table} WHERE ${where.join(' AND ')}`, args).then((data) => ({ data, error: null })).then(ok, no),
      };
      return q;
    },
  }) as unknown as SupabaseClient;

test('the page and the database count the same bookings, in every state one can be in', async () => {
  const states: [string, boolean, string, number][] = [
    ['asked', true, ``, 1],
    ['asked, past the deadline', true, `UPDATE public.event_vendors SET lock_request_expires_at = now() - interval '1 hour' WHERE vendor_id = $1`, 0],
    ['declined', true, `UPDATE public.event_vendors SET lock_request_state = 'declined', lock_declined_at = now() WHERE vendor_id = $1`, 0],
    ['withdrawn', true, `UPDATE public.event_vendors SET lock_request_state = 'cancelled', lock_request_cancelled_at = now() WHERE vendor_id = $1`, 0],
    ['booked', false, ``, 1],
    ['deposit paid', false, `UPDATE public.event_vendors SET status = 'deposit_paid' WHERE vendor_id = $1`, 1],
    ['finished', false, `UPDATE public.event_vendors SET status = 'complete' WHERE vendor_id = $1`, 1],
    ['released', false, `UPDATE public.event_vendor_packages SET status = 'released', released_at = now() WHERE booking_id = (SELECT event_vendor_package_id FROM public.event_vendors WHERE vendor_id = $1)`, 0],
    ['booked, its line let go', false, `UPDATE public.event_vendors SET status = 'considering' WHERE vendor_id = $1`, 0],
    ['booked, its line gone', false, `DELETE FROM public.event_vendors WHERE vendor_id = $1`, 1],
    ['asked, its line gone', true, `DELETE FROM public.event_vendors WHERE vendor_id = $1`, 0],
  ];
  for (const [name, ask, sql, count] of states) {
    const w = await lock(ask);
    if (sql) {
      await db.exec(`SET session_replication_role = replica`);
      assert.equal((await set(`${sql} RETURNING 1`, [w.anchor])).length, 1, name);
      await db.exec(`SET session_replication_role = origin`);
    }
    const page = await countActiveBookings(reader(mine.uid), reader(null), mine.shop, w.pkg);
    const database = (await run<{ c: number }>(mine.uid, `SELECT public.package_bookings_to_keep($1) AS c`, [w.pkg]))[0]!.c;
    assert.deepEqual([page, database], [count, count], name);
  }
});

test('the app sends a draft the way the save takes it: parents first, each line in its own place', async () => {
  const item = (ref: string, more: Row = {}) => ({ ref, canonical_service: 'catering', service_description: ` ${ref} `, is_default_included: true, is_required: false, replacement_value_centavos: 0, options: [], ...more });
  const draft = {
    items: [
      item('Sauce', { is_default_included: false, parentRef: { itemRef: 'Buffet', optionRef: 'lamb' }, pickMin: 1 }),
      item('Buffet', { maxExtraHours: 2, options: [{ ref: 'lamb', label: ' Lamb ', price_delta_centavos: 0, is_default: false, is_available: true }] }),
    ],
  } as unknown as DraftPackage;
  const lines = packageItemsForSave(draft);
  assert.ok(lines.ok);
  const saved = await save(mine.uid, mine.shop, null, pack(), lines.items);
  assert.deepEqual((await holds(saved.package_id!)).lines, ['Sauce < Lamb', 'Buffet [Lamb]']);
  const lost = packageItemsForSave({ items: [item('Sauce', { parentRef: { itemRef: 'Gone', optionRef: 'x' } })] } as unknown as DraftPackage);
  assert.ok(!lost.ok && lost.problems[0]!.code === 'followup_parent_unknown');
});

/* ── 2 · the removal ─────────────────────────────────────────────────────── */

test('a removal writes the change, the booking and the line’s row together; the main line leaves the supplier', async () => {
  const w = await lock();
  const first = await takeOut(w, w.items[1]!, 70_000);
  assert.deepEqual(first, { status: 'removed', taken_off_centavos: 1_000_000, vendor_profile_id: mine.shop });
  let now = await standing(w);
  assert.deepEqual([now.total, now.changes, now.rows], [70_000, ['Taken out: Dessert -10000'], ['anchor:contracted']]);
  assert.equal((await takeOut(w, w.items[1]!, 60_000)).status, 'already');
  assert.equal((await takeOut(w, w.items[0]!, 30_000, { name: 'Buffet' })).status, 'removed');
  now = await standing(w);
  assert.deepEqual([now.total, now.changes.sort(), now.rows], [30_000, ['Taken out: Buffet -40000', 'Taken out: Dessert -10000'], ['anchor:contracted']]);
});

test('a removal that fails half way leaves everything as it was', async () => {
  const w = await lock();
  const was = await standing(w);
  const out = () => takeOut(w, w.items[1]!, 70_000);
  await breaking('event_vendor_line_items', `INSERT ON public.event_vendor_line_items`, out);
  await breaking('event_vendor_packages', `UPDATE ON public.event_vendor_packages`, out);
  await breaking('event_vendors', `DELETE ON public.event_vendors`, out);
  assert.deepEqual(await standing(w), was);
});

test('a deal agreed in the chat in between is kept, and a booking that moved is not written over', async () => {
  const w = await lock();
  const stale = (await standing(w)).at!;
  await run(null, `SELECT public.record_agreed_price_change($1, $2, 90000)`, [w.event, w.anchor]);
  assert.equal((await takeOut(w, w.items[1]!, 70_000)).status, 'removed');
  assert.equal(Number(await id(`SELECT SUM(amount_php)::int FROM public.event_vendor_line_items WHERE vendor_id = $1`, [w.anchor])), 0, '80,000 + 10,000 − 10,000');
  assert.equal((await takeOut(w, w.items[0]!, 30_000, { readAt: stale })).status, 'moved');
  assert.equal((await standing(w)).total, 70_000);
});

test('after a confirmed payment nothing goes under what was paid for', async () => {
  const w = await lock();
  await takeOut(w, w.items[1]!, 70_000);
  await pay(w);
  assert.deepEqual(await takeOut(w, w.items[0]!, 30_000), { status: 'below_floor', floor_centavos: 7_000_000 });
  // Raised to ₱100,000 since: the first agreed total is the least it may come back to.
  await run(null, `SELECT public.record_agreed_price_change($1, $2, 100000)`, [w.event, w.anchor]);
  assert.deepEqual(await takeOut(w, w.items[0]!, 30_000), { status: 'below_floor', floor_centavos: 10_000_000 });
  assert.equal((await standing(w)).total, 70_000);
  assert.equal((await takeOut(w, w.items[0]!, 70_000, { name: 'Free extra' })).status, 'removed', 'a line that takes nothing off is no change');
});

test('a booking with no agreed total is refused, and figures that do not follow from the booking are too', async () => {
  const w = await lock();
  await db.exec(`SET session_replication_role = replica`);
  await set(`UPDATE public.event_vendors SET total_cost_php = 0 WHERE vendor_id = $1`, [w.anchor]);
  await db.exec(`SET session_replication_role = origin`);
  assert.equal((await takeOut(w, w.items[1]!, 70_000)).status, 'no_agreed_total');
  const x = await lock();
  await assert.rejects(takeOut(x, x.items[1]!, 90_000), /BAD_INPUT/);
  await assert.rejects(takeOut(x, x.items[1]!, 70_000, { custom: { agreed_package: { v: 1, name: 'Another' } } }), /BAD_INPUT/);
  await assert.rejects(takeOut(x, x.items[1]!, 70_000, { custom: { removed_item_ids: [x.items[0]] } }), /BAD_INPUT/);
});

test('only the server takes a line out, and only for one of the couple', async () => {
  const w = await lock();
  await assert.rejects(takeOut(w, w.items[1]!, 70_000, { as: w.couple }), /permission denied/);
  await assert.rejects(takeOut(w, w.items[1]!, 70_000, { as: 'anon' }), /permission denied/);
  await assert.rejects(takeOut(w, w.items[1]!, 70_000, { actor: mine.uid }), /NOT_THE_COUPLE/);
  assert.equal((await standing(w)).total, 80_000);
});

test('the minimum is told to a host, and never to somebody whose amounts are hidden', async () => {
  const w = await lock();
  await pay(w);
  const helper = await user(`helper${++n}@one-step.test`);
  await set(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'coordinator')`, [w.event, helper]);
  await set(
    `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, 'wedding_planner_external', now(), '{"areas":{"vendors":"edit"}}'::jsonb)`,
    [w.event, helper],
  );
  const hidden = async (uid: string) => (await run<{ h: boolean }>(uid, `SELECT public.chat_money_hidden($1, $2) AS h`, [w.event, mine.shop]))[0]!.h;
  const reads = async (uid: string) => (await run(uid, `SELECT booking_id FROM public.event_vendor_packages WHERE booking_id = $1`, [w.booking])).length;
  assert.deepEqual([await hidden(w.couple), await reads(w.couple)], [false, 1]);
  assert.deepEqual([await hidden(helper), await reads(helper)], [true, 0], 'removeItemFromPackage stops at a booking it cannot read');
  assert.deepEqual(await takeOut(w, w.items[1]!, 70_000), { status: 'below_floor', floor_centavos: 8_000_000 });
  await assert.rejects(takeOut(w, w.items[1]!, 70_000, { actor: helper }), (e: Error) => /NOT_THE_COUPLE/.test(e.message) && !/[0-9]/.test(e.message));
  assert.equal((await standing(w)).total, 80_000);
});

/* ── 2b · the release ────────────────────────────────────────────────────── */

const letGo = async (w: World, actor = w.couple, as: string | null = null) =>
  (await run<{ r: { status: string; vendor_profile_id?: string } }>(as, `SELECT public.release_package($1, $2, $3) AS r`, [actor, w.event, w.booking]))[0]!.r;
const LOCKED = ['anchor:contracted', 'covered:contracted'];

test('a release lets the rows, the booking and its own place go together', async () => {
  const w = await lock();
  const pool = await id(`INSERT INTO public.vendor_schedule_pools (vendor_profile_id, pool_label, daily_booking_capacity) VALUES ($1, $2, 5) RETURNING pool_id`, [mine.shop, w.event.slice(0, 8)]);
  await set(`UPDATE public.events SET event_date = current_date + 200 WHERE event_id = $1`, [w.event]);
  const beside = await id(`INSERT INTO public.event_vendors (event_id, vendor_name, category, status) VALUES ($1, 'Lab Flowers', 'florist', 'contracted') RETURNING vendor_id`, [w.event]);
  for (const row of [w.anchor, beside]) await set(`INSERT INTO public.vendor_schedule_pool_bookings (pool_id, vendor_profile_id, event_id, event_vendor_id, booked_date) VALUES ($1, $4, $2, $3, current_date + 200)`, [pool, w.event, row, mine.shop]);
  const held = () => set<{ event_vendor_id: string }>(`SELECT event_vendor_id FROM public.vendor_schedule_pool_bookings WHERE event_id = $1 AND released_at IS NULL`, [w.event]);
  await set(`UPDATE public.event_vendors SET lock_request_state = 'agreed', lock_agreed_at = now() WHERE vendor_id = $1`, [w.anchor]);

  for (const [table, when] of [
    ['event_vendors', 'UPDATE ON public.event_vendors'],
    ['event_vendor_packages', 'UPDATE ON public.event_vendor_packages'],
    ['vendor_schedule_pool_bookings', 'UPDATE ON public.vendor_schedule_pool_bookings'],
  ] as const) {
    await breaking(table, when, () => letGo(w));
    assert.deepEqual([(await standing(w)).status, (await standing(w)).rows, (await held()).length], ['locked', LOCKED, 2], `failed at ${table}`);
  }

  assert.deepEqual(await letGo(w), { status: 'released', vendor_profile_id: mine.shop });
  const after = await standing(w);
  assert.deepEqual([after.status, after.total, after.rows], ['released', 80_000, ['covered:considering']]);
  assert.deepEqual((await held()).map((r) => r.event_vendor_id), [beside], 'another booking on the event keeps its place');
  assert.equal(await id(`SELECT lock_request_state FROM public.event_vendors WHERE vendor_id = $1`, [w.anchor]), 'cancelled');
  assert.equal((await letGo(w)).status, 'already');
});

test('a release asks about payments again, over every line, and leaves everything where it stood', async () => {
  const covered = (w: World) => id(`SELECT vendor_id FROM public.event_vendors WHERE event_vendor_package_id = $1 AND package_role = 'covered'`, [w.booking]);
  const log = (w: World, row: string) => set(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, paid_at) VALUES ($1, $2, 20000, now())`, [w.event, row]);
  const first = async (w: World) => {
    await set(`UPDATE public.event_vendors SET deposit_recorded_at = now() WHERE vendor_id = $1`, [w.anchor]);
    await set(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, paid_at, notes) VALUES ($1, $2, 20000, now(), 'Deposit (date held · awaiting vendor confirmation)')`, [w.event, w.anchor]);
  };
  const cases: [string, string, (w: World) => Promise<unknown>][] = [
    ['confirmed', 'money_moved', pay],
    ['logged', 'payment_logged', (w) => log(w, w.anchor)],
    ['logged on another line', 'payment_logged', async (w) => log(w, await covered(w))],
    ['a first payment marked', 'waits_for_answer', first],
    ['only the mark is left', 'waits_for_answer', async (w) => { await first(w); await set(`DELETE FROM public.event_vendor_payments WHERE vendor_id = $1`, [w.anchor]); }],
    ['the step after booked, unanswered', 'waits_for_answer', (w) => set(`UPDATE public.event_vendors SET status = 'deposit_paid' WHERE vendor_id = $1`, [w.anchor])],
    ['a first payment received', 'money_moved', async (w) => { await first(w); await run(mine.uid, `SELECT public.acknowledge_vendor_deposit($1)`, [w.anchor]); }],
    ['finished', 'money_moved', (w) => set(`UPDATE public.event_vendors SET status = 'complete' WHERE vendor_id = $1`, [w.anchor])],
  ];
  for (const [name, status, paid] of cases) {
    const w = await lock();
    await paid(w);
    const before = await standing(w);
    assert.equal((await letGo(w)).status, status, name);
    assert.deepEqual(await standing(w), before, name);
  }

  // The shop said it did not arrive: a first payment, and a later one.
  const refused = await lock();
  await first(refused);
  await run(mine.uid, `SELECT public.reject_vendor_deposit($1)`, [refused.anchor]);
  assert.equal((await letGo(refused)).status, 'released');
  const later = await lock();
  await log(later, later.anchor);
  await run(mine.uid, `SELECT public.refuse_vendor_payment(payment_id) FROM public.event_vendor_payments WHERE vendor_id = $1`, [later.anchor]);
  assert.equal((await letGo(later)).status, 'released');
  // A supplier with no shop: a logged payment only.
  const own = await lock();
  await first(own);
  await db.exec(`SET session_replication_role = replica`);
  await set(`UPDATE public.event_vendors SET marketplace_vendor_id = NULL, linked_vendor_profile_id = NULL WHERE event_vendor_package_id = $1`, [own.booking]);
  await db.exec(`SET session_replication_role = origin`);
  assert.equal((await letGo(own)).status, 'payment_logged');
  await set(`DELETE FROM public.event_vendor_payments WHERE vendor_id = $1`, [own.anchor]);
  assert.equal((await letGo(own)).status, 'released');
});

test('only the server releases, for one of the couple, and only a booking of that event', async () => {
  const w = await lock();
  for (const as of [w.couple, 'anon']) await assert.rejects(letGo(w, w.couple, as), /permission denied/);
  await assert.rejects(letGo(w, mine.uid), /NOT_THE_COUPLE/);
  const elsewhere = await lock();
  assert.equal((await letGo({ ...elsewhere, booking: w.booking })).status, 'not_found');
  assert.equal((await letGo(await lock(true))).status, 'not_booked');
  assert.deepEqual((await standing(w)).rows, LOCKED);
});

/* ── 3 · what a host writes ──────────────────────────────────────────────── */

test('the lock walks, and a booking whose lines could not be written is taken back', async () => {
  const w = await lock();
  assert.deepEqual((await standing(w)).rows, ['anchor:contracted', 'covered:contracted']);
  // The step in the middle failed: the booking stands alone, and the couple's session takes it back.
  const alone = (await run<{ booking_id: string }>(null, `INSERT INTO public.event_vendor_packages (event_id, package_id, status, total_locked_centavos) VALUES ($1, $2, 'considering', 8000000) RETURNING booking_id`, [w.event, w.pkg]))[0]!.booking_id;
  assert.equal((await run(w.couple, `DELETE FROM public.event_vendor_packages WHERE booking_id = $1 RETURNING booking_id`, [alone])).length, 1);
  assert.equal((await run(w.couple, `DELETE FROM public.event_vendor_packages WHERE booking_id = $1 RETURNING booking_id`, [w.booking])).length, 0, 'a booking that holds a supplier was deleted');
});

test('the shop’s yes books the package', async () => {
  const w = await lock(true);
  await breaking('event_vendor_packages', `UPDATE ON public.event_vendor_packages`, () => run(mine.uid, `SELECT public.vendor_agree_to_lock($1)`, [w.anchor]));
  assert.deepEqual([(await standing(w)).status, (await standing(w)).rows], ['considering', ['anchor:considering', 'covered:considering']]);
  const said = await run<{ r: { status: string } }>(mine.uid, `SELECT public.vendor_agree_to_lock($1) AS r`, [w.anchor]);
  assert.equal(said[0]!.r.status, 'ok');
  assert.deepEqual([(await standing(w)).status, (await standing(w)).rows], ['locked', ['anchor:contracted', 'covered:contracted']]);
});

const agree = async (row: string) => (await run<{ r: { status: string; package_lines_booked?: number } }>(mine.uid, `SELECT public.vendor_agree_to_lock($1) AS r`, [row]))[0]!.r;
const askAgain = (w: World) =>
  run(w.couple, `UPDATE public.event_vendors SET lock_request_state = 'pending', lock_requested_at = now(), lock_requested_by_user_id = $2 WHERE vendor_id = $1 RETURNING vendor_id`, [w.anchor, w.couple]);
const own = async (w: World) =>
  (await set<Row>(`SELECT status, package_role, event_vendor_package_id AS package, package_item_id AS item, total_cost_php::int AS total FROM public.event_vendors WHERE vendor_id = $1`, [w.anchor]))[0]!;

test('after a release the supplier is a booking on its own: its yes books only itself, at a total of its own', async () => {
  const w = await lock();
  assert.equal((await letGo(w)).status, 'released');
  assert.deepEqual(await own(w), { status: 'considering', package_role: null, package: null, item: null, total: null });
  const kept = async () => (await set<Row>(`SELECT status, total_locked_centavos::int / 100 AS total, primary_event_vendor_id AS main, customizations_json ? 'agreed_package' AS copy FROM public.event_vendor_packages WHERE booking_id = $1`, [w.booking]))[0]!;
  const record = { status: 'released', total: 80_000, main: w.anchor, copy: true };
  assert.deepEqual(await kept(), record);

  assert.equal((await askAgain(w)).length, 1);
  assert.deepEqual([(await agree(w.anchor)).status, await own(w)], ['ok', { status: 'contracted', package_role: null, package: null, item: null, total: null }]);
  assert.deepEqual([await kept(), (await standing(w)).rows], [record, ['covered:considering']], 'the released package came back');
  await run(w.couple, `UPDATE public.event_vendors SET total_cost_php = 45000 WHERE vendor_id = $1`, [w.anchor]);
  assert.equal((await own(w)).total, 45_000, 'a new total cannot be agreed');
});

test('what the app does right after a release still finds the accepted quote', async () => {
  const w = await lock();
  await set(`UPDATE public.event_vendors SET lock_request_state = 'agreed', lock_requested_at = now(), lock_agreed_at = now() WHERE vendor_id = $1`, [w.anchor]);
  await set(`INSERT INTO public.event_vendor_line_items (event_id, vendor_id, label, amount_php, is_change_delta) VALUES ($1, $2, 'More chairs', 5000, true)`, [w.event, w.anchor]);
  const quote = await id(`INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, line_items, valid_until, resolved_at) VALUES ($1, $2, 'Table', 'accepted', 8000000, '[]'::jsonb, CURRENT_DATE + 30, now()) RETURNING proposal_id`, [w.event, mine.shop]);
  const said = (await run<{ r: { status: string; vendor_profile_id: string } }>(null, `SELECT public.release_package($1, $2, $3) AS r`, [w.couple, w.event, w.booking]))[0]!.r;
  assert.deepEqual(said, { status: 'released', vendor_profile_id: mine.shop });
  const { retireQuoteOfCancelledBooking } = await import('@/lib/cancelled-quote.server');
  assert.equal(await retireQuoteOfCancelledBooking(makeAdminClient(db) as unknown as SupabaseClient, { eventId: w.event, vendorProfileId: said.vendor_profile_id, cancelled: true }), 'retired');
  assert.equal((await set<{ s: string }>(`SELECT status AS s FROM public.vendor_proposals WHERE proposal_id = $1`, [quote]))[0]!.s, 'superseded');
  assert.equal((await set(`SELECT 1 FROM public.event_vendor_line_items WHERE vendor_id = $1 AND is_change_delta`, [w.anchor])).length, 0, 'a change of the released booking counts on the next one');
  assert.equal((await set<{ l: string }>(`SELECT main_line_before #>> '{changes_of_this_booking,0,label}' AS l FROM public.event_vendor_packages WHERE booking_id = $1`, [w.booking]))[0]!.l, 'More chairs');
});

test('a first payment that was not received stays in the list, and the next booking has its own, with one fee on its own total', async () => {
  const w = await lock();
  const marks = async (php: number) => {
    await run(w.couple, `UPDATE public.event_vendors SET deposit_recorded_at = COALESCE(deposit_recorded_at, now()) WHERE vendor_id = $1`, [w.anchor]);
    return (await run<{ d: boolean }>(w.couple, `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, notes) VALUES ($1, $2, $3, 'Deposit (date held · awaiting vendor confirmation)') RETURNING is_deposit_record AS d`, [w.event, w.anchor, php]))[0]!.d;
  };
  assert.equal(await marks(9_000), true);
  await run(mine.uid, `SELECT public.reject_vendor_deposit($1, 'Nothing arrived')`, [w.anchor]);
  await set(`UPDATE public.event_vendors SET setnayan_gift_locked_at = now(), setnayan_gift_offered_at_lock = true, setnayan_gift_centavos_at_lock = 50000 WHERE vendor_id = $1`, [w.anchor]);
  assert.equal((await letGo(w)).status, 'released');

  const left = async () => (await set<{ n: number }>(`SELECT num_nonnulls(deposit_recorded_at, deposit_declined_at, deposit_decline_reason, deposit_declined_by_user_id, deposit_paid_php, deposit_proof_url, deposit_dispute_settled_at, deposit_acknowledged_at, setnayan_gift_locked_at, setnayan_gift_offered_at_lock, setnayan_gift_centavos_at_lock) AS n FROM public.event_vendors WHERE vendor_id = $1`, [w.anchor]))[0]!.n;
  assert.equal(await left(), 0);
  const pays = () => set<Row>(`SELECT amount_php::int AS php, is_deposit_record AS first, payment_refusal_reason AS why, payment_refused_at IS NOT NULL AS refused, vendor_confirmed_at IS NOT NULL AS confirmed FROM public.event_vendor_payments WHERE vendor_id = $1 ORDER BY amount_php`, [w.anchor]);
  const old = { php: 9_000, first: false, why: 'Nothing arrived', refused: true, confirmed: false };
  assert.deepEqual(await pays(), [old]);
  assert.equal((await set<{ r: string }>(`SELECT reason AS r FROM public.event_vendor_deposit_refusals WHERE event_vendor_id = $1`, [w.anchor]))[0]!.r, 'Nothing arrived');

  await set(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source) VALUES ($1, $2, 'explore') ON CONFLICT DO NOTHING`, [w.event, mine.shop]);
  await run(w.couple, `UPDATE public.event_vendors SET total_cost_php = 45000 WHERE vendor_id = $1`, [w.anchor]);
  await askAgain(w);
  assert.equal((await agree(w.anchor)).status, 'ok');
  assert.equal(await left(), 0, 'the new booking opens with an old answer on it');
  assert.equal(await marks(12_000), true, 'the new booking’s first payment is not its own');
  assert.equal((await run<{ r: { status: string } }>(mine.uid, `SELECT public.acknowledge_vendor_deposit($1) AS r`, [w.anchor]))[0]!.r.status, 'ok');
  assert.deepEqual(await pays(), [old, { php: 12_000, first: true, why: null, refused: false, confirmed: true }]);
  for (const _ of [1, 2]) await run(null, `SELECT public.booking_fee_open_lock_charge($1)`, [w.anchor]);
  assert.deepEqual(await set<Row>(`SELECT proposal_amount_centavos::int AS on_total, kind FROM public.booking_fee_charges WHERE event_vendor_id = $1`, [w.anchor]), [{ on_total: 4_500_000, kind: 'primary' }]);
});

test('packages let go before this: only a main line on which nothing stands is set free, and what it said is kept', async () => {
  const before = async (more = '') => {
    const w = await lock();
    await set(`UPDATE public.event_vendors SET status = 'considering' WHERE event_vendor_package_id = $1`, [w.booking]);
    await set(`UPDATE public.event_vendor_packages SET status = 'released', released_at = now() WHERE booking_id = $1`, [w.booking]);
    if (more) await set(`UPDATE public.event_vendors SET ${more} WHERE vendor_id = $1`, [w.anchor]);
    return w;
  };
  const free = await before();
  await set(`INSERT INTO public.event_vendor_line_items (event_id, vendor_id, label, amount_php, is_change_delta) VALUES ($1, $2, 'More chairs', 5000, true)`, [free.event, free.anchor]);
  const stand = [
    await before(`lock_request_state = 'pending', lock_requested_at = now()`),
    await before(`status = 'contracted'`),
    await before(`deposit_recorded_at = now()`),
    await before(),
    await lock(),
  ];
  await set(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php) VALUES ($1, $2, 1000)`, [stand[3]!.event, stand[3]!.anchor]);
  const were = await Promise.all(stand.map(own));
  const dir = join(import.meta.dirname, '../../../../supabase/migrations');
  const sql = readFileSync(join(dir, readdirSync(dir).find((n) => n.endsWith('_a_released_package_lets_its_supplier_go.sql'))!), 'utf8');
  for (const _ of [1, 2]) await db.exec(sql.slice(sql.indexOf('DO $once$')));
  assert.deepEqual(await own(free), { status: 'considering', package_role: null, package: null, item: null, total: null });
  assert.deepEqual(await Promise.all(stand.map(own)), were);
  const kept = (await set<{ b: string; k: Row }>(`SELECT booking_id AS b, main_line_before -> 'let_go_later' AS k FROM public.event_vendor_packages WHERE main_line_before ? 'let_go_later'`));
  assert.deepEqual(kept.map((x) => x.b), [free.booking], 'the count of the rows it changed');
  const { vendor_id, total_cost_php, package_item_id, agreed_changes, kept_at } = kept[0]!.k;
  assert.deepEqual([vendor_id, total_cost_php, package_item_id, (agreed_changes as Row[]).map((c) => c.label)], [free.anchor, 80_000, free.items[0], ['More chairs']]);
  assert.ok(kept_at);
});

test('a row that still names a package released before is answered for by itself', async () => {
  const w = await lock();
  await run(w.couple, `UPDATE public.event_vendors SET status = 'considering' WHERE event_id = $1 AND event_vendor_package_id = $2`, [w.event, w.booking]);
  await run(w.couple, `UPDATE public.event_vendor_packages SET status = 'released', released_at = now() WHERE booking_id = $1`, [w.booking]);
  await askAgain(w);
  assert.deepEqual([(await agree(w.anchor)).package_lines_booked, (await standing(w)).status, (await standing(w)).rows], [0, 'released', ['anchor:contracted', 'covered:considering']]);
});

test('the release of the app live before this one walks, and one that stopped half way is finished by the next press', async () => {
  const w = await lock();
  const lines = () => run(w.couple, `UPDATE public.event_vendors SET status = 'considering' WHERE event_id = $1 AND event_vendor_package_id = $2 RETURNING vendor_id`, [w.event, w.booking]);
  const row = () => run(w.couple, `UPDATE public.event_vendor_packages SET status = 'released', released_at = now() WHERE booking_id = $1 RETURNING booking_id`, [w.booking]);
  assert.equal((await lines()).length, 2);
  await breaking('event_vendor_packages', `UPDATE ON public.event_vendor_packages`, row);
  assert.equal((await standing(w)).status, 'locked');
  assert.equal((await lines()).length, 2);
  assert.equal((await row()).length, 1);
  assert.deepEqual([(await standing(w)).status, (await standing(w)).total], ['released', 80_000]);
});

test('a supplier row that goes first leaves the booking without it, for a couple’s own session', async () => {
  const w = await lock();
  assert.equal((await run(w.couple, `DELETE FROM public.event_vendors WHERE vendor_id = $1 RETURNING vendor_id`, [w.anchor])).length, 1);
  const main = await id(`SELECT COALESCE(primary_event_vendor_id::text, 'none') FROM public.event_vendor_packages WHERE booking_id = $1`, [w.booking]);
  assert.equal(main, 'none');
  assert.equal((await run(w.couple, `UPDATE public.event_vendor_packages SET status = 'released', released_at = now() WHERE booking_id = $1 RETURNING booking_id`, [w.booking])).length, 1);
});

test('a host cannot write the agreed figures, the copy, a yes or somebody else’s line', async () => {
  const w = await lock(true);
  const x = await lock();
  const at = (sql: string, args: unknown[] = []) => run(w.couple, `UPDATE public.event_vendor_packages SET ${sql} WHERE booking_id = '${w.booking}' RETURNING booking_id`, args);
  for (const sql of [`total_locked_centavos = 1`, `customizations_json = '{}'`, `remaining_consumable_centavos = 1`, `package_id = package_id`, `event_id = event_id`, `locked_at = now()`]) {
    await assert.rejects(at(sql), /permission denied/, sql);
  }
  await assert.rejects(at(`status = 'locked'`), /package_booking_is_only_released/);
  await assert.rejects(at(`status = 'released'`), /package_booking_is_only_released/);
  await assert.rejects(at(`released_at = now()`), /release_date/);
  await assert.rejects(at(`primary_event_vendor_id = $1`, [x.anchor]), /main_line_is_its_own/);
  await assert.rejects(run(w.couple, `INSERT INTO public.event_vendor_packages (event_id, package_id) VALUES ($1, $2)`, [w.event, w.pkg]), /permission denied/);
  await assert.rejects(run('anon', `UPDATE public.event_vendor_packages SET status = 'released'`), /permission denied/);
  await assert.rejects(run('anon', `DELETE FROM public.event_vendor_packages`), /permission denied/);
  for (const uid of [x.couple, mine.uid]) {
    assert.equal((await run(uid, `UPDATE public.event_vendor_packages SET status = 'released', released_at = now() WHERE booking_id = $1 RETURNING booking_id`, [w.booking])).length, 0);
  }
  await at(`status = 'released', released_at = now()`);
  await assert.rejects(at(`status = 'considering'`), /package_booking_is_only_released/);
  await assert.rejects(at(`released_at = now() + interval '1 day'`), /release_date/);
  assert.equal((await run(w.couple, `SELECT total_locked_centavos FROM public.event_vendor_packages WHERE booking_id = $1`, [w.booking])).length, 1, 'the couple reads their booking');
});

test('an event with a package booking can still be deleted by the server', async () => {
  const w = await lock();
  await set(`DELETE FROM public.events WHERE event_id = $1`, [w.event]);
  assert.equal(await standing(w).then((s) => s.status), undefined);
});

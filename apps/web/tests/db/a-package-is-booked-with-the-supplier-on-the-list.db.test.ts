/**
 * A package can be booked with a supplier who is on the couple's list already: `book_package` and the end of an ask,
 * walked over the replayed schema with its real rules. What the app writes is what these rows are: `lines()` is its shape.
 *
 * Run from apps/web: npx tsx --test tests/db/a-package-is-booked-with-the-supplier-on-the-list.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { whyPackageNotLocked } from '@/lib/why-package-not-locked';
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
  owner = await user('shop@on-the-list.test');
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
  const tag = `list${++n}`;
  const couple = await user(`${tag}@on-the-list.test`);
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
/** The shop on the list, as "Add to my list" writes it, with the couple's own notes on it. */
const onTheList = async (w: World, more = '') => {
  const v = (await run<{ vendor_id: string }>(w.couple, `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, notes, service_id, total_cost_php) VALUES ($1, 'Lab Table', 'cake_maker', 'considering', $2, 'Ask about the tasting', $3, 31000) RETURNING vendor_id`, [w.event, shop, card]))[0]!.vendor_id;
  if (more) await set(`UPDATE public.event_vendors SET ${more} WHERE vendor_id = $1`, [v]);
  return v;
};
/** Everything of the event that a press could change. */
const all = async (w: World) => {
  const q = (sql: string) => set<{ r: string }>(sql, [w.event]).then((x) => x.map((y) => y.r));
  return {
    rows: await q(`SELECT to_jsonb(v)::text AS r FROM public.event_vendors v WHERE event_id = $1 ORDER BY vendor_id`),
    bookings: await q(`SELECT to_jsonb(b)::text AS r FROM public.event_vendor_packages b WHERE event_id = $1 ORDER BY booking_id`),
    quotes: await q(`SELECT to_jsonb(p)::text AS r FROM public.vendor_proposals p WHERE event_id = $1 ORDER BY proposal_id`),
  };
};
const main = async (v: string) =>
  (await set<Row>(`SELECT status::text, category::text, package_role, event_vendor_package_id IS NOT NULL AS in_package, total_cost_php::int AS total, service_id, notes, lock_request_state AS ask FROM public.event_vendors WHERE vendor_id = $1`, [v]))[0]!;
const listed = async (w: World) => (await set<{ r: string }>(`SELECT COALESCE(package_role, 'own') || ':' || status AS r FROM public.event_vendors WHERE event_id = $1 AND archived_at IS NULL ORDER BY 1`, [w.event])).map((x) => x.r);
const quote = (w: World, status: string) =>
  id(`INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, line_items, valid_until, resolved_at) VALUES ($1, $2, 'Lunch', $3, 3100000, '[]'::jsonb, CURRENT_DATE + 30, CASE WHEN $3 = 'accepted' THEN now() END) RETURNING proposal_id`, [w.event, shop, status]);
const quoteIs = async (q: string) => (await set<{ status: string }>(`SELECT status FROM public.vendor_proposals WHERE proposal_id = $1`, [q]))[0]!.status;
const agree = (v: string) => run(owner, `SELECT public.vendor_agree_to_lock($1)`, [v]);

test('a shop nobody has added yet: the booking, its lines and its main line, as before', async () => {
  const w = await world();
  const said = await press(w);
  assert.equal(said.status, 'asked');
  assert.deepEqual(await listed(w), ['anchor:considering', 'covered:considering']);
  assert.equal((await main(said.main_line!)).total, 80_000);
  assert.equal((await set<{ p: string }>(`SELECT primary_event_vendor_id AS p FROM public.event_vendor_packages WHERE booking_id = $1`, [said.booking_id]))[0]!.p, said.main_line);
  await agree(said.main_line!);
  assert.deepEqual(await listed(w), ['anchor:contracted', 'covered:contracted']);
});

test('a considered supplier becomes the main line on the same row; the yes books the package at its own total', async () => {
  const w = await world();
  const v = await onTheList(w);
  const accepted = await quote(w, 'accepted');
  const open = await quote(w, 'sent');
  await set(`INSERT INTO public.event_vendor_line_items (event_id, vendor_id, label, amount_php, is_change_delta) VALUES ($1, $2, 'More chairs', 5000, true)`, [w.event, v]);
  const said = await press(w);
  assert.deepEqual([said.status, said.main_line], ['asked', v]);
  assert.deepEqual(await main(v), { status: 'considering', category: 'catering', package_role: 'anchor', in_package: true, total: 80_000, service_id: null, notes: 'Ask about the tasting', ask: 'pending' });
  assert.deepEqual([await quoteIs(accepted), await quoteIs(open)], ['superseded', 'superseded'], 'an old quote still stands beside the package');
  assert.equal((await set(`SELECT 1 FROM public.event_vendor_line_items WHERE vendor_id = $1 AND is_change_delta`, [v])).length, 0, 'a change agreed for an earlier booking counts on the package');
  await agree(v);
  assert.deepEqual(await listed(w), ['anchor:contracted', 'covered:contracted']);
  assert.equal((await main(v)).total, 80_000);
});

const ends: Array<[string, (v: string) => Promise<unknown>]> = [
  ['declined', (v) => run(owner, `SELECT public.vendor_decline_lock($1, 'Away that day')`, [v])],
  ['expired', async (v) => {
    await set(`UPDATE public.event_vendors SET lock_request_expires_at = now() - interval '1 minute' WHERE vendor_id = $1`, [v]);
    await run(null, `SELECT * FROM public.expire_stale_lock_requests()`);
  }],
  ['cancelled', async (v) => run((await set<{ u: string }>(`SELECT m.user_id AS u FROM public.event_members m JOIN public.event_vendors v USING (event_id) WHERE v.vendor_id = $1`, [v]))[0]!.u, `SELECT public.cancel_vendor_lock_request($1)`, [v])],
];
for (const [how, end] of ends) {
  test(`${how}: a considered supplier again, with what the row said before and no package total`, async () => {
    const w = await world();
    const v = await onTheList(w);
    await press(w);
    await end(v);
    assert.deepEqual(await main(v), { status: 'considering', category: 'cake_maker', package_role: null, in_package: false, total: 31_000, service_id: card, notes: 'Ask about the tasting', ask: how });
    assert.deepEqual(await listed(w), ['own:considering'], 'the package’s other lines stay on the list');

    // A supplier the package brought, and one whose price came from a quote: nothing of a price is left.
    const x = await world();
    const brought = (await press(x)).main_line!;
    await end(brought);
    assert.deepEqual(await main(brought), { status: 'considering', category: 'catering', package_role: null, in_package: false, total: null, service_id: null, notes: null, ask: how });
    const y = await world();
    const quoted = await onTheList(y, `status = 'shortlisted'`);
    await quote(y, 'accepted');
    await press(y);
    await end(quoted);
    assert.deepEqual([(await main(quoted)).status, (await main(quoted)).total], ['considering', null]);

    // And the package can be asked for again: the same rows, none twice.
    const before = (await set(`SELECT 1 FROM public.event_vendors WHERE event_id = $1`, [w.event])).length;
    assert.equal((await press(w)).status, 'asked');
    assert.deepEqual(await listed(w), ['anchor:considering', 'covered:considering']);
    assert.equal((await set(`SELECT 1 FROM public.event_vendors WHERE event_id = $1`, [w.event])).length, before);
  });
}

test('a package that was let go can be booked again', async () => {
  const w = await world();
  const first = await press(w);
  await agree(first.main_line!);
  assert.equal((await run<{ r: Said }>(null, `SELECT public.release_package($1, $2, $3) AS r`, [w.couple, w.event, first.booking_id]))[0]!.r.status, 'released');
  const again = await press(w);
  assert.deepEqual([again.status, again.main_line], ['asked', first.main_line]);
  assert.notEqual(again.booking_id, first.booking_id);
  await agree(again.main_line!);
  assert.deepEqual(await listed(w), ['anchor:contracted', 'covered:contracted']);
  assert.equal((await set<{ s: string }>(`SELECT status AS s FROM public.event_vendor_packages WHERE booking_id = $1`, [first.booking_id]))[0]!.s, 'released');
});

test('a supplier who is booked, asked, paid or in another package is answered for in words, and nothing changes', async () => {
  const w: World[] = [];
  for (let i = 0; i < 8; i++) w.push(await world());
  const second = await pack('Second table');
  const other = (x: World) => press(x, { pkg: second.pkg, ls: lines(second.items) });
  const cases: Array<[string, World, () => Promise<unknown>]> = [
    ['supplier_booked', w[0]!, () => onTheList(w[0]!, `status = 'contracted'`)],
    ['supplier_asked', w[1]!, () => onTheList(w[1]!, `lock_request_state = 'pending', lock_requested_at = now()`)],
    ['supplier_paid', w[2]!, async () => run(w[2]!.couple, `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php) VALUES ($1, $2, 2000)`, [w[2]!.event, await onTheList(w[2]!)])],
    ['supplier_paid', w[3]!, () => onTheList(w[3]!, `deposit_recorded_at = now()`)],
    ['other_package_asked', w[4]!, () => other(w[4]!)],
    ['other_package_booked', w[5]!, async () => agree((await other(w[5]!)).main_line!)],
    ['already_asked', w[6]!, () => press(w[6]!)],
    ['already_locked', w[7]!, async () => agree((await press(w[7]!)).main_line!)],
  ];
  for (const [want, x, given] of cases) {
    await given();
    const was = await all(x);
    const said = await press(x);
    assert.equal(said.status, want);
    assert.deepEqual(await all(x), was, `${want}: something was changed`);
    if (!want.startsWith('already')) assert.match(whyPackageNotLocked(said.status, 'Lab Table') ?? '', /Lab Table.*lock th/, want);
    if (/^(other|already)/.test(want)) assert.ok(said.booking_id, `${want}: no package to open`);
  }
});

test('a payment that was not received holds nothing, and an ask whose time is over does not either', async () => {
  const w = await world();
  await onTheList(w, `deposit_declined_at = now(), deposit_recorded_at = now()`);
  assert.equal((await press(w)).status, 'asked');
  const x = await world();
  const v = await onTheList(x, `lock_request_state = 'pending', lock_requested_at = now() - interval '3 days'`);
  await set(`UPDATE public.event_vendors SET lock_request_expires_at = now() - interval '1 day' WHERE vendor_id = $1`, [v]);
  assert.equal((await press(x)).status, 'asked');
});

test('a step that fails in the middle leaves every row exactly as it was', async () => {
  const w = await world();
  await onTheList(w);
  await quote(w, 'accepted');
  const was = await all(w);
  const bad = lines(w.items);
  bad[1]!.item_id = '00000000-0000-4000-8000-000000000000'; // the last line cannot be written
  await assert.rejects(press(w, { ls: bad }));
  assert.deepEqual(await all(w), was);
});

test('only a host of the event, through the server', async () => {
  const w = await world();
  const stranger = await user(`stranger${n}@on-the-list.test`);
  await assert.rejects(press(w, { actor: stranger }), /NOT_THE_COUPLE/);
  await assert.rejects(run(w.couple, `SELECT public.book_package($1, $2, $3, '{}', '{}', '[]', true)`, [w.couple, w.event, w.pkg]), /permission denied/);
});

test('booked outright, when suppliers are not asked first', async () => {
  const w = await world();
  const v = await onTheList(w);
  const said = await press(w, { ask: false });
  assert.deepEqual([said.status, said.main_line, (await main(v)).ask], ['booked', v, null]);
  assert.deepEqual(await listed(w), ['anchor:contracted', 'covered:contracted']);
});

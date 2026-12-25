/**
 * EACH SIDE WRITES ITS OWN PART (migration 20271404454332): a price change and its lines, a meeting, a handover and a
 * contract file. One side proposes or hands over, the other answers. Every refusal here stands beside the page's own
 * write, which must keep working, for the shop's owner, its manager, the hosts and their coordinator.
 *
 * Run: npx tsx --test tests/db/each-side-writes-its-own-part.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';
import { stripComments } from '@/lib/strip-comments';

let db: PGlite;
let n = 0;
/** People. `both` hosts the event and manages the shop; `shopPlanner` coordinates the event and manages the shop. */
const U = { owner: '', manager: '', agent: '', host: '', planner: '', shopPlanner: '', both: '', other: '' };
let shop = '';
let otherShop = '';
let ev = '';
let booking = '';
let otherBooking = '';
let quote = '';
let foreignQuote = '';

const one = async <T>(sql: string, args: unknown[] = []): Promise<T> => (await db.query<T>(sql, args)).rows[0]!;
const idOf = async (sql: string, args: unknown[] = []): Promise<string> => (await one<{ id: string }>(sql, args)).id;

const newUser = (tag: string) =>
  idOf(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${tag}-${++n}@side.test`],
  );
const newShop = (uid: string, name: string) =>
  idOf(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY['catering']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS id`,
    [uid, name],
  );
const newBooking = (shopId: string) =>
  idOf(
    `INSERT INTO public.event_vendors (event_id, marketplace_vendor_id, category, vendor_name, status)
     VALUES ($1, $2, 'catering', 'Kusina', 'contracted') RETURNING vendor_id AS id`,
    [ev, shopId],
  );
const newQuote = (shopId: string) =>
  idOf(
    `INSERT INTO public.vendor_proposals (vendor_profile_id, event_id, title, line_items, total_centavos, status, valid_until)
     VALUES ($1, $2, 'Quote', '[]', 1000000, 'sent', (now() + interval '30 days')::date) RETURNING proposal_id AS id`,
    [shopId, ev],
  );

async function as<T>(uid: string, run: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.exec('SET ROLE authenticated');
  try {
    return await run();
  } finally {
    await db.exec('RESET ROLE').catch(() => {});
    await setAuthUid(db, null);
  }
}
const refused = (uid: string, sql: string, args: unknown[], why: string) =>
  assert.rejects(as(uid, () => db.query(sql, args)), (e: { code?: string }) => e.code === '42501', why);
/** Rows an update touched; 0 when nothing matched. */
const touched = (uid: string, sql: string, args: unknown[]) =>
  as(uid, async () => (await db.query(sql, args)).affectedRows ?? 0);

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('RESET ROLE').catch(() => {});
  for (const k of Object.keys(U) as (keyof typeof U)[]) U[k] = await newUser(k);
  shop = await newShop(U.owner, 'Kusina');
  otherShop = await newShop(U.other, 'Iba');
  ev = await idOf(`INSERT INTO public.events (display_name, event_type) VALUES ('A day', 'birthday') RETURNING event_id AS id`);
  for (const [uid, type] of [[U.host, 'couple'], [U.both, 'couple'], [U.planner, 'coordinator'], [U.shopPlanner, 'coordinator']] as const) {
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, $3)`, [ev, uid, type]);
  }
  for (const [uid, role] of [[U.manager, 'admin'], [U.agent, 'agent'], [U.shopPlanner, 'admin'], [U.both, 'admin']] as const) {
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, $3)`, [shop, uid, role]);
  }
  booking = await newBooking(shop);
  otherBooking = await newBooking(otherShop);
  quote = await newQuote(shop);
  foreignQuote = await newQuote(otherShop);
});
after(async () => {
  await db?.close();
});

// ── the pages' own writes ────────────────────────────────────────────────────────────────────────────────────────────
const RAISE = `INSERT INTO public.proposal_amendments
  (event_id, event_vendor_id, vendor_profile_id, thread_id, base_proposal_id, raised_by, proposed_by_user_id, note, status)
  VALUES ($1, $2, $3, NULL, $4, $5, $6, 'A change', 'proposed') RETURNING amendment_id AS id, raised_by`;
const raise = (uid: string, side: 'vendor' | 'couple') =>
  as(uid, () => one<{ id: string; raised_by: string }>(RAISE, [ev, booking, shop, quote, side, uid]));
const LINES = `INSERT INTO public.proposal_amendment_items (amendment_id, event_id, vendor_profile_id, item_kind, label, amount_php, sort_order)
  VALUES ($1, $2, $3, 'discount', 'Less', -500, 0), ($1, $2, $3, 'request', 'Extra table', NULL, 1)`;
const ANSWER = `UPDATE public.proposal_amendments SET status = $2, decline_reason = NULL, updated_at = now() WHERE amendment_id = $1`;
const LOCK = `UPDATE public.proposal_amendments SET locked_at = now() WHERE amendment_id = $1`;

const MEET = `INSERT INTO public.event_appointments
  (event_id, vendor_profile_id, thread_id, kind, type, custom_label, location, scheduled_at, duration_min, status, initiated_by, proposed_by_user_id, note)
  VALUES ($1, $2, NULL, $6, 'custom', 'Tasting', $5, now() + interval '5 days', 30, 'proposed', $3, $4, NULL)
  RETURNING appointment_id AS id, initiated_by, proposed_by_user_id`;
const meet = (uid: string, side: 'vendor' | 'couple', kind = 'in_person', place: string | null = 'Our kitchen') =>
  as(uid, () => one<{ id: string; initiated_by: string; proposed_by_user_id: string }>(MEET, [ev, shop, side, uid, place, kind]));
const CONFIRM = `UPDATE public.event_appointments SET status = 'confirmed', updated_at = now() WHERE appointment_id = $1`;
const CANCEL = `UPDATE public.event_appointments SET status = 'cancelled', updated_at = now() WHERE appointment_id = $1`;
const ANOTHER = `UPDATE public.event_appointments SET previous_scheduled_at = scheduled_at, scheduled_at = now() + interval '9 days',
  initiated_by = $2, proposed_by_user_id = $3, status = 'proposed', updated_at = now() WHERE appointment_id = $1`;
const HAND = `INSERT INTO public.booking_handovers (event_vendor_id, event_id, vendor_profile_id, kind, label, payload, status)
  VALUES ($1, $2, $3, 'note', 'Photos', 'All sent', 'delivered') RETURNING handover_id AS id`;

test('1 · every column the pages send is still theirs to write', async () => {
  for (const [file, table, some] of [
    ['app/_components/negotiation-actions.ts', 'proposal_amendments', 9],
    ['app/_components/negotiation-actions.ts', 'event_appointments', 11],
    ['app/_components/appointments-actions.ts', 'event_appointments', 13],
    ['app/vendor-dashboard/clients/[eventId]/actions.ts', 'booking_handovers', 7],
  ] as const) {
    const s = stripComments(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8'));
    const found = new RegExp(`from\\('${table}'\\)\\s*\\.insert\\(\\{([\\s\\S]*?)\\n\\s*\\}\\)`).exec(s);
    assert.ok(found, `${file}: the ${table} insert is not where this test expects it`);
    const cols = [...found[1]!.matchAll(/^\s*([a-z0-9_]+)[:,]/gm)].map((m) => m[1]!);
    assert.ok(cols.length >= some, `${file} · ${table}: read only ${cols.length} columns`);
    const held = (
      await db.query<{ c: string }>(
        `SELECT column_name AS c FROM information_schema.column_privileges
          WHERE table_name = $1 AND grantee = 'authenticated' AND privilege_type = 'INSERT'`,
        [table],
      )
    ).rows.map((r) => r.c);
    for (const c of cols) assert.ok(held.includes(c), `${table}.${c} is sent by the page and not granted`);
  }
});

test('2 · a price change: raised by one side, answered by the other, locked by the hosts, then it stays', async () => {
  for (const uid of [U.owner, U.manager]) {
    const a = await raise(uid, 'vendor');
    await as(uid, () => db.query(LINES, [a.id, ev, shop]));
    await refused(uid, ANSWER, [a.id, 'accepted'], 'the supplier answered its own change');
    await refused(U.shopPlanner, ANSWER, [a.id, 'accepted'], 'the shop’s own person answered for the hosts');
    await refused(uid, LOCK, [a.id], 'the supplier locked it');
    assert.equal(await touched(U.host, ANSWER, [a.id, 'accepted']), 1);

    const line = (kind: string) =>
      idOf(`SELECT item_id AS id FROM public.proposal_amendment_items WHERE amendment_id = $1 AND item_kind = $2`, [a.id, kind]);
    const request = await line('request');
    const discount = await line('discount');
    const DONE = `UPDATE public.proposal_amendment_items SET delivered_at = now() WHERE item_id = $1`;
    await refused(U.host, DONE, [request], 'the hosts marked the supplier’s part delivered');
    assert.equal(await touched(uid, DONE, [request]), 1);
    await refused(uid, DONE, [discount], 'a discount is not delivered');
    await refused(uid, `UPDATE public.proposal_amendment_items SET amount_php = 1 WHERE item_id = $1`, [discount], 'an amount moved');
    await refused(uid, LINES, [a.id, ev, shop], 'a line was added to an answered change');

    assert.equal(await touched(U.host, LOCK, [a.id]), 1);
    for (const who of [uid, U.host]) {
      await refused(who, ANSWER, [a.id, 'declined'], 'a locked change was answered again');
      await refused(who, `UPDATE public.proposal_amendments SET locked_at = NULL WHERE amendment_id = $1`, [a.id], 'a lock was taken off');
      await refused(who, `DELETE FROM public.proposal_amendments WHERE amendment_id = $1`, [a.id], 'a locked change was removed');
    }
  }
  const b = await raise(U.host, 'couple');
  await refused(U.host, ANSWER, [b.id, 'accepted'], 'the hosts answered their own change');
  assert.equal(await touched(U.manager, ANSWER, [b.id, 'accepted']), 1);
  assert.equal(await touched(U.host, LOCK, [b.id]), 1);
});

test('3 · a price change starts proposed, carries its writer’s side, and is about this quotation and this booking', async () => {
  assert.equal((await raise(U.owner, 'couple')).raised_by, 'vendor');
  assert.equal((await raise(U.shopPlanner, 'couple')).raised_by, 'vendor');
  assert.equal((await raise(U.planner, 'vendor')).raised_by, 'couple');
  assert.equal((await raise(U.both, 'couple')).raised_by, 'couple', 'somebody on both sides says which');
  assert.equal((await raise(U.both, 'vendor')).raised_by, 'vendor');
  for (const status of ['accepted', 'declined', 'withdrawn']) {
    await refused(U.owner, RAISE.replace("'proposed')", `'${status}')`), [ev, booking, shop, quote, 'vendor', U.owner], status);
  }
  await refused(
    U.owner,
    `INSERT INTO public.proposal_amendments (event_id, vendor_profile_id, raised_by, proposed_by_user_id, locked_at) VALUES ($1, $2, 'vendor', $3, now())`,
    [ev, shop, U.owner],
    'born locked',
  );
  await refused(U.owner, RAISE, [ev, booking, shop, foreignQuote, 'vendor', U.owner], 'another shop’s quotation');
  await refused(U.owner, RAISE, [ev, otherBooking, shop, quote, 'vendor', U.owner], 'another shop’s booking');
  await refused(U.agent, RAISE, [ev, booking, shop, quote, 'vendor', U.agent], 'an agent’s seat raises none, as before');
  const a = await raise(U.owner, 'vendor');
  await refused(U.host, LINES, [a.id, ev, shop], 'the other side wrote its lines');
  await as(U.owner, () => db.query(LINES, [a.id, ev, shop]));
  await refused(U.owner, LINES, [a.id, ev, shop], 'more lines after the hosts could read it');
});

test('4 · a meeting: proposed by one side, answered by the other, cancelled by either', async () => {
  for (const [from, side, to, back] of [
    [U.owner, 'vendor', U.host, 'couple'],
    [U.manager, 'vendor', U.planner, 'couple'],
    [U.host, 'couple', U.manager, 'vendor'],
    [U.planner, 'couple', U.owner, 'vendor'],
  ] as const) {
    const m = await meet(from, side);
    assert.equal(m.initiated_by, side);
    await refused(from, CONFIRM, [m.id], `${side} confirmed its own proposal`);
    assert.equal(await touched(to, ANOTHER, [m.id, back, to]), 1);
    await refused(to, CONFIRM, [m.id], `${back} confirmed its own new time`);
    assert.equal(await touched(from, CONFIRM, [m.id]), 1);
    await refused(from, ANOTHER, [m.id, side, from], 'a confirmed time moved without the other side');
    await refused(from, `UPDATE public.event_appointments SET location = 'Elsewhere' WHERE appointment_id = $1`, [m.id], 'the place moved');
    assert.equal(await touched(from, CANCEL, [m.id]), 1);
    await refused(from, CONFIRM, [m.id], 'a cancelled meeting came back');
    await refused(from, `DELETE FROM public.event_appointments WHERE appointment_id = $1`, [m.id], 'a meeting was removed');
  }
});

test('5 · a meeting starts proposed and carries its writer’s side; an online one still gets its room', async () => {
  const m = await meet(U.owner, 'couple');
  assert.deepEqual([m.initiated_by, m.proposed_by_user_id], ['vendor', U.owner]);
  assert.equal((await meet(U.shopPlanner, 'couple')).initiated_by, 'vendor');
  for (const status of ['confirmed', 'done', 'cancelled']) {
    await refused(U.owner, MEET.replace("30, 'proposed'", `30, '${status}'`), [ev, shop, 'vendor', U.owner, null, 'in_person'], status);
  }
  // Its side is the writer's, whatever the row is asked to say.
  await as(U.owner, () => db.query(`UPDATE public.event_appointments SET initiated_by = 'couple' WHERE appointment_id = $1`, [m.id])).catch(() => {});
  assert.equal((await one<{ s: string }>(`SELECT initiated_by AS s FROM public.event_appointments WHERE appointment_id = $1`, [m.id])).s, 'vendor');
  await refused(U.owner, CONFIRM, [m.id], 'the supplier confirmed its own meeting');

  const v = await meet(U.host, 'couple', 'video', null);
  assert.equal(await touched(U.owner, CONFIRM, [v.id]), 1);
  const ROOM = `UPDATE public.event_appointments
      SET room_created_at = now(), room_created_by = $2, location = 'jitsi|https://meet.jit.si/Setnayan-ABCDEFGHJK', updated_at = now()
    WHERE appointment_id = $1 AND room_created_at IS NULL`;
  assert.equal(await touched(U.owner, ROOM, [v.id, U.owner]), 1);
  assert.equal(await touched(U.host, ROOM, [v.id, U.host]), 0);
});

test('6 · a handover: added waiting by the supplier, received by the hosts', async () => {
  for (const uid of [U.owner, U.manager]) {
    const h = await as(uid, () => one<{ id: string }>(HAND, [booking, ev, shop]));
    await refused(uid, `UPDATE public.booking_handovers SET status = 'acknowledged' WHERE handover_id = $1`, [h.id], 'received by its sender');
    await refused(uid, `DELETE FROM public.booking_handovers WHERE handover_id = $1`, [h.id], 'removed');
    await assert.rejects(as(uid, () => db.query(`SELECT public.acknowledge_handover($1)`, [h.id])), /not_your_event/);
    await as(U.host, () => db.query(`SELECT public.acknowledge_handover($1)`, [h.id]));
    const r = await one<{ status: string; at: string | null }>(
      `SELECT status, couple_acknowledged_at AS at FROM public.booking_handovers WHERE handover_id = $1`,
      [h.id],
    );
    assert.equal(r.status, 'acknowledged');
    assert.ok(r.at);
  }
  await refused(
    U.owner,
    `INSERT INTO public.booking_handovers (event_vendor_id, event_id, vendor_profile_id, kind, status, couple_acknowledged_at) VALUES ($1, $2, $3, 'note', 'delivered', now())`,
    [booking, ev, shop],
    'born received',
  );
  await refused(U.owner, HAND, [otherBooking, ev, shop], 'on another shop’s booking');
});

test('7 · a contract: read by both sides as before, written by the page’s own save', async () => {
  const id = await idOf(
    `INSERT INTO public.vendor_contracts (vendor_profile_id, event_id, title, file_url, file_name, file_size_bytes, status)
     VALUES ($1, $2, 'Terms', 'https://files.test/t.pdf', 't.pdf', 1000, 'sent_for_signature') RETURNING contract_id AS id`,
    [shop, ev],
  );
  const sees = (uid: string) =>
    as(uid, async () => (await db.query(`SELECT 1 FROM public.vendor_contracts WHERE contract_id = $1`, [id])).rows.length);
  for (const uid of [U.owner, U.manager, U.host, U.planner]) assert.equal(await sees(uid), 1);
  for (const uid of [U.other, U.agent]) assert.equal(await sees(uid), 0);
  for (const uid of [U.owner, U.manager, U.host]) {
    await refused(uid, `UPDATE public.vendor_contracts SET status = 'fully_signed' WHERE contract_id = $1`, [id], 'signed');
    await refused(uid, `DELETE FROM public.vendor_contracts WHERE contract_id = $1`, [id], 'removed');
    await refused(
      uid,
      `INSERT INTO public.vendor_contracts (vendor_profile_id, event_id, title, file_url, file_name, file_size_bytes) VALUES ($1, $2, 'T', 'u', 'f', 1)`,
      [shop, ev],
      'added',
    );
  }
  const page = stripComments(readFileSync(new URL('../../app/vendor-dashboard/contracts/actions.ts', import.meta.url), 'utf8'));
  assert.doesNotMatch(page, /supabase\s*\.from\('vendor_contracts'\)/, 'the contract page writes with a session that holds no write');
});

test('8 · the server’s own steps are not asked', async () => {
  const id = await idOf(
    `INSERT INTO public.proposal_amendments (event_id, vendor_profile_id, raised_by, proposed_by_user_id) VALUES ($1, $2, 'vendor', $3) RETURNING amendment_id AS id`,
    [ev, shop, U.owner],
  );
  await db.exec('SET ROLE service_role');
  try {
    await db.query(`UPDATE public.proposal_amendments SET status = 'withdrawn' WHERE amendment_id = $1`, [id]);
  } finally {
    await db.exec('RESET ROLE');
  }
  assert.equal((await one<{ s: string }>(`SELECT status AS s FROM public.proposal_amendments WHERE amendment_id = $1`, [id])).s, 'withdrawn');
});

/**
 * A paid booking ends through the same steps, package or not — run against the replayed schema.
 *
 * Every take-back button (Cancel, Undo, Change pick, Switch, a package's Release) asks `lib/booking-cancel-refusal.ts`.
 * It is called here for real, as the couple's own session, for a single supplier and for a package in every state.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/a-paid-booking-ends-through-the-same-steps.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PACKAGE_LINE_WORDS, whyBookingNotTakenBack, type TakeBack } from '@/lib/booking-cancel-refusal';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
let shop = '';
let owner = '';
let pool = '';
let n = 0;

type Row = Record<string, unknown>;
async function as(uid: string | null): Promise<void> {
  await db.exec('RESET ROLE');
  await setAuthUid(db, uid);
  if (uid) await db.exec('SET ROLE authenticated');
}
async function run(uid: string | null, sql: string, args: unknown[] = []): Promise<Row[]> {
  await as(uid);
  try {
    return (await db.query<Row>(sql, args as never[])).rows;
  } finally {
    await as(null);
  }
}
const id = async (sql: string, args: unknown[] = []) => String(Object.values((await run(null, sql, args))[0] ?? { x: null })[0]);
const user = (email: string) => id(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [email]);

/** The reads the question makes, as `uid`, over the real database. `broken` names a table whose read is refused. */
function client(uid: string, broken?: string): SupabaseClient {
  const answer = (sql: string, args: unknown[]) => run(uid, sql, args).then((data) => ({ data, error: null }), (error) => ({ data: null, error }));
  return {
    from: (table: string) => {
      const where: string[] = [];
      const args: unknown[] = [];
      let cols = '*';
      const q = {
        // `name:table!foreign_key(column)`: the rows of `table` that point at this one, as PostgREST gives them.
        select: (c: string) => (
          (cols = c.replace(/(\w+):(\w+)!\w+\((\w+)\)/g, (_, name, of, col) => `(SELECT coalesce(json_agg(json_build_object('${col}', x.${col})), '[]') FROM public.${of} x WHERE x.event_vendor_id = ${table}.vendor_id) AS ${name}`)), q
        ),
        eq: (c: string, v: unknown) => (args.push(v), where.push(`${c}::text = $${args.length}`), q),
        in: (c: string, v: unknown[]) => (args.push(v), where.push(`${c}::text = ANY ($${args.length}::text[])`), q),
        maybeSingle: async () => {
          const { data, error } = (await q) as { data: Row[] | null; error: unknown };
          return { data: data?.[0] ?? null, error };
        },
        then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) =>
          (table === broken ? Promise.resolve({ data: null, error: new Error('refused') }) : answer(`SELECT ${cols} FROM public.${table} WHERE ${where.join(' AND ')}`, args)).then(ok, no),
      };
      return q;
    },
    rpc: (fn: string, a: Row) => answer(`SELECT * FROM public.${fn}(${Object.keys(a).map((k, i) => `${k} => $${i + 1}`).join(', ')})`, Object.values(a)),
  } as unknown as SupabaseClient;
}

type State = 'nothing paid' | 'payment logged' | 'first payment recorded' | 'payment confirmed' | 'finished';
type World = { couple: string; event: string; booking: string | null; main: string; second: string | null };

async function booked(kind: 'single' | 'package', state: State, { daysAhead = 200, payOn = 'main' as 'main' | 'second' } = {}): Promise<World> {
  const tag = `w${++n}`;
  const couple = await user(`${tag}@same-steps.test`);
  const event = await id(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ($1, 'birthday', (now() AT TIME ZONE 'Asia/Manila')::date + $2::int, 'day') RETURNING event_id`, [tag, daysAhead > 0 ? daysAhead + n : daysAhead]);
  await run(null, `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, couple]);
  await run(null, `INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source) VALUES ($1, $2, 'explore')`, [event, shop]);
  let booking: string | null = null;
  if (kind === 'package') {
    const pkg = await id(`INSERT INTO public.vendor_packages (vendor_profile_id, package_name, total_price_centavos, primary_canonical_service) VALUES ($1, 'Garden table', 8000000, 'catering') RETURNING package_id`, [shop]);
    booking = await id(`INSERT INTO public.event_vendor_packages (event_id, package_id, status, locked_at, total_locked_centavos) VALUES ($1, $2, 'locked', now(), 8000000) RETURNING booking_id`, [event, pkg]);
  }
  const add = (category: string, role: string | null, total: number | null) =>
    id(
      `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, event_vendor_package_id, package_role, total_cost_php)
       VALUES ($1, 'Lab Table', $2::public.vendor_category, 'contracted', $3, $4, $5, $6) RETURNING vendor_id`,
      [event, category, shop, booking, role, total],
    );
  const main = await add('catering', booking ? 'anchor' : null, 80000);
  const second = booking ? await add('photobooth', 'covered', null) : null;
  if (booking) await run(null, `UPDATE public.event_vendor_packages SET primary_event_vendor_id = $1 WHERE booking_id = $2`, [main, booking]);

  // As recordDeposit writes it: the mark first, then the payment with its own note, which is what makes it the first one.
  const first = state !== 'nothing paid' && state !== 'payment logged';
  if (first) await run(couple, `UPDATE public.event_vendors SET deposit_recorded_at = now() WHERE vendor_id = $1`, [main]);
  if (state !== 'nothing paid') {
    await run(couple, `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, notes) VALUES ($1, $2, 20000, $3)`, [event, payOn === 'second' ? second : main, first ? 'Deposit (date held · awaiting vendor confirmation)' : null]);
  }
  if (state === 'payment confirmed' || state === 'finished') {
    assert.match(String((await run(owner, `SELECT public.acknowledge_vendor_deposit($1)::text AS r`, [main]))[0]!.r), /"ok"/);
  }
  if (state === 'finished') {
    await db.exec(`SET session_replication_role = replica`);
    await run(null, `UPDATE public.event_vendors SET status = 'complete' WHERE event_id = $1`, [event]);
    await db.exec(`SET session_replication_role = origin`);
  }
  return { couple, event, booking, main, second };
}

const ask = (w: World, does: TakeBack, broken?: string) =>
  whyBookingNotTakenBack(client(w.couple, broken), w.event, w.booking && does === 'release' ? { packageBookingId: w.booking } : { vendorId: w.main }, does);
const fees = async (w: World) => (await run(null, `SELECT status FROM public.booking_fee_charges WHERE event_vendor_id = $1`, [w.main])).map((r) => r.status);

/** The press of Release: the server's one step, for this couple. */
async function release(w: World): Promise<void> {
  await run(null, `SELECT public.release_package($1, $2, $3)`, [w.couple, w.event, w.booking]);
}

before(async () => {
  db = (await createReplayedDb()).db;
  await as(null);
  owner = await user('shop@same-steps.test');
  shop = await id(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'Lab Table', 'Manila', ARRAY['catering']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id`,
    [owner],
  );
  pool = await id(`INSERT INTO public.vendor_schedule_pools (vendor_profile_id, pool_label, daily_booking_capacity) VALUES ($1, 'Lab', 5) RETURNING pool_id`, [shop]);
  // The first five booking fees of a shop are free; the ones below are of the ones after.
  for (let i = 0; i < 5; i++) await id(`SELECT public.booking_fee_open_lock_charge($1)::text`, [(await booked('single', 'nothing paid')).main]);
});
after(async () => {
  await db?.close();
});

test('the answer is the same for a single supplier and for a package, in every state', async () => {
  const ways: [State, string | null, string | null][] = [
    ['nothing paid', null, null],
    ['payment logged', 'budget', 'budget'],
    ['first payment recorded', 'dispute', 'answer'],
    ['payment confirmed', 'dispute', 'dispute'],
    ['finished', 'dispute', 'dispute'],
  ];
  for (const [state, remove, way] of ways) {
    const single = await booked('single', state);
    const pack = await booked('package', state);
    assert.deepEqual([(await ask(single, 'remove'))?.way ?? null, (await ask(single, 'undo'))?.way ?? null, (await ask(pack, 'release'))?.way ?? null, (await ask(pack, 'undo'))?.way ?? null, (await ask(pack, 'remove'))?.way ?? null], [remove, way, way, way ?? 'package', way ?? 'package'], state);
  }
});

test('once the shop says a payment never arrived, the host can go back; until then the words say what to do', async () => {
  for (const kind of ['single', 'package'] as const) {
    const does = kind === 'package' ? 'release' : 'undo';
    const w = await booked(kind, 'first payment recorded');
    const waits = await ask(w, does);
    assert.equal(waits?.way, 'answer');
    assert.match(waits!.message, /^You recorded a first payment to this supplier, so this (booking|package) can’t be (undone|released) yet\. If it was entered by mistake, remove the payment on your Budget page first\. Then you can (change your pick|release the package)\. If you paid and they don’t answer, report a problem\.$/);
    // The way it names works: the mark goes with the payment (30 Dec 2026).
    const ledger = await run(w.couple, `DELETE FROM public.event_vendor_payments WHERE vendor_id = $1 RETURNING payment_id`, [w.main]);
    assert.equal(ledger.length, 1);
    assert.equal(await ask(w, does), null, 'nothing is recorded any more');
    // A mark from before that, with no payment behind it, still holds the booking, and the words say so.
    const old = await booked(kind, 'nothing paid');
    await run(old.couple, `UPDATE public.event_vendors SET deposit_recorded_at = now() WHERE vendor_id = $1`, [old.main]);
    assert.match((await ask(old, does))!.message, /^A first payment is marked on this (booking|package), but it is not in your payments/);
    // The other way: the shop says it did not arrive.
    const x = await booked(kind, 'first payment recorded');
    assert.match(String((await run(owner, `SELECT public.reject_vendor_deposit($1)::text AS r`, [x.main]))[0]!.r), /"ok"/);
    assert.equal(await ask(x, does), null, 'the shop said it did not arrive');
    assert.equal((await ask(x, 'remove'))?.way, kind === 'package' ? 'package' : 'dispute', 'removing would take the record away');
    if (kind === 'single') continue;
    // Let go, the supplier is on their own again; the payment that did not arrive is still the couple's record.
    const y = await booked(kind, 'first payment recorded');
    await run(owner, `SELECT public.reject_vendor_deposit($1)`, [y.main]);
    await release(y);
    assert.deepEqual([await ask(y, 'undo'), (await ask(y, 'remove'))?.way], [null, 'budget']);
  }
});

test('a later payment the shop refused holds nothing; one it has not answered still does', async () => {
  const w = await booked('package', 'payment logged');
  const payment = await id(`SELECT payment_id FROM public.event_vendor_payments WHERE vendor_id = $1`, [w.main]);
  assert.match(String((await run(owner, `SELECT public.refuse_vendor_payment($1)::text AS r`, [payment]))[0]!.r), /"ok"/);
  assert.equal(await ask(w, 'release'), null);
  await run(w.couple, `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php) VALUES ($1, $2, 1000)`, [w.event, w.main]);
  assert.match((await ask(w, 'release'))!.message, /a payment to this supplier \(₱1,000\)/, 'the refused one is not in the sum');
});

test('a supplier the host added themselves is held by a logged payment only', async () => {
  for (const state of ['nothing paid', 'first payment recorded', 'payment logged', 'finished'] as const) {
    const w = await booked('single', state === 'finished' ? 'nothing paid' : state);
    await db.exec(`SET session_replication_role = replica`);
    await run(null, `UPDATE public.event_vendors SET marketplace_vendor_id = NULL, linked_vendor_profile_id = NULL WHERE vendor_id = $1`, [w.main]);
    if (state === 'finished') await run(null, `UPDATE public.event_vendors SET status = 'complete', deposit_recorded_at = now() WHERE vendor_id = $1`, [w.main]);
    await db.exec(`SET session_replication_role = origin`);
    const logged = state === 'first payment recorded' || state === 'payment logged';
    assert.equal((await ask(w, 'undo'))?.way ?? null, logged ? 'budget' : null, state);
    if (!logged) continue;
    await run(w.couple, `DELETE FROM public.event_vendor_payments WHERE vendor_id = $1`, [w.main]);
    assert.deepEqual([await ask(w, 'undo'), await ask(w, 'remove')], [null, null], `${state}, the payment deleted`);
  }
});

test('a payment logged on another line of the package counts, and so does one the supplier confirmed', async () => {
  const w = await booked('package', 'payment logged', { payOn: 'second' });
  assert.equal((await ask(w, 'release'))?.way, 'budget');
  assert.equal((await ask(w, 'undo'))?.way, 'budget', 'one line of a package is asked for the whole package');
  await db.exec(`SET session_replication_role = replica`);
  await run(null, `UPDATE public.event_vendor_payments SET vendor_confirmed_at = now() WHERE vendor_id = $1`, [w.second]);
  await db.exec(`SET session_replication_role = origin`);
  assert.equal((await ask(w, 'release'))?.way, 'dispute', 'a confirmed payment can’t be deleted, so "delete it first" leads nowhere');
});

test('the words say what is true of each step, and a read that fails refuses', async () => {
  const w = await booked('package', 'payment logged');
  const said = await ask(w, 'release');
  assert.equal(said?.message, "You've logged a payment to this supplier (₱20,000), so this package can't be released. If it was entered by mistake, delete the payment on your Budget page first, then release the package.");
  for (const does of ['remove', 'undo'] as const) assert.equal((await ask(w, does))!.message, said!.message, 'one line of a booked package leads to its release');
  const own = await booked('single', 'payment logged');
  assert.match((await ask(own, 'remove'))!.message, /removing them would erase that record/);
  assert.doesNotMatch((await ask(own, 'undo'))!.message, /erase/);
  const open = await booked('package', 'nothing paid');
  const quiet = console.error;
  console.error = () => {};
  try {
    for (const table of ['event_vendors', 'event_vendor_payments']) {
      const refusal = await ask(open, 'release', table);
      assert.deepEqual([refusal?.way, refusal?.message], ['unread', 'We could not check the payments of this package, so nothing was released. Please try again.'], table);
    }
  } finally {
    console.error = quiet;
  }
});

test('before any payment a release works as it did, and frees only the place this booking held', async () => {
  const w = await booked('package', 'nothing paid');
  const other = await booked('single', 'nothing paid');
  for (const x of [w, other]) assert.match(String((await run(x.couple, `SELECT public.acquire_schedule_pools($1, $2, ARRAY[$3]::uuid[])::text AS r`, [x.event, x.main, pool]))[0]!.r), /"ok"/);
  assert.equal(await ask(w, 'release'), null);
  await release(w);
  for (const row of [w.main, w.second]) await run(w.couple, `SELECT public.release_schedule_pools($1, 'host_cancelled')`, [row]);
  assert.equal(await id(`SELECT status FROM public.event_vendor_packages WHERE booking_id = $1`, [w.booking]), 'released');
  assert.equal(await id(`SELECT string_agg(DISTINCT status::text, ',') FROM public.event_vendors WHERE event_id = $1`, [w.event]), 'considering');
  const held = (x: World) => id(`SELECT count(*) FROM public.vendor_schedule_pool_bookings WHERE event_id = $1 AND released_at IS NULL`, [x.event]);
  assert.deepEqual([await held(w), await held(other)], ['0', '1']);
});

test('a bill of a booking whose day has come stands; before the day, an unpaid booking’s bill closes', async () => {
  for (const [daysAhead, status] of [[0, 'pending'], [200, 'cancelled_unbilled']] as const) {
    const w = await booked('package', 'nothing paid', { daysAhead });
    await id(`SELECT public.booking_fee_open_lock_charge($1)::text`, [w.main]);
    assert.deepEqual(await fees(w), ['pending']);
    await release(w);
    assert.deepEqual(await fees(w), [status], `${daysAhead} days ahead`);
  }
});

test('Change pick after “Not received” keeps the record of what was marked and sent', async () => {
  const w = await booked('single', 'first payment recorded');
  await run(w.couple, `SELECT public.acquire_schedule_pools($1, $2, ARRAY[$3]::uuid[])`, [w.event, w.main, pool]);
  await run(owner, `SELECT public.reject_vendor_deposit($1, 'nothing in the account')`, [w.main]);
  assert.equal(await ask(w, 'undo'), null);
  // The writes of revertVendorToConsidering, as the couple.
  await run(w.couple, `UPDATE public.event_vendors SET status = 'considering', selection_match_rank = NULL, linked_vendor_profile_id = NULL WHERE vendor_id = $1`, [w.main]);
  await run(w.couple, `SELECT public.release_schedule_pools($1, 'host_cancelled')`, [w.main]);
  const left = (await run(null, `SELECT status::text, deposit_recorded_at IS NOT NULL AS marked, (SELECT p.payment_refusal_reason FROM public.event_vendor_payments p WHERE p.vendor_id = ev.vendor_id) AS said, (SELECT count(*)::int FROM public.event_vendor_payments p WHERE p.vendor_id = ev.vendor_id) AS payments, (SELECT count(*)::int FROM public.vendor_schedule_pool_bookings b WHERE b.event_vendor_id = ev.vendor_id AND b.released_at IS NULL) AS held FROM public.event_vendors ev WHERE vendor_id = $1`, [w.main]))[0];
  // The payment keeps it; the supplier's row is free for a next booking.
  assert.deepEqual(left, { status: 'considering', marked: false, said: 'nothing in the account', payments: 1, held: 0 });
});

test('one line of a booked package leads to the package; somebody who cannot open it is told whose it is', async () => {
  const w = await booked('package', 'nothing paid');
  for (const does of ['undo', 'remove'] as const) assert.deepEqual(await ask(w, does), { way: 'package', message: PACKAGE_LINE_WORDS.host, packageBookingId: w.booking }, does);
  const helper = await user('helper@same-steps.test');
  await run(null, `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'coordinator')`, [w.event, helper]);
  await run(null, `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at) VALUES ($1, $2, 'wedding_planner_external', '{"areas":{"vendors":"edit"}}', now())`, [w.event, helper]);
  assert.deepEqual(await whyBookingNotTakenBack(client(helper), w.event, { vendorId: w.main }, 'remove'), { way: 'package', message: PACKAGE_LINE_WORDS.helper, packageBookingId: null });
  await release(w);
  assert.deepEqual([await ask(w, 'undo'), await whyBookingNotTakenBack(client(helper), w.event, { vendorId: w.main }, 'remove')], [null, null]);
});

test('a supplier booked again after their package was let go answers for themselves; a booked package still answers for each line', async () => {
  const w = await booked('package', 'nothing paid');
  await release(w);
  await run(null, `UPDATE public.event_vendors SET status = 'contracted' WHERE vendor_id = $1`, [w.main]);
  await run(w.couple, `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php) VALUES ($1, $2, 20000)`, [w.event, w.second]);
  assert.equal(await ask(w, 'undo'), null, 'a line of the released package still speaks for this booking');
  // A row that still names a package let go before.
  await db.exec(`SET session_replication_role = replica`);
  await run(null, `UPDATE public.event_vendors SET event_vendor_package_id = $2, package_role = 'anchor' WHERE vendor_id = $1`, [w.main, w.booking]);
  await db.exec(`SET session_replication_role = origin`);
  assert.equal(await ask(w, 'undo'), null);
  assert.equal((await ask(w, 'undo', 'event_vendor_packages'))?.way, 'unread', 'a refused read is not a released package');
  assert.equal((await ask(await booked('package', 'payment logged', { payOn: 'second' }), 'undo'))?.way, 'budget');
});

// SABOTAGE: drop the way back from the page, or show it without the shared question → RED.
test('a single supplier’s page offers the way back the shared question gives', () => {
  const page = readFileSync('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx', 'utf8');
  const drawn = page.slice(page.indexOf('if (moneyMoved) {'));
  assert.ok(/^if \(moneyMoved\) \{[^{}]*if \(!isHost\) return null;/.test(drawn), 'somebody who is not a host is shown the way back');
  assert.ok(drawn.indexOf('if (!isHost) return null;') < drawn.indexOf('<DisputeLinkButton'), 'nothing is drawn before the host is asked for');
  assert.match(page, /const hasWayBack = isHost && moneyMoved/);
  assert.match(page, /const wayBack = hasWayBack \? await whyBookingNotTakenBack\(supabase, eventId, \{ vendorId \}, 'undo'\) : null;/);
  assert.match(page, /&& Boolean\(shopId\) && !inPackage;/, 'a line of a package goes back with its package');
  assert.match(page, /'answer'[^\n]*return <CancelRefusalNote[^\n]*refusal=\{wayBack\}/);
  assert.ok(page.indexOf('if (!hasWayBack || wayBack) return report;') < page.indexOf('<ChangePickButton'), 'offered only when nothing stands in the way');
  const actions = readFileSync('app/dashboard/[eventId]/vendors/actions.ts', 'utf8');
  const revert = actions.slice(actions.indexOf('export async function revertVendorToConsidering('));
  assert.ok(revert.indexOf('releaseSchedulePoolsForBooking(') > revert.indexOf("status: 'considering',") && revert.indexOf('tellShopBookingCancelled(') < revert.indexOf('UN-ARCHIVE'));
});

// SABOTAGE: drop the question from any of these, or ask it after the write → RED.
test('every button that takes a booking back asks before it writes', () => {
  const read = (f: string) => readFileSync(f, 'utf8');
  const D = 'app/dashboard/[eventId]/vendors/';
  const part = (src: string, name: string) => {
    const at = src.indexOf(`export async function ${name}(`);
    assert.ok(at > 0, name);
    const end = src.indexOf('\nexport ', at + 10);
    return src.slice(at, end > 0 ? end : undefined);
  };
  const vendors = read(`${D}actions.ts`);
  const before = (src: string, question: RegExp, write: RegExp, name: string) => {
    const asked = src.search(question);
    const wrote = src.search(write);
    assert.ok(asked > 0 && wrote > asked, name);
  };
  before(part(vendors, 'cancelBookingAsHost'), /whyBookingNotTakenBack\([^)]*\}, 'remove'\)/, /\.delete\(\)/, 'cancel');
  before(part(vendors, 'deleteVendor'), /whyBookingNotTakenBack\(/, /\.delete\(\)/, 'delete');
  before(part(vendors, 'revertVendorToConsidering'), /whyBookingNotTakenBack\([^)]*'undo'\)/, /\.delete\(\)|status: 'considering',/, 'undo');
  before(part(vendors, 'finalizeVendor'), /whyBookingNotTakenBack\(supabase, eventId, \{ vendorId: existingLocked\.vendor_id \}/, /\.update\(\{ status: 'considering'/, 'switch');
  const release = part(read(`${D}packages/actions.ts`), 'releasePackage');
  before(release, /whyBookingNotTakenBack\(supabase, eventId, \{ packageBookingId: bookingId \}, 'release'\)/, /rpc\('release_package'/, 'release');
  assert.doesNotMatch(release, /throw /, 'a refusal of a release loses its words');
  assert.ok(release.indexOf('tellShopBookingCancelled(') > release.indexOf("rpc('release_package'"), 'the shop is told before the package is released');
  assert.ok(release.indexOf('retireQuoteOfCancelledBooking(') > release.indexOf("rpc('release_package'"), 'the accepted quote is retired before the package is released');
  const page = read(`${D}packages/[bookingId]/page.tsx`);
  const contact = read(`${D}_actions/contact-shortlist-vendor.ts`);
  assert.match(contact, /if \(!resolved\) \{[\s\S]*?if \(open\) return \{ status: 'ok', eventId, threadId: open,[\s\S]*?no services to inquire/, 'the chat the words point to opens');
  const quiet = contact.slice(contact.indexOf('async function openQuietly('), contact.indexOf('export async function contactShortlistVendor('));
  assert.doesNotMatch(quiet, /startServiceInquiry|sendChatMessageCore|chat_messages/, 'a booked shop is sent a first inquiry');
  assert.ok(contact.indexOf('if (input.openOnly) return openQuietly(') < contact.indexOf('return startServiceInquiry('), 'the quiet way comes first');
  // The words of a waiting first payment name the Budget page (it is removed there), so its button stands beside them.
  assert.match(read(`${D}_components/cancel-refusal-note.tsx`), /refusal\.way === 'answer' \? \(\s*<Link href=\{routes\.dashboard\.budget\(eventId\)\}/);
  assert.match(page, /refusal && refusalAbout \? \(\s*<div[^>]*>\s*<CancelRefusalNote[\s\S]*\) : refusal \? \([\s\S]*\) : isLocked \? \(\s*<SafeForm action=\{releasePackage\}>/);
});

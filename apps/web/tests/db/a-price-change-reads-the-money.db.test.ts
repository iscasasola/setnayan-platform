/**
 * 💸 A PRICE CHANGE READS THE MONEY, NOT THE NUMBER (24 Dec 2026 · migration 20271395100597).
 *
 * Four functions re-split a plan when its price moves: `plan_replot_for_booking`, `change_ask_paid_seqs` (a counter),
 * `apply_dropped_offer`, `quote_follow_guest_count`. They knew a paid instalment by its number alone. Each is run here on
 * a plan paid in full, part-paid, paid by a payment that names nothing, and refused, and each time:
 *   · the plan adds up to the price; · a covered instalment keeps its amount; · confirmed money is never asked for again;
 *   · what the app shows first is what the database writes.
 * The old bodies are put back to show each fault.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';
import { makeAdminClient } from './supabase-over-pglite';
import { counterOutcome, resplitAfterCounter, type StoredPlanRow } from '../../lib/chat-cards';
import { resplitPlan } from '../../lib/offer-drop';
import { planMoney, planPaymentOf, quotePlanMoney, readQuotePlanMoney, type PlanPaymentRow } from '../../lib/plan-payments';
import { replotInstances, type ReplotInstance } from '../../lib/plan-replot';
import { resolveSchedule } from '../../lib/proposal-payment-schedule';
import { followGuestCount, type FollowLine, type FollowSchedule } from '../../lib/quote-pax-follow';

let db: PGlite;
let n = 0;
before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db?.close();
});

const one = async <T>(sql: string, args: unknown[] = []): Promise<T> => (await db.query<T>(sql, args)).rows[0]!;
const user = async () =>
  (await one<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [`reads-money-${++n}@test.local`])).id;

type Pay = { amount: number; seq?: number | null; confirmed?: boolean; refused?: boolean };
type Case = { name: string; pays: Pay[] };
/** Against ₱7,000 + ₱28,000. */
const CASES: Case[] = [
  { name: 'nothing paid', pays: [] },
  { name: 'the first paid, named', pays: [{ amount: 7000, seq: 0 }] },
  { name: 'the first paid, no name', pays: [{ amount: 7000 }] },
  { name: 'part-paid, named', pays: [{ amount: 3000, seq: 0 }] },
  { name: 'part-paid, no name', pays: [{ amount: 3000 }] },
  { name: 'the first and part of the last, no name', pays: [{ amount: 12000 }] },
  { name: 'paid in full, named', pays: [{ amount: 7000, seq: 0 }, { amount: 28000, seq: 1 }] },
  { name: 'paid in full, no name', pays: [{ amount: 35000 }] },
  { name: 'refused', pays: [{ amount: 7000, seq: 0, confirmed: false, refused: true }] },
  { name: 'refused, then sent again', pays: [{ amount: 7000, seq: 0, confirmed: false, refused: true }, { amount: 7000 }] },
];
const confirmedOf = (pays: Pay[]) => pays.filter((p) => p.confirmed !== false).reduce((s, p) => s + p.amount, 0);
const rowOf = (p: Pay): PlanPaymentRow => ({
  schedule_instance_seq: p.seq ?? null,
  amount_php: p.amount,
  is_deposit_record: false,
  vendor_confirmed_at: p.confirmed === false ? null : 'x',
  payment_refused_at: p.refused ? 'x' : null,
});
const states = (pays: Pay[]) => pays.map((p) => planPaymentOf(rowOf(p), null));

async function logPays(eventId: string, vendorId: string, pays: Pay[]) {
  for (const p of pays) {
    await db.query(
      `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, schedule_instance_seq, vendor_confirmed_at, payment_refused_at)
       VALUES ($1,$2,$3,$4, ${p.confirmed === false ? 'NULL' : 'now()'}, ${p.refused ? 'now()' : 'NULL'})`,
      [eventId, vendorId, p.amount, p.seq ?? null],
    );
  }
}

type Row = { seq: number; php: number };
/** The three promises, on any plan and any payments. */
function keeps(name: string, before: Row[], after: Row[], total: number, pays: Pay[]) {
  const sum = (r: Row[]) => Math.round(r.reduce((s, x) => s + x.php, 0) * 100) / 100;
  const was = planMoney(before.map((r) => ({ seq: r.seq, amount_php: r.php })), states(pays));
  const now = planMoney(after.map((r) => ({ seq: r.seq, amount_php: r.php })), states(pays));
  const money = Object.values(was.heldPhp).reduce((s, x) => s + x, 0);
  assert.equal(sum(after), Math.max(total, Math.min(money, sum(after))), `${name}: the plan does not add up to the price`);
  if (total >= money) assert.equal(sum(after), total, `${name}: the plan does not add up to the price`);
  for (const seq of was.coveredSeqs) {
    assert.equal(after.find((r) => r.seq === seq)?.php, before.find((r) => r.seq === seq)!.php, `${name}: covered instalment ${seq} moved`);
  }
  const stillOpen = sum(after) - Object.values(now.heldPhp).reduce((s, x) => s + x, 0);
  // What the plan held it still holds: only the price less that is asked.
  assert.ok(stillOpen <= Math.max(0, total - money) + 0.001, `${name}: ₱${stillOpen} still asked of ₱${total} with ₱${money} in`);
}

const DIR = join(process.cwd(), '../../supabase/migrations');
/** Run `f` with one function as it was before this migration. */
async function withOld<T>(file: string, start: string, sig: string, f: () => Promise<T>): Promise<T> {
  const now = (await one<{ d: string }>(`SELECT pg_get_functiondef($1::regprocedure) AS d`, [sig])).d;
  const src = readFileSync(join(DIR, readdirSync(DIR).find((x) => x.startsWith(file))!), 'utf8');
  const from = src.indexOf(`CREATE OR REPLACE FUNCTION public.${start}(`);
  assert.ok(from >= 0, `${file} no longer holds ${start}`);
  const tag = /AS (\$\w*\$)/.exec(src.slice(from))![1]!;
  const body = src.indexOf(tag, from) + tag.length;
  await db.exec(src.slice(from, src.indexOf(`${tag};`, body) + tag.length + 1));
  try {
    return await f();
  } finally {
    await db.exec(now);
  }
}

// ── 1 · a booked plan ────────────────────────────────────────────────────────

const inst = (seq: number, php: number): ReplotInstance => ({ seq, label: `P${seq}`, amount_php: php, due_date: `2028-0${seq + 1}-01`, amount_kind: 'fixed', percent_bps: null });
const PLAN = [inst(0, 7000), inst(1, 28000)];
const rowsOf = (r: ReadonlyArray<{ seq: number; amount_php: number | string | null }>): Row[] => r.map((i) => ({ seq: i.seq, php: Number(i.amount_php) }));

async function replotted(pays: Pay[], total: number): Promise<Row[]> {
  const e = (await one<{ id: string }>(`INSERT INTO public.events (display_name, event_type, event_date) VALUES ('Sample','birthday','2028-11-01') RETURNING event_id AS id`)).id;
  const v = (await one<{ id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php) VALUES ($1,'band_dj','Sample Band','contracted',35000) RETURNING vendor_id AS id`, [e])).id;
  await db.query(`INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json) VALUES ($1,$2,$3::jsonb)`, [e, v, JSON.stringify(PLAN)]);
  await logPays(e, v, pays);
  await db.query(`UPDATE public.event_vendors SET total_cost_php = $2 WHERE vendor_id = $1`, [v, total]);
  const after = await one<{ i: ReplotInstance[]; t: string }>(
    `SELECT p.instances_json AS i, ev.total_cost_php AS t FROM public.event_vendor_payment_plan p JOIN public.event_vendors ev ON ev.vendor_id = p.event_vendor_id WHERE ev.vendor_id = $1`, [v]);
  assert.equal(Number(after.t), total, 'the re-split changed the booking total');
  return rowsOf(after.i);
}

test('1 · plan_replot_for_booking: adds up, covered rows stay, nothing confirmed asked again, and the card shows the same', async () => {
  for (const c of CASES) {
    for (const total of [45000, 30000, 5000]) {
      const name = `${c.name} → ₱${total}`;
      const sql = await replotted(c.pays, total);
      const m = planMoney(PLAN, states(c.pays));
      assert.deepEqual(sql, rowsOf(replotInstances(PLAN, m.coveredSeqs, total, m.heldPhp).instances), `${name}: the card shows something else`);
      keeps(name, rowsOf(PLAN), sql, total, c.pays);
    }
  }
});

test('every confirmed peso of the cases below is in the plan before the price moves', () => {
  for (const c of CASES) {
    const held = Object.values(planMoney(PLAN, states(c.pays)).heldPhp).reduce((s, x) => s + x, 0);
    assert.equal(held, confirmedOf(c.pays), c.name);
  }
});

test('1 · 400 made-up plans: the twins agree and the promises hold', async () => {
  let x = 11;
  const rnd = (k: number) => (x = (x * 1103515245 + 12345) % 2147483648) % k;
  for (let k = 0; k < 400; k++) {
    const plan = Array.from({ length: 1 + rnd(4) }, (_, i) => inst(i, (1 + rnd(40)) * 250.25));
    const pays = Array.from({ length: rnd(5) }, () => ({ amount: (1 + rnd(40)) * 250.25, seq: rnd(2) ? null : rnd(plan.length), confirmed: rnd(3) > 0 }));
    const total = (1 + rnd(80)) * 500;
    const m = planMoney(plan, states(pays));
    const ts = rowsOf(replotInstances(plan, m.coveredSeqs, total, m.heldPhp).instances);
    const r = await one<{ o: ReplotInstance[] }>(`SELECT public.plan_replot_instances($1::jsonb, $2::int[], $3::numeric, $4::jsonb) AS o`, [
      JSON.stringify(plan), `{${m.coveredSeqs.join(',')}}`, total, JSON.stringify(m.heldPhp),
    ]);
    const name = JSON.stringify({ plan: rowsOf(plan), pays, total });
    assert.deepEqual(rowsOf(r.o), ts, name);
    keeps(name, rowsOf(plan), ts, total, pays);

    // The counter's split over the same plans.
    const stored: StoredPlanRow[] = plan.map((i, at) => ({ seq: i.seq, amount_centavos: Math.round(i.amount_php! * 100), raw_centavos: Math.round(i.amount_php! * 100), is_auto_balance: at === plan.length - 1 }));
    const q = quotePlanMoney(stored, states(pays));
    const t = resplitAfterCounter(stored, total * 100, new Set(q.paidSeqs), q.heldCentavos);
    const s = await one<{ r: { installments: StoredPlanRow[]; owed_back_centavos: number } }>(`SELECT public.change_ask_resplit($1::jsonb, $2::bigint, $3::int[], $4::jsonb) AS r`, [
      JSON.stringify(stored), total * 100, `{${q.paidSeqs.join(',')}}`, JSON.stringify(q.heldCentavos),
    ]);
    assert.deepEqual(s.r.installments.map((i) => [i.seq, Number(i.amount_centavos)]), t.rows.map((i) => [i.seq, i.amount_centavos]), name);
    assert.equal(Number(s.r.owed_back_centavos), t.owedBackCentavos, name);
    const held = Object.values(q.heldCentavos).reduce((a, b) => a + b, 0);
    assert.equal(t.owedBackCentavos, Math.max(0, held - total * 100), `${name}: owed back is exactly what was paid over the price`);
  }
});

test('1 · THE FAULT: the old body asked again for a paid first payment, and asked over the price', async () => {
  await withOld('20271297090101_', 'plan_replot_for_booking', 'public.plan_replot_for_booking(uuid,text)', async () => {
    const unnamed = await replotted([{ amount: 7000 }], 45000);
    assert.equal(unnamed[0]!.php, 9000, 'the paid ₱7,000 became ₱9,000');
    assert.equal((await replotted([{ amount: 35000 }], 45000))[0]!.php, 9000, 'paid in full, and it moved');
    const part = await replotted([{ amount: 3000, seq: 0 }], 5000);
    assert.equal(part.reduce((s, r) => s + r.php, 0), 7000, 'a price of ₱5,000 and a plan of ₱7,000');
  });
});

// ── 2–4 · quotes ─────────────────────────────────────────────────────────────

type World = { event: string; host: string; supplier: string; shop: string; thread: string; vendor: string };
async function world(): Promise<World> {
  const host = await user();
  const supplier = await user();
  const shop = (await one<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,$2,'Manila',ARRAY['catering']::text[],'verified',NOW(),'verified') RETURNING vendor_profile_id AS id`, [supplier, `Sample Kitchen ${n}`])).id;
  const event = (await one<{ id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('A celebration','birthday','2030-12-12','day') RETURNING event_id AS id`)).id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, host]);
  const thread = (await one<{ id: string }>(
    `INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1,$2,$3,'accepted') RETURNING thread_id AS id`, [event, shop, host])).id;
  const vendor = (await one<{ id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1,'catering','Sample Kitchen','considering',$2) RETURNING vendor_id AS id`, [event, shop])).id;
  return { event, host, supplier, shop, thread, vendor };
}
/** ₱7,000 (20%) + the Final balance, ₱35,000. 100 guests at ₱300 + ₱5,000. */
const LINES: FollowLine[] = [
  { label: 'Buffet', detail: '100 pax', amount_centavos: 3_000_000, basis: 'per_pax', rate_centavos: 30_000 },
  { label: 'Cocktail hour', detail: null, amount_centavos: 500_000, basis: 'flat' },
];
const SCHEDULE = resolveSchedule({
  manual: [{ label: 'First payment', kind: 'percent', amountPhp: null, percent: 20, due: 'on_lock', offsetDays: 0 }],
  autoBalance: { label: 'Final balance', due: 'before_event', offsetDays: 14 },
  baseCentavos: 3_500_000,
  creditCentavos: 0,
});
type Quote = { id: string; status: string; total: number; schedule: FollowSchedule & { installments: StoredPlanRow[] }; lines: FollowLine[]; snap: Record<string, number> };
async function quote(w: World, status: 'sent' | 'accepted'): Promise<string> {
  return (await one<{ id: string }>(
    `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, sent_at, line_items, merge_snapshot, valid_until, payment_schedule, resolved_at)
     VALUES ($1,$2,'Sample',$3,3500000,NOW() - interval '1 hour',$4::jsonb,'{"min_pax":80,"billed_pax":100}'::jsonb,(NOW() AT TIME ZONE 'Asia/Manila')::date + 7,$5::jsonb,
             CASE WHEN $3 = 'accepted' THEN NOW() END) RETURNING proposal_id AS id`,
    [w.event, w.shop, status, JSON.stringify(LINES), JSON.stringify(SCHEDULE)])).id;
}
const live = (w: World) =>
  one<Quote>(
    `SELECT proposal_id AS id, status, total_centavos::int AS total, payment_schedule AS schedule, line_items AS lines, merge_snapshot AS snap
       FROM public.vendor_proposals WHERE event_id = $1 AND status IN ('sent','viewed','accepted') ORDER BY created_at DESC LIMIT 1`, [w.event]);
const planRows = (q: Quote): Row[] => q.schedule.installments.map((i) => ({ seq: i.seq, php: i.amount_centavos / 100 }));
/** The app's own reader, on the same database. */
const read = async (w: World, schedule: unknown) => {
  const m = await readQuotePlanMoney(makeAdminClient(db), w.event, w.shop, schedule);
  assert.ok(m, 'the app could not read the money');
  return m;
};
async function as<T>(uid: string, fn: () => Promise<T>): Promise<{ value?: T; error?: string }> {
  await setAuthUid(db, uid);
  await db.exec('BEGIN');
  try {
    await db.exec('SET LOCAL ROLE authenticated');
    const value = await fn();
    await db.exec('COMMIT');
    return { value };
  } catch (e) {
    await db.exec('ROLLBACK');
    return { error: (e as Error).message };
  } finally {
    await setAuthUid(db, null);
  }
}

/** The couple counters, the supplier accepts. Returns the refusal, if any. */
async function counter(w: World, id: string, centavos: number): Promise<string | null> {
  const ask = await as(w.host, () => one<{ id: string }>(`SELECT public.ask_for_a_change($1,'quote','',$2,NULL,$3::bigint,NULL,NULL,NULL,NULL) AS id`, [w.thread, id, centavos]));
  if (ask.error) return ask.error;
  return (await as(w.supplier, () => db.query(`SELECT public.answer_change_ask($1,'accepted',NULL)`, [ask.value!.id]))).error ?? null;
}

test('2 · a counter: what the card shows is what Accept writes', async () => {
  for (const c of CASES) {
    for (const [status, total] of [['accepted', 4_500_000], ['sent', 4_500_000], ['sent', 2_000_000], ['sent', 500_000], ['sent', 200_000]] as const) {
      const name = `${c.name} · ${status} → ${total}`;
      const w = await world();
      const id = await quote(w, status);
      await logPays(w.event, w.vendor, c.pays);
      const was = await live(w);
      const m = await read(w, was.schedule);
      const seqs = await one<{ s: number[] }>(`SELECT public.change_ask_paid_seqs($1,$2) AS s`, [w.event, w.shop]);
      assert.deepEqual(seqs.s, m.paidSeqs, `${name}: SQL and app disagree on what is paid`);
      const card = counterOutcome({ totalCentavos: was.total, lines: [], amountCentavos: total, scopeLabel: null, floorCentavos: null, planRows: was.schedule.installments, paidSeqs: new Set(m.paidSeqs), heldCentavos: m.heldCentavos });
      const err = await counter(w, id, total);
      const now = await live(w);
      if (card.refusal) {
        assert.match(err ?? '', /BELOW_WHAT_WAS_PAID/, name);
        assert.equal(now.id, was.id);
        continue;
      }
      assert.equal(err, null, name);
      assert.equal(now.total, total);
      assert.deepEqual(planRows(now), card.rows!.map((r) => ({ seq: r.seq, php: r.amount_centavos / 100 })), `${name}: the card shows something else`);
      keeps(name, planRows(was), planRows(now), total / 100, c.pays);
    }
  }
});

test('2 · THE FAULT: the old reading let a counter take back a paid first payment', async () => {
  const run = async () => {
    const w = await world();
    const id = await quote(w, 'sent');
    await logPays(w.event, w.vendor, [{ amount: 7000 }]);
    return { err: await counter(w, id, 500_000), seqs: (await one<{ s: number[] }>(`SELECT public.change_ask_paid_seqs($1,$2) AS s`, [w.event, w.shop])).s, total: (await live(w)).total };
  };
  const was = await withOld('20271340018194_', 'change_ask_paid_seqs', 'public.change_ask_paid_seqs(uuid,uuid)', () =>
    withOld('20271340018194_', 'change_ask_write_version', 'public.change_ask_write_version(uuid,uuid)', run));
  assert.deepEqual(was, { err: null, seqs: [], total: 500_000 }, '₱7,000 confirmed, and the price went to ₱5,000');
  const now = await run();
  assert.match(now.err ?? '', /BELOW_WHAT_WAS_PAID/);
  assert.deepEqual([now.seqs, now.total], [[0], 3_500_000]);
});

/** The supplier drops an offer; the couple applies it at the plan `paid` makes. */
async function offered(w: World, off: number, paid: { paidSeqs: number[] }): Promise<string | null> {
  const was = await live(w);
  const o = await one<{ id: number; pid: string }>(`INSERT INTO public.vendor_offers (vendor_profile_id, name, pct_off) VALUES ($1,'Sample offer',10) RETURNING id, public_id AS pid`, [w.shop]);
  const msg = await as(w.supplier, () => one<{ id: string }>(
    `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, vendor_offer_id, offer_good_until)
     VALUES ($1,$2,$3,'Offer',$4,(NOW() AT TIME ZONE 'Asia/Manila')::date + 3) RETURNING message_id AS id`, [w.thread, w.event, w.shop, o.id]));
  assert.equal(msg.error, undefined);
  const plan = resplitPlan(was.schedule, was.total - off, new Set(paid.paidSeqs));
  assert.ok(plan.ok, 'the app refused its own plan');
  try {
    await db.query(`SELECT public.apply_dropped_offer($1,$2,$3::jsonb,$4,$5::jsonb)`, [
      msg.value!.id, w.host, JSON.stringify([...was.lines, { label: 'Sample offer', detail: null, amount_centavos: -off, offer_id: o.pid }]), was.total - off, JSON.stringify(plan.schedule)]);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

test('3 · an offer applied: the plan the app prices is taken, covered rows stay', async () => {
  for (const c of CASES.filter((x) => confirmedOf(x.pays) < 30000)) {
    const w = await world();
    await quote(w, 'sent');
    await logPays(w.event, w.vendor, c.pays);
    const was = await live(w);
    assert.equal(await offered(w, 350_000, await read(w, was.schedule)), null, c.name);
    const now = await live(w);
    assert.equal(now.total, 3_150_000);
    keeps(c.name, planRows(was), planRows(now), 31500, c.pays);
  }
});

test('3 · THE FAULT: the old body took a version that moved a paid first payment; an older page is refused, not written wrong', async () => {
  const run = async () => {
    const w = await world();
    await quote(w, 'sent');
    await logPays(w.event, w.vendor, [{ amount: 7000 }]);
    // What the page priced before: it saw no named payment.
    return { err: await offered(w, 350_000, { paidSeqs: [] }), first: planRows(await live(w))[0]!.php };
  };
  assert.deepEqual(await withOld('20271339379038_', 'apply_dropped_offer', 'public.apply_dropped_offer(uuid,uuid,jsonb,bigint,jsonb)', run), { err: null, first: 6300 });
  const now = await run();
  assert.match(now.err ?? '', /PAID_ROW_CHANGED/);
  assert.equal(now.first, 7000);
});

async function guests(w: World, k: number) {
  await db.query(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status)
     SELECT $1, 'Guest ' || i, 'Sample', 'both', 'friends', 'attending' FROM generate_series(1,$2::int) i`, [w.event, k]);
}
async function followed(c: Pay[], status: 'sent' | 'accepted', first: number, then: number) {
  const w = await world();
  await quote(w, status);
  if (first) await guests(w, first);
  await logPays(w.event, w.vendor, c);
  const was = await live(w);
  if (then > first) await guests(w, then - first);
  else await db.query(`DELETE FROM public.guests WHERE guest_id IN (SELECT guest_id FROM public.guests WHERE event_id = $1 LIMIT $2)`, [w.event, first - then]);
  return { w, was, now: await live(w) };
}

test('4 · the guest list: a rise and a fall, the mirror the same', async () => {
  for (const c of CASES) {
    for (const [first, then] of [[0, 130], [130, 100]] as const) {
      const name = `${c.name} · ${first} → ${then} guests`;
      const { was, now } = await followed(c.pays, 'sent', first, then);
      const m = quotePlanMoney(was.schedule.installments, states(c.pays));
      const ts = followGuestCount(
        { lines: was.lines, totalCentavos: was.total, schedule: was.schedule, minPax: 80, billedPax: was.snap.billed_pax!, sentBilledPax: was.snap.sent_billed_pax, booked: false },
        then, m.paidSeqs, confirmedOf(c.pays) * 100, m.heldCentavos);
      const shown = ts.rose || ts.fell ? ts : { totalCentavos: was.total, schedule: was.schedule };
      assert.equal(now.total, shown.totalCentavos, name);
      assert.deepEqual(now.schedule, JSON.parse(JSON.stringify(shown.schedule)), `${name}: the mirror says something else`);
      keeps(name, planRows(was), planRows(now), now.total / 100, c.pays);
    }
  }
});

test('4 · THE FAULT: the old body moved a Final balance already paid in full', async () => {
  const pays = [{ amount: 35000 }];
  const was = await withOld('20271343652941_', 'quote_follow_guest_count', 'public.quote_follow_guest_count(uuid)', () => followed(pays, 'sent', 0, 130));
  assert.deepEqual(planRows(was.now), [{ seq: 0, php: 7000 }, { seq: 1, php: 37000 }], 'the paid ₱28,000 became ₱37,000');
  assert.deepEqual(planRows((await followed(pays, 'sent', 0, 130)).now), [{ seq: 0, php: 7000 }, { seq: 1, php: 28000 }, { seq: 2, php: 9000 }]);
});

test('a first payment refused on the BOOKING holds nothing, in SQL and in the app', async () => {
  const w = await world();
  await quote(w, 'accepted');
  await db.query(`UPDATE public.event_vendors SET deposit_recorded_at = now() WHERE vendor_id = $1`, [w.vendor]);
  await db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, schedule_instance_seq, notes) VALUES ($1,$2,7000,0,'Deposit (date held · awaiting vendor confirmation)')`, [w.event, w.vendor]);
  const covered = async () => (await db.query<{ seq: number }>(`SELECT seq FROM public.quote_plan_money($1,$2,$3::jsonb,FALSE) WHERE covered`, [w.event, w.shop, JSON.stringify(SCHEDULE.installments)])).rows.map((r) => r.seq);
  assert.deepEqual(await covered(), [0]);
  assert.equal((await as(w.supplier, () => db.query(`SELECT public.reject_vendor_deposit($1,'No')`, [w.vendor]))).error, undefined);
  assert.deepEqual(await covered(), []);
  assert.deepEqual((await read(w, SCHEDULE)).paidSeqs, []);
});

test('no session may read or run any of it', async () => {
  const w = await world();
  for (const sql of [`SELECT * FROM public.quote_plan_money('${w.event}','${w.shop}','[]',true)`, `SELECT public.plan_replot_instances('[]','{}',1,NULL)`, `SELECT public.change_ask_resplit('[]',1,'{}',NULL)`]) {
    for (const uid of [w.host, w.supplier]) assert.match((await as(uid, () => db.query(sql))).error ?? '', /permission denied/, sql);
  }
});

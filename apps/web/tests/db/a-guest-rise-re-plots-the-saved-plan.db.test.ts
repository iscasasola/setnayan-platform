/**
 * 📈 A GUEST RISE RE-PLOTS THE SAVED PLAN (24 Dec 2026 · migration a_guest_rise_re_plots_the_saved_plan).
 *
 * A booked per-guest quote rises with the guest list. The booking's total and the quote's schedule moved; the payment
 * plan saved at booking stayed at the old price, and that plan is what the couple's Payment plan, their "next payment"
 * and the supplier's payday read. Each case adds guests through the couple's own list, and:
 *   · the saved plan reads the quote's own schedule, row for row; one of another shape takes the rise on its last unpaid row;
 *   · the plan adds up to the total; · a paid instalment keeps its amount; · the plan it replaced is kept;
 *   · the total, the quote, the chat line and the Setnayan fee are exactly what the old body wrote.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';
import { scheduleRowsFromAcceptedQuote } from '../../lib/accepted-quote-plan';
import { planMoney } from '../../lib/plan-payments';
import { lastPlanReplot } from '../../lib/plan-replot';
import { resolveSchedule, type InstallmentDraft } from '../../lib/proposal-payment-schedule';
import { computePlanInstances } from '../../lib/vendor-service-payment-schedules';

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
  (await one<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [`guest-rise-${++n}@test.local`])).id;

type Pay = { amount: number; seq?: number; confirmed?: boolean; refused?: boolean };
type Row = { seq: number; php: number };
type Inst = { seq: number; label: string; amount_php: number; due_date: string | null; amount_kind: string; percent_bps: number | null };
const inst = (seq: number, label: string, php: number, bps: number | null = null): Inst => ({
  seq, label, amount_php: php, due_date: seq ? '2030-11-28' : '2030-01-02', amount_kind: bps ? 'percent' : 'fixed', percent_bps: bps,
});
const PLAN = [inst(0, 'First payment', 7000), inst(1, 'Final balance', 28000)];

/** ₱35,000 for 100 guests: ₱300 a guest + ₱5,000. ₱7,000 first, the rest before the day. 130 guests = ₱44,000. */
const LINES = [
  { label: 'Buffet', detail: '100 pax', amount_centavos: 3_000_000, basis: 'per_pax', rate_centavos: 30_000 },
  { label: 'Cocktail hour', detail: null, amount_centavos: 500_000, basis: 'flat' },
];
const part = (label: string, percent: number, due: 'on_lock' | 'before_event' = 'on_lock', offsetDays = 0): InstallmentDraft =>
  ({ label, kind: 'percent', amountPhp: null, percent, due, offsetDays }) as InstallmentDraft;
const scheduleOf = (manual: InstallmentDraft[]) =>
  resolveSchedule({ manual, autoBalance: { label: 'Final balance', due: 'before_event', offsetDays: 14 }, baseCentavos: 3_500_000, creditCentavos: 0 });
const SCHEDULE = scheduleOf([part('First payment', 20)]);
/** ₱7,000 · ₱10,500 · ₱17,500. */
const THREE = scheduleOf([part('First payment', 20), part('Second payment', 30, 'before_event', 60)]);
/** Two halves the supplier wrote out: no Final balance row. */
const HALVES = scheduleOf([part('First half', 50), part('Second half', 50, 'before_event', 30)]);
/** The plan booking saves from a quote, by the app's own code. */
const savedFrom = (schedule: unknown) =>
  computePlanInstances({ scheduleRows: scheduleRowsFromAcceptedQuote(schedule), totalCostPhp: null, lockDateIso: '2030-01-02', eventDateIso: '2030-12-12' });

type World = { event: string; shop: string; id: string };
/** An accepted quote, booked. `for_whom = 'someone'` and an Explore inquiry: a booking that carries a real fee. */
async function booked(opts: { plan?: Inst[] | null; status?: string; estimate?: boolean; pays?: Pay[]; schedule?: unknown } = {}): Promise<World> {
  const host = await user();
  const supplier = await user();
  const shop = (await one<{ id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,$2,'Manila',ARRAY['catering']::text[],'verified',NOW(),'verified') RETURNING vendor_profile_id AS id`, [supplier, `Sample Kitchen ${n}`])).id;
  const event = (await one<{ id: string }>(
    `INSERT INTO public.events (for_whom, display_name, event_type, event_date, event_date_precision) VALUES ('someone','A celebration','birthday','2030-12-12','day') RETURNING event_id AS id`)).id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, host]);
  await db.query(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status, inquiry_source) VALUES ($1,$2,$3,'accepted','explore')`, [event, shop, host]);
  const id = (await one<{ id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php) VALUES ($1,'catering','Sample Kitchen',$3::public.vendor_status,$2,35000) RETURNING vendor_id AS id`,
    [event, shop, opts.status ?? 'contracted'])).id;
  await db.query(
    `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, sent_at, line_items, merge_snapshot, valid_until, payment_schedule, resolved_at)
     VALUES ($1,$2,'Sample','accepted',3500000,NOW() - interval '1 hour',$3::jsonb,'{"min_pax":80,"billed_pax":100}'::jsonb,(NOW() AT TIME ZONE 'Asia/Manila')::date + 7,$4::jsonb,NOW())`,
    [event, shop, JSON.stringify(LINES), JSON.stringify(opts.schedule ?? SCHEDULE)]);
  if (opts.plan !== null) {
    await db.query(`INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json, is_default_seeded) VALUES ($1,$2,$3::jsonb,$4)`,
      [event, id, JSON.stringify(opts.plan ?? PLAN), opts.estimate ?? false]);
  }
  await pay({ event, shop, id }, opts.pays ?? []);
  return { event, shop, id };
}
async function pay(w: World, pays: Pay[]) {
  for (const p of pays) {
    await db.query(
      `INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, schedule_instance_seq, vendor_confirmed_at, payment_refused_at)
       VALUES ($1,$2,$3,$4, ${p.confirmed === false ? 'NULL' : 'now()'}, ${p.refused ? 'now()' : 'NULL'})`, [w.event, w.id, p.amount, p.seq ?? null]);
  }
}
/** The couple adds guests to their list. */
const guests = (w: World, k: number) =>
  db.query(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status) SELECT $1, 'Guest ' || i, 'Sample', 'both', 'friends', 'attending' FROM generate_series(1,$2::int) i`, [w.event, k]);

type State = { total: number; plan: Row[]; quote: Row[]; quoteTotal: number; history: unknown[] };
async function state(w: World): Promise<State> {
  const r = await one<{ total: string; plan: Inst[] | null; history: unknown[] | null; inst: Array<{ seq: number; amount_centavos: number }>; qt: string }>(
    `SELECT ev.total_cost_php AS total, pl.instances_json AS plan, pl.replot_history AS history, q.payment_schedule->'installments' AS inst, q.total_centavos AS qt
       FROM public.event_vendors ev
       JOIN public.vendor_proposals q ON q.event_id = ev.event_id AND q.vendor_profile_id = ev.marketplace_vendor_id AND q.status = 'accepted'
       LEFT JOIN public.event_vendor_payment_plan pl ON pl.event_vendor_id = ev.vendor_id
      WHERE ev.vendor_id = $1`, [w.id]);
  return {
    total: Number(r.total),
    plan: (r.plan ?? []).map((i) => ({ seq: i.seq, php: Number(i.amount_php) })),
    quote: r.inst.map((i) => ({ seq: i.seq, php: Number(i.amount_centavos) / 100 })),
    quoteTotal: Number(r.qt) / 100,
    history: r.history ?? [],
  };
}
const sum = (r: Row[]) => Math.round(r.reduce((s, x) => s + x.php, 0) * 100) / 100;

const DIR = join(process.cwd(), '../../supabase/migrations');
const SIG = 'public.quote_follow_guest_count(uuid)';
/** Run `f` with the body this migration replaced. */
async function withOld<T>(f: () => Promise<T>): Promise<T> {
  const now = (await one<{ d: string }>(`SELECT pg_get_functiondef($1::regprocedure) AS d`, [SIG])).d;
  const src = readFileSync(join(DIR, readdirSync(DIR).find((x) => x.startsWith('20271395100597_'))!), 'utf8');
  const from = src.indexOf('CREATE OR REPLACE FUNCTION public.quote_follow_guest_count(');
  assert.ok(from >= 0, 'the old body is gone');
  await db.exec(src.slice(from, src.indexOf('$function$;', from) + '$function$;'.length));
  try {
    return await f();
  } finally {
    await db.exec(now);
  }
}

const CASES: Array<{ name: string; pays: Pay[]; plan: Row[] }> = [
  { name: 'nothing paid', pays: [], plan: [{ seq: 0, php: 7000 }, { seq: 1, php: 37000 }] },
  { name: 'the first paid, named', pays: [{ amount: 7000, seq: 0 }], plan: [{ seq: 0, php: 7000 }, { seq: 1, php: 37000 }] },
  { name: 'the first paid, no name', pays: [{ amount: 7000 }], plan: [{ seq: 0, php: 7000 }, { seq: 1, php: 37000 }] },
  { name: 'the first logged, not yet confirmed', pays: [{ amount: 7000, confirmed: false }], plan: [{ seq: 0, php: 7000 }, { seq: 1, php: 37000 }] },
  { name: 'the first and part of the last', pays: [{ amount: 12000 }], plan: [{ seq: 0, php: 7000 }, { seq: 1, php: 37000 }] },
  { name: 'part of the first', pays: [{ amount: 3000, seq: 0 }], plan: [{ seq: 0, php: 7000 }, { seq: 1, php: 37000 }] },
  { name: 'paid in full', pays: [{ amount: 35000 }], plan: [{ seq: 0, php: 7000 }, { seq: 1, php: 28000 }, { seq: 2, php: 9000 }] },
  { name: 'refused', pays: [{ amount: 7000, seq: 0, confirmed: false, refused: true }], plan: [{ seq: 0, php: 7000 }, { seq: 1, php: 37000 }] },
];

test('130 guests: the plan is the total, paid instalments keep their amounts, and the replaced plan is kept', async () => {
  for (const c of CASES) {
    const w = await booked({ pays: c.pays });
    await guests(w, 130);
    const s = await state(w);
    assert.equal(s.total, 44000, c.name);
    assert.equal(sum(s.plan), s.total, `${c.name}: the plan does not add up to the total`);
    assert.equal(sum(s.quote), s.total, c.name);
    assert.deepEqual(s.plan, c.plan, c.name);
    // Many guests in one write, one price move, one line of history: the couple's "Price changed ₱35,000 → ₱44,000".
    assert.equal(s.history.length, 1, c.name);
    const last = lastPlanReplot(s.history)!;
    assert.deepEqual([last.fromPhp, last.toPhp, (s.history[0] as { source: string }).source], [35000, 44000, 'price'], c.name);
    assert.deepEqual((s.history[0] as { instances: Inst[] }).instances, PLAN, `${c.name}: the plan it replaced is not kept`);
  }
});

/** The saved plan IS what booking would save from the quote as it reads now: number, label, amount and day of every row. */
async function sameAsQuote(w: World, name: string) {
  const r = await one<{ plan: Inst[]; schedule: unknown }>(
    `SELECT pl.instances_json AS plan, q.payment_schedule AS schedule FROM public.event_vendors ev
       JOIN public.vendor_proposals q ON q.event_id = ev.event_id AND q.vendor_profile_id = ev.marketplace_vendor_id AND q.status = 'accepted'
       JOIN public.event_vendor_payment_plan pl ON pl.event_vendor_id = ev.vendor_id WHERE ev.vendor_id = $1`, [w.id]);
  assert.deepEqual(r.plan, savedFrom(r.schedule), `${name}: the saved plan and the quote read differently`);
}

test('ROW FOR ROW with the quote: two, three and hand-written rows, any payment, two rises, a payment between', async () => {
  const shapes = [
    { name: 'two', schedule: SCHEDULE, pays: [[], [{ amount: 7000 }], [{ amount: 3000, seq: 0 }], [{ amount: 12000 }], [{ amount: 35000 }], [{ amount: 28000, seq: 1 }]] },
    { name: 'three', schedule: THREE, pays: [[], [{ amount: 7000 }], [{ amount: 9000 }], [{ amount: 17500 }], [{ amount: 20000 }], [{ amount: 35000 }], [{ amount: 17500, seq: 2 }]] },
    { name: 'halves', schedule: HALVES, pays: [[], [{ amount: 17500 }], [{ amount: 35000 }]] },
  ] as Array<{ name: string; schedule: { installments: unknown[] }; pays: Pay[][] }>;
  for (const shape of shapes) {
    for (const pays of shape.pays) {
      for (const between of [[], [{ amount: 7000 }], [{ amount: 44000 }]] as Pay[][]) {
        const name = `${shape.name} · ${JSON.stringify(pays)} · then ${JSON.stringify(between)}`;
        const w = await booked({ schedule: shape.schedule, plan: savedFrom(shape.schedule) as Inst[], pays });
        const before = await state(w);
        await guests(w, 130);
        const first = await state(w);
        assert.deepEqual([first.total, sum(first.plan), first.history.length], [44000, 44000, 1], name);
        await sameAsQuote(w, name);
        // Only one row ever moves.
        assert.ok(before.plan.filter((r) => first.plan.find((x) => x.seq === r.seq)?.php !== r.php).length <= 1, name);
        await pay(w, between);
        await guests(w, 20);
        const second = await state(w);
        assert.deepEqual([second.total, sum(second.plan), second.history.length], [50000, 50000, 2], name);
        await sameAsQuote(w, `${name}, the second rise`);
      }
    }
  }
});

test('a plan of another shape: the rise goes on the last unpaid instalment; all paid, a new Final balance as the quote', async () => {
  const edited = [inst(0, 'Down', 5000), inst(1, 'Middle', 10000), inst(2, 'Last', 20000)];
  const rows = async (pays: Pay[]) => {
    const w = await booked({ plan: edited, pays });
    await guests(w, 130);
    const s = await state(w);
    assert.deepEqual([s.total, sum(s.plan), s.history.length], [44000, 44000, 1]);
    return { w, php: s.plan.map((r) => r.php) };
  };
  assert.deepEqual((await rows([])).php, [5000, 10000, 29000]);
  assert.deepEqual((await rows([{ amount: 5000 }])).php, [5000, 10000, 29000]);
  assert.deepEqual((await rows([{ amount: 20000, seq: 2 }])).php, [5000, 19000, 20000], 'the last is paid: the one before it');
  assert.deepEqual((await rows([{ amount: 20000, seq: 2 }, { amount: 4000, seq: 1 }])).php, [5000, 19000, 20000], 'part-paid');
  const full = await rows([{ amount: 35000 }]);
  assert.deepEqual(full.php, [5000, 10000, 20000, 9000]);
  const added = (await one<{ i: Inst[] }>(`SELECT instances_json AS i FROM public.event_vendor_payment_plan WHERE event_vendor_id = $1`, [full.w.id])).i[3]!;
  assert.deepEqual([added.seq, added.label, added.due_date], [3, 'Final balance', '2030-11-28']);
});

test('500 made-up plans and quotes: adds up, paid rows verbatim, no row under what it holds', async () => {
  let x = 7;
  const rnd = (k: number) => (x = (x * 1103515245 + 12345) % 2147483648) % k;
  for (let k = 0; k < 500; k++) {
    const mk = () => Array.from({ length: 1 + rnd(4) }, (_, i) => inst(i, `P${i}`, (1 + rnd(40)) * 250.25, rnd(3) ? null : 2500));
    const plan = mk();
    const q = (rnd(2) ? plan : mk()).map((i) => ({ seq: i.seq, amount_centavos: Math.round(i.amount_php * 100) }));
    const up = q.map((i, at) => (at === q.length - 1 ? { ...i, amount_centavos: i.amount_centavos + 90000 } : i));
    const after = rnd(3) ? up : [...q, { seq: q.length, amount_centavos: 90000, label: 'Final balance', due: 'before_event', offset_days: 14 }];
    const pays = Array.from({ length: rnd(4) }, () => ({ seq: rnd(2) ? null : rnd(plan.length), confirmed: true, refused: false, amountPhp: (1 + rnd(40)) * 250.25 }));
    const m = planMoney(plan, pays as unknown as Parameters<typeof planMoney>[1]);
    const total = (1 + rnd(120)) * 500;
    const r = await one<{ o: Inst[] }>(`SELECT public.plan_instances_follow_quote($1::jsonb,$2::int[],$3::jsonb,$4::numeric,$5::jsonb,$6::jsonb,'2030-12-12') AS o`,
      [JSON.stringify(plan), `{${m.coveredSeqs.join(',')}}`, JSON.stringify(m.heldPhp), total, JSON.stringify(q), JSON.stringify(after)]);
    const name = JSON.stringify({ plan: plan.map((i) => i.amount_php), q, after, pays, total });
    const got = r.o.map((i) => ({ seq: i.seq, php: Number(i.amount_php) }));
    const floor = plan.reduce((s, i) => s + (m.coveredSeqs.includes(i.seq) ? i.amount_php : (m.heldPhp[i.seq] ?? 0)), 0);
    assert.equal(sum(got), Math.max(total, Math.round(floor * 100) / 100), name);
    for (const i of plan) {
      const g = r.o.find((o) => o.seq === i.seq);
      if (m.coveredSeqs.includes(i.seq)) assert.deepEqual(g, i, name);
      else assert.ok(Number(g?.amount_php ?? 0) >= (m.heldPhp[i.seq] ?? 0) - 0.001, name);
    }
  }
});

test('it follows every rise, and what does not move the price does not touch the plan', async () => {
  const w = await booked({ pays: [{ amount: 7000 }] });
  await guests(w, 90); // under the 100 the quote bills
  assert.deepEqual((await state(w)).plan, [{ seq: 0, php: 7000 }, { seq: 1, php: 28000 }]);
  assert.equal((await state(w)).history.length, 0);
  await guests(w, 40);
  await guests(w, 20);
  const s = await state(w);
  assert.deepEqual([s.total, sum(s.plan), s.history.length], [50000, 50000, 2]);
  await db.query(`DELETE FROM public.guests WHERE event_id = $1`, [w.event]); // a booked price never falls
  assert.deepEqual(await state(w), s);
});

test('an accepted change keeps its own split, before and after the guest list', async () => {
  const w = await booked();
  const change = () => db.query(`INSERT INTO public.event_vendor_line_items (event_id, vendor_id, label, amount_php, is_change_delta) VALUES ($1,$2,'Extra table',2000,TRUE)`, [w.event, w.id]);
  await change();
  assert.deepEqual((await state(w)).plan.map((r) => r.php), [7400, 29600], 'spread over the open rows, as today');
  await guests(w, 130);
  assert.deepEqual((await state(w)).plan.map((r) => r.php), [7400, 38600], 'the rise on the last');
  await change();
  assert.deepEqual((await state(w)).plan.map((r) => r.php), [7722, 40278]);
});

test('an accepted change on top stays in the plan', async () => {
  const w = await booked({ pays: [{ amount: 7000 }] });
  await db.query(`INSERT INTO public.event_vendor_line_items (event_id, vendor_id, label, amount_php, is_change_delta) VALUES ($1,$2,'Extra table',2000,TRUE)`, [w.event, w.id]);
  await guests(w, 130);
  const s = await state(w);
  assert.equal(s.total, 44000);
  assert.deepEqual(s.plan, [{ seq: 0, php: 7000 }, { seq: 1, php: 39000 }], 'the plan is the agreed total: ₱44,000 + the ₱2,000 change');
});

test('an estimated 50/50 plan: the rise on the last, still an estimate, and no row says 50% when it is not', async () => {
  const w = await booked({ estimate: true, plan: [inst(0, 'Deposit', 17500, 5000), inst(1, 'Balance', 17500, 5000)] });
  await guests(w, 130);
  const r = await one<{ i: Inst[]; e: boolean }>(`SELECT instances_json AS i, is_default_seeded AS e FROM public.event_vendor_payment_plan WHERE event_vendor_id = $1`, [w.id]);
  assert.deepEqual(r.i.map((x) => [x.amount_php, x.amount_kind, x.percent_bps]), [[17500, 'fixed', null], [26500, 'fixed', null]]);
  assert.equal(r.e, true);
});

test('no plan, a settled plan and a finished job are left as they are', async () => {
  const none = await booked({ plan: null });
  await guests(none, 130);
  assert.equal((await state(none)).total, 44000);
  assert.equal(Number((await one<{ c: string }>(`SELECT count(*) AS c FROM public.event_vendor_payment_plan WHERE event_vendor_id = $1`, [none.id])).c), 0);

  const cleared = await booked();
  await db.query(`UPDATE public.event_vendor_payment_plan SET cleared_at = now() WHERE event_vendor_id = $1`, [cleared.id]);
  await guests(cleared, 130);
  assert.deepEqual((await state(cleared)).plan, [{ seq: 0, php: 7000 }, { seq: 1, php: 28000 }]);

  const done = await booked();
  await db.exec(`ALTER TABLE public.event_vendors DISABLE TRIGGER USER`);
  await db.query(`UPDATE public.event_vendors SET status = 'delivered' WHERE vendor_id = $1`, [done.id]);
  await db.exec(`ALTER TABLE public.event_vendors ENABLE TRIGGER USER`);
  await guests(done, 130);
  const s = await state(done);
  assert.deepEqual([s.total, sum(s.plan), s.history.length], [35000, 35000, 0]);
});

test('a re-plot that fails never undoes the price or refuses the guest list', async () => {
  const w = await booked();
  const now = (await one<{ d: string }>(`SELECT pg_get_functiondef('public.plan_follow_quote_for_booking(uuid,jsonb,jsonb)'::regprocedure) AS d`)).d;
  await db.exec(`CREATE OR REPLACE FUNCTION public.plan_follow_quote_for_booking(p_event_vendor_id uuid, p_quote_before jsonb, p_quote_after jsonb) RETURNS text LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'boom'; END $$`);
  try {
    await guests(w, 130);
  } finally {
    await db.exec(now);
  }
  const s = await state(w);
  assert.deepEqual([s.total, s.quoteTotal, sum(s.plan)], [44000, 44000, 35000]);
  assert.equal(Number((await one<{ c: string }>(`SELECT count(*) AS c FROM public.guests WHERE event_id = $1`, [w.event])).c), 130);
});

test('THE FAULT, and what heals it: the old body left the plan behind; the next rise corrects it, a quiet list does not', async () => {
  for (const paid of [true, false]) {
    const w = await booked({ pays: paid ? [{ amount: 7000 }] : [] });
    await withOld(() => guests(w, 130));
    const was = await state(w);
    assert.deepEqual([was.total, sum(was.quote), sum(was.plan), was.history.length], [44000, 44000, 35000, 0], 'the old body no longer shows the fault');
    // A list change that moves no price heals nothing.
    await db.query(`DELETE FROM public.guests WHERE guest_id = (SELECT guest_id FROM public.guests WHERE event_id = $1 LIMIT 1)`, [w.event]);
    await guests(w, 1);
    assert.equal(sum((await state(w)).plan), 35000);
    await guests(w, 1); // the 131st guest
    const s = await state(w);
    assert.deepEqual([s.total, sum(s.plan)], [44300, 44300]);
    assert.deepEqual(s.plan, s.quote, 'and it reads the quote again, row for row');

    // So does an accepted change.
    const c = await booked({ pays: paid ? [{ amount: 7000 }] : [] });
    await withOld(() => guests(c, 130));
    await db.query(`INSERT INTO public.event_vendor_line_items (event_id, vendor_id, label, amount_php, is_change_delta) VALUES ($1,$2,'Extra table',2000,TRUE)`, [c.event, c.id]);
    assert.equal(sum((await state(c)).plan), 46000);
  }
});

test('the same function, called once by hand, puts an old booking right, and a second call does nothing', async () => {
  for (const [schedule, pays] of [[SCHEDULE, []], [SCHEDULE, [{ amount: 7000 }]], [SCHEDULE, [{ amount: 35000 }]], [THREE, [{ amount: 7000 }]], [HALVES, []]] as Array<[{ installments: unknown[] }, Pay[]]>) {
    const w = await booked({ schedule, plan: savedFrom(schedule) as Inst[], pays });
    await withOld(() => guests(w, 130));
    const before = await state(w);
    assert.equal(sum(before.plan), 35000);
    const call = async () =>
      (await one<{ r: string }>(`SELECT public.plan_follow_quote_for_booking(ev.vendor_id, q.payment_schedule->'installments', q.payment_schedule->'installments') AS r
         FROM public.event_vendors ev JOIN public.vendor_proposals q ON q.event_id = ev.event_id AND q.status = 'accepted' WHERE ev.vendor_id = $1`, [w.id])).r;
    assert.equal(await call(), 'replotted');
    const s = await state(w);
    assert.deepEqual([s.total, sum(s.plan), s.quote, s.history.length], [44000, 44000, before.quote, 1]);
    if (schedule !== HALVES && !pays.some((p) => p.amount === 35000)) assert.deepEqual(s.plan, s.quote);
    assert.equal(await call(), 'unchanged');
  }
});

// ── what must not move ──
type Story = { quote: unknown; booking: unknown; chat: unknown; payments: unknown; charges: unknown; orders: unknown };
/** Everything but the plan, after a whole booking: fee made at the yes, two rises, a payment between. */
async function story(feePaid: boolean, pays: Pay[]): Promise<Story> {
  const w = await booked();
  const mint = async () => {
    const r = await one<{ r: { charge_id: string } }>(`SELECT public.booking_fee_open_lock_charge($1) AS r`, [w.id]);
    await db.query(`SELECT public.booking_fee_upsert_vendor_order($1)`, [r.r.charge_id]);
    return r.r.charge_id;
  };
  const charge = await mint();
  if (feePaid) {
    await db.query(`UPDATE public.orders SET status = 'paid' WHERE service_key = 'vendor_booking_fee__' || $1::text`, [charge]);
    await db.query(`SELECT public.booking_fee_settle_charge($1,'manual','t')`, [charge]);
  }
  await guests(w, 130);
  await pay(w, pays);
  await db.query(`SELECT public.booking_fee_restamp_due($1)`, [w.id]);
  await guests(w, 20);
  await mint();
  await db.query(`SELECT public.booking_fee_restamp_due($1)`, [w.id]);
  const rows = async (sql: string) => (await db.query(sql, [w.id])).rows;
  const s: Story = {
    quote: await rows(`SELECT q.total_centavos, q.status, q.line_items, q.payment_schedule, q.merge_snapshot - 'pax_followed_at' AS snap FROM public.vendor_proposals q JOIN public.event_vendors ev ON ev.event_id = q.event_id WHERE ev.vendor_id = $1`),
    booking: await rows(`SELECT total_cost_php, pax_quote_base, pax_surcharge_php, status FROM public.event_vendors WHERE vendor_id = $1`),
    chat: await rows(`SELECT m.body FROM public.chat_messages m JOIN public.chat_threads t ON t.thread_id = m.thread_id JOIN public.event_vendors ev ON ev.event_id = t.event_id WHERE ev.vendor_id = $1 ORDER BY m.created_at, m.body`),
    payments: await rows(`SELECT amount_php, schedule_instance_seq, is_deposit_record FROM public.event_vendor_payments WHERE vendor_id = $1 ORDER BY created_at`),
    charges: await rows(`SELECT (to_jsonb(c) - ARRAY(SELECT k FROM jsonb_object_keys(to_jsonb(c)) k WHERE k ~ '(_id|_at|fee_number)$')) AS charge, c.expires_at::text AS due FROM public.booking_fee_charges c WHERE event_vendor_id = $1 ORDER BY c.created_at, c.computed_fee_centavos`),
    orders: await rows(`SELECT o.status, (to_jsonb(o) - ARRAY(SELECT k FROM jsonb_object_keys(to_jsonb(o)) k WHERE k ~ '(_id|_at|service_key|reference|code)')) AS body FROM public.orders o WHERE o.service_key = ANY (SELECT 'vendor_booking_fee__' || charge_id::text FROM public.booking_fee_charges WHERE event_vendor_id = $1) ORDER BY o.created_at`),
  };
  return s;
}

test('THE FEE DOES NOT MOVE, nor the total, the quote, the chat line or a payment', async () => {
  for (const feePaid of [false, true]) {
    for (const pays of [[], [{ amount: 7000 }], [{ amount: 7000, confirmed: false }], [{ amount: 44000 }]] as Pay[][]) {
      const name = `${feePaid ? 'fee paid' : 'fee unpaid'} · ${JSON.stringify(pays)}`;
      const now = await story(feePaid, pays);
      assert.deepEqual(now, await withOld(() => story(feePaid, pays)), name);
      const charges = now.charges as Array<{ charge: { computed_fee_centavos: number }; due: string | null }>;
      assert.ok(charges.length > 0 && charges[0]!.charge.computed_fee_centavos > 0, `${name}: a real fee, or this proves nothing`);
      assert.ok((now.orders as unknown[]).length > 0, name);
      if (pays.length) assert.ok(charges.some((c) => c.due), `${name}: a real due day`);
      assert.ok((now.chat as unknown[]).length >= 2, name);
    }
  }
});

test('no session may run any of it', async () => {
  for (const sig of ['plan_instances_follow_quote(jsonb,integer[],jsonb,numeric,jsonb,jsonb,date)', 'plan_follow_quote_for_booking(uuid,jsonb,jsonb)']) {
    for (const role of ['anon', 'authenticated']) {
      assert.equal((await one<{ ok: boolean }>(`SELECT has_function_privilege($1, 'public.' || $2, 'EXECUTE') AS ok`, [role, sig])).ok, false, `${role} · ${sig}`);
    }
  }
});

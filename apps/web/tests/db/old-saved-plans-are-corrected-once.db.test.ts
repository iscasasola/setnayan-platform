/**
 * 🧾 OLD SAVED PLANS ARE CORRECTED ONCE (migration saved_plans_left_behind_by_a_guest_rise_are_corrected_once).
 *
 * Bookings are put out of step by the body the live fix replaced, then the migration's own file is run on them:
 *   · only the ones it names are corrected, to the agreed total; every other row is byte for byte what it was;
 *   · a second run writes nothing; · one that fails is left as it was and stops nobody;
 *   · no total, quote, payment, chat line, notification or Setnayan fee moves; · it prints counts and nothing else.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';
import { lastPlanReplot } from '../../lib/plan-replot';
import { resolveSchedule } from '../../lib/proposal-payment-schedule';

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
  (await one<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [`old-plans-${++n}@test.local`])).id;

const DIR = join(process.cwd(), '../../supabase/migrations');
const file = (part: string) => readFileSync(join(DIR, readdirSync(DIR).find((x) => x.includes(part))!), 'utf8');
/** Run the migration's own file. Returns what a deploy log would show. */
async function correct(): Promise<string[]> {
  const said: string[] = [];
  await db.exec(file('_saved_plans_left_behind_by_a_guest_rise_are_corrected_once'), { onNotice: (x) => said.push(x.message ?? '') });
  return said;
}

type Inst = { seq: number; label: string; amount_php: number };
const inst = (seq: number, label: string, php: number) => ({ seq, label, amount_php: php, due_date: '2030-11-28', amount_kind: 'fixed', percent_bps: null });
const PLAN = [inst(0, 'First payment', 7000), inst(1, 'Final balance', 28000)];
/** ₱35,000 for 100 guests: ₱300 a guest + ₱5,000. 130 guests = ₱44,000. */
const LINES = [
  { label: 'Buffet', detail: '100 pax', amount_centavos: 3_000_000, basis: 'per_pax', rate_centavos: 30_000 },
  { label: 'Cocktail hour', detail: null, amount_centavos: 500_000, basis: 'flat' },
];
const SCHEDULE = resolveSchedule({
  manual: [{ label: 'First payment', kind: 'percent', amountPhp: null, percent: 20, due: 'on_lock', offsetDays: 0 }],
  autoBalance: { label: 'Final balance', due: 'before_event', offsetDays: 14 },
  baseCentavos: 3_500_000,
  creditCentavos: 0,
});

type World = { event: string; shop: string; id: string };
/** An accepted quote, booked, with a real Setnayan fee, risen to ₱44,000. `old`: by the body that left the plan behind. */
async function risen(opts: { pays?: number[]; plan?: unknown[] | null; perGuest?: boolean; old?: boolean; rise?: number } = {}): Promise<World> {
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
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php) VALUES ($1,'catering','Sample Kitchen','contracted',$2,35000) RETURNING vendor_id AS id`, [event, shop])).id;
  const lines = opts.perGuest === false ? [{ label: 'Buffet', detail: null, amount_centavos: 3_500_000, basis: 'flat' }] : LINES;
  await db.query(
    `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, sent_at, line_items, merge_snapshot, valid_until, payment_schedule, resolved_at)
     VALUES ($1,$2,'Sample','accepted',3500000,NOW() - interval '1 hour',$3::jsonb,'{"min_pax":80,"billed_pax":100}'::jsonb,(NOW() AT TIME ZONE 'Asia/Manila')::date + 7,$4::jsonb,NOW())`,
    [event, shop, JSON.stringify(lines), JSON.stringify(SCHEDULE)]);
  if (opts.plan !== null) {
    await db.query(`INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json) VALUES ($1,$2,$3::jsonb)`, [event, id, JSON.stringify(opts.plan ?? PLAN)]);
  }
  const fee = await one<{ r: { charge_id: string } }>(`SELECT public.booking_fee_open_lock_charge($1) AS r`, [id]);
  await db.query(`SELECT public.booking_fee_upsert_vendor_order($1)`, [fee.r.charge_id]);
  for (const p of opts.pays ?? []) {
    await db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, vendor_confirmed_at) VALUES ($1,$2,$3,now())`, [event, id, p]);
  }
  await db.query(`SELECT public.booking_fee_restamp_due($1)`, [id]);
  const add = () =>
    db.query(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status) SELECT $1, 'Guest ' || i, 'Sample', 'both', 'friends', 'attending' FROM generate_series(1,$2::int) i`,
      [event, opts.rise ?? 130]);
  await (opts.old === false ? add() : withOld(add));
  return { event, shop, id };
}
/** A state no session may write, set by hand. */
async function force(sql: string, args: unknown[]) {
  await db.exec(`ALTER TABLE public.event_vendors DISABLE TRIGGER USER`);
  await db.query(sql, args);
  await db.exec(`ALTER TABLE public.event_vendors ENABLE TRIGGER USER`);
}

const SIG = 'public.quote_follow_guest_count(uuid)';
/** Run `f` with the body this migration replaced. */
async function withOld<T>(f: () => Promise<T>): Promise<T> {
  const now = (await one<{ d: string }>(`SELECT pg_get_functiondef($1::regprocedure) AS d`, [SIG])).d;
  const src = file('20271395100597_');
  const from = src.indexOf('CREATE OR REPLACE FUNCTION public.quote_follow_guest_count(');
  assert.ok(from >= 0, 'the old body is gone');
  await db.exec(src.slice(from, src.indexOf('$function$;', from) + '$function$;'.length));
  try {
    return await f();
  } finally {
    await db.exec(now);
  }
}

type Plan = { plan: Inst[]; history: Array<{ source: string; instances: unknown }>; updated: string };
const planOf = (w: World) =>
  one<Plan | undefined>(`SELECT instances_json AS plan, replot_history AS history, updated_at::text AS updated FROM public.event_vendor_payment_plan WHERE event_vendor_id = $1`, [w.id]);
const php = (p: Plan | undefined) => p!.plan.map((i) => Number(i.amount_php));
/** Every table a correction could reach, but the plans. */
async function everythingElse(): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const t of ['event_vendors', 'vendor_proposals', 'event_vendor_payments', 'event_vendor_line_items', 'booking_fee_charges', 'orders', 'chat_messages', 'chat_threads', 'notifications', 'events', 'guests']) {
    out[t] = (await db.query(`SELECT count(*)::int AS n, md5(COALESCE(string_agg(to_jsonb(t)::text, '|' ORDER BY to_jsonb(t)::text), '')) AS h FROM public.${t} t`)).rows;
  }
  return out;
}
const count = (said: string[], what: string) => Number(new RegExp(`${what} (\\d+)`).exec(said.join(' '))![1]);

test('corrected: the plan is the agreed total, paid instalments stay, the history has its line, and nothing else moves', async () => {
  const worlds = [
    { w: await risen(), php: [7000, 37000] },
    { w: await risen({ pays: [7000] }), php: [7000, 37000] },
    { w: await risen({ pays: [3000] }), php: [7000, 37000] },
    { w: await risen({ pays: [35000] }), php: [7000, 28000, 9000] },
    { w: await risen({ plan: [inst(0, 'A', 5000), inst(1, 'B', 10000), inst(2, 'C', 20000)] }), php: [5000, 10000, 29000] },
  ];
  const changed = await risen();
  await db.query(`UPDATE public.event_vendors SET status = 'deposit_paid' WHERE vendor_id = $1`, [worlds[0]!.w.id]);
  await db.query(`INSERT INTO public.event_vendor_line_items (event_id, vendor_id, label, amount_php, is_change_delta) VALUES ($1,$2,'Extra table',2000,TRUE)`, [changed.event, changed.id]);
  // An accepted change after the rise already put that one right.
  assert.equal(php(await planOf(changed)).reduce((s, x) => s + x, 0), 46000);
  for (const { w } of worlds) assert.equal(php(await planOf(w)).reduce((s, x) => s + x, 0), 35000, 'not out of step: this proves nothing');

  const was = await everythingElse();
  const fees = await one<{ n: number }>(`SELECT count(*)::int AS n FROM public.booking_fee_charges WHERE computed_fee_centavos > 0 AND expires_at IS NOT NULL`);
  assert.ok(fees.n >= 3, 'real fees with a due day, or "unchanged" proves nothing');
  const said = await correct();
  assert.deepEqual([count(said, 'looked at'), count(said, 'corrected'), count(said, 'left as they were'), count(said, 'already agrees')], [6, 5, 0, 1]);
  for (const x of worlds) {
    const p = await planOf(x.w);
    assert.deepEqual(php(p), x.php);
    assert.equal(p!.history.length, 1);
    const last = lastPlanReplot(p!.history)!;
    assert.deepEqual([last.fromPhp, last.toPhp, p!.history[0]!.source], [35000, 44000, 'price']);
  }
  assert.deepEqual(await everythingElse(), was, 'a total, quote, payment, fee, order, chat line or notification moved');
});

test('a second run writes nothing', async () => {
  const all = () => db.query(`SELECT * FROM public.event_vendor_payment_plan ORDER BY plan_id`).then((r) => r.rows);
  await risen();
  await correct();
  const was = await all();
  const said = await correct();
  assert.equal(count(said, 'corrected'), 0);
  assert.deepEqual(await all(), was);
});

test('every other booking is left exactly as it is, and counted under its reason', async () => {
  await correct(); // nothing left over from the cases above
  const base = await correct();
  const cases: Array<[reason: string, w: World]> = [];
  const add = async (reason: string, w: World, sql?: string) => {
    if (sql) await force(sql, [w.id]);
    cases.push([reason, w]);
  };
  await add('archived', await risen(), `UPDATE public.event_vendors SET archived_at = now() WHERE vendor_id = $1`);
  await add('delivered or complete', await risen(), `UPDATE public.event_vendors SET status = 'delivered' WHERE vendor_id = $1`);
  await add('delivered or complete', await risen(), `UPDATE public.event_vendors SET status = 'complete' WHERE vendor_id = $1`);
  await add('not booked', await risen(), `UPDATE public.event_vendors SET status = 'shortlisted' WHERE vendor_id = $1`);
  await add('plan cleared', await risen(), `UPDATE public.event_vendor_payment_plan SET cleared_at = now() WHERE event_vendor_id = $1`);
  await add('no plan', await risen({ plan: null }));
  await add('no plan', await risen({ plan: [] }));
  await add('no price', await risen(), `UPDATE public.event_vendors SET total_cost_php = NULL WHERE vendor_id = $1`);
  await add('already agrees', await risen({ old: false }));
  await add('above the total', await risen({ plan: [inst(0, 'A', 20000), inst(1, 'B', 40000)] }));
  // A plan short for another reason: the guest list never moved this price.
  await add('by the guest list', await risen({ rise: 50, plan: [inst(0, 'A', 5000)] }));
  // A fixed price is not looked at at all.
  const fixed = await risen({ perGuest: false, plan: [inst(0, 'A', 5000)] });
  // Nor is a quote nobody accepted.
  const open = await risen();
  await db.exec(`ALTER TABLE public.vendor_proposals DISABLE TRIGGER USER`);
  await db.query(`UPDATE public.vendor_proposals SET status = 'superseded' WHERE event_id = $1`, [open.event]);
  await db.exec(`ALTER TABLE public.vendor_proposals ENABLE TRIGGER USER`);

  const before = await Promise.all([...cases.map(([, w]) => planOf(w)), planOf(fixed), planOf(open)]);
  const else1 = await everythingElse();
  const said = await correct();
  assert.equal(count(said, 'corrected'), 0);
  assert.equal(count(said, 'looked at') - count(base, 'looked at'), cases.length);
  for (const reason of new Set(cases.map(([x]) => x))) {
    assert.equal(count(said, reason) - count(base, reason), cases.filter(([x]) => x === reason).length, reason);
  }
  assert.deepEqual(await Promise.all([...cases.map(([, w]) => planOf(w)), planOf(fixed), planOf(open)]), before);
  assert.deepEqual(await everythingElse(), else1);
});

test('a package row is left alone', async () => {
  const w = await risen();
  await force(`UPDATE public.event_vendors SET package_role = 'anchor' WHERE vendor_id = $1`, [w.id]);
  const was = await planOf(w);
  const said = await correct();
  assert.equal(count(said, 'in a package'), 1);
  assert.deepEqual(await planOf(w), was);
});

test('one bad booking is left as it was and stops nobody; its error is never printed', async () => {
  const good1 = await risen();
  const bad = await risen();
  const good2 = await risen();
  await db.exec(`CREATE FUNCTION public.bad_plan_for_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.event_vendor_id = '${bad.id}' THEN RAISE EXCEPTION 'secret %', NEW.event_vendor_id; END IF; RETURN NEW; END $$;
    CREATE TRIGGER bad_plan_for_test BEFORE UPDATE ON public.event_vendor_payment_plan FOR EACH ROW EXECUTE FUNCTION public.bad_plan_for_test();`);
  const was = await planOf(bad);
  let said: string[];
  try {
    said = await correct();
  } finally {
    await db.exec(`DROP TRIGGER bad_plan_for_test ON public.event_vendor_payment_plan; DROP FUNCTION public.bad_plan_for_test();`);
  }
  assert.deepEqual([count(said, 'corrected'), count(said, 'left as they were')], [2, 1]);
  assert.deepEqual(await planOf(bad), was);
  for (const w of [good1, good2]) assert.deepEqual(php(await planOf(w)), [7000, 37000]);
  assert.doesNotMatch(said.join(' '), /secret|exception/i);
  assert.equal(count(await correct(), 'corrected'), 1, 'the next run gets it');
});

test('THE LOG IS PUBLIC: two lines, words and counts, nothing else', async () => {
  await risen({ pays: [7000] });
  const said = await correct();
  assert.equal(said.length, 2);
  assert.match(said[0]!, /^saved plans after a guest rise: looked at \d{1,3}, corrected \d{1,3}, failed and left as they were \d{1,3}$/);
  assert.match(said[1]!, /^skipped: ([a-z ]+ \d{1,3}(, )?)+$/);
});

test('nobody is told: the plan table has only its two guards, and no live feed', async () => {
  const t = await db.query<{ t: string }>(`SELECT tgname AS t FROM pg_trigger WHERE tgrelid = 'public.event_vendor_payment_plan'::regclass AND NOT tgisinternal ORDER BY 1`);
  assert.deepEqual(t.rows.map((x) => x.t), ['trg_guard_payment_plan_clear', 'trg_guard_payment_plan_replot_history']);
  const p = await db.query(`SELECT 1 FROM pg_publication_tables WHERE schemaname = 'public' AND tablename = 'event_vendor_payment_plan'`);
  assert.equal(p.rows.length, 0);
});

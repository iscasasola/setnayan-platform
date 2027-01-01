/**
 * a-hand-added-supplier-keeps-both-saves.test.ts — two hosts have the same hand-added supplier open (31 Dec 2026).
 *
 * The record sheet's one Save wrote every fold on it. Here the first host saves, the second presses Save on the older
 * sheet, and both changes must stand; and a payment with money on it is never changed by a sheet that did not know.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripComments } from '@/lib/strip-comments';
import { boxesOf } from '@/lib/card-merge-fields';
import { buildCouplePaymentPlan, planInstancesToRows, type CouplePlanRowInput } from '@/lib/self-added-payment-plan';
import { bookingCostWrite } from '@/lib/booking-cost-write';
import { costLines, costsTouched } from '@/lib/costs-from-base';
import {
  mergedLines,
  mergedWays,
  nextRecordStart,
  openedJson,
  planLineAnOldSheetWouldChange,
  planStartOf,
  recordStart,
  recordWork,
  type PlanLine,
  type RecordAsOpened,
} from '@/lib/record-save';

const LOCK = '2027-04-01';
const EVENT = '2027-07-10';
const rows = (second: { days: string; value?: string }): CouplePlanRowInput[] => [
  { label: 'First payment', amount_kind: 'percent', value: '50', due_anchor: 'on_lock', due_offset_days: '0', seq: 0 },
  { label: 'Balance', amount_kind: 'percent', value: second.value ?? '50', due_anchor: 'on_lock', due_offset_days: second.days, seq: 1 },
];
const plan = (r: CouplePlanRowInput[], totalPhp = 80000): PlanLine[] => {
  const b = buildCouplePaymentPlan({ rows: r, totalPhp, lockDateIso: LOCK, eventDateIso: EVENT });
  assert.ok(b.ok, b.ok ? '' : b.message);
  return b.instances as unknown as PlanLine[];
};
/** May 1 is 30 days after the booking, May 15 is 44. */
const MAY_1 = rows({ days: '30' });
const MAY_15 = rows({ days: '44' });

const record = (over: Partial<RecordAsOpened> = {}): RecordAsOpened => ({
  name: 'Tita Baby', contactPerson: 'Baby', contactNumber: '0917 111 1111', address: 'Lipa', pin: null, covers: [], inclusions: 'Cake',
  price: '80000', basis: 'fixed', agreedCount: '', planSaved: true, planStored: plan(MAY_1), settledSeqs: [], heldPhp: {}, payWays: [], ...over,
});
/** The sheet's own boxes for a record: what the form posts when nothing is touched. */
function sheet(r: RecordAsOpened, over: Record<string, string | string[]> = {}): FormData {
  const fd = new FormData();
  const put = (k: string, v: string | string[]) => {
    fd.delete(k);
    for (const x of [v].flat()) fd.append(k, x);
  };
  put('business_name', r.name);
  put('contact_person', r.contactPerson);
  put('contact_number', r.contactNumber);
  put('address', r.address);
  put('total_cost_php', Number(r.price).toLocaleString('en-PH'));
  put('pricing_basis', r.basis ?? 'fixed');
  if (r.agreedCount) put('agreed_count', r.agreedCount);
  put('inclusions', r.inclusions);
  put('covers', r.covers);
  put('plan_edited', '');
  const stored = planInstancesToRows(r.planStored);
  put('plan_label', stored.map((x) => x.label));
  put('plan_value', stored.map((x) => x.value));
  put('plan_days', stored.map((x) => x.days));
  for (const [k, v] of Object.entries(over)) put(k, v);
  return fd;
}
function save(opened: RecordAsOpened, over: Record<string, string | string[]>, now: RecordAsOpened) {
  const start = { base: boxesOf(sheet(opened)), opened };
  return recordWork(start, sheet(opened, over), now);
}

test('one host changed the price, the other the number on an older sheet: only the number is written', () => {
  const w = save(record(), { contact_number: '0918 222 2222' }, record({ price: '95000' }));
  assert.deepEqual(w.write, { name: false, price: false, details: false, plan: false });
  assert.equal(w.basis, null);
  assert.deepEqual(w.lines, []);
});

test('both changed the price: the later save stands, and the line carries the figure it replaced', () => {
  const w = save(record(), { total_cost_php: '90,000' }, record({ price: '95000' }));
  assert.equal(w.write.price, true);
  assert.deepEqual(w.lines, ['Price was changed to ₱95,000 on another screen a moment ago. It now says ₱90,000.']);
});

test('the way the price works changed: way, count and total go together, never a mix', () => {
  const perGuest = record({ basis: 'per_pax', agreedCount: '120', price: '162000' });
  const w = save(record(), { total_cost_php: '85,000' }, perGuest);
  assert.equal(w.write.price, true);
  assert.deepEqual(w.basis, { way: 'fixed', count: '' });
  assert.match(w.lines[0]!, /₱162,000, per guest, on another screen/);
  assert.equal(save(record(), { contact_person: 'Ana' }, perGuest).basis, null, 'untouched here: theirs stays whole');
});

test('the guests agreed never move by themselves: a new total writes them again as they stand', () => {
  const r = record({ basis: 'per_pax', agreedCount: '120', price: '162000' });
  assert.deepEqual(save(r, { total_cost_php: '170,000' }, r).basis, { way: 'per_pax', count: '120' });
});

test('May 1 moved to May 15 on one phone, the number changed on the other: May 15 stands, in the plan and its reminder', () => {
  const moved = record({ planStored: plan(MAY_15) });
  const w = save(record(), { contact_number: '0918 222 2222' }, moved);
  assert.equal(w.write.plan, false);
  assert.equal((moved.planStored as PlanLine[])[1]!.due_date, '2027-05-15');
});

test('a price that re-split the rows by itself is not a change to the plan', () => {
  const moved = record({ planStored: plan(MAY_15) });
  const resplit = { total_cost_php: '100,000', plan_value: ['50000', '50000'] };
  assert.equal(save(record(), resplit, moved).write.plan, false, 'their May 15 stands');
  assert.equal(save(record(), resplit, record()).write.plan, true, 'nobody else touched the plan: saved with the price, as before');
  const typed = save(record(), { ...resplit, plan_edited: '1', plan_days: ['0', '60'] }, moved);
  assert.equal(typed.write.plan, true, 'both typed in the plan: the later save');
  assert.match(typed.lines.join(' '), /The payment plan was changed on another screen/);
});

test('a first price typed on its own saves, with the two starting payments nobody touched still blank', () => {
  const blank = record({ price: '', planSaved: false, planStored: undefined });
  const starter = { total_cost_php: '', plan_label: ['First payment', 'Balance'], plan_value: ['', ''], plan_kind: ['amount', 'amount'] };
  const work = (over: Record<string, string | string[]>) => recordWork({ base: boxesOf(sheet(blank, starter)), opened: blank }, sheet(blank, { ...starter, ...over }), blank);
  assert.equal(work({ total_cost_php: '25000' }).write.price, true);
  assert.equal(work({ total_cost_php: '25000' }).write.plan, false, 'blank lines are no plan: the price must not be held up by them');
  assert.deepEqual([work({ total_cost_php: '0', plan_value: ['0', '0'] }).write.price, work({ total_cost_php: '0', plan_value: ['0', '0'] }).write.plan], [true, false], 'a gift at ₱0 saves alone');
  assert.equal(work({ plan_value: ['10000', '15000'] }).write.plan, true, 'the starting lines with amounts are saved as before');
  assert.equal(work({ plan_edited: '1' }).write.plan, true, 'lines somebody typed in are theirs, and a missing amount is said');
});

test('a payment with money on it: an older sheet may not change, move or remove it', () => {
  const start = planStartOf(record());
  const paid = { ...start, settledSeqs: [1], heldPhp: { 1: 40000 } };
  assert.equal(planLineAnOldSheetWouldChange(plan(MAY_15), start, paid), true, 'its day');
  assert.equal(planLineAnOldSheetWouldChange(plan(MAY_1).slice(0, 1), start, paid), true, 'taken out');
  assert.equal(planLineAnOldSheetWouldChange(plan(MAY_1, 90000), start, paid), true, 'its amount');
  assert.equal(planLineAnOldSheetWouldChange(plan(MAY_1), start, paid), false, 'left as it stands');
  assert.equal(planLineAnOldSheetWouldChange(plan(MAY_15), paid, paid), false, 'opened with the money on it: as today');
  const added = { stored: [...start.stored, { seq: 2, label: 'Third payment', amount_php: 4000, due_date: '2027-05-20' }], settledSeqs: [2], heldPhp: { 2: 4000 } };
  assert.equal(planLineAnOldSheetWouldChange(plan(MAY_1), start, added), true, 'a payment added and paid on the other phone');
  const moved = { ...paid, stored: plan(MAY_15) };
  assert.equal(planLineAnOldSheetWouldChange(plan(MAY_1), paid, moved), true, 'moved on the other phone after this sheet was opened');
});

test('lists are kept line by line', () => {
  assert.deepEqual(mergedLines(['Cake', 'Flowers'], ['Cake', 'Flowers', 'Chairs'], ['Cake', 'Lights']), ['Cake', 'Lights', 'Chairs']);
  const g = { method: 'gcash', details: null, qr: null, provider: 'GCash', account_name: 'A', account_number: '1' };
  const b = { ...g, account_number: '2' };
  const c = { ...g, account_number: '3' };
  assert.deepEqual(mergedWays([g], [g], [g, b], [g, c]).map((w) => w.account_number), ['1', '3', '2']);
  assert.deepEqual(mergedWays([g], [g], [b], [g]).map((w) => w.account_number), ['2'], 'nobody else moved them: as typed');
});

test('a sheet that stays open starts from what it saved, and what did not save still counts as changed', () => {
  const start = { base: boxesOf(sheet(record())), opened: record() };
  const typed = sheet(record(), { total_cost_php: '90,000', plan_edited: '1', plan_days: ['0', '60'] });
  const after = record({ price: '90000', planStored: plan(MAY_15) });
  const next = nextRecordStart(start, typed, ['plan_label', 'plan_value', 'plan_kind', 'plan_anchor', 'plan_days', 'plan_seq'], after);
  typed.set('card_base', next.base);
  typed.set('card_opened', next.opened);
  const w = recordWork(recordStart(typed)!, typed, after);
  assert.equal(w.write.price, false, 'the price was saved');
  assert.equal(w.write.plan, true, 'the plan was not');
  assert.match(w.lines.join(' '), /payment plan was changed/, 'and it is still the older one');
});

test('a page from before this says nothing of where it started', () => {
  assert.equal(recordStart(sheet(record())), null);
  const fd = sheet(record());
  fd.set('card_base', JSON.stringify(boxesOf(fd)));
  fd.set('card_opened', openedJson(record({ payWays: [{ method: 'gcash', qrUrl: 'https://signed' }] })));
  assert.ok(recordStart(fd));
  assert.doesNotMatch(String(fd.get('card_opened')), /signed/);
});

// ── The costs of the workspace ──
const COSTS = { total_cost_php: ['50000'], transport_php: ['1000'], food_allowance_php: [''], crew_size: ['4'] };
const costs = (over: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ total_cost_php: '50000', transport_php: '1000', food_allowance_php: '', crew_size: '4', ...over })) fd.set(k, v);
  return fd;
};
const write = (fd: FormData, crewFedNow = false) =>
  bookingCostWrite({
    priceOnly: false, quoteSettlesPrice: false, existing: { total_cost_php: 60000, money_shown: true }, newTotal: Number(fd.get('total_cost_php')),
    transport: Number(fd.get('transport_php')), foodAllowance: Number(fd.get('food_allowance_php')), crewSize: Number(fd.get('crew_size')),
    crewMealCovered: fd.get('crew_meal_covered') === 'on', touched: costsTouched(COSTS, fd), crewFedNow,
  });

test('costs: transport typed on an older page writes transport alone, and the price another host set stays', () => {
  const w = write(costs({ transport_php: '2500' }));
  assert.deepEqual(w.payload, { transport_php: 2500 });
  assert.equal(w.totalChanged, false);
});

test('costs: ₱0 typed as the price is written, and a price left blank is not', () => {
  const fd = (price: string) => { const f = new FormData(); f.set('total_cost_php', price); return f; };
  const none = { total_cost_php: [''] };
  assert.ok(costsTouched(none, fd('0')).has('total_cost_php'), 'a friend’s gift could not be saved');
  assert.ok(!costsTouched(none, fd('')).has('total_cost_php'));
  assert.ok(!costsTouched({ total_cost_php: ['0'] }, fd('0.00')).has('total_cost_php'));
  assert.ok(costsTouched({ total_cost_php: ['0'] }, fd('')).has('total_cost_php'));
});

test('costs: a crew the provider feeds has no food of its own, whoever said so', () => {
  assert.deepEqual(write(costs({ food_allowance_php: '900' }), true).payload, { food_allowance_php: null });
  assert.deepEqual(write(costs({ crew_meal_covered: 'on' })).payload, { food_allowance_php: null, crew_meal_covered: true });
});

test('logging an amount from a chat or a quote leaves the crew as it was: its size, and that the event feeds it', () => {
  const fd = new FormData();
  fd.set('total_cost_php', '55000');
  fd.set('transport_php', '1000');
  const base = { total_cost_php: ['50000'], transport_php: ['1000'], food_allowance_php: [] };
  const touched = costsTouched(base, fd);
  assert.deepEqual([...touched], ['total_cost_php']);
  const w = bookingCostWrite({
    priceOnly: false, quoteSettlesPrice: false, existing: { total_cost_php: 50000, money_shown: true }, newTotal: 55000, transport: 1000,
    foodAllowance: null, crewSize: null, crewMealCovered: false, touched, crewFedNow: true,
  });
  assert.equal(w.payload.total_cost_php, 55000);
  assert.ok(!('crew_size' in w.payload) && !('crew_meal_covered' in w.payload));
});

test('costs: both changed the same one, and the line carries what it replaced', () => {
  const fd = costs({ transport_php: '2500' });
  assert.deepEqual(costLines(COSTS, fd, { total_cost_php: 60000, transport_php: 1800 }, new Set(['transport_php'])), [
    'Transport cost was changed to ₱1,800 on another screen a moment ago. It now says ₱2,500.',
  ]);
});

test('where it is written: every writer asks what the form started from, and writes only over what it looked at', () => {
  const src = (p: string) => stripComments(readFileSync(p, 'utf8'));
  const W = 'app/dashboard/[eventId]/vendors/[vendorId]/workspace';
  const act = src('app/dashboard/[eventId]/vendors/actions.ts');
  assert.match(act, /const start = recordStart\(formData\);\s*if \(!start\) return \{ status: 'error', message: SHEET_RELOAD \};/);
  assert.match(act, /price_only'\) !== '1' && !isBoxes\(base\)\) return \{ status: 'error', message: SHEET_RELOAD \}/);
  const ws = src(`${W}/actions.ts`);
  assert.match(ws, /\.filter\('host_inclusions', 'eq', pgList\(stands\.inclusions\)\)/);
  assert.match(ws, /write\.eq\('updated_at', card\.updated_at as string\)/);
  const pl = src(`${W}/payment-plan-actions.ts`);
  assert.match(pl, /\.eq\('updated_at', stood\.updated_at\)/);
  assert.match(pl, /planLineAnOldSheetWouldChange\(built\.instances, start/);
  assert.match(src(`${W}/_components/quote-bridge.tsx`), /COSTS_START_FIELD/);
});

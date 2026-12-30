/**
 * 🤝 A booking registered after the event owes nothing and is not called paid, on every reader that asks for money. An
 * ordinary booking agreed after its day still owes: the rule is the mark on the row, never the calendar.
 *
 * The mark itself (who writes it, when it goes) is tests/db/after-the-event-a-met-shop-registers-a-booking.db.test.ts.
 */
import { fetchPreparationAgenda } from './preparation';
import { fetchUpcomingItems } from './upcoming-items';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { checkMoneyInvariant, computeEventMoney, type VendorMoneyRow } from './budget-truth';
import { buildBudgetList } from './budget-page-view';
import { budgetExportCsv } from './budget-export';
import { budgetPdfDoc } from './budget-pdf';
import { chatStrip } from './client-chat-strip';
import { yourBookingView } from './your-booking';
import { describeSupplierBalance, renderBudgetIcs, type VendorBudgetSummary } from './budget';
import { moneyStep, moneyStepLine } from './accepted-quote-terms';
import { depositStepOf } from './deposit-pay-step';
import { teamRowOf, teamRows, type TeamRowFacts } from './your-team-rows';
import { bookedView } from './booked-rows';
import { buildMyList } from './my-list';
import { paymentsStillOwed } from './payments-still-owed';
import { suppliersOpeningTab } from './suppliers-shell';
import { stripComments } from './strip-comments';
import { PAYMENTS_NOT_TRACKED, REGISTERED_AFTER_LINE, WORKED_YOUR_EVENT_LINE, readRegisteredAfter } from './registered-after';
import type { BudgetLedger } from './budget-ledger';
import type { ShortlistFolder } from './shortlist-taxonomy';

/** The event was on Dec 1, 2026; it is over. */
const NOW = new Date('2026-12-20T04:00:00Z');
const E = '00000000-0000-4000-8000-000000000000';

const booking = (over: Partial<VendorMoneyRow> & { vendor_id: string }): VendorMoneyRow => ({
  event_id: E,
  category: 'photographer',
  vendor_name: over.vendor_id === 'after' ? 'Lab Photo' : 'Lab Flowers',
  status: 'contracted',
  total_cost_php: 50_000,
  marketplace_vendor_id: `shop-${over.vendor_id}`,
  ...over,
});
const money = (vendors: VendorMoneyRow[], lines: Array<{ vendor_id: string; amount_php: number; due_date: string }> = [], listedCentavos: Record<string, number> = {}) =>
  computeEventMoney({
    now: NOW,
    targetCentavos: null,
    vendors,
    lineItems: lines.map((l, i) => ({ line_item_id: `l${i}`, label: 'Balance', ...l })),
    payments: [],
    orders: [],
    costs: [],
    pricing: new Map(),
    packageLockedCentavos: new Map(Object.entries(listedCentavos)),
    benchmarks: [],
  });

test('in the totals: ₱50,000 agreed, ₱0 paid, ₱0 owed, and nothing is late', () => {
  for (const lines of [[], [{ vendor_id: 'after', amount_php: 50_000, due_date: '2026-11-30' }]]) {
    const m = money([booking({ vendor_id: 'after', registered_after: true })], lines);
    assert.deepEqual([m.committed, m.paid, m.stillOwed, m.notTracked, m.overpaid], [50_000, 0, 0, 50_000, 0]);
    assert.equal(checkMoneyInvariant(m), null);
    assert.equal(paymentsStillOwed(m.lines).length, 0);
    assert.ok(m.lines.every((l) => l.notTracked && l.stillOwedPhp === 0 && l.dueState !== 'overdue'));
  }
});

test('whichever price wins, it owes nothing', () => {
  const row = booking({ vendor_id: 'after', registered_after: true, event_vendor_package_id: 'p1', package_role: 'anchor' });
  const m = money([row], [], { p1: 8_000_000 });
  assert.ok(m.committed > 0);
  assert.equal(m.stillOwed, 0);
  assert.equal(m.notTracked, m.committed);
  assert.equal(checkMoneyInvariant(m), null);
});

test('a saved row with old dated lines and a logged payment: the payment counts as paid, the rest is not asked for', () => {
  const inputs = (after: boolean) => ({
    now: NOW, targetCentavos: null, orders: [], costs: [], pricing: new Map(), packageLockedCentavos: new Map(), benchmarks: [],
    vendors: [booking({ vendor_id: 'after', registered_after: after })],
    lineItems: [
      { line_item_id: 'l1', vendor_id: 'after', label: 'First payment', amount_php: 1_000, due_date: '2026-10-01' },
      { line_item_id: 'l2', vendor_id: 'after', label: 'Balance', amount_php: 49_000, due_date: '2026-11-01' },
    ],
    payments: [{ payment_id: 'p1', vendor_id: 'after', line_item_id: null, amount_php: 5_000, paid_at: '2026-10-05', vendor_confirmed_at: '2026-10-06' }],
  }) as unknown as Parameters<typeof computeEventMoney>[0];
  const m = computeEventMoney(inputs(true));
  assert.deepEqual([m.committed, m.paid, m.stillOwed, m.notTracked], [50_000, 5_000, 0, 45_000]);
  assert.equal(paymentsStillOwed(m.lines).length, 0);
  assert.equal(checkMoneyInvariant(m), null);
  assert.equal(computeEventMoney(inputs(false)).stillOwed, 45_000, 'the same row as an ordinary booking owes');
  // A first payment the shop once said never came is not asked for again either.
  const declined = { deposit_recorded_at: '2026-10-01', deposit_acknowledged_at: null, deposit_declined_at: '2026-10-02' };
  assert.deepEqual([depositStepOf(declined, true), depositStepOf(declined, false)], ['none', 'refused']);
  // An ask left open is not drawn on the couple's page, and the shop's page has no ask form.
  const page = stripComments(readFileSync('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx', 'utf8'));
  assert.match(page, /asks=\{asksStillOpen\(paymentsNotTracked \? \[\] : paymentAsks\.rows, /);
  assert.match(stripComments(readFileSync('app/vendor-dashboard/clients/[eventId]/page.tsx', 'utf8')), /canAsk=\{isBooked && !paymentsNotTracked\}/);
});

test('an ordinary booking agreed after its day still owes, also beside a registered one', () => {
  const m = money([booking({ vendor_id: 'plain' }), booking({ vendor_id: 'after', registered_after: true })]);
  assert.deepEqual([m.committed, m.paid, m.stillOwed, m.notTracked], [100_000, 0, 50_000, 50_000]);
  assert.equal(checkMoneyInvariant(m), null);
  const { suppliers } = buildBudgetList(m);
  assert.deepEqual(suppliers!.map((s) => [s.vendorId, s.status, s.owedPhp]).sort(), [['after', 'untracked', 0], ['plain', 'owing', 50_000]]);
});

test('the files the couple takes away say it, and do not say ₱0 owed for it', () => {
  const m = money([booking({ vendor_id: 'after', registered_after: true })]);
  const ledger = { rows: [] } as unknown as BudgetLedger;
  const csv = budgetExportCsv({ eventName: 'Lab', money: m, ledger, generatedAt: NOW });
  assert.match(csv, new RegExp(`${PAYMENTS_NOT_TRACKED},50000`));
  assert.match(csv, new RegExp(`Lab Photo,50000,0,${PAYMENTS_NOT_TRACKED}`));
  const pdf = JSON.stringify(budgetPdfDoc({ eventName: 'Lab', eventDate: null, venue: null, money: m, ledger, generatedAt: NOW, paper: 'a4' } as unknown as Parameters<typeof budgetPdfDoc>[0]));
  assert.match(pdf, /Payments not tracked: ₱50,000\./);
  assert.match(pdf, /"Not tracked"/);
});

test('the supplier’s own budget card: not settled, not a balance', () => {
  const b = { itemizedTotal: 50_000, paidTotal: 0, paymentsMeasured: true, lineItemsMeasured: true };
  assert.deepEqual(describeSupplierBalance({ ...b, notTracked: true }), { state: 'untracked' });
  assert.equal(describeSupplierBalance(b).state, 'owing');
});

const noDeposit = { recordedAt: null, acknowledgedAt: null, declinedAt: null };

test('the next money step is one plain line on each side, and names no amount', () => {
  const ordinary = { terms: null, booked: true, today: '2026-12-20', deposit: noDeposit, ledger: { count: 0, paidCentavos: 0, recordedFirstCentavos: null } };
  assert.equal(moneyStep(ordinary).kind, 'first_payment_due');
  const step = moneyStep({ ...ordinary, notTracked: true });
  assert.deepEqual(step, { kind: 'not_tracked' });
  assert.equal(moneyStepLine(step, 'couple', 'Lab Photo'), WORKED_YOUR_EVENT_LINE);
  assert.equal(moneyStepLine(step, 'vendor', 'the couple'), REGISTERED_AFTER_LINE);
  assert.equal(moneyStep({ ...ordinary, notTracked: true, booked: false }).kind, 'not_booked');
});

test('the first-payment step: none when registered, asked as usual when not, unknown when it could not be read', () => {
  const row = { deposit_recorded_at: null, deposit_acknowledged_at: null, deposit_declined_at: null };
  assert.equal(depositStepOf(row, true), 'none');
  assert.equal(depositStepOf(row, false), 'due');
  assert.equal(depositStepOf(row, null), 'unknown');
});

const facts = (over: Partial<TeamRowFacts>): TeamRowFacts => ({
  vendorId: 'after',
  name: 'Lab Photo',
  service: 'Photo & video',
  logoUrl: null,
  status: 'contracted',
  lockRequestState: null,
  lockRequestExpiresAt: null,
  inBuild: false,
  lockGroupId: null,
  lockBlocked: null,
  inquiryStatus: null,
  threadId: null,
  pricePhp: 50_000,
  depositStep: 'none',
  reviewStatus: 'open',
  quoteWaitingOnCouple: false,
  ...over,
});
const CTX = { eventId: E, lockHandshakeEnabled: true, now: NOW };

test('the hosts’ row: "Worked your event", the review is next, and nothing is paid', () => {
  const row = teamRowOf(facts({}), CTX)!;
  assert.equal(row.pill.text, 'Worked your event');
  assert.equal(row.action?.kind, 'review');
  assert.equal(teamRowOf(facts({ reviewStatus: 'submitted' }), CTX)!.action?.kind === 'pay', false);
  assert.equal(teamRowOf(facts({ depositStep: 'due', reviewStatus: null }), CTX)!.action?.kind, 'pay', 'an ordinary booking still asks');

  const booked = bookedView({
    rows: teamRows([facts({ reviewStatus: 'submitted' })], CTX),
    facts: [{ vendorId: 'after', groupId: null, own: false, shopId: null, pricePhp: 50_000, threadId: null, moneyMoved: false, lockRequestExpiresAt: null }],
    money: buildBudgetList(money([booking({ vendor_id: 'after', registered_after: true })])).suppliers,
    now: NOW,
  }).booked[0]!;
  assert.equal(booked.plan, null);
  assert.equal(booked.verbs.some((v) => v.key === 'pay'), false);
  assert.deepEqual(booked.next, { kind: 'said', text: PAYMENTS_NOT_TRACKED, needsYou: false });
});

test('My list: the review is the press, then only the words', () => {
  const folders = [{ folder: 'photos', label: 'Photos', slug: 'photos', pickCount: 0, plannedCount: 0, hint: '', tiles: [{ tile: 'photo_video', label: 'Photo', slug: 'photo_video', exploreHref: '', category: 'photo_video', planned: false, hint: '', vendors: [{ vendorId: 'after', name: 'Lab Photo', status: 'locked', threadId: null, href: '/shop', photoUrl: null, planGroupId: 'photo', marketplaceVendorId: 'mp' }] }] }] as unknown as ShortlistFolder[];
  const list = (registeredAfter?: Record<string, string | null>) =>
    buildMyList({ eventId: E, folders, standings: {}, payHrefByVendorId: {}, starredVendorIds: new Set(), ...(registeredAfter ? { registeredAfter } : {}) }).booked[0]!;
  assert.deepEqual([list({ after: '/review' }).line, list({ after: '/review' }).href], ['Worked your event · Leave a review', '/review']);
  assert.equal(list({ after: null }).line, 'Worked your event');
  assert.notEqual(list({ after: null }).href, '/review');
  assert.doesNotMatch(list().line, /Worked your event/);
});

test('Suppliers opens on My list for the 30 days after the event, and any address that names something still wins', () => {
  const at = (named: 'shortlist' | 'budget' | null, asksFind: boolean, addsOpen: boolean) => suppliersOpeningTab({ named, asksFind, addsOpen });
  assert.equal(at(null, false, true), 'budget');
  assert.equal(at('shortlist', false, true), 'shortlist');
  assert.equal(at(null, true, true), 'shortlist');
  assert.equal(at(null, false, false), 'shortlist', 'before the event, and after the 30 days, as today');
  assert.equal(at('budget', false, false), 'budget');
});

const db = (answer: { data?: unknown; error?: { code: string; message: string } }) => {
  const q = { select: () => q, not: () => q, eq: () => Promise.resolve(answer), in: () => Promise.resolve(answer) };
  return { from: () => q } as unknown as SupabaseClient;
};

test('the read: nobody is registered before the migration, and a refused read is not "nobody"', async () => {
  assert.deepEqual([...(await readRegisteredAfter(db({ data: [{ vendor_id: 'after' }] }), { eventId: E }))!], ['after']);
  assert.equal((await readRegisteredAfter(db({ error: { code: '42703', message: 'no column' } }), { eventId: E }))!.size, 0);
  assert.equal(await readRegisteredAfter(db({ error: { code: '42501', message: 'refused' } }), { eventId: E }), null);
});

test('no dated payment of it reaches the calendar of what is due or the plan', async () => {
  const rows: Record<string, unknown[]> = {
    event_vendor_line_items: ['after', 'plain'].map((id) => ({ line_item_id: `l-${id}`, vendor_id: id, label: 'Balance', amount_php: 50_000, due_date: '2026-12-24' })),
    event_vendors: ['after', 'plain'].map((id) => ({ vendor_id: id, vendor_name: id, category: 'photographer', status: 'contracted', archived_at: null })),
  };
  const client = {
    from: (table: string) => {
      let marked = false;
      const q: Record<string, unknown> = {
        then: (ok: (v: unknown) => unknown) => ok({ data: marked ? [{ vendor_id: 'after' }] : (rows[table] ?? []), error: null, count: 0 }),
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
      };
      for (const m of ['select', 'eq', 'neq', 'in', 'is', 'gte', 'lte', 'gt', 'lt', 'or', 'order', 'limit', 'range']) q[m] = () => q;
      q.not = (col: string) => ((marked ||= col === 'work_credit_id'), q);
      return q;
    },
    rpc: () => Promise.resolve({ data: null, error: null }),
  } as unknown as SupabaseClient;
  const up = await fetchUpcomingItems({ supabase: client, eventId: E, eventDate: '2026-12-01', ceremonyType: null, now: NOW, remindersEnabled: false, statutory: false, limit: 50 } as unknown as Parameters<typeof fetchUpcomingItems>[0]);
  assert.deepEqual(up.items.filter((i) => i.source === 'vendor_payment').map((i) => i.id), ['vendor_payment:l-plain']);
  const plan = await fetchPreparationAgenda({ supabase: client, eventId: E, eventDate: '2026-12-01', ceremonyType: null, now: NOW, statutory: false } as unknown as Parameters<typeof fetchPreparationAgenda>[0]);
  assert.deepEqual(plan.items.filter((i) => i.source === 'payment').map((i) => i.id), ['payment:l-plain']);
});

test('the calendar file of payments due leaves it out', () => {
  const one = (vendorId: string, notTracked: boolean) =>
    ({ vendor: { vendor_id: vendorId, vendor_name: vendorId, category: 'photographer' }, payments: [], notTracked, lineItems: [{ line_item_id: `l-${vendorId}`, label: 'Balance', amount_php: 50_000, due_date: '2026-12-24' }] }) as unknown as VendorBudgetSummary;
  const ics = renderBudgetIcs({ eventName: 'Lab', vendors: [one('after', true), one('plain', false)] });
  assert.deepEqual(ics.match(/lineitem-l-\w+/g), ['lineitem-l-plain']);
});

test('the shop cannot ask for a payment on it, and the assistant reminds nobody', () => {
  const src = (p: string) => stripComments(readFileSync(p, 'utf8'));
  const ask = src('app/vendor-dashboard/clients/[eventId]/actions.ts').split('async function askForPaymentCore')[1]!.split('export async function')[0]!;
  assert.ok(ask.indexOf("code: 'nottracked'") > 0 && ask.indexOf("code: 'nottracked'") < ask.indexOf(".from('vendor_payment_asks')"));
  assert.match(src('lib/setnayan-ai-snapshot.ts'), /const owedLines = registered && payments \? \(lineRows \?\? \[\]\)\.filter\(\(r\) => !registered\.has/);
});

test('the Budget page hands the untracked amount all the way to the totals', () => {
  const at = (p: string) => readFileSync(`app/dashboard/[eventId]/budget/${p}`, 'utf8');
  assert.match(at('page.tsx'), /notTrackedPhp: money\?\.notTracked \?\? 0/);
  assert.match(at('_components/budget-screen.tsx'), /notTrackedPhp=\{summary\.notTrackedPhp\}/);
  assert.match(at('_components/budget-summary.tsx'), /<Peso value=\{notTrackedPhp\}/);
});

test('the shop’s client page says the payments are not tracked, never that they could not load', () => {
  // The figures are absent on such a booking, which is what a failed read looks like.
  const pay = { paidPhp: null, agreedPhp: null, collectPhp: null, collectAtLeast: false, partial: true, next: null } as unknown as Parameters<typeof yourBookingView>[0]['pay'];
  const peso = (n: number) => `₱${n}`;
  const box = (notTracked: boolean) =>
    chatStrip({ isBooked: true, todayIso: '2026-12-26', peso, paid: null, notTracked, quote: undefined, theirAsk: undefined, next: undefined, forms: { open: 0, sent: 0 } }).find((b) => b.key === 'money')!;
  assert.deepEqual([box(true).label, box(true).value, box(true).failed], ['Payments', 'Not tracked', false]);
  assert.equal(box(false).failed, true);
  const view = yourBookingView({ pay, quoteLines: undefined, notTracked: true, peso });
  assert.deepEqual([view.figures.length, view.note, view.next], [0, REGISTERED_AFTER_LINE, null]);
  const page = readFileSync('app/vendor-dashboard/clients/[eventId]/page.tsx', 'utf8');
  assert.equal(page.split('notTracked: paymentsNotTracked').length - 1, 4);
});

test('no quote on it waits for the hosts’ answer', () => {
  const at = (p: string) => readFileSync(`app/dashboard/[eventId]/vendors/[vendorId]/workspace/${p}`, 'utf8');
  const drawn = [...at('page.tsx').matchAll(/<VendorProposalsCard[\s\S]*?\/>/g)].map((m) => m[0]);
  assert.equal(drawn.length, 2);
  for (const card of drawn) assert.match(card, /registeredAfter=\{paymentsNotTracked\}/, 'the quote list is drawn without the mark');
  assert.match(at('page.tsx'), /quoteToDecide: moneyHidden \|\| paymentsNotTracked \? false/);
  assert.match(at('_components/vendor-proposals-card.tsx'), /p\.status === 'sent' && !registeredAfter \? 'Awaiting your reply'/);
});

test('Admin’s price form is drawn off for an admin who may not set it', () => {
  const src = readFileSync('app/admin/booking-fees/credits-to-look-at.tsx', 'utf8');
  assert.match(src, /<AreaFence area="prices_promos" level="escalated">\s*<CreditPriceForm/);
});

test('what is left on it is not drawn as settled', () => {
  const src = readFileSync('app/dashboard/[eventId]/_components/vendor-itemization-card.tsx', 'utf8');
  assert.match(src, /balance\.state === 'untracked'\s*\? 'default'/);
});

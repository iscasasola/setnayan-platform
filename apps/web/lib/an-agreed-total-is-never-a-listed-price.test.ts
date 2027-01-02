/**
 * A booked supplier with an agreed total reads that total, never the starting price on the shop's card.
 *
 * The three readers of a booking's money run for real here, each through its own reads, over one set of stand-in rows:
 * the Budget ledger (`resolveEventMoney`), the event snapshot (`fetchBudgetSnapshot`) and the supplier's own page
 * (`fetchVendorBudgetSummary`). Each case must read the same in all three.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { agreedTotalNow, resolveAgreedTotal } from './agreed-total-and-its-changes';
import { buildBudgetList, categoryBars, filterBudgetList } from './budget-page-view';

// The card's own imports reach server-only modules; drawn here, those are empty.
(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = createRequire(import.meta.url)('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    // Nothing was given back on these bookings.
    if (/supabase\/admin$/.test(request)) return { createAdminClient: () => client({}) };
    return request === 'server-only' ? {} : load.call(this, request, ...rest);
  };
}
// Loaded after the stub above: these read what a shop gave back with the service client.
const later = createRequire(import.meta.url);
const { buildBudgetLiveSummary, describeSupplierBalance, fetchBudgetSnapshot, fetchVendorBudgetSummary } = later('./budget') as typeof import('./budget');
const { resolveEventMoney } = later('./budget-truth') as typeof import('./budget-truth');

type Row = Record<string, unknown>;
type Case = { vendor?: Row; total?: number | null; lines?: Row[]; payments?: Row[]; listed?: number | null; basis?: string; tables?: Record<string, Row[]> };

function rowsOf(c: Case): Record<string, Row[]> {
  return {
    event_vendors: [
      {
        vendor_id: 'v1', event_id: 'e1', category: 'catering', vendor_name: 'Lab Kusina', status: 'contracted',
        marketplace_vendor_id: 'shop1', manual_vendor_id: null, event_vendor_package_id: null, package_role: null, ...c.vendor,
      },
    ],
    vendor_profiles: [{ vendor_profile_id: 'shop1', business_name: 'Lab Kusina' }],
    vendor_services: c.listed === null ? [] : [
      { vendor_service_id: 's1', vendor_profile_id: 'shop1', category: 'catering', starting_price_php: c.listed ?? 35_000, is_active: true, pricing_basis: c.basis ?? 'fixed', unit_word: null },
    ],
    event_vendor_line_items: (c.lines ?? []).map((l, i) => ({ line_item_id: `l${i}`, vendor_id: 'v1', due_date: null, is_change_delta: false, label: `Line ${i}`, ...l })),
    event_vendor_payments: (c.payments ?? []).map((p, i) => ({
      payment_id: `p${i}`, vendor_id: 'v1', line_item_id: null, paid_at: '2026-12-01', payment_refused_at: null, vendor_confirmed_at: '2026-12-02', ...p,
    })),
    ...c.tables,
  };
}

function client(c: Case) {
  const tables = rowsOf(c);
  const answer = (data: Row[]) => {
    const q: Row = { then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve({ data, error: null }).then(ok, no) };
    for (const m of ['select', 'eq', 'in', 'is', 'order', 'limit']) q[m] = () => q;
    // Honoured for the after-event mark, so an ordinary booking does not read as a marked one.
    q.not = (col: string) => (col === 'work_credit_id' ? answer(data.filter((r) => r[col] != null)) : q);
    q.maybeSingle = async () => ({ data: data[0] ?? null, error: null });
    return q;
  };
  return {
    from: (t: string) => answer(tables[t] ?? []),
    rpc: (name: string) =>
      answer(name === 'event_vendor_money_read' ? [{ vendor_id: 'v1', total_cost_php: c.total === undefined ? 50_000 : c.total, deposit_paid_php: null, transport_php: null, food_allowance_php: null, pax_surcharge_php: null, money_shown: true }] : []),
  } as never;
}

/** What each reader says is agreed and still owed for the booking. */
async function read(c: Case) {
  const ledger = await resolveEventMoney(client(c), 'e1');
  const event = await fetchBudgetSnapshot(client(c), 'e1');
  const page = (await fetchVendorBudgetSummary(client(c), 'e1', 'v1'))!;
  return {
    ledger,
    page,
    agreed: [ledger.committed, event.totals.budget, page.itemizedTotal],
    owed: [ledger.stillOwed, event.totals.remaining, page.remaining],
  };
}

const three = (n: number) => [n, n, n];

test('booked at 50,000 with a card from 35,000: 50,000 is agreed and owed', async () => {
  const r = await read({});
  assert.deepEqual(r.agreed, three(50_000));
  assert.deepEqual(r.owed, three(50_000));
  // The listed price is on neither the ledger nor the supplier's page, and the page does not say "no pricing yet".
  assert.ok(r.ledger.lines.every((l) => l.source !== 'vendor_service_listing'));
  assert.deepEqual(r.page.vendorControlledItems, []);
  assert.equal(r.page.priceSource, 'service');
});

test('…a listed price above the agreed one does not stand in either', async () => {
  assert.deepEqual((await read({ listed: 80_000 })).agreed, three(50_000));
});

test('…with a payment recorded, what is owed follows the agreed total', async () => {
  const r = await read({ payments: [{ amount_php: 20_000 }] });
  assert.deepEqual(r.agreed, three(50_000));
  assert.deepEqual(r.owed, three(30_000));
});

test('…with a change both sides agreed, the change rides on the agreed total', async () => {
  const lines = [{ amount_php: -5_000, is_change_delta: true }];
  const r = await read({ lines });
  assert.deepEqual(r.agreed, three(45_000));
  assert.equal(r.page.agreedBeforeChanges, 50_000);
  assert.equal(agreedTotalNow(50_000, lines), 45_000, 'the payment plan reads the same total');
});

test('…with breakdown lines, the lines draw the total and never change it', async () => {
  const whole = await read({ lines: [{ amount_php: 30_000, due_date: '2027-01-10' }, { amount_php: 20_000 }] });
  assert.deepEqual(whole.agreed, three(50_000));
  assert.deepEqual(whole.ledger.lines.map((l) => l.amountPhp).sort(), [20_000, 30_000]);
  const part = await read({ lines: [{ amount_php: 2_000 }] });
  assert.deepEqual(part.agreed, three(50_000), 'one small line stood in for the whole price');
  assert.deepEqual(part.ledger.lines.map((l) => l.amountPhp).sort(), [2_000, 48_000]);
  const over = await read({ lines: [{ amount_php: 60_000 }] });
  assert.deepEqual(over.agreed, three(50_000));
});

test('booked with an agreed total and no listed price: one small line does not become the whole price', async () => {
  const r = await read({ listed: null, lines: [{ amount_php: 2_000 }] });
  assert.deepEqual(r.agreed, three(50_000));
  assert.equal(r.page.agreedTotalStands, true);
  assert.deepEqual((await read({ listed: null })).agreed, three(50_000));
});

test('a supplier the hosts typed by hand: their own lines are still the price', async () => {
  const r = await read({ vendor: { marketplace_vendor_id: null, manual_vendor_id: 'm1' }, lines: [{ amount_php: 60_000 }] });
  assert.deepEqual(r.agreed, three(60_000));
  assert.ok(!r.page.agreedTotalStands);
});

const card = async (c: Case, props: Row = {}) => {
  const { VendorItemizationCard } = await import('@/app/dashboard/[eventId]/_components/vendor-itemization-card');
  const summary = (await fetchVendorBudgetSummary(client(c), 'e1', 'v1'))!;
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { ToastProvider } = await import('@/app/_components/toast/toast-provider');
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  const drawn = createElement(VendorItemizationCard, { summary, eventId: 'e1', ...props } as never);
  return renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: router }, createElement(ToastProvider, null, drawn))).replace(/<!-- -->/g, '');
};

test('the card says what a line does: it breaks the agreed total down, and says when the lines pass it', async () => {
  const LINE = 'Lines show what the agreed total covers. If the price changed, agree on it with the supplier in chat.';
  for (const listed of [35_000, null]) {
    const html = await card({ listed, lines: [{ amount_php: 2_000 }] });
    assert.ok(html.includes('Break down this price') && html.includes(LINE));
    assert.doesNotMatch(html, /Add an extra|Add extra|shared pricing yet|Awaiting pricing|add up to/);
  }
  const over = await card({ lines: [{ amount_php: 60_000 }] });
  assert.match(over, /Your lines add up to ₱60,000(\.00)?, more than the agreed total of ₱50,000(\.00)?\./);
  // A shop still being considered keeps the words it had, and so does a supplier the hosts typed.
  const considering = await card({ vendor: { status: 'considering' }, total: null });
  assert.match(considering, /Add an extra not on the supplier/);
  assert.doesNotMatch(considering, /Break down this price/);
  assert.match(await card({ vendor: { marketplace_vendor_id: null }, lines: [{ amount_php: 2_000 }] }), /Add line item/);
});

test('a supplier still being considered keeps the listed price, as an estimate', async () => {
  const r = await read({ vendor: { status: 'considering' }, total: null });
  assert.equal(r.ledger.committed, 0);
  assert.equal(r.ledger.stillOwed, 0);
  assert.equal(r.ledger.estimated, 35_000);
  assert.equal(r.page.vendorControlledItems.length, 1);
});

test('not booked yet: the card reads the accepted quote, or a price per guest as that; the event’s totals don’t move', async () => {
  const c: Case = { vendor: { status: 'shortlisted' }, total: 32_500, listed: 650, basis: 'per_pax' };
  const money = (html: string) => [...html.matchAll(/<dt[^>]*>([^<]+)<\/dt><dd[^>]*>([^<]+)<\/dd>/g)].slice(0, 3).map((m) => `${m[1]} ${m[2]}`);
  const quote = { acceptedQuoteTotalCentavos: 3_250_000, acceptedQuoteLines: [{ label: 'Feast', detail: null, amountCentavos: 3_250_000, noAmount: null }] };
  assert.deepEqual(money(await card(c, quote)), ['Budget ₱32,500', 'Paid ₱0', 'Remaining ₱32,500']);
  const none = { ...c, total: null };
  const html = await card(none, { directPayState: 'not_yet', paymentDoor: 'amount_to_pay' });
  assert.deepEqual(money(html), ['Estimate ₱650 / guest', 'Paid ₱0', 'Remaining —']);
  assert.match(html, /How to pay shows here once Lab Kusina confirms the booking\./);
  assert.doesNotMatch(html, /₱650<|hasn’t shared a direct payment option/);
  // The event's own sums, with the listed price for one guest and for the whole: the same as before.
  for (const at of [c, none]) {
    const [per, whole] = [await read(at), await read({ ...at, basis: 'fixed' })];
    assert.deepEqual([per.agreed, per.owed, per.ledger.estimated], [whole.agreed, whole.owed, whole.ledger.estimated]);
    assert.equal(per.ledger.committed, 0, 'not booked: nothing is committed');
    assert.equal(per.ledger.stillOwed, 0);
  }
});

const PACKAGE = {
  event_vendor_packages: [{ booking_id: 'b1', package_id: 'k1', status: 'locked', total_locked_centavos: 4_800_000, customizations_json: null }],
  vendor_package_items: [30_000, 55_000].map((php, i) => ({
    item_id: `i${i}`, package_id: 'k1', canonical_service: 'catering', service_description: `Item ${i}`, is_default_included: true,
    is_required: true, replacement_value_centavos: php * 100, display_order: i, parent_option_id: null,
  })),
};

test('a booked package reads its agreed total in all three, never the sum of its items', async () => {
  const vendor = { package_role: 'anchor', event_vendor_package_id: 'b1' };
  const r = await read({ vendor, tables: PACKAGE });
  assert.equal(r.page.vendorControlledItems.length, 2, 'the package was not read');
  assert.deepEqual(r.agreed, three(50_000));
  assert.deepEqual(r.owed, three(50_000));
  const changed = await read({ vendor, tables: PACKAGE, lines: [{ amount_php: -5_000, is_change_delta: true }], payments: [{ amount_php: 20_000 }] });
  assert.deepEqual(changed.agreed, three(45_000));
  assert.deepEqual(changed.owed, three(25_000));
  // Its own total never written: the total locked with the package.
  assert.deepEqual((await read({ vendor, tables: PACKAGE, total: null })).agreed, three(48_000));
  // A booking from before the role was written.
  assert.deepEqual((await read({ vendor: { event_vendor_package_id: 'b1' }, tables: PACKAGE })).agreed, three(50_000));
});

test('a line on a booked package breaks its agreed total down, and never adds to it', async () => {
  const vendor = { package_role: 'anchor', event_vendor_package_id: 'b1' };
  for (const lines of [[2_000], [50_000], [30_000, 30_000]]) {
    const r = await read({ vendor, tables: PACKAGE, lines: lines.map((amount_php) => ({ amount_php })) });
    assert.deepEqual(r.agreed, three(50_000), `lines ${lines}`);
    assert.deepEqual(r.owed, three(50_000), `lines ${lines}`);
    assert.equal(r.page.agreedTotalStands, true);
    assert.ok(!r.ledger.warnings.some((w) => w.code === 'package_total_missing'));
  }
  const card = readFileSync('app/dashboard/[eventId]/_components/vendor-itemization-card.tsx', 'utf8');
  assert.match(card, /agreedTotalStands && packageItemsPhp > agreedBeforeChangesPhp/);
});

test('a service inside a package is counted once, in the package’s price', async () => {
  const r = await read({ vendor: { package_role: 'covered', event_vendor_package_id: 'b1' }, tables: PACKAGE, total: null });
  assert.deepEqual(r.agreed, three(0));
  assert.ok(!r.page.noAgreedTotal);
});

test('booked with no agreed total: nothing is owed, and the listed price is only an estimate', async () => {
  for (const [listed, estimate] of [[35_000, 35_000], [null, 0]] as const) {
    const r = await read({ total: null, listed });
    assert.deepEqual(r.agreed, three(0));
    assert.deepEqual(r.owed, three(0));
    assert.equal(r.ledger.estimated, estimate);
    assert.equal(r.page.noAgreedTotal, true);
    assert.equal(r.page.estimatePhp, estimate);
    assert.ok(r.ledger.warnings.some((w) => w.code === 'committed_without_price'));
  }
});

test('…a recorded payment is paid, and never overpaid', async () => {
  const c = { total: null, payments: [{ amount_php: 60_000 }], lines: [{ amount_php: 2_000, due_date: '2027-01-10' }] };
  const r = await read(c);
  const event = await fetchBudgetSnapshot(client(c), 'e1');
  assert.deepEqual([r.ledger.paid, event.totals.paid, r.page.paidTotal], three(60_000));
  assert.deepEqual(r.owed, three(0));
  assert.equal(r.ledger.overpaid, 0);
  assert.equal(r.ledger.committed, event.totals.budget);
  assert.ok(!r.ledger.warnings.some((w) => w.code === 'overpaid_vendor' || w.code === 'payment_without_commitment'));
  assert.equal(describeSupplierBalance(r.page).state, 'no_total');
  assert.deepEqual(buildBudgetLiveSummary(event).upcoming, [], 'a line of the hosts reads as owed');
});

test('…it stays in the Budget list, in words: not missing, and never paid in full', async () => {
  const list = async (c: Case) => {
    const { ledger } = await read(c);
    return { ledger, rows: buildBudgetList(ledger).suppliers! };
  };
  const bare = await list({ total: null });
  assert.equal(bare.rows.length, 1, 'a booked shop vanished from the list');
  assert.deepEqual([bare.rows[0]!.noAgreedTotal, bare.rows[0]!.estimatePhp, bare.rows[0]!.owedPhp, bare.rows[0]!.status], [true, 35_000, 0, 'no_total']);
  const paid = await list({ total: null, payments: [{ amount_php: 20_000 }] });
  assert.equal(paid.rows.length, 1);
  assert.deepEqual([paid.rows[0]!.noAgreedTotal, paid.rows[0]!.paidPhp], [true, 20_000]);
  // The rows still add up to the summary, and neither filter claims it.
  assert.equal(paid.rows[0]!.agreedPhp, paid.ledger.committed);
  const all = buildBudgetList(paid.ledger);
  assert.equal(filterBudgetList(all, 'paid', '').suppliers!.length, 0);
  assert.equal(filterBudgetList(all, 'owing', '').suppliers!.length, 0);
  const line = paid.ledger.lines.find((l) => l.source === 'vendor_unbooked_payment')!;
  const row = { bucketId: line.bucket, label: 'Catering', agreedPhp: 20_000, paidPhp: 20_000, owedPhp: 0, plannedPhp: null };
  assert.equal(categoryBars([row], paid.ledger.lines, new Set(['v1'])).booked[0]!.noAgreedTotal, true);
  assert.ok(!(await list({})).rows[0]!.noAgreedTotal);
});

test('…and the card says it', async () => {
  const html = await card({ total: null, payments: [{ amount_php: 20_000 }] });
  assert.match(html, /No agreed total yet, so nothing is owed/);
  assert.match(html, />Estimate</);
  assert.doesNotMatch(html, /Overpaid|>Budget</);
  assert.doesNotMatch(await card({}), /No agreed total yet/);
});

test('the same supplier, claimed after the hosts added and paid it, is booked for all three', async () => {
  const r = await read({ vendor: { status: 'considering', manual_vendor_id: 'm1' }, payments: [{ amount_php: 10_000 }] });
  assert.deepEqual(r.agreed, three(50_000));
});

test('the rule itself: the agreed total stands whatever the lines add up to', () => {
  for (const breakdown of [0, 2_000, 50_000, 70_000, -1_000]) {
    const r = resolveAgreedTotal({ headline: 50_000, catalogue: 0, breakdown, changes: 1_000, agreedTotalStands: true });
    assert.equal(r.basePart, 50_000);
    assert.equal(r.agreed, 51_000);
    assert.equal(r.pricePart + r.breakdownPart, r.basePart);
  }
});

test('the head of the supplier’s page never shows ₱0 for an amount that was not read', () => {
  const page = readFileSync('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx', 'utf8');
  assert.match(page, /serviceNowNum > 0 \? formatPHP\(ev\.total_cost_php\) : null;/);
  assert.match(page, /: packageHeader\?\.priceCentavos\s*\? formatCentavosPhp/);
  assert.match(page, /headPriceFormatted \?\? '—'/);
});

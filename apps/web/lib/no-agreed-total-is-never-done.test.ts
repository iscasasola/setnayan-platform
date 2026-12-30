/** With no agreed total, no line that counts nowhere is offered or saved, and Home does not call a payment done. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

{
  const Mod = createRequire(import.meta.url)('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    // No refund is recorded in these cases.
    if (/supabase\/admin$/.test(request)) return { createAdminClient: () => client({}) };
    return load.call(this, request, ...rest);
  };
}

type Row = Record<string, unknown>;
type Case = { total?: number | null; vendor?: Row; payment?: Row; lines?: Row[]; hidden?: boolean };

function client(c: Case) {
  const vendor = {
    vendor_id: 'v1', event_id: 'e1', category: 'catering', vendor_name: 'Lab Kusina', status: 'contracted', marketplace_vendor_id: 'shop1',
    manual_vendor_id: null, event_vendor_package_id: null, package_role: null, deposit_declined_at: null, ...c.vendor,
  };
  const tables: Record<string, Row[]> = {
    event_vendors: [vendor],
    vendor_profiles: [{ vendor_profile_id: 'shop1', business_name: 'Lab Kusina' }],
    vendor_services: [{ vendor_service_id: 's1', vendor_profile_id: 'shop1', category: 'catering', starting_price_php: 35_000, is_active: true }],
    event_vendor_line_items: (c.lines ?? []).map((l, i) => ({ line_item_id: `l${i}`, vendor_id: 'v1', due_date: null, is_change_delta: false, label: 'Line', ...l })),
    event_vendor_payments: [
      { payment_id: 'p1', vendor_id: 'v1', line_item_id: null, amount_php: 20_000, paid_at: '2026-12-26', payment_refused_at: null, vendor_confirmed_at: '2026-12-26', is_deposit_record: false, ...c.payment },
    ],
  };
  const answer = (data: Row[]) => {
    const q: Row = { then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve({ data, error: null }).then(ok, no) };
    for (const m of ['select', 'eq', 'in', 'is', 'gte', 'order', 'limit']) q[m] = () => q;
    q.not = (col: string, op: string, v: unknown) => (op === 'is' && v === null ? answer(data.filter((r) => r[col] != null)) : q);
    q.maybeSingle = async () => ({ data: data[0] ?? null, error: null });
    return q;
  };
  return {
    from: (t: string) => answer(tables[t] ?? []),
    rpc: (n: string) =>
      answer(n === 'event_vendor_money_read' ? [{ vendor_id: 'v1', total_cost_php: c.hidden ? null : (c.total ?? null), deposit_paid_php: null, transport_php: null, food_allowance_php: null, pax_surcharge_php: null, money_shown: !c.hidden }] : []),
  } as never;
}

async function done(c: Case) {
  const { readEventDoneToday } = await import('./event-today-done.server');
  const rows = (await readEventDoneToday(client(c), 'e1', '2026-12-26'))!;
  const pay = rows.find((r) => r.key === 'done:pay:p1')!;
  return `${pay.title} / ${pay.line}`;
}

// SABOTAGE: say "Paid · Done" whatever the total → RED.
test('Home says a payment is done only where there is a total to measure it against', async () => {
  assert.equal(await done({ total: 20_000 }), 'Pay Lab Kusina / Paid · Done');
  const none = 'Record a payment to Lab Kusina / Recorded · no agreed total yet';
  assert.equal(await done({}), none);
  assert.equal(await done({ total: 0 }), none);
  const byHand = { marketplace_vendor_id: null, manual_vendor_id: 'm1' };
  assert.equal(await done({ vendor: byHand }), none);
  assert.equal(await done({ vendor: byHand, lines: [{ amount_php: 20_000 }] }), 'Pay Lab Kusina / Paid · Done');
});

// SABOTAGE: say "Paid · Done" while something is owed → RED.
test('…and only when nothing is left; otherwise it says what is', async () => {
  assert.equal(await done({ total: 50_000 }), 'Record a payment to Lab Kusina / Recorded · ₱30,000 left');
  assert.equal(await done({ total: 20_000.5 }), 'Record a payment to Lab Kusina / Recorded · ₱0.50 left');
  assert.equal(await done({ total: 15_000 }), 'Pay Lab Kusina / Paid · Done');
  assert.equal(await done({ total: 20_000, lines: [{ amount_php: 5_000, is_change_delta: true }] }), 'Record a payment to Lab Kusina / Recorded · ₱5,000 left');
  assert.equal(await done({ vendor: { package_role: 'covered' } }), 'Record a payment to Lab Kusina / Recorded');
});

test('…a booking whose payments are not tracked says only that it was recorded', async () => {
  const { finishedPayment } = await import('./event-today-done.server');
  assert.deepEqual(finishedPayment('Lab Kusina', { state: 'untracked' } as never), { title: 'Record a payment to Lab Kusina', line: 'Recorded' });
});

test('…a payment still waiting for the shop says so, and hidden amounts claim nothing', async () => {
  assert.equal(await done({ payment: { vendor_confirmed_at: null } }), 'Pay Lab Kusina / Recorded · waiting for them to confirm');
  assert.equal(await done({ total: 50_000, hidden: true }), 'Record a payment to Lab Kusina / Recorded');
});

const card = readFileSync('app/dashboard/[eventId]/_components/vendor-itemization-card.tsx', 'utf8');

// SABOTAGE: drop the noAgreedTotal arm, or the check in addLineItem → RED.
test('no extra is offered without an agreed total, and the saved ones keep their Delete', () => {
  assert.match(card, /\) : noAgreedTotal \? null : \(\s*[\s\S]{0,400}<details/);
  assert.match(card, /noAgreedTotal=\{noAgreedTotal\}/);
  assert.match(card, /\{hasManual \? \([\s\S]*?action=\{deleteLineItem\}/);
});

test('…and one sent anyway is refused in words, before anything is saved', () => {
  const src = readFileSync('app/dashboard/[eventId]/budget/actions.ts', 'utf8');
  const body = src.slice(src.indexOf('export async function addLineItem('), src.indexOf('export type SuggestMilestonesResult'));
  const asked = body.indexOf('await fetchVendorBudgetSummary(supabase, eventId, vendorId)');
  assert.ok(asked > 0 && asked < body.indexOf(".from('event_vendor_line_items').insert("));
  assert.match(body, /if \(summary\.noAgreedTotal\) return \{ status: 'error', message: 'Agree on a total/);
});

// SABOTAGE: drop the helper's own answer on the mood board → RED.
test('a helper at the shop is told the mood board is the owner’s, before "not booked" or "couldn’t load"', () => {
  const src = readFileSync('app/vendor-dashboard/clients/[eventId]/mood-board/page.tsx', 'utf8');
  const owner = src.indexOf("if (profile.user_id !== user.id && (error?.message === 'not_a_vendor' || error?.message === 'not_booked'))");
  assert.ok(owner > 0);
  assert.ok(owner < src.indexOf("if (error?.message === 'not_booked')"));
  assert.ok(owner < src.indexOf('load their mood board right now'));
  assert.match(src, /Only the shop&rsquo;s owner can open their mood board\./);
});

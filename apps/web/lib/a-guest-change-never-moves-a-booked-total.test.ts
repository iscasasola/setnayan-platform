/**
 * 👥💸 A CHANGE IN THE GUEST COUNT NEVER MOVES A BOOKED TOTAL BY ITSELF (owner 2026-11-21, "Yes to all" item 1: a drift
 * from the booked count "is shown to both sides and never changes the price by itself"). The shop sends the difference as
 * a change order and the couple answers it. Here: what may be offered, from which count, and that no door writes a total.
 * Who may say yes is held on the real schema by tests/db/a-guest-change-is-asked-of-the-couple.db.test.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { agreedGuestBase, guestCountChangeWords } from './added-pax-surcharge';
import { fetchVendorPaxProposals } from './pax';
import { formatPhp } from './php';
import { stripComments } from './strip-comments';

type Answer = { data: unknown; error?: { message: string } | null };
function db(tables: Record<string, Answer>): SupabaseClient {
  const from = (t: string) => {
    const result = { error: null, ...(tables[t] ?? { data: [] }) };
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'in', 'is', 'not', 'returns']) b[m] = () => b;
    b.maybeSingle = async () => result;
    b.then = (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok);
    return b;
  };
  return { from, rpc: async (n: string) => tables[`rpc:${n}`] ?? { data: [], error: null } } as unknown as SupabaseClient;
}

const COUPLE = { data: [{ guest_id: 'bride' }, { guest_id: 'groom' }] };
const order = (o: Partial<{ status: string; delta_amount_php: number; guest_count: number; acknowledged_at: string | null }>) => ({ change_order_id: 'co', event_vendor_id: 'ev', status: 'proposed', delta_amount_php: 25000, guest_count: 52, acknowledged_at: null, ...o });
/** A ₱30,000 package, ₱500 for each added guest. */
async function change(i: {
  live: number; asked: number | null; covers?: number | null; onBooking?: number | null; held?: number | null; applied?: number; status?: string;
  follows?: boolean | null; orders?: unknown[]; holds?: unknown[]; broken?: string;
}) {
  const tables: Record<string, Answer> = {
    events: { data: { adaptive_pricing_mode: 'realtime', guest_count_locked_at: null } },
    event_vendors: { data: [{ vendor_id: 'ev', category: 'catering', vendor_name: 'Caterer', service_id: 's', status: i.status ?? 'contracted', pax_quote_base: i.onBooking ?? null, cost_basis_pax: i.held ?? null }] },
    vendor_services: { data: [{ vendor_service_id: 's', added_pax_price_php: 500, added_pax_block: 1, base_pax: i.covers ?? null }] },
    'rpc:event_vendor_money_read': { data: [{ vendor_id: 'ev', total_cost_php: 30000, deposit_paid_php: 0, transport_php: 0, food_allowance_php: 0, pax_surcharge_php: i.applied ?? 0, money_shown: true }] },
    event_members: { data: [] },
    guests: COUPLE,
    vendor_change_orders: { data: i.orders ?? [] },
    pax_change_audit: { data: i.holds ?? [] },
  };
  if (i.broken) tables[i.broken] = { data: null, error: { message: 'refused' } };
  const all = await fetchVendorPaxProposals(db(tables), { eventId: 'e', vendorProfileId: 'v', livePax: i.live, paxAtInquiry: i.asked, quoteFollowsGuestList: i.follows === undefined ? false : i.follows });
  return all[0] ? [all[0].state, all[0].quoteBasePax, all[0].delta] : null;
}

test('the wedding that gave no number: nothing is charged from "2", the shop reads that no number was agreed', async () => {
  assert.deepEqual(await change({ live: 52, asked: 2 }), ['no_number', null, 0]);
  // Kept as the base by an older press, or by a price saved while only the couple was listed: still nobody's number.
  assert.deepEqual(await change({ live: 52, asked: 2, onBooking: 2 }), ['no_number', null, 0]);
  // Only the couple is listed: nothing was added.
  assert.equal(await change({ live: 2, asked: 2 }), null);
});

test('the wedding that said 100: 52 coming moves nothing, 120 coming asks for 20', async () => {
  assert.equal(await change({ live: 52, asked: 100 }), null);
  assert.deepEqual(await change({ live: 120, asked: 100 }), ['ask', 100, 10000]);
});

test('the base is what was agreed, and never lower than what the card says the price covers', async () => {
  assert.deepEqual(await change({ live: 120, asked: 2, covers: 100 }), ['ask', 100, 10000]);
  assert.deepEqual(await change({ live: 120, asked: 60, covers: 100 }), ['ask', 100, 10000]);
  assert.deepEqual(await change({ live: 120, asked: 110, covers: 100 }), ['ask', 110, 5000]);
  assert.deepEqual(await change({ live: 120, asked: 60, onBooking: 115 }), ['ask', 115, 2500]);
  assert.equal(agreedGuestBase({ onBooking: 5, asked: null, cardCovers: null, hostNames: 5 }), null, 'five hosts are five names, not a count');
});

test('a drop gives back what was charged before, and no more', async () => {
  assert.deepEqual(await change({ live: 110, asked: 100, applied: 10000 }), ['ask', 100, -5000]);
  assert.deepEqual(await change({ live: 80, asked: 100, applied: 10000 }), ['ask', 100, -10000]);
  assert.equal(await change({ live: 80, asked: 100 }), null, 'below the agreed count nothing is taken off');
});

test('what the couple agreed to is not asked for twice', async () => {
  const yes = order({ status: 'accepted', delta_amount_php: 10000, guest_count: 120 });
  assert.equal(await change({ live: 120, asked: 100, orders: [yes] }), null);
  assert.deepEqual(await change({ live: 130, asked: 100, orders: [yes] }), ['ask', 100, 5000]);
});

test('a no, or a price held, answers that count; the next change asks again; one taken back can be sent again', async () => {
  const at120 = { live: 120, asked: 100 };
  assert.equal(await change({ ...at120, orders: [order({ status: 'declined', guest_count: 120 })] }), null);
  assert.equal(await change({ ...at120, held: 120 }), null);
  assert.deepEqual(await change({ live: 121, asked: 100, orders: [order({ status: 'declined', guest_count: 120 })] }), ['ask', 100, 10500]);
  assert.deepEqual(await change({ ...at120, orders: [order({ status: 'withdrawn', guest_count: 120 })] }), ['ask', 100, 10000]);
});

/* ── A COUNT THAT COMES BACK. The card covers 40; each guest above is ₱500: 52 = ₱6,000 · 45 = ₱2,500 · 60 = ₱10,000. ── */
const at = (h: number) => `2027-01-01T${String(h).padStart(2, '0')}:00:00+00:00`;
const said = (status: 'accepted' | 'declined', guests: number, amount: number, hour: number) => order({ status, guest_count: guests, delta_amount_php: amount, acknowledged_at: at(hour) });
const held = (guests: number, hour: number) => ({ event_vendor_id: 'ev', live_pax: guests, created_at: at(hour) });
const walk = (live: number, orders: unknown[], more: { held?: number; holds?: unknown[] } = {}) => change({ live, asked: 2, covers: 40, orders, ...more });

test('52 yes, 45 yes, 52 again: the difference is owed again and the shop can ask for it', async () => {
  const yes52 = said('accepted', 52, 6000, 1);
  assert.equal(await walk(52, [yes52]), null, 'while the yes stands there is nothing to ask');
  assert.deepEqual(await walk(45, [yes52]), ['ask', 40, -3500]);
  const both = [yes52, said('accepted', 45, -3500, 2)];
  assert.equal(await walk(45, both), null);
  assert.deepEqual(await walk(52, both), ['ask', 40, 3500]);
  assert.equal(await walk(52, [...both, said('accepted', 52, 3500, 3)]), null);
});

test('52 no, 60 yes, 52 again: the price is too high for 52, and the shop is shown the drop', async () => {
  const no52 = said('declined', 52, 6000, 1);
  assert.equal(await walk(52, [no52]), null, 'a no stands while it is the latest answer');
  assert.deepEqual(await walk(52, [said('accepted', 60, 10000, 2), no52]), ['ask', 40, -4000], 'in any order of the rows');
  assert.equal(await walk(52, [no52, said('accepted', 60, 10000, 2), said('declined', 52, -4000, 3)]), null, 'answered again, it rests again');
});

test('52 held, 60 yes, 52 again: an older hold does not keep the drop quiet, a newer one does', async () => {
  const yes60 = said('accepted', 60, 10000, 2);
  assert.equal(await walk(52, [], { held: 52, holds: [held(52, 1)] }), null);
  assert.deepEqual(await walk(52, [yes60], { held: 52, holds: [held(52, 1)] }), ['ask', 40, -4000]);
  assert.equal(await walk(52, [yes60], { held: 52, holds: [held(52, 1), held(52, 3)] }), null);
});

test('a hold whose time was never kept favours the couple: it hides a rise, and no drop after a yes', async () => {
  assert.deepEqual(await walk(52, [said('accepted', 60, 10000, 2)], { held: 52 }), ['ask', 40, -4000]);
  assert.equal(await walk(52, [said('accepted', 45, 2500, 2)], { held: 52 }), null);
  assert.equal(await walk(52, [], { held: 52 }), null);
});

test('52 no, 55 held, 52 again: the hold was the later answer, so 52 is asked again', async () => {
  assert.deepEqual(await walk(52, [said('declined', 52, 6000, 1)], { held: 55, holds: [held(55, 2)] }), ['ask', 40, 6000]);
});

test('a card that costs more now asks nothing for a count the couple agreed to', async () => {
  assert.equal(await walk(52, [said('accepted', 52, 4000, 1)]), null);
});

test('while one waits no second is offered, also when the count moved', async () => {
  assert.equal((await change({ live: 150, asked: 100, orders: [order({ guest_count: 120 })] }))![0], 'waiting');
});

test('a quote that follows the guest list is never charged on top, BOOKED ones too: the same guests twice', async () => {
  for (const status of ['shortlisted', 'contracted', 'deposit_paid', 'delivered', 'complete']) {
    assert.equal(await change({ live: 150, asked: 100, status, follows: true }), null, status);
  }
  assert.equal(await change({ live: 150, asked: 100, follows: null }), null, 'a quote that could not be read');
});

test('before a booking there is no change order: a changed quote says it', async () => {
  assert.equal((await change({ live: 120, asked: 100, status: 'shortlisted' }))![0], 'not_booked');
  assert.deepEqual(await change({ live: 52, asked: 2, status: 'shortlisted' }), ['not_booked', null, 0]);
});

test('a read that fails offers nothing', async () => {
  for (const broken of ['events', 'event_vendors', 'vendor_services', 'event_members', 'guests', 'vendor_change_orders', 'pax_change_audit']) {
    assert.equal(await change({ live: 120, asked: 100, broken }), null, broken);
  }
});

test('with no agreed number a booking is changed by its own change order: a booked quote cannot be sent again', () => {
  const card = code('app/vendor-dashboard/messages/[threadId]/_components/guest-count-change.tsx');
  assert.match(card, /p\.state === 'no_number' \? \([^:]*No guest number was agreed\.<\/p>\s*<p className=\{LINE\}>Propose a change if the price should follow the guests\.<\/p>/);
  assert.match(card, /p\.state === 'no_number' \? <ActionButton tone="ok" icon=\{<FilePlus2[^>]*\/>\} label="Propose a change" href=\{supplierChangeOrderHref\(eventId\)\}/);
});

const code = (f: string) => stripComments(readFileSync(join(import.meta.dirname, '..', f), 'utf8'));

test('no door writes the total: an old page or a hand-made request is answered in words before anything is read', () => {
  const src = code('app/vendor-dashboard/messages/[threadId]/pax-actions.ts');
  const send = src.slice(src.indexOf('export async function acceptPaxSurcharge('), src.indexOf('export async function declinePaxSurcharge('));
  const closed = send.indexOf("if (formData.get('ask_the_couple') !== '1') return say('pax_ask_first');");
  assert.ok(closed > 0 && closed < send.indexOf('await resolve(formData)'));
  assert.doesNotMatch(send, /\.update\(|\.insert\(|\.rpc\(/, 'it only raises the change order');
  assert.match(send, /await raiseShopChangeOrder\(r\.supabase, \{/, 'as the shop, so the row policies decide');
  // What the shop saw is what the couple is asked.
  assert.match(send, /Number\(formData\.get\('live_pax'\)\) !== change\.livePax \|\| Number\(formData\.get\('delta_php'\)\) !== change\.delta\) return say\('pax_moved'\)/);
  assert.match(code('app/vendor-dashboard/messages/[threadId]/page.tsx'), /pax_ask_first: 'Send the new price to the couple first\. Nothing changed\.'/);
  // Nothing in the app sets the charge or the total from a guest count any more.
  assert.doesNotMatch(src, /\.update\(\{[^}]*(total_cost_php|pax_surcharge_php)/);
});

test('the couple reads what they agree to, with the new total and a question in the chat', () => {
  assert.deepEqual(guestCountChangeWords({ livePax: 150, quoteBasePax: 100, ratePhp: 500, block: 1, delta: 25000, agreedBefore: 0 }, formatPhp), {
    title: 'Guest count: 150 guests now',
    description: '150 guests now. The price covers 100 guests, and ₱500 for each added guest above that. The difference: +₱25,000.',
  });
  // A drop: what was agreed before is in the sentence, so the minus can be followed.
  assert.match(
    guestCountChangeWords({ livePax: 45, quoteBasePax: 40, ratePhp: 500, block: 1, delta: -3500, agreedBefore: 6000 }, formatPhp).description,
    /above that\. ₱6,000 was agreed for added guests before\. The difference: −₱3,500\.$/,
  );
  const trail = code('app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/change-order-trail.tsx');
  assert.match(trail, /Your new total: <span[^>]*>\{formatPhp\(totalNowPhp \+ delta\)\}<\/span>/);
  assert.match(trail, /label="Ask in the chat"/);
  // The total they read is the page's own total now, changes included, and only when it was read.
  assert.match(code('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx'), /totalNowPhp=\{vendorBudgetSummary \? rolledTotalNum : null\}/);
});

/**
 * A change the couple asks for on an agreed booking, and a payment after the first one, wait on Today, in the chat's
 * Decisions and on Money — not only at the bottom of the client's Schedule. Every answer is one of the shipped actions.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { buildThreadDecisions, decisionsNeedingYou, type ChangeOrderFact } from './thread-decisions';
import { changeOrderLine } from './change-order-notice';
import { chatKindOf } from './chat-kinds';
import { changeAnswerReturnTo } from './vendor-client-return';
import { isTodayNeed } from './supplier-today-v2';
import { shopWasAskedAbout } from './vendor-overview-desk-reads';

const WEB = join(import.meta.dirname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const NOW = Date.parse('2026-12-10T04:00:00Z');
const ask = (over: Partial<ChangeOrderFact> = {}): ChangeOrderFact => ({
  changeOrderId: 'c1', eventVendorId: 'b1', askedAtMs: NOW - 2 * 86_400_000, title: 'Two more tables', deltaPhp: 12000, status: 'proposed', decidedAtMs: null, raisedBy: 'couple', ...over,
});
const list = (viewer: 'couple' | 'vendor', c: ChangeOrderFact) =>
  buildThreadDecisions({ viewer, nowMs: NOW, quotes: [], meetings: [], adjustments: [], payments: [], guestCounts: [], changeOrders: [c] });

test('Decisions asks the side that did not propose the change, and only that side', () => {
  const [shop] = list('vendor', ask());
  assert.equal(shop!.title, 'Two more tables · +₱12,000');
  assert.equal(shop!.now.text, 'Needs your answer · 2 days');
  assert.deepEqual(shop!.reply, { kind: 'change_order', changeOrderId: 'c1', eventVendorId: 'b1' });
  const couple = list('couple', ask());
  assert.equal(couple[0]!.reply, null);
  assert.equal(couple[0]!.now.text, 'Waiting on them · 2 days');
  assert.equal(decisionsNeedingYou(list('couple', ask({ raisedBy: 'vendor' }))), 1);
  for (const status of ['accepted', 'declined', 'withdrawn']) {
    for (const viewer of ['couple', 'vendor'] as const) assert.equal(decisionsNeedingYou(list(viewer, ask({ status }))), 0, `${status} still asks the ${viewer}`);
  }
});

test('the chat keeps one line for the ask and one for the answer, filed under Money', () => {
  const row = { title: 'Two more tables', delta_amount_php: 12000 };
  assert.equal(changeOrderLine('asked', row), 'Change asked · Two more tables · adds ₱12,000 to the total');
  assert.equal(changeOrderLine('accepted', row), 'Change accepted · Two more tables · adds ₱12,000 to the total');
  assert.equal(changeOrderLine('declined', row), 'Change declined · Two more tables');
  assert.equal(changeOrderLine('asked', null, 'Typed'), 'Change asked · Typed');
  const kind = (body: string) => chatKindOf({ sender_role: 'system', body } as never);
  assert.equal(kind(changeOrderLine('accepted', row)), 'money');
});

test('each of the four actions writes its line only after the change was saved', () => {
  for (const [file, from, saved] of [
    ['app/dashboard/[eventId]/vendors/actions.ts', 'raiseChangeOrder', 'if (insertErr) return'],
    ['app/dashboard/[eventId]/vendors/actions.ts', 'respondChangeOrder', "if (env.status === 'ok')"],
    ['lib/shop-change-order.server.ts', 'raiseShopChangeOrder', 'if (error) return { error }'],
    ['app/vendor-dashboard/clients/[eventId]/actions.ts', 'vendorRespondChangeOrder', "env.status === 'ok'"],
  ] as const) {
    const src = code(file);
    const start = src.indexOf(`export async function ${from}(`);
    const next = src.indexOf('\nexport async function ', start + 10);
    const fn = src.slice(start, next < 0 ? undefined : next);
    const at = fn.indexOf(saved);
    assert.ok(at > 0, `${from}: its own success check is gone`);
    assert.ok(fn.indexOf('changeOrderLine(') > at, `${from} writes its line before the change is saved`);
    assert.equal(fn.split('changeOrderLine(').length, 2, `${from} writes more than one line`);
  }
});

test('Today lists both, and an answer from Today or the chat comes back there', () => {
  assert.equal(isTodayNeed({ key: 'x' }, 'later_payment'), true);
  assert.equal(isTodayNeed({ key: 'x' }, 'change_order'), true);
  const id = '51515151-0000-4000-8000-000000000040';
  assert.equal(changeAnswerReturnTo('/vendor-dashboard', id), '/vendor-dashboard');
  assert.equal(changeAnswerReturnTo(`/vendor-dashboard/clients/${id}?tab=details`, id), `/vendor-dashboard/clients/${id}?tab=details`);
  for (const other of ['https://x.test/', '//x.test', '/vendor-dashboard/clients/another?tab=details', '/admin', null]) {
    assert.equal(changeAnswerReturnTo(other, id), null, `${String(other)} is followed`);
  }
});

test('a list that was not read is said, never shown as nothing waiting', () => {
  const overview = code('lib/vendor-overview.ts');
  assert.match(overview, /!laterPayments\.complete \|\|\s*!changeAsks\.complete/);
  assert.match(code('app/_components/chat-message-stream.tsx'), /waiting: cardsDegraded \|\| decisionChangeOrders === null \? null/);
  assert.match(code('app/vendor-dashboard/customers/_components/money-segment.tsx'), /toConfirm: toConfirmRead \? [^:]+ : null/);
});

test('the notices open where the change is answered', () => {
  const couple = code('app/dashboard/[eventId]/vendors/actions.ts');
  assert.equal(couple.split("relatedUrl: vendorClientTabHref(eventId, 'schedule')").length, 3);
  assert.match(code('lib/shop-change-order.server.ts'), /type: c\.guestCount === undefined \? 'change_order_proposed' : 'pax_surcharge_changed',[\s\S]{0,160}\?tab=payments/);
});

test('nothing waits that the shop was never asked, or can no longer answer', () => {
  const none = { lock_agreed_at: null, deposit_acknowledged_at: null, source: 'manual', created_at: '2026-11-01T00:00:00Z' };
  const yes = '2026-12-01T00:00:00Z';
  assert.equal(shopWasAskedAbout('2026-12-05T00:00:00Z', { ...none, lock_agreed_at: yes }), true);
  assert.equal(shopWasAskedAbout('2026-11-20T00:00:00Z', { ...none, lock_agreed_at: yes }), false, 'typed on the host’s own list before the shop joined');
  assert.equal(shopWasAskedAbout('2026-12-05T00:00:00Z', none), false, 'a claimed row: nobody asked the shop');
  assert.equal(shopWasAskedAbout('2026-12-05T00:00:00Z', { ...none, deposit_acknowledged_at: yes }), true, 'it already answered a first payment here');
  assert.equal(shopWasAskedAbout('2026-12-05T00:00:00Z', { ...none, source: 'vendor_locked_qr' }), true, 'its own booking code');

  const reads = code('lib/vendor-overview-desk-reads.ts');
  for (const name of ['readLaterPaymentsAwaiting', 'readChangeOrderAsks']) {
    const fn = reads.slice(reads.indexOf(`function ${name}`)).split('\nexport ')[0]!;
    assert.match(fn, /\.in\('booking\.status', \[\.\.\.BOOKED_EVENT_VENDOR_STATUSES\]\)/, `${name}: a cancelled booking still asks`);
    assert.match(fn, /\.is\('booking\.archived_at', null\)/, name);
  }
  assert.match(code('lib/thread-decision-sources.server.ts'), /r\.status !== 'proposed' \|\| \(r\.booking\.archived_at === null && isBookedStatus\(r\.booking\.status\)\)/);
});

test('an answer to a later payment on Today draws the list again, and says when it did not go through', () => {
  const actions = code('app/vendor-dashboard/messages/[threadId]/pay-confirm-actions.ts');
  assert.equal(actions.split("redrawToday(formData.get('return_to'))").length, 3);
  assert.equal(actions.split('return ANSWER_NOT_SAVED;').length, 3, 'said under the button, for every door that posts it');
  const body = code('app/vendor-dashboard/_components/overview-sections.tsx').split('export function LaterPaymentBody')[1]!.split('\nexport ')[0]!;
  assert.match(body, /YES_TO_TODAY/);
});

test('near the day a change opens its answer in place: no page draws a full screen for it', () => {
  assert.match(code('app/_components/chat/chat-pins.tsx'), /tone === 'blocker' && onBlocker && \(f\.key === blockerKey \|\| !body\)/);
  assert.match(code('app/_components/chat-message-stream.tsx'), /blockerKey=\{blocker\?\.pinKey \?\? null\}/);
});

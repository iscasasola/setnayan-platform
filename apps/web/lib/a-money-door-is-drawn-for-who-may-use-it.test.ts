import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripComments } from './strip-comments';
import { moneyStepLine, type MoneyStep } from './accepted-quote-terms';
import { agreeGiftBasisFor, askToAddTheGift, type AgreeGiftBasis } from './agree-gifts';
import { hostPlusRows } from './chat-plus';
import { lockAgreeNotice, lockAnswerFor } from './lock-answer-notice';

const E = 'app/dashboard/[eventId]/';
const read = (p: string) => stripComments(readFileSync(p, 'utf8'));

test('the invitation to record a payment is the hosts’; anybody else reads the same facts', () => {
  for (const ofPackage of [false, true]) {
    const step = { kind: 'installment_due', action: 'log_payment', label: 'Next payment', installmentLabel: 'Next payment', amountCentavos: null, dueOn: null, overdue: false, firstConfirmed: true, ofPackage } as unknown as MoneyStep;
    const host = moneyStepLine(step, 'couple', 'Lantern Table')!;
    const other = moneyStepLine(step, 'couple', 'Lantern Table', { records: false })!;
    assert.match(host, /Record each payment as you make it/);
    assert.doesNotMatch(other, /Record|ask /);
    assert.ok(host.startsWith(other), 'the facts are the same words');
  }
});

test('every place that says the money step on the event’s side asks who records', () => {
  for (const p of ['app/_components/chat-message-stream.tsx', `${E}vendors/_components/pay-sheet.tsx`, `${E}vendors/[vendorId]/workspace/_components/deposit-reservation.tsx`]) {
    const s = read(p);
    assert.match(s, /const isHost = useIsHost\(\);/, p);
    assert.match(s, /moneyStepLine\([^;]*records: isHost/, p);
  }
  assert.match(read('app/proposals/[publicId]/page.tsx'), /moneyStepLine\([^;]*records: mayAnswer/);
});

test('a gift is bought by a Shop Manager; the rest of the team is told who, with no door', () => {
  const basis = { canBuy: true } as unknown as AgreeGiftBasis;
  assert.equal(agreeGiftBasisFor(basis, true), basis);
  assert.equal(agreeGiftBasisFor(null, false), null);
  assert.deepEqual(agreeGiftBasisFor(basis, false), { canBuy: false, managerBuys: true });

  const needed = lockAgreeNotice('gift_needed')!;
  assert.ok(needed.door);
  assert.equal(lockAnswerFor(needed, true), needed);
  const told = lockAnswerFor(needed, false)!;
  assert.equal(told.door, undefined);
  assert.equal(told.text, `${needed.text} ${askToAddTheGift()}`);
  assert.equal(lockAnswerFor(needed, false, 'Mila or Ana')!.text, `${needed.text} Ask Mila or Ana to add one.`);
  assert.equal(agreeGiftBasisFor(basis, false, 'Mila')!.buyers, 'Mila');
  // Any other answer keeps its own door.
  const other = lockAgreeNotice('not_verified');
  assert.equal(lockAnswerFor(other, false), other);
  assert.equal(lockAnswerFor(null, false), null);
});

test('the shop’s client page and chat ask it before they draw a way to be paid or a gift to buy', () => {
  const client = read('app/vendor-dashboard/clients/[eventId]/page.tsx');
  assert.match(client, /const mayBuy = await resolveVendorRole\(supabase, user\.id\)\.then\(canManageVendor, \(\) => false\);/);
  assert.match(client, /mayBuy\s+\? startRead\(readSupplierPayoutReadiness/);
  assert.match(client, /myShopsWayToBePaid\(supabase, profile\.vendor_profile_id\)/);
  const chat = read('app/vendor-dashboard/messages/[threadId]/page.tsx');
  assert.match(chat, /const payoutDoor: PayoutReadiness = canAnswer \? payoutReadiness : mayAnswer \? await myShopsWayToBePaid\(supabase, profile\.vendor_profile_id\) : 'unreadable';/);
  assert.doesNotMatch(chat, /payoutReadiness=\{payoutReadiness\}/);
  assert.doesNotMatch(chat, /giftBasis=\{askFacts/);
});

test('every door to buy on the event’s own pages is a host’s', () => {
  assert.match(read(`${E}_components/closed-controls.tsx`), /export function BuyDoor[\s\S]*?useIsHost\(\) \? children : instead/);
  for (const [p, doors] of [
    [`${E}_components/home-first-screen.tsx`, 2],
    [`${E}_components/home-cover-band.tsx`, 2],
    [`${E}page.tsx`, 1],
    [`${E}memories/page.tsx`, 4],
    [`${E}memories/countdown/page.tsx`, 3],
    [`${E}launch/_components/hub-face.tsx`, 1],
    [`${E}launch/_components/hub-pro-offer.tsx`, 1],
    [`${E}launch/_components/day-poster-builder.tsx`, 1],
    [`${E}vendors/page.tsx`, 1],
    [`${E}vendors/_components/category-search-overlay.tsx`, 1],
  ] as const) {
    assert.equal(read(p).match(/<BuyDoor/g)?.length, doors, p);
  }
  assert.match(read(`${E}monogram/animate-rows.tsx`), /const unlockHref = isHost \? unlockDoor : null;/);
  assert.match(read(`${E}schedule/_components/schedule-view-as.tsx`), /const proHref = mark \? sold : null;/);
});

test('the order refuses anybody who is not a host before it writes anything', () => {
  const orders = read('lib/event-services-orders.ts');
  const from = orders.indexOf('export async function submitEventServicesOrder');
  const asks = orders.indexOf("coordinatorMoneyScopeAllowed(createAdminClient(), eventId, user.id, 'checkout')", from);
  assert.ok(from > 0 && asks > from);
  assert.doesNotMatch(orders.slice(from, asks), /\.(insert|update|upsert|delete|rpc)\(/);
  const one = read(`${E}checkout/actions.ts`);
  const start = one.indexOf('export async function submitOrderAction');
  const check = one.indexOf('coordinatorMoneyScopeAllowed(', start);
  assert.ok(start > 0 && check > start);
  assert.doesNotMatch(one.slice(start, check), /\.(insert|update|upsert|delete|rpc)\(/);
});

test('the chat’s ＋ offers "Log a payment" to a host only', () => {
  assert.ok(hostPlusRows({ canLogPayment: true }).some((r) => r.key === 'logpay'));
  assert.ok(!hostPlusRows({ canLogPayment: false }).some((r) => r.key === 'logpay'));
  const sheet = read('app/vendor-dashboard/messages/[threadId]/_components/thread-tools-sheet.tsx');
  assert.match(sheet, /const canLogPayment = useIsHost\(\);[\s\S]{0,200}hostPlusRows\(\{ canLogPayment,/);
});

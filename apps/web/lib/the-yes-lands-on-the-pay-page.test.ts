/**
 * 💳 THE YES LANDS ON THE PAY PAGE (owner 9 Dec 2026, specs DECISION_LOG cb0e43d2 decision 5; plan PR #8939 § 8 item 2,
 * drawing C). A yes that leaves a billed, unpaid fee goes straight to that fee's pay page; "Pay later" goes back.
 *
 * What this holds:
 *   1 · the addresses: the fee's own pay page, carrying a way back that can only be a supplier thread or card;
 *   2 · `vendorAgreeToLock` lands there ONLY on a fresh `ok` whose fee is billed and unpaid, and only with a bill to pay;
 *       a free yes, a refusal and an unreadable bill keep today's landing (the card and its note);
 *   3 · the pay page draws the note and "Pay later" only for a booking fee still awaiting payment, reached from the yes,
 *       and keeps the way back across the BDO stages.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { YES_LANDS_PARAM, YES_LANDS_WORDS, payLaterHref, yesLandsOnPayHref } from './yes-lands-on-pay';
import { LOCK_AGREE_FEE_THEIRS, lockAgreeFeeHeld, lockAgreeNotice, lockAgreePayHref, lockAnswerFor } from './lock-answer-notice';
import { SHOP_FEE_PAYER } from './shop-money-people';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · the fee’s own pay page, and a way back that stays on the supplier’s side', () => {
  assert.equal(
    yesLandsOnPayHref('SN4K7P2M9Q', '/vendor-dashboard/clients/0b6c1f3e-1111-2222-3333-444455556666'),
    '/pay/SN4K7P2M9Q?yes=%2Fvendor-dashboard%2Fclients%2F0b6c1f3e-1111-2222-3333-444455556666',
  );
  assert.equal(yesLandsOnPayHref('SN1', '/vendor-dashboard/messages/T-9'), '/pay/SN1?yes=%2Fvendor-dashboard%2Fmessages%2FT-9');
  // Anything else falls back to the Overview — never off the site.
  assert.equal(yesLandsOnPayHref('SN1', 'https://evil.example'), '/pay/SN1?yes=%2Fvendor-dashboard');
  assert.equal(payLaterHref('//evil.example'), '/vendor-dashboard?lock_agree=ok&fee=held');
  assert.equal(
    payLaterHref('/vendor-dashboard/messages/T-9'),
    '/vendor-dashboard/messages/T-9?lock_agree=ok&fee=held',
    'Pay later must land with the answer the card has always drawn for a billed yes',
  );
  // 💳 The way back names THIS fee, so the card's Pay opens its pay page again (plan #8939 § 8 item 1).
  assert.equal(payLaterHref('/vendor-dashboard/messages/T-9', 'SN4K7P2M9Q'), '/vendor-dashboard/messages/T-9?lock_agree=ok&fee=held&ref=SN4K7P2M9Q');
  assert.equal(lockAgreePayHref('SN4K7P2M9Q'), '/pay/SN4K7P2M9Q');
  assert.equal(lockAgreePayHref('https://evil.example'), '/vendor-dashboard/booking-fees', 'only a plain reference becomes a link');
  assert.equal(lockAgreePayHref(undefined), '/vendor-dashboard/booking-fees');
  assert.equal(payLaterHref(undefined), null);
  assert.equal(payLaterHref(''), null);
  assert.equal(YES_LANDS_PARAM, 'yes');
  assert.equal(YES_LANDS_WORDS.payLater, 'Pay later');
});

test('2 · vendorAgreeToLock lands on the pay page only for a fresh, billed, unpaid yes with a bill to pay', () => {
  const actions = read('app/vendor-dashboard/clients/[eventId]/actions.ts');
  const agree = actions.slice(actions.indexOf('export async function vendorAgreeToLock'), actions.indexOf('export async function vendorDeclineLock'));
  const land = agree.indexOf('redirect(yesLandsOnPayHref(');
  assert.ok(land > 0, 'the yes no longer lands on the pay page');
  const gate = agree.lastIndexOf("if (flag === 'ok' && feeBilledUnpaid", land);
  assert.ok(gate > 0, 'a refused, no-op or free yes must never land on a pay page');
  assert.doesNotMatch(agree.slice(gate, land), /\n  \}/, 'the landing escaped the ok-and-billed guard');
  assert.match(agree, /referenceOfTheYesBill\(createAdminClient\(\), feeOutcome\)/);
  assert.ok(land < agree.lastIndexOf('redirect(`${back}?lock_agree=${flag}'), 'today’s landing must stay as the fallback after it');
});

test('3 · the pay page: the note and "Pay later" only for a booking fee awaiting payment, reached from the yes', () => {
  const page = read('app/pay/[reference]/page.tsx');
  assert.match(page, /payable\.isBookingFee && payable\.status === 'awaiting_payment' \? payLaterHref\(search\.yes, payable\.reference\) : null/);
  assert.match(page, /YES_LANDS_WORDS\.took/);
  assert.match(page, /YES_LANDS_WORDS\.stands/);
  assert.match(page, /href=\{payLater\}/);
  assert.match(page, /yes: search\.yes/, 'the way back is lost on the BDO stages');
});

test('4 · somebody the fee is not billed to never lands on its pay page: the client’s page says it is booked and who pays', () => {
  const actions = read('app/vendor-dashboard/clients/[eventId]/actions.ts');
  const agree = actions.slice(actions.indexOf('export async function vendorAgreeToLock'), actions.indexOf('export async function vendorDeclineLock'));
  const theirs = agree.indexOf('fee=${LOCK_AGREE_FEE_THEIRS}');
  const pay = agree.indexOf('redirect(yesLandsOnPayHref(');
  assert.ok(theirs > 0 && theirs < pay, 'the payer must be asked before the pay page');
  assert.match(agree, /if \(feePayer && !paysIt && eventId\) \{\s*redirect\(`\$\{routes\.vendorDashboard\.clients\.detail\(eventId\)\}\?tab=details&lock_agree=ok/);
  assert.match(agree, /const paysIt = feePayer === user\.id \|\| Boolean\(feePayer && feeOrder && \(await paysThisFeeForTheShop\(supabase, feeOrder\)\)\);/, 'the account billed, or who runs the shop');
  assert.match(agree, /feeBilledUnpaid && paysIt && /, 'only who may open the bill goes to the pay page');
  // The page asks who that is itself: a name never travels in the address.
  const page = read('app/vendor-dashboard/clients/[eventId]/page.tsx');
  assert.match(page, /search\.fee === LOCK_AGREE_FEE_THEIRS \? \(await shopFeePayer\(profile\.vendor_profile_id\)\)\.name : null/);
  assert.match(page, /\{clientFeeWords && !feePayer \?/, 'who pays is said once');
  // …and says it first: on a phone the ask it answers is several screens down.
  const details = read('app/vendor-dashboard/clients/[eventId]/_pages/details.tsx');
  assert.ok(details.indexOf('{ctx.answerSaid ?? null}') > 0 && details.indexOf('{ctx.answerSaid ?? null}') < details.indexOf('<AgreedNow'));
  assert.match(page, /data-answer-said=""[\s\S]*<LockAnswerLine notice=\{lockNotice\} \/>/);
});

test('5 · what that answer says: booked, with whom, who pays, and no door to pay', () => {
  const said = lockAnswerFor(lockAgreeNotice('ok', { feePayer: 'Nena Cruz', bookedWith: 'Ana & Miguel', feeHeld: lockAgreeFeeHeld(LOCK_AGREE_FEE_THEIRS) }), false);
  assert.equal(said?.tone, 'ok');
  assert.equal(said?.text, 'You’re booked with Ana & Miguel. The hosts have been told. Nena Cruz pays the booking fee, not you.');
  assert.equal(said?.door, undefined);
  // No name to read: the role.
  assert.match(lockAgreeNotice('ok', { feePayer: SHOP_FEE_PAYER, bookedWith: null })?.text ?? '', /^You’re booked\. .* The shop’s owner pays the booking fee, not you\.$/);
  // The account it is billed to reads what it always read.
  assert.ok(lockAgreeNotice('ok', { feeHeld: true })?.door);
});

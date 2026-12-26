/**
 * THE COUPLE'S SIDE READS THE CHARGE WHERE IT MUST — and shows no fee.
 *
 * ⚖ Owner 2026-10-07: "no handshake, no record · no handshake, no access to
 * certain features · no handshake, no confirmation of the event being booked to
 * them · meaning. no booking fee paid to us." 2026-10-12 #1 (the fee is made at
 * the yes) and #14 (couples are not told about the supplier fee). Audit
 * `BOOKING_FEE_RULES_AUDIT_2026-10-12.md` C6, F2, F3, F6 / build item 13.
 *
 * Grep-shaped where the code is `server-only`; the rule itself is executed in
 * `couple-booked-and-settled.test.ts`. Every check names the door it holds.
 *
 * SABOTAGE (2026-10-12): delete the `coupleMoneyNotYet` line in recordDeposit
 * → RED; send the "said yes" notice before the mint → RED; drop the settle
 * hook's call → RED.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';
import { COUPLE_MONEY_NOT_YET } from './couple-booked-and-settled';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

/** The body of `export async function <name>(` up to the next top-level export. */
function bodyOf(src: string, name: string): string {
  const at = src.indexOf(`export async function ${name}(`);
  assert.ok(at >= 0, `${name} not found — re-point this guard`);
  const next = src.indexOf('\nexport ', at + 10);
  return src.slice(at, next < 0 ? undefined : next);
}

test('no handshake, no record — every couple money door asks first, server-side', () => {
  const DOORS: Array<[string, string]> = [
    ['app/dashboard/[eventId]/vendors/actions.ts', 'recordDeposit'],
    ['app/dashboard/[eventId]/vendors/actions.ts', 'raiseChangeOrder'],
    ['app/dashboard/[eventId]/budget/actions.ts', 'logPayment'],
    ['lib/vendor-payment-methods.server.ts', 'readPublishedMethodsForCouple'],
  ];
  for (const [file, fn] of DOORS) {
    const body = bodyOf(read(file), fn);
    assert.match(body, /coupleMoneyNotYet\(/, `${fn} records money (or shows account numbers) before the booking is confirmed`);
  }
});

test('no handshake, no access — the event is shared only with booked-and-settled suppliers', () => {
  const SHARES: Array<[string, string]> = [
    ['app/dashboard/[eventId]/studio/mood-board/actions.ts', 'shareMoodBoardWithVendors'],
    ['app/dashboard/[eventId]/_actions/day-of-broadcast.ts', 'emailVendorCallTimes'],
    ['lib/booked-host.ts', 'findBookedHost'],
  ];
  for (const [file, fn] of SHARES) {
    const body = bodyOf(read(file), fn);
    assert.match(body, /readCoupleBookingStandings\(/, `${fn} shares the event with a supplier who is not booked`);
    assert.match(body, /standing === 'booked'/, `${fn} reads the standing but does not act on it`);
  }
});

test('⏳ the couple hears the yes at once (9 Dec 2026, decision 4, option B); the settle notice reaches only the never-told', () => {
  const agree = bodyOf(read('app/vendor-dashboard/clients/[eventId]/actions.ts'), 'vendorAgreeToLock');
  const mintAt = agree.indexOf('mintBookingFeeForBooking(');
  const saidYesAt = agree.indexOf('said yes');
  assert.ok(mintAt > 0 && saidYesAt > 0, 'the mint or the notice moved — re-point this guard');
  // The fee is still made first (the supplier lands on its pay page), but it no longer holds the couple's news.
  assert.ok(mintAt < saidYesAt, 'the fee is no longer made at the yes');
  assert.match(agree, /feeBilledUnpaid = mintLeftAnUnpaidBill\(/);
  assert.doesNotMatch(agree, /if \(feeBilledUnpaid\) \{/, 'the "said yes" notice is held back for a billed fee again');
  assert.doesNotMatch(agree, /feeBilledUnpaid \? \{ emit: async \(\) => \{\} \} : undefined/, 'the plan notice is held back again');

  // A yes held back BEFORE the ruling is still told when its fee settles — once, never twice.
  const sku = read('lib/sku-activation.ts');
  assert.match(sku, /if \(settled\) await tellCoupleTheBookingIsConfirmed\(ctx\.admin, chargeId\)/, 'nothing tells a never-told couple when the fee settles');
  const settle = read('lib/couple-booking-confirmed.server.ts');
  assert.match(settle, /\.eq\('type', 'lock_request_agreed'\)/, 'the settle notice no longer asks whether the couple was already told');
  assert.match(settle, /else if \(\(told \?\? \[\]\)\.length > 0\) continue;/, 'a couple already told is told twice');
});

test('⏳ the couple may pay a supplier who said yes, fee settled or not — the clock starts with their payment', () => {
  const server = read('lib/couple-booked-and-settled.server.ts');
  assert.match(server, /read\.standing === 'booked' \|\| read\.heardYes\) return null;/, 'a yes with an unpaid fee still refuses the couple’s payment');
  // …but the SUPPLIER-side doors still need booked AND settled (the shares test above): the fee keeps the event locked.
});

test('the couple is never told about a fee', () => {
  const confirmed = read('lib/couple-booking-confirmed.server.ts');
  // Everything written between a notice's title and its link: the title and each body it may choose between.
  const notices = [...confirmed.matchAll(/\btitle:[\s\S]*?\brelatedUrl:/g)].map((m) => [...m[0].matchAll(/`([^`]*)`/g)].map((t) => t[1]!));
  assert.ok(notices.length >= 1 && notices.every((n) => n.length >= 2), `parse floor: found ${JSON.stringify(notices.map((n) => n.length))} couple-facing strings`);
  const told = notices.flat();
  assert.ok(told.some((w) => w.includes('confirmed your booking')) && told.some((w) => w.includes('is on your event now')), 'one of the two bodies is no longer read');
  for (const words of [...Object.values(COUPLE_MONEY_NOT_YET), ...told]) {
    assert.doesNotMatch(words, /\bfee\b/i, `a couple-facing sentence names the supplier's fee: ${words}`);
  }
});

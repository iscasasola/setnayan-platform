/**
 * A SHOP THAT BRINGS THE CLIENT BOOKS THEM FREE — the words (specs DECISION_LOG 9 Dec 2026, 7). The bill itself is
 * `tests/db/a-booking-a-verified-shop-brings-is-free.db.test.ts`.
 *
 *   · No length of time and no "first" in any free-booking sentence: both limits are gone.
 *   · Every rule sentence that promises "free" to a supplier says verified, and the app names the one surprise (a
 *     couple who found the shop on Setnayan first).
 *   · The retired 12-month setting is read by no screen.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOOR_FEE_LINE } from './personal-invite-offer';
import { stripComments } from './strip-comments';
import * as words from './booking-fee-who-words';
import { bookingFeeForecast } from './booking-fee-disclosure';
import { ADD_CLIENT_LEAD, CONFIRM_BOOKING_FEE, OWN_CLIENT_PROMISE_TIP } from './own-clients';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

test('no free-booking sentence names a length of time or a "first supplier"', () => {
  const all = { ...words, ADD_CLIENT_LEAD, CONFIRM_BOOKING_FEE, OWN_CLIENT_PROMISE_TIP } as Record<string, unknown>;
  const said = Object.entries(all).filter((e): e is [string, string] => typeof e[1] === 'string');
  assert.ok(said.length >= 12, `anti-vacuity: read only ${said.length} sentences`);
  for (const [name, text] of said) {
    assert.doesNotMatch(text, /\b(a|one|isang|\d+)\s+(years?|months?|taon|buwan)\b/i, `${name} names a length: ${text}`);
    assert.doesNotMatch(text, /first (supplier|to bring)|unang (nagdala|magdala)|brings? .* in first/i, `${name} still says "first": ${text}`);
  }
});

test('the rule says verified everywhere it is said in full', () => {
  for (const k of ['FEE_FREE_RULE', 'FEE_FREE_RULE_TL', 'FEE_FREE_RULE_THIRD', 'FEE_OWN_CLIENT_LINE', 'FEE_FREE_RULE_IN_APP'] as const) {
    assert.match(words[k], /verified/i, k);
  }
  assert.match(CONFIRM_BOOKING_FEE, /verified/);
});

test('the notice before Agree and the Booking fees page say the rule and its one surprise', () => {
  const f = bookingFeeForecast({ kind: 'not_sourced' }, 100_000);
  assert.ok(f && f.detail.includes(words.FEE_FREE_RULE) && f.detail.includes(words.FEE_FREE_DETAIL), f?.detail);
  assert.match(read('app/vendor-dashboard/booking-fees/page.tsx'), /freeRule=\{FEE_FREE_RULE_IN_APP\}/);
  assert.match(read('app/vendor-dashboard/booking-fees/booking-fees-body.tsx'), /label=\{FEE_FREE_RULE\}[\s\S]{0,80}\{FEE_FREE_DETAIL\}/);
});

test('the forecast asks the function the bill asks, and a refused read is never "free"', () => {
  const src = read('lib/booking-fee-disclosure.server.ts');
  assert.match(src, /rpc\('booking_fee_import_is_free'/);
  assert.match(src, /importFreeRead\.error \|\| typeof importFreeRead\.data !== 'boolean'[\s\S]{0,220}kind: 'unreadable'/);
});

test('no screen reads the retired 12-month setting', () => {
  for (const p of [
    'lib/booking-fee.ts',
    'lib/booking-fee-settings.server.ts',
    'lib/booking-fee-disclosure.server.ts',
    'app/admin/pricing/_surfaces/pricing-surface.tsx',
    'app/admin/pricing/_components/booking-fee-form.tsx',
  ]) {
    assert.doesNotMatch(read(p), /booking_fee_new_client_free_months|newClientFreeMonths/, p);
  }
});

test('no page, message or search text says "first" of the client a shop brings', () => {
  // The two files of published-article edits keep what an article said before; they print nothing.
  const HISTORY = /journal-edits-after-import|edits-after-import-/;
  const files = ['app', 'lib', 'emails'].flatMap((d) => {
    try {
      return readdirSync(join(__dirname, '..', d), { recursive: true, encoding: 'utf8' }).map((f) => `${d}/${f}`);
    } catch {
      return [];
    }
  }).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !HISTORY.test(f));
  assert.ok(files.length > 3000, `anti-vacuity: read only ${files.length} files`);
  const still = files.filter((f) => /bring(s|ing)? (the|an|your) (event|client|couple) first|first to bring (the|an) event/i.test(stripComments(read(f))));
  assert.deepEqual(still, []);
  assert.doesNotMatch(stripComments(read('lib/vendor-plan-rows.ts')), /ookingFeeScheduleSummary/);
  assert.match(read('app/(shell)/for-suppliers/page.tsx'), /free when you bring your own client/);
  assert.equal(DOOR_FEE_LINE, 'No fee when you bring the client. Verified shops only.');
  const help = read('lib/help/topics-existing.ts');
  const answer = "Setnayan bills the supplier a booking fee when a booking is agreed. It is free every time a verified supplier brings the client. A supplier who is not verified pays it on every booking, except when the couple's own invite brought them to Setnayan for their own event. The fee is never added to what a couple pays.";
  assert.equal(help.split(answer).length, 3, 'both versions of the help answer');
  assert.match(read('app/features/_sections/_FinalCTA.tsx'), /A booking fee comes only when a booking is agreed, and it is free when a verified supplier brings the client\./);
  assert.match(read('lib/features-page.ts'), /What is paid, what is due, and the fee on each booking\./);
  const onlyOurs = files.filter((f) => /fees? only on clients (we|Setnayan) bring|pay only when we bring|booking fee on clients it brings/i.test(stripComments(read(f))));
  assert.deepEqual(onlyOurs, []);
});

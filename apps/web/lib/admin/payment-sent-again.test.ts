/** 🔁 The disputes queue explains a refused payment that was sent again (walk, 24 Dec 2026; rule: migration 20271394152610). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SENT_AGAIN_CLOSE, sentAgainLine } from './payment-sent-again';
import { disputesOutcomeLine } from '@/app/admin/disputes/_components/outcome-line';

const read = (p: string) => readFileSync(p, 'utf8');

test('the line says which payment took its place and whether it is confirmed', () => {
  assert.equal(sentAgainLine({ confirmed: true }, '₱7,000', 'Dec 5'), 'The couple sent this again: ₱7,000, Dec 5. The supplier confirmed it, so it is already counted.');
  assert.equal(sentAgainLine({ confirmed: false }, '₱7,000', null), 'The couple sent this again: ₱7,000. It is waiting for the supplier to confirm it.');
  assert.match(SENT_AGAIN_CLOSE, /would count twice/);
});

test('the queue asks the database’s rule, hides "The payment stands", and says when it could not ask', () => {
  const s = read('app/admin/disputes/_components/payment-disputes-section.tsx');
  assert.match(s, /admin\.rpc\('refused_payments_sent_again'/);
  assert.match(s, /\{sentAgain \? null : \(\s+<SubmitButton\s+name="outcome"\s+value="payment_stands"/);
  assert.match(s, /again === null \? \(/);
});

test('a refused ruling is explained, and the couple is not told to send it a third time', () => {
  assert.match(disputesOutcomeLine('paid_again')?.text ?? '', /count it twice\. Nothing was changed\./);
  assert.match(read('app/admin/disputes/actions.ts'), /outcome === 'not_received' && !maybeSentAgain/);
});

test('the first payment’s own case: one clear way to close it, and only once the supplier has answered', () => {
  const s = read('app/admin/disputes/_components/deposit-disputes-section.tsx');
  assert.match(s, /admin\.rpc\('refused_payments_sent_again'/);
  assert.match(s, /\{sentAgain && !sentAgain\.confirmed \? null : \(\s+<>\s+\{canSettle \? \(/);
  assert.match(s, /\{sentAgain \? 'Count the later payment' : 'The payment stands'\}/);
  assert.match(s, /\{sentAgain \? null : \(\s+<SubmitButton\s+name="outcome"\s+value="not_received"/);
  for (const flag of ['later_counts', 'later_waits', 'use_later']) assert.ok(disputesOutcomeLine(flag)?.text, flag);
  assert.match(read('app/admin/disputes/actions.ts'), /laterCounts \? 'Setnayan counted the later payment as the first payment'/);
});

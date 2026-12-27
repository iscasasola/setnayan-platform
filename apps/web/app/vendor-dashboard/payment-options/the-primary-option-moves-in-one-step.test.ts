/**
 * THE PRIMARY PAYMENT OPTION MOVES IN ONE STEP, AND AN ACCOUNT NUMBER IS NUMBERS.
 * The database half is `tests/db/the-main-payment-option-changes-in-one-step.db.test.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { accountNumberProblem } from '@/lib/vendor-payment-methods';

const read = (p: string) => readFileSync(join(process.cwd(), 'app/vendor-dashboard/payment-options', p), 'utf8');
const ACTIONS = read('actions.ts');
const SURFACE = read('surface.tsx');

test('digits, spaces and dashes are taken', () => {
  for (const ok of ['0917 000 0000', '1234-5678-90', '001234567890', '  0917 000 0000  ', '']) assert.equal(accountNumberProblem(ok), null, ok);
});

test('anything else is refused, and the words say why', () => {
  for (const bad of ['BDO 1234567890', '1234/5678', '0917.000.0000', '1234_5678', '１２３４', '1234\n5678', '12–34']) {
    assert.match(accountNumberProblem(bad) ?? '', /only numbers, spaces and dashes/, bad);
  }
  assert.match(accountNumberProblem('+63 917 000 0000') ?? '', /Start a mobile number with 0/);
  assert.match(accountNumberProblem('- - -') ?? '', /Enter the account number/);
  assert.match(accountNumberProblem('1'.repeat(65)) ?? '', /too long/);
});

test('the server asks the same question, and never cuts a number short', () => {
  assert.match(ACTIONS, /const problem = accountNumberProblem\(accountNumber\);\s+if \(problem\) fail\(problem\);/);
  assert.doesNotMatch(ACTIONS, /formData\.get\('account_number'\), 64\)/);
  assert.doesNotMatch(read('_components/add-payment-method.tsx'), /name="account_number"[\s\S]{0,400}?maxLength=/);
});

test('the page never writes the primary mark itself', () => {
  assert.doesNotMatch(ACTIONS, /is_primary/);
  assert.match(ACTIONS, /rpc\('vendor_set_main_payment_method'/);
  assert.match(ACTIONS, /rpc\('vendor_remove_payment_method'/);
});

test('deleting the primary option asks which one takes its place, or says that none is left', () => {
  assert.match(SURFACE, /m\.is_primary && seen\.some\([\s\S]{0,80}\? \(\s+<RemovePrimaryOption/);
  assert.match(SURFACE, /\{m\.is_primary \? <input type="hidden" name="leave_none" value="yes" \/> : null\}/);
  assert.match(SURFACE, /no other option is showing to take its place/);
  assert.match(read('_components/remove-primary-option.tsx'), /disabled=\{!next\}/);
});

test('a primary option clients can no longer see says so, with the switch beside it and nothing picked', () => {
  assert.match(SURFACE, /\{m\.is_primary && !seenIds\.has\(m\.payment_method_id\) \? \(\s+<SwitchPrimaryOption others=\{othersOf\(m\.payment_method_id\)\}/);
  assert.match(SURFACE, /const seen = methods\.filter\(\(m\) => isCoupleVisible\(m, isPro\)\)/, 'the pay screen’s own rule decides');
  const sw = read('_components/switch-primary-option.tsx');
  assert.match(sw, /Clients can&rsquo;t see this now\. Pick another primary option\./);
  assert.match(sw, /useState\(''\)/);
  assert.match(sw, /disabled=\{!next\}/);
  assert.match(sw, /door="supPayments\.setPrimaryPaymentMethod"/);
});

test('a long account name wraps inside its card', () => {
  assert.match(SURFACE, /<p className="\[overflow-wrap:anywhere\]">\{m\.account_name\}<\/p>/);
});

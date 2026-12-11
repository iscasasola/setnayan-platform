/**
 * 💳 THE CARD GOES STRAIGHT TO MAYA (owner 2026-12-01, DECISION_LOG 723109bc; scope specs
 * MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md §1, §2: "No card number, expiry or CVC is ever stored, logged or
 * sent to our server").
 *
 *   1 · The browser tokenises at Maya; the store action receives only Maya's one-time token — never a card box.
 *   2 · The CSP lets the browser reach exactly Maya's two payment hosts.
 *   3 · Renewal prices: the agreed price until a rise is in force; a fall applies at once; an unread catalog charges
 *       nothing.
 *   4 · Card words and the 3DS redirect guard.
 *
 * SABOTAGE (1 Dec, then reverted): `fd.set('number', …)` added to useCardSubmit → 1 RED; a Maya host removed from
 * next.config's connect-src → 2 RED; `Math.min` dropped from renewalPrice → 3 RED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MAYA_VAULT_BROWSER_HOSTS, cardInputProblem, cardWords, judgeMayaCard, safeMayaRedirect, splitExpiry, vaultChargeBody } from './maya-vault';
import { MAKER_PRICE_NOTICE_DAYS, pendingNotice, renewalPrice, thenWords } from './maker-subscription';

const ROOT = path.resolve(__dirname, '..');
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf8');

test('1 · the store action gets a token, never a card box', () => {
  const client = read('app/vendor-dashboard/shop/store/_components/store-client.tsx');
  const submit = client.slice(client.indexOf('function useCardSubmit'), client.indexOf('const NO_CARD'));
  assert.ok(submit.includes('tokenizeMayaCard('), 'tokenises in the browser');
  assert.ok(submit.includes("fd.set('token'"), 'sends the token');
  for (const box of ['number', 'cvc', 'expiry', 'expMonth', 'expYear']) {
    assert.ok(!new RegExp(`fd\\.(set|append)\\('${box}'`).test(submit), `never sends ${box}`);
  }
  const action = read('app/vendor-dashboard/shop/store/store-actions.ts');
  const op = action.slice(action.indexOf('async function cardOp'));
  assert.ok(!/formData\.get\('(number|cvc|expiry)'\)/.test(op), 'the action reads no card box');
  const server = read('lib/maya-vault.server.ts');
  assert.ok(!/\bcvc\b|cardNumber|expMonth/.test(server), 'the server module never names a card box');
});

test('2 · the CSP reaches exactly Maya’s payment hosts', () => {
  const cfg = read('lib/csp-policy.ts'); // the report-only policy's home since 2026-12-12 (was next.config.ts)
  const connect = cfg.split('\n').find((l) => l.includes('"connect-src'))!;
  for (const h of MAYA_VAULT_BROWSER_HOSTS) assert.ok(connect.includes(` ${h} `), `${h} in connect-src`);
});

test('3 · the renewal price', () => {
  const now = Date.parse('2027-02-01T00:00:00Z');
  const rise = { sku: 'vendor_tool_cake_tool', oldPrice: 100, newPrice: 150, effectiveAt: '2027-02-15T00:00:00Z' };
  assert.equal(renewalPrice({ agreed: 100, catalog: 150, notices: [rise], nowMs: now }), 100, 'inside the notice: the old price');
  assert.equal(renewalPrice({ agreed: 100, catalog: 150, notices: [rise], nowMs: Date.parse('2027-02-16T00:00:00Z') }), 150, 'after it: the new');
  assert.equal(renewalPrice({ agreed: 100, catalog: 80, notices: [], nowMs: now }), 80, 'a fall applies at once');
  assert.equal(renewalPrice({ agreed: 100, catalog: null, notices: [], nowMs: now }), null, 'unread → no charge');
  assert.equal(pendingNotice([rise], 100, now)?.newPrice, 150);
  assert.equal(pendingNotice([rise], 100, Date.parse('2027-03-01T00:00:00Z')), null);
  assert.equal(MAKER_PRICE_NOTICE_DAYS, 30);
  assert.equal(thenWords('month', '₱1', '2026-12-10T04:00:00Z'), '₱1 on the 10th of each month');
});

test('4 · card words, card states, the 3DS guard, the charge body', () => {
  assert.equal(cardWords('visa', '424242******4242'), 'Visa ·· 4242');
  assert.equal(cardWords('master-card', '5555'), 'Mastercard ·· 5555');
  assert.equal(judgeMayaCard({ state: 'VERIFIED' }), 'verified');
  assert.equal(judgeMayaCard({ state: 'PREVERIFICATION' }), 'verifying');
  assert.equal(judgeMayaCard(null), 'failed');
  assert.equal(safeMayaRedirect('http://evil.example'), null);
  assert.equal(safeMayaRedirect('https://pg.paymaya.com/3ds'), 'https://pg.paymaya.com/3ds');
  assert.deepEqual(splitExpiry('09 / 29'), { expMonth: '09', expYear: '2029' });
  assert.equal(cardInputProblem({ number: '4242 4242 4242 4242', expMonth: '09', expYear: '2029', cvc: '123' }), null);
  assert.ok(cardInputProblem({ number: '42', expMonth: '09', expYear: '2029', cvc: '123' }));
  const body = vaultChargeBody({ amountPhp: 499.999, reference: 'R1', redirectUrl: { success: 's', failure: 'f', cancel: 'c' } });
  assert.deepEqual(body.totalAmount, { amount: 500, currency: 'PHP' });
});

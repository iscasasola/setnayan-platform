/**
 * 🔁 A DECLINED RENEWAL GETS 3 DAYS' GRACE, RETRIED ON THE NEXT TWO DAYS, THEN PAUSES (owner 2026-12-01, final;
 * DECISION_LOG f22db349; scope specs MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md §4; frames 9, 10).
 *
 *   1 · The job tries once a Manila day: the end day and the next two — never before the end, never after grace,
 *       never while an earlier answer is unknown or paid.
 *   2 · The words: "We try again on 11 and 12 Jan", "We tried on 10, 11 and 12 Jan".
 *   3 · One reference per attempt, and the order's reference recovered from it (the settle reads the order by it).
 *   4 · The emails name the card, the day, the next tries and the three ways; never a typed price.
 *   5 · The wiring: the cron route, the workflow at :05, the claim, the backstop, Try again, and the settle mapping.
 *
 * SABOTAGE (1 Dec, then reverted): the one-per-Manila-day check dropped from jobMayAttempt → 1 RED; the `-R\d+$` strip
 * removed from orderReferenceOfRrn → 3 RED; the workflow's cron moved to '0 * * * *' → 5 RED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MAKER_GRACE_DAYS, attemptReference, graceUntilFor, jobMayAttempt, nextTryWords, orderReferenceOfRrn, triedDaysWords, type RenewalAttempt } from './maker-renewals';
import { buildMakerRenewalEmail } from './maker-renewal-emails';

const WEB = path.resolve(__dirname, '..');
const read = (p: string) => readFileSync(path.join(WEB, p), 'utf8');

// A term that ended at 00:00 Manila on 10 Jan 2027 (= 16:00 UTC on 9 Jan).
const END = Date.parse('2027-01-10T00:00:00+08:00');
const at = (manila: string) => Date.parse(`${manila}+08:00`);
const tried = (manila: string, n: number, status = 'declined'): RenewalAttempt => ({ attemptNo: n, startedBy: 'job', status, attemptedAt: new Date(at(manila)).toISOString() });

test('1 · the job tries the end day and the next two, once each', () => {
  assert.equal(jobMayAttempt({ termEndMs: END, nowMs: END - 60_000, attempts: [] }), false, 'not before the end');
  assert.equal(jobMayAttempt({ termEndMs: END, nowMs: at('2027-01-10T00:05:00'), attempts: [] }), true, 'day of: 00:05');
  const one = [tried('2027-01-10T00:05:00', 1)];
  assert.equal(jobMayAttempt({ termEndMs: END, nowMs: at('2027-01-10T13:05:00'), attempts: one }), false, 'once a day');
  assert.equal(jobMayAttempt({ termEndMs: END, nowMs: at('2027-01-11T00:05:00'), attempts: one }), true, 'the next day');
  const three = [...one, tried('2027-01-11T00:05:00', 2), tried('2027-01-12T00:05:00', 3)];
  assert.equal(jobMayAttempt({ termEndMs: END, nowMs: at('2027-01-12T23:05:00'), attempts: three }), false, 'three at most');
  assert.equal(jobMayAttempt({ termEndMs: END, nowMs: at('2027-01-13T00:05:00'), attempts: one }), false, 'grace over');
  assert.equal(jobMayAttempt({ termEndMs: END, nowMs: at('2027-01-11T00:05:00'), attempts: [tried('2027-01-10T00:05:00', 1, 'unverifiable')] }), false, 'an unknown answer first');
  assert.equal(graceUntilFor(new Date(END).toISOString()), new Date(at('2027-01-13T00:00:00')).toISOString());
  assert.equal(MAKER_GRACE_DAYS, 3);
});

test('2 · the words of frames 9 and 10', () => {
  assert.equal(nextTryWords(END, [tried('2027-01-10T00:05:00', 1)]), '11 and 12 Jan');
  assert.equal(nextTryWords(END, [tried('2027-01-10T00:05:00', 1), tried('2027-01-11T00:05:00', 2)]), '12 Jan');
  assert.equal(triedDaysWords([tried('2027-01-10T00:05:00', 1), tried('2027-01-11T00:05:00', 2), tried('2027-01-12T00:05:00', 3)]), '10, 11 and 12 Jan');
});

test('3 · one reference per attempt; the order’s reference comes back out', () => {
  assert.equal(attemptReference('A1B2C3D4', 2), 'A1B2C3D4-R2');
  assert.equal(orderReferenceOfRrn('A1B2C3D4-R2'), 'A1B2C3D4');
  assert.equal(orderReferenceOfRrn('A1B2C3D4'), 'A1B2C3D4', 'a first payment passes through');
});

test('4 · the decline email', () => {
  const e = buildMakerRenewalEmail({ kind: 'declined', name: 'Ana', maker: 'Cake Maker', card: 'Visa ·· 4242', termEnd: new Date(END).toISOString(), attempts: [tried('2027-01-10T00:05:00', 1)], pageUrl: 'https://setnayan.com/x', price: '₱1' });
  assert.match(e.text, /We tried Visa ·· 4242 on 10 Jan/);
  assert.match(e.text, /open to 13 Jan\. We try again on 11 and 12 Jan\./);
  assert.match(e.text, /Try again, Use another card, or Pay another way/);
  const p = buildMakerRenewalEmail({ kind: 'paused', name: null, maker: 'Cake Maker', card: 'Visa ·· 4242', termEnd: new Date(END).toISOString(), attempts: [tried('2027-01-10T00:05:00', 1), tried('2027-01-11T00:05:00', 2), tried('2027-01-12T00:05:00', 3)], pageUrl: 'https://setnayan.com/x', price: '₱1' });
  assert.match(p.text, /We tried on 10, 11 and 12 Jan/);
});

test('5 · the wiring', () => {
  const wf = readFileSync(path.join(WEB, '../../.github/workflows/maker-renewals.yml'), 'utf8');
  assert.match(wf, /cron: '5 \* \* \* \*'/, 'every hour at :05 — 16:05 UTC is 00:05 Manila');
  assert.match(wf, /\/api\/cron\/maker-renewals/);
  const route = read('app/api/cron/maker-renewals/route.ts');
  assert.match(route, /CRON_SECRET/);
  assert.match(route, /runMakerRenewalsNow\(\)/);
  const wrap = read('app/admin/payments/maker-renewals.ts');
  assert.match(wrap, /runClaimedJob\('maker-renewals'/, 'one claim');
  assert.match(wrap, /settle: settleMaya/, 'the one settle path');
  assert.match(read('app/(hub)/page.tsx'), /after\(\(\) => runMakerRenewalsNow\(\)/, 'the traffic backstop');
  assert.match(read('app/vendor-dashboard/shop/store/store-actions.ts'), /act === 'retry'/, 'Try again');
  assert.match(read('app/admin/payments/maya.ts'), /owedNow: \(ref\) => deps\.owedNow\(orderReferenceOfRrn\(ref\)\)/, 'an attempt is owed by its order');
  const runner = read('lib/maker-renewals.server.ts');
  assert.ok(runner.indexOf('fetchMayaPaymentsByReference') < runner.indexOf('chargeMayaVaultCard(config'), 'look before charging');
  assert.ok(runner.indexOf(".from('vendor_maker_charges')\n    .insert") < runner.indexOf('chargeMayaVaultCard(config'), 'claim before charging');
  assert.match(runner, /if \(!gate\.open\) return \{ scanned: 0/, 'inert while the switch is off');
});

/**
 * a-second-device-is-the-backup.test.ts — SEVERAL AUTHENTICATORS (controller, 13 Dec 2026).
 *
 * The owner set two-step sign-in up and found (a) our Supabase project gives no backup codes and (b) no way to add a
 * second authenticator. Held here:
 *  · a code from ANY of the account's devices works, at sign-in, in the profile confirm and in Face ID's confirm
 *    (`verifyAcross` executed; the three callers read from source);
 *  · each authenticator has its own name; a duplicate is refused before and after the auth server;
 *  · admins keep at least one (the LAST can't be removed), one of two may go;
 *  · with no backup codes the words say "Add a second device as your backup", never a dangling backup-codes line.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { enrolRefusal, verifyAcross } from './two-step-client';
import { deviceNameProblem, factorLabel, factorName, suggestDeviceName, TWO_STEP_WORDS as W, type CodeOutcome } from './two-step-words';
import { ADMINS_KEEP_TWO_STEP, whoMayRemoveTwoStep } from './two-step-remove';

const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));
const answers = (map: Record<string, CodeOutcome>) => async (id: string) => map[id] ?? 'failed';

test('a code from either device works; the first ok wins and stops', async () => {
  const asked: string[] = [];
  const r = await verifyAcross(['iphone', 'ipad'], '123456', async (id) => {
    asked.push(id);
    return id === 'iphone' ? 'wrong' : 'ok';
  });
  assert.equal(r, 'ok');
  assert.deepEqual(asked, ['iphone', 'ipad']);
  assert.equal(await verifyAcross(['a', 'b'], 'x', answers({ a: 'ok', b: 'wrong' })), 'ok');
});

test('no device took it: all wrong → wrong; a rate limit → wait; anything else → failed; none at all → never ok', async () => {
  assert.equal(await verifyAcross(['a', 'b'], 'x', answers({ a: 'wrong', b: 'wrong' })), 'wrong');
  assert.equal(await verifyAcross(['a', 'b'], 'x', answers({ a: 'wrong', b: 'rate' })), 'rate');
  assert.equal(await verifyAcross(['a', 'b'], 'x', answers({ a: 'wrong', b: 'failed' })), 'failed');
  assert.equal(await verifyAcross([], 'x', answers({})), 'failed');
});

test('every code prompt checks all of the account\'s authenticators', () => {
  const step = read('app/login/_components/code-step.tsx');
  assert.match(step, /factorIds: f\.totp\.map\(\(t\) => t\.id\)/);
  assert.match(step, /api\.verifyAny\(load\.factorIds, digits\)/);
  assert.doesNotMatch(step, /f\.totp\[0\]/, 'not the first device only');
  const row = read('app/dashboard/(account)/profile/_components/two-step-row.tsx');
  assert.match(row, /api\.verifyAny\(ids, code\)/);
  assert.doesNotMatch(row, /api\.verify\(first/);
  assert.match(read('app/dashboard/(account)/profile/_components/quick-sign-in-row.tsx'), /twoStep\.verifyAny\(factorIds, code\)/);
});

test('names: a guess from this device, never one already used; a duplicate or blank name is refused', () => {
  assert.equal(suggestDeviceName('iphone', []), 'iPhone');
  assert.equal(suggestDeviceName('iphone', ['iphone']), '', 'already taken (any case) → blank');
  assert.equal(suggestDeviceName('ipad', ['iPhone']), 'iPad');
  assert.equal(suggestDeviceName('mac', []), '', 'on a computer the code app is usually on a phone: no guess');
  assert.equal(deviceNameProblem('  ', []), W.nameEmpty);
  assert.equal(deviceNameProblem('ipad', ['iPad']), W.nameTaken);
  assert.equal(deviceNameProblem('iPad', ['iPhone']), null);
  assert.equal(enrolRefusal({ code: 'mfa_factor_name_conflict' }), 'taken', "the auth server's own duplicate answer");
  assert.equal(enrolRefusal({ code: 'insufficient_aal' }), 'needs-code');
  assert.equal(enrolRefusal({ code: 'x' }), 'failed');
});

test('an authenticator made before names were asked reads "Authenticator"; a named one reads its name', () => {
  assert.equal(factorLabel(factorName('bea@example.com'), 'bea@example.com'), W.authenticator);
  assert.equal(factorLabel(null, 'bea@example.com'), W.authenticator);
  assert.equal(factorLabel('iPad', 'bea@example.com'), 'iPad');
});

test('admins keep at least one: the last stays, one of two may go', () => {
  assert.deepEqual(whoMayRemoveTwoStep({ isAdmin: true, holdsShopMoney: false, factorCount: 1 }), { allowed: false, words: ADMINS_KEEP_TWO_STEP });
  assert.deepEqual(whoMayRemoveTwoStep({ isAdmin: true, holdsShopMoney: false, factorCount: 2 }), { allowed: true });
});

test('the row lists every authenticator with its own Remove, and offers another', () => {
  const row = read('app/dashboard/(account)/profile/_components/two-step-row.tsx');
  assert.match(row, /factors\.map\(\(f\) => \(/);
  assert.match(row, /void removeNow\(f\.id\)/, 'Remove is for THAT authenticator');
  assert.match(row, /label=\{W\.addAnother\}/);
  assert.match(row, /if \(on && !strong\) \{\s*setView\('confirm-add'\)/, 'a second one asks for a code first (Supabase: aal2)');
  assert.match(row, /view === 'name'/, 'each one is named before its QR');
});

test('no backup codes: the words say a second device is the backup; no dangling backup-codes line', () => {
  assert.equal(W.backupOff, 'Add a second device as your backup.');
  assert.equal(W.secondDeviceLead, 'Add a second device as your backup.');
  assert.doesNotMatch(W.backupOff, /switched on|message us/i);
  const row = read('app/dashboard/(account)/profile/_components/two-step-row.tsx');
  assert.match(row, /backups !== 'loading' && backups\.kind === 'off' \? null/, 'the backup-codes line is hidden when the project has none');
  assert.match(row, /else if \(made\.kind === 'off'\) toast\.info\(W\.backupOff\)/, 'turning it on says so once');
});

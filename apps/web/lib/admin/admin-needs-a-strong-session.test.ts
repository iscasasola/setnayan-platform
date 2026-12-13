/**
 * admin-needs-a-strong-session.test.ts — ADMINS MUST USE TWO-STEP SIGN-IN (plan #8879 § 3.1, § 3.3, § 8; PR 2).
 *
 * Owner, 8 Dec 2026, Q3: required for admins, no opt-out. The boundary is the admin gate (`requireAdmin` for pages,
 * `requireAdminAction` for actions), so every admin page and action inherits it with no page change. Held here:
 *  · both gates ask the ONE reader (`readAssurance` → `secondStepOwed`), after the admin check, never before it;
 *  · not strong → the code step; no authenticator → the set-up step; a FAILED read → the code step, never through;
 *  · only while two-step sign-in is ON (with it off nobody can set one up, so requiring it would lock admins out);
 *  · an account holding an admin role cannot remove its authenticator (§ 3.6).
 * Behaviour is executed on the pure halves; the wiring is read from source, with a neutralisation case.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { ASSURANCE_UNREAD, secondStepOwed, type Assurance } from '@/lib/auth/assurance';
import { ADMINS_KEEP_TWO_STEP, whoMayRemoveTwoStep } from '@/lib/auth/two-step-remove';

const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));

function body(src: string, name: string): string {
  const at = src.search(new RegExp(`(export )?async function ${name}\\(`));
  assert.ok(at >= 0, `${name} exists`);
  const open = src.indexOf(' {\n', at) + 1;
  let depth = 0;
  for (let i = open; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  throw new Error(`${name}: unbalanced`);
}

const base: Assurance = { signedIn: true, level: 'aal1', next: 'aal2', viaPasskey: false, factors: 'read' };

test('secondStepOwed: a code or a passkey passes; no authenticator is set-up; a failed read is never a pass', () => {
  assert.equal(secondStepOwed({ ...base, level: 'aal2' }), null);
  assert.equal(secondStepOwed({ ...base, viaPasskey: true }), null, 'Face ID counts (Q4)');
  assert.equal(secondStepOwed(base), 'code');
  assert.equal(secondStepOwed({ ...base, next: 'aal1' }), 'setup');
  assert.equal(secondStepOwed(ASSURANCE_UNREAD), 'code', 'fail closed: the code step says it could not check');
  assert.equal(secondStepOwed({ ...ASSURANCE_UNREAD, level: 'aal2' }), 'code', 'a failed read with aal2 is still not a pass');
});

const gate = read('lib/admin/require-admin.ts');

/** Fails when the second-step check is not wired into the given gate source. */
function assertWired(src: string): void {
  for (const name of ['requireAdmin', 'requireAdminAction']) {
    const b = body(src, name);
    const admin = b.indexOf('gate.isAdmin');
    const step = b.indexOf('await requireAdminSecondStep()');
    assert.ok(step > 0, `${name} asks for the second step`);
    assert.ok(step > admin, `${name} checks the admin role first, so a host is never asked here`);
  }
  const step = body(src, 'requireAdminSecondStep');
  assert.match(step, /if \(!twoStepSignInOn\(\)\) return;/, 'only while two-step sign-in is on');
  assert.match(step, /secondStepOwed\(await readAssurance\(\)\)/, 'the one reader decides');
  assert.match(step, /if \(owed === null\) return;/, 'only a strong session passes');
  assert.match(step, /redirect\(routes\.loginCode\('\/admin', owed === 'setup'\)\)/, 'everything else goes to the code or set-up step');
}

test('both admin gates ask for the second step, after the admin check', () => assertWired(gate));

test('neutralisation: a gate without the step check fails the guard', () => {
  const broken = gate.replace(/\n\s*await requireAdminSecondStep\(\);/, '\n');
  assert.throws(() => assertWired(broken));
  const open = gate.replace('if (owed === null) return;', 'return;');
  assert.throws(() => assertWired(open));
});

test('an admin keeps at least one authenticator; anyone else may remove theirs (Supabase still asks for a code)', () => {
  const no = { allowed: false, words: ADMINS_KEEP_TWO_STEP };
  assert.deepEqual(whoMayRemoveTwoStep({ isAdmin: true, holdsShopMoney: false, factorCount: 1 }), no, 'the last one stays');
  assert.deepEqual(whoMayRemoveTwoStep({ isAdmin: true, holdsShopMoney: true, factorCount: 0 }), no);
  assert.deepEqual(whoMayRemoveTwoStep({ isAdmin: true, holdsShopMoney: false, factorCount: 2 }), { allowed: true }, 'one of two may go');
  assert.deepEqual(whoMayRemoveTwoStep({ isAdmin: false, holdsShopMoney: true, factorCount: 1 }), { allowed: true });
  assert.deepEqual(whoMayRemoveTwoStep({ isAdmin: false, holdsShopMoney: false, factorCount: 1 }), { allowed: true });
});

test('Profile decides "admin" with THE admin predicate, the same one the gate uses', () => {
  const profile = read('app/dashboard/(account)/profile/page.tsx');
  assert.match(profile, /const isAdmin = isAdminProfile\(profile\);/);
  assert.match(profile, /whoMayRemoveTwoStep\(\{ isAdmin: Boolean\(isAdmin\), holdsShopMoney: false, factorCount: twoStepFactors\.length \}\)/);
});

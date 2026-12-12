/**
 * two-step-reset-takes-two-admins.test.ts — RESETTING TWO-STEP SIGN-IN (plan #8879 § 4.1, PR 2b; owner GO 12 Dec 2026).
 *
 * Held:
 *  · an ADMIN's reset opens a `reset_admin_two_step` approval and removes nothing; only the approvals dispatcher runs
 *    it, after a second admin (the same four-eyes flow as every two-admin act);
 *  · a non-admin's reset runs at once through the ONE executor, and is audit-logged and emailed;
 *  · nobody resets their own, a reason is required, and the target's own approval is refused;
 *  · the executor fails honestly: an unread list or a failed removal is never "reset".
 * Wiring is read from source (the server files import server-only), with neutralisation cases.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { RESET_ADMIN_TWO_STEP_ACTION, twoStepResetNeedsTwoAdmins } from '@/lib/two-admin-promise';
import { APPROVAL_ACTION_AREA } from '@/lib/admin/areas';
import { approvalActionLabel } from '@/lib/admin-approvals';

const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));

function fn(src: string, name: string): string {
  const at = src.search(new RegExp(`(export )?async function ${name}\\(`));
  assert.ok(at >= 0, `${name} exists`);
  const open = src.indexOf(') {\n', at) + 2;
  let depth = 0;
  for (let i = open; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  throw new Error(`${name}: unbalanced`);
}

test('the rule: two admins only when the person is an admin; the type has an area and a label', () => {
  assert.equal(twoStepResetNeedsTwoAdmins(true), true);
  assert.equal(twoStepResetNeedsTwoAdmins(false), false);
  assert.equal(RESET_ADMIN_TWO_STEP_ACTION, 'reset_admin_two_step');
  assert.equal(APPROVAL_ACTION_AREA.reset_admin_two_step, 'team');
  assert.notEqual(approvalActionLabel('reset_admin_two_step'), 'reset_admin_two_step', 'the queue names it in words');
});

function assertActionShape(src: string): void {
  const b = fn(src, 'resetTwoStepSignIn');
  const gate = b.indexOf('await requireAdmin()');
  const can = b.indexOf("await requireAdminCan('fraud', 'escalated')");
  const self = b.indexOf('targetUserId === adminUserId');
  const reason = b.indexOf('reason.length < TWO_STEP_RESET_REASON_MIN');
  const branch = b.indexOf('twoStepResetNeedsTwoAdmins(isAdminProfile(target))');
  const insert = b.indexOf("action_type: 'reset_admin_two_step'");
  const run = b.indexOf('resetTwoStepFor(admin, targetUserId)');
  assert.ok(gate >= 0 && can > gate, 'the admin gate (a strong session) runs first');
  assert.ok(self > can && reason > can, 'own account and a missing reason are refused before any read');
  assert.ok(branch > self, 'the admin check decides the path');
  assert.ok(insert > branch && run > insert, 'an admin opens an approval; only a non-admin is reset here');
  const adminPath = b.slice(branch, run);
  assert.match(adminPath, /redirect\(/, 'the admin path ends before the executor');
  assert.doesNotMatch(adminPath, /resetTwoStepFor|deleteFactor/, 'the admin path removes nothing');
  assert.match(b.slice(run), /action: 'mfa_reset'/, 'an audit row');
  assert.match(b.slice(run), /emailTwoStepReset\(/, 'an email to the person');
}

const ACTIONS = 'app/admin/users/actions.ts';

test('Accounts › ⋯ › Reset: admins wait for a second admin, everyone else is reset at once', () => {
  assertActionShape(read(ACTIONS));
});

test('neutralisation: running the executor on the admin path fails the guard', () => {
  const src = read(ACTIONS);
  const body = fn(src, 'resetTwoStepSignIn');
  const sabotage = (from: string, to: string) => src.replace(body, body.replace(from, to));
  assert.throws(() =>
    assertActionShape(sabotage("action_type: 'reset_admin_two_step',", "action_type: 'reset_admin_two_step',\n await resetTwoStepFor(admin, targetUserId);")),
  );
  assert.throws(() => assertActionShape(sabotage('targetUserId === adminUserId', 'false')));
});

test('the dispatcher runs it only after the claim, refuses the target as decider, and throws on failure', () => {
  const src = read('app/admin/approvals/actions.ts');
  const at = src.indexOf("row.action_type === 'reset_admin_two_step'");
  assert.ok(at > src.indexOf("throw new Error('Request has no target user')"), 'a user target: after the target check');
  const arm = src.slice(at, src.indexOf('} else {', at));
  assert.match(arm, /row\.decided_by === t\) throw/);
  assert.match(arm, /resetTwoStepFor\(admin, t\)/);
  assert.match(arm, /if \(!result\.ok\) \{\s*throw new Error/, 'a failure rolls the claim back to pending');
});

test('the executor is honest and is the only place that removes a factor', () => {
  const ex = read('lib/auth/two-step-reset.server.ts');
  assert.match(ex, /if \(error \|\| !data\) return \{ ok: false, reason: 'failed'/);
  assert.match(ex, /if \(removed === 0 && passkeys\.removed === 0\) return \{ ok: false, reason: 'none' \}/);
  assert.match(ex, /removeEveryPasskey\(userId\)/, 'Face ID passkeys go too (PR 4)');
  assert.match(ex, /if \(!passkeys\.ok\) \{[\s\S]*?reason: 'failed'/, 'a passkey that could not be removed is a failure');
  assert.match(ex, /if \(delErr\) \{\s*return \{ ok: false, reason: 'failed'/);
  assert.match(ex, /revokeAllSessions\(userId\)/);
  for (const rel of [ACTIONS, 'app/admin/approvals/actions.ts']) {
    assert.doesNotMatch(read(rel), /mfa\.deleteFactor/, `${rel} removes factors only through the executor`);
  }
});

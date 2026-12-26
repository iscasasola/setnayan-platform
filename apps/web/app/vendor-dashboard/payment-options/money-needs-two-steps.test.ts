/**
 * money-needs-two-steps.test.ts: changing where couples pay a shop needs the second step (plan #8879 § 3.3, § 8;
 * PR 3; owner 9 Dec, "B, payment settings only").
 *
 * Every exported action in `actions.ts` asks `requireSecondStep(formData)` right after it finds the shop, before it
 * reads or writes anything else. That helper asks the one reader (`requireStrongSessionAction`) and sends a session
 * that is not strong to the code step (`routes.loginCode`). The database holds the same rule (M1, #8900). This test
 * holds the app half, so a supplier never sees a raw RLS error or a "Saved" that did not happen.
 *
 * Also held: no write passes the database's raw words through (`fail(error.message)`), and every update or delete
 * that matched no row says "not changed" instead of a success.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const SRC = stripComments(readFileSync(join(__dirname, 'actions.ts'), 'utf8'));

/** Each exported action's name and body (up to the next top-level `export` or the end). */
function actionsOf(src: string): { name: string; body: string }[] {
  const out: { name: string; body: string }[] = [];
  const re = /export async function (\w+)\s*\(/g;
  const starts = [...src.matchAll(re)];
  starts.forEach((m, i) => {
    const end = starts[i + 1]?.index ?? src.length;
    out.push({ name: m[1] ?? '', body: src.slice(m.index ?? 0, end) });
  });
  return out;
}

/** What breaks the rule in one action's body; empty when it holds. */
function problemsOf(body: string): string[] {
  const out: string[] = [];
  const ask = body.indexOf('await requireSecondStep(formData)');
  if (ask < 0) return ['never asks requireSecondStep(formData)'];
  const shop = body.indexOf('await requireVendor()');
  if (shop < 0 || shop > ask) out.push('asks before it knows the shop');
  for (const work of ['.from(', '.rpc(', 'decodeQrFromR2(', 'isShopProActive(', 'createAdminClient(']) {
    const at = body.indexOf(work);
    if (at >= 0 && at < ask) out.push(`runs ${work} before the second step`);
  }
  return out;
}

const ACTIONS = actionsOf(SRC);

test('the four payment-options actions are all here', () => {
  assert.deepEqual(
    ACTIONS.map((a) => a.name).sort(),
    ['addPaymentMethod', 'deletePaymentMethod', 'setPrimaryPaymentMethod', 'togglePaymentMethodShown'],
  );
});

test('every exported action asks for the second step first', () => {
  const bad = ACTIONS.flatMap((a) => problemsOf(a.body).map((p) => `${a.name}: ${p}`));
  assert.deepEqual(bad, []);
});

test('the second step asks the one reader, sends to the code step, and waits for the flag', () => {
  const helper = SRC.slice(SRC.indexOf('async function requireSecondStep'), SRC.indexOf('function writeRefused'));
  assert.match(helper, /await requireStrongSessionAction\(\)/);
  assert.match(helper, /instanceof NeedsSecondStep/);
  assert.match(helper, /redirect\(routes\.loginCode\(backOf\(formData\), setup\)\)/);
  assert.match(helper, /if \(!twoStepSignInOn\(\)\) return;/);
  // The redirect must not sit inside the catch: `redirect` throws, and a catch-all would swallow it.
  assert.doesNotMatch(helper.slice(helper.indexOf('catch'), helper.indexOf('setup = e.setup')), /redirect\(/);
});

test('no write shows the database its own words, and a write that matched nothing is never a success', () => {
  assert.doesNotMatch(SRC, /fail\(error\.message\)/);
  assert.doesNotMatch(SRC, /(return|:) error\.message/, 'the database’s own words are logged, never returned');
  const body = (name: string) => ACTIONS.find((a) => a.name === name)!.body;
  assert.match(body('togglePaymentMethodShown'), /if \(!data\?\.length\) fail\(NOT_CHANGED\)/);
  // These two are answered by the database in a word; anything but its "done" words is a refusal.
  assert.match(body('setPrimaryPaymentMethod'), /if \(data !== 'ok'\) fail\(NOT_CHANGED\)/);
  assert.match(body('deletePaymentMethod'), /data !== 'removed' && data !== 'removed_and_moved' && data !== 'removed_none_left'\) fail\(NOT_CHANGED\)/);
  assert.match(ACTIONS.find((a) => a.name === 'addPaymentMethod')!.body, /if \(!inserted\) fail\(NOT_CHANGED\)/);
});

test('neutralisation: the checker sees an action that skips the second step, or asks too late', () => {
  const add = ACTIONS.find((a) => a.name === 'addPaymentMethod')!.body;
  assert.notDeepEqual(problemsOf(add.replace('await requireSecondStep(formData);', '')), []);
  const late = add.replace('await requireSecondStep(formData);', '').replace(
    "const { data: inserted, error } = await supabase",
    'await requireSecondStep(formData);\n  const { data: inserted, error } = await supabase',
  );
  assert.ok(problemsOf(late).some((p) => p.includes('before the second step')));
});

/**
 * the-edit-button-always-asks.test.ts — a second planner gets the plan when the first taps Done.
 *
 * Full seating QA before the first wedding, 16 Dec 2026 (the real lock hook, the lock's answers stood in). A second
 * planner pressed Edit while the first was editing: "Jose is editing the seat plan — it opens for you when they tap
 * Done." Jose tapped Done. Every Edit press here still answered from the old reply — nothing asked the lock again
 * until the 90 s stale line passed, so "it opens for you when they tap Done" was not true.
 *
 * The Edit button now asks the server on each press (`editPressAsks`). A touch on the plan still waits for a named,
 * live holder (`touchAsksAgain` is unchanged), and an account that may only view is never asked for.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { editPressAsks, touchAsksAgain } from './use-seating-lock';

const ED = stripComments(readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8'));

test('Edit asks again while a named peer holds the plan', () => {
  assert.equal(editPressAsks('view_only', 'held', true), true, 'Edit answers from the old reply while a peer is named');
  assert.equal(editPressAsks('view_only', 'held', false), true);
});

test('a touch on the plan still waits for a named, live holder', () => {
  assert.equal(touchAsksAgain('view_only', 'held', true), false);
});

test('Edit asks wherever a touch asks, and never for an account that may only view', () => {
  for (const [status, why] of [['idle', null], ['stale_takeover_available', 'held'], ['view_only', 'failed'], ['view_only', 'elsewhere'], ['view_only', 'lost']] as const) {
    assert.equal(editPressAsks(status, why, true), true, `${status}/${why}`);
  }
  assert.equal(editPressAsks('view_only', 'denied', false), false);
  assert.equal(editPressAsks('acquiring', null, false), false);
  assert.equal(editPressAsks('editing', null, false), false);
});

test('the editor’s Edit press reads it', () => {
  const at = ED.indexOf('const startEdit = () => {');
  assert.ok(at > 0, 'startEdit moved — point this guard at its new home');
  const body = ED.slice(at, ED.indexOf('const doneAndLook', at));
  assert.match(body, /if \(lockTakeable\(\) \|\| editPressAsks\(lock\.status, lock\.why, Boolean\(roomHolder\)\)\) \{\s*lock\.acquire\(\);/, 'the Edit press does not ask the lock while a peer is named');
});

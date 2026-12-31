/**
 * 🔒 "LOCK THIS DEAL" REFUSED IS SAID UNDER ITS BUTTON (31 Dec 2026). The words used to travel in the address and the chat
 * opened again. Only how a refusal is said changed: the checks, their order and their words are the same.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const src = stripComments(readFileSync(join(__dirname, '..', 'app/_components/negotiation-actions.ts'), 'utf8'));
const body = src.slice(src.indexOf('export async function lockDeal('));

test('no refusal travels in the address, and every one of them stops the press', () => {
  assert.doesNotMatch(body, /error=1/);
  const calls = [...body.matchAll(/(return )?failBack\(/g)];
  assert.ok(calls.length >= 10, String(calls.length));
  assert.deepEqual(calls.filter((c) => !c[1]).length, 0, 'a refusal that does not return goes on to book');
});

test('the checks stand in the same order, all before the deal is stamped', () => {
  const at = ['demoRefusal)', '!readiness.lockable', "booking === 'unread'", 'await bookVendorAtChatLock(', "'not_verified'", "'bookings_closed'", "'date_closed'", "'outside_window'", "'hard_single_blocked'", "=== 'error'", '!outcome.priceLanded', '.update({ locked_at: now })', 'if (freezeError)'].map((x) => body.indexOf(x));
  assert.ok(at.every((x) => x > 0), at.join(' '));
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
});

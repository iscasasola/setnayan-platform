/**
 * 🔁 "TRY AGAIN" HANDS THE FIELD BACK — IT DOES NOT ASK THE SAME NAME A SECOND TIME.
 *
 * Walk, 15 Dec 2026 (three days before the first wedding's seat finder opens), the real `NameSearch` in a browser at
 * 390×844 touch and 1280×800 mouse: a name with no table → "hmm · No table for that name yet" → press "Try again" →
 * the lookup was asked AGAIN for the same name and "hmm" came straight back. The heading and "Find my table" never
 * returned, and every press spent one of the guest's ~10 tries a minute (the route's per-device limit), so a guest
 * correcting a typo at the venue door reached "That's a lot of tries in a row" twice as fast.
 *
 * WHY: "Try again" (`type="button"`) and "Find my table" (`type="submit"`) were the two arms of one ternary, the same
 * element at the same place, so React kept ONE node and changed its `type` while the press was still being answered.
 * The browser decides what a press does AFTER the handlers ran — by then the node was a submit button inside the
 * form, so it submitted.
 *
 * HELD: the two arms are two elements (their `key`s differ), so the pressed "Try again" node leaves the page and the
 * press submits nothing. Read from the source — the walk is in the PR; nothing here can run a browser.
 *
 * SABOTAGE RUN 15 Dec 2026: either `key` removed → red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const SRC = stripComments(readFileSync(join(__dirname, '_components', 'name-search.tsx'), 'utf8'));

test('"Try again" and "Find my table" are two elements, never one node that changes its type under the press', () => {
  const tryAgain = SRC.match(/<div key="([^"]+)"[^>]*>\s*<button type="button" onClick=\{tryAgain\}/);
  const find = SRC.match(/<div key="([^"]+)"[^>]*>\s*<button type="submit"/);
  assert.ok(tryAgain, '"Try again" has no key of its own: React reuses its node for the submit button, and the press submits the form');
  assert.ok(find, '"Find my table" has no key of its own');
  assert.notEqual(tryAgain[1], find[1], 'the two arms share one key — one node again');
});

test('"Try again" itself asks nothing: it clears the answer and gives the field back', () => {
  const body = SRC.slice(SRC.indexOf('function tryAgain()'), SRC.indexOf('function clear()'));
  assert.match(body, /setOutcome\(\{ kind: 'idle' \}\)/);
  assert.match(body, /inputRef\.current\?\.focus\(\)/);
  assert.doesNotMatch(body, /runSearch/, '"Try again" runs the lookup itself');
});

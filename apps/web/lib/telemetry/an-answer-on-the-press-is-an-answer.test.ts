/**
 * Live (Admin › Problems, Dec 2026): "Table N — drag to move button on the guest list — tap did nothing", 18 times,
 * came back twice. The Guests Plan answers a table's tap when the finger LIFTS (`pointerup` → pick / let go), and the
 * page has drawn it before the browser's click. The tap watcher only began looking at the click, so the answer was
 * already over and every such tap was filed as dead. It now looks from the press on the same thing too.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '../strip-comments';
import { answeredDuringPress, DEAD_TAP_WINDOW_MS, isDeadTap } from './fault-observer';

const btn = {};
const other = {};

test('a press that changed things near it before its click answered the tap', () => {
  assert.equal(answeredDuringPress({ el: btn, at: 1000, mutated: true }, btn, 1080), true);
});

test('a press that changed nothing is still a dead tap — no answer is invented', () => {
  assert.equal(answeredDuringPress({ el: btn, at: 1000, mutated: false }, btn, 1080), false);
  assert.equal(answeredDuringPress(null, btn, 1080), false);
});

test('a press on one thing proves nothing about a click on another, or about a click long after', () => {
  assert.equal(answeredDuringPress({ el: other, at: 1000, mutated: true }, btn, 1080), false);
  assert.equal(answeredDuringPress({ el: btn, at: 1000, mutated: true }, btn, 1000 + DEAD_TAP_WINDOW_MS + 1), false);
});

test('the watcher looks from the press: a capture-phase pointerdown on the document, read at the click', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'lib/telemetry/fault-observer.ts'), 'utf8'));
  const down = src.indexOf("doc.addEventListener(\n    'pointerdown'");
  const click = src.indexOf("doc.addEventListener(\n    'click'");
  assert.ok(down > 0, 'no pointerdown watch in the installer');
  assert.ok(click > down, 'the press watch must be set up with the tap watch');
  assert.match(src.slice(down, click), /new MutationObserver\(seen\)[\s\S]*observe\(nearOf\(el\)/, 'the press does not watch near the pressed thing');
  assert.match(src.slice(down, click), /\},\s*true,\s*\);/, 'the press watch is not in the capture phase');
  assert.match(src.slice(click), /if \(answeredDuringPress\(pressed, el, tapAt\)\) s\.mutatedNearby = true;/, 'the click no longer reads the press');
  // The verdict itself is unchanged: with nothing seen, it is dead.
  assert.equal(isDeadTap({ navigated: false, requested: false, dialogOpened: false, mutatedNearby: false, scrolled: false, focusMoved: false, leftPage: false }), true);
});

/**
 * 🤫 "UPDATED JUST NOW" IS NEVER DRAWN OVER A LIVE PAGE (controller, 10 Dec 2026).
 *
 * The walk kit (`lib/words-showing-probe.ts`), run on the live app at phone size, found the floating "Updated just
 * now" pill over the page's own heading: "Suppliers" lost its last letters, and Today's date line was covered. It is
 * pinned under the top bar, so no scroll could free the words, and it said nothing a person needs: the fresh page
 * replacing the old copy is the news. The pill now stays only on the loading screen's stand-in copy
 * ("Showing your last copy · updating…" / "Couldn't update … Try again"), where it says what is on screen.
 * The Guest list's own in-flow copy line (`guest-copy-mark.tsx`) is untouched.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

test('the live page never draws the floating pill', () => {
  const capture = readFileSync(join(__dirname, 'last-seen-capture.tsx'), 'utf8');
  assert.doesNotMatch(capture, /<LastSeenMark/);
  assert.match(capture, /if \(showMark\) takeLastSeenShown\(page\);/, 'the note is still taken, so it never leaks');
});

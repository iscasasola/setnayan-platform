/**
 * a-closed-card-sends-its-waiting-change.test.ts — closing the guest card never throws away a change.
 *
 * ── Why ─────────────────────────────────────────────────────────────────────
 * The card autosaves 700 ms after the last change. Walkthrough on setnayan.com, 2026-12-04: tick a guest's group
 * (Friends → Work), close the card within that pause, reload — still Friends, three times out of three. The unmount
 * cleared the timer and posted nothing; the tick had been on screen, so the host had every reason to think it saved.
 *
 * ── What holds it ───────────────────────────────────────────────────────────
 *  1. The unmount no longer only clears the timer: a LAYOUT cleanup (the form is still in the document and its ref set)
 *     sends the waiting change through `run`, the same path a paused save takes (base + Undo).
 *  2. `pagehide` sends it too (the tab closed or the page left).
 *  3. The timer marks itself done when it fires, so a change already sent is never sent a second time on close.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const src = stripComments(readFileSync(join(__dirname, 'guest-card-autosave.tsx'), 'utf8'));

test('1 · closing the card sends the change still waiting out the pause', () => {
  assert.doesNotMatch(
    src,
    /useEffect\(\(\) => \{[^}]*lastSaved\.current = new FormData[\s\S]{0,120}?return \(\) => \{\s*if \(timer\.current\) clearTimeout\(timer\.current\);\s*\};/,
    'the unmount only clears the timer again — a change made just before closing is dropped',
  );
  const flush = src.slice(src.indexOf('const flushWaiting = useCallback('), src.indexOf('useLayoutEffect(() => {'));
  assert.ok(flush.length > 0, 'flushWaiting is gone');
  assert.match(flush, /if \(!timer\.current\) return;/, 'it would send even when nothing is waiting');
  assert.match(flush, /carried\.current = \{ prev, next \};[\s\S]*void runRef\.current\(next\);/, 'the waiting change is not sent through run');
  assert.match(
    src,
    /useLayoutEffect\(\(\) => \{[\s\S]{0,200}?return \(\) => \{[\s\S]{0,120}?flushWaiting\(\);\s*\};\s*\}, \[flushWaiting\]\);/,
    'the card going away does not send the waiting change (it must be a layout cleanup, while the form is still there)',
  );
});

test('2 · the page going away sends it too', () => {
  assert.match(src, /window\.addEventListener\('pagehide', flushWaiting\)/);
  assert.match(src, /window\.removeEventListener\('pagehide', flushWaiting\)/);
});

test('3 · a change already sent is not sent again on close', () => {
  assert.match(src, /timer\.current = setTimeout\(\(\) => \{\s*timer\.current = null;/, 'a fired timer still looks pending, so closing would post the same change twice');
});

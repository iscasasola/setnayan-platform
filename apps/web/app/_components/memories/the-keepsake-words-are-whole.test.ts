/**
 * GUARD — EVERY KEEPSAKE DOOR READS ITS WHOLE WORD ON A PHONE (QA walk for the 18 Dec wedding, 15 Dec 2026).
 *
 * The keepsake row (Magazine · Recap · Flash · Thank You · Countdown) was `repeat(n, minmax(0, 1fr))` — strictly
 * equal columns. With four doors that left 77 px a word at 390 px. The fifth door (Countdown, 7 Dec 2026) left 57:
 * measured in Chromium with the production face (Hanken Grotesk 12.5 px/500), "Thank You" is 59 px and "Countdown"
 * 65, so the host's phone read "Thank Y…" and "Countd…".
 *
 * Now: one column per door, equal (`1fr`), but from 360 px never narrower than its own word (`min-content`) — the two
 * long words take the few pixels they need from the short ones (62 · 62 · 62 · 67 · 73 at 390). With room the columns
 * are exactly equal, as before (73 each at 430, 189 each at 1280). Under 360 px the old rule stands, so the row can
 * never push the page sideways (320 px: 51 each, truncated, `scrollWidth === clientWidth`).
 *
 * Held here (each sabotaged once and seen red): the two column rules, the 360 line, and that no inline
 * `gridTemplateColumns` overrides them.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROW = stripComments(readFileSync(join(HERE, 'memories-keepsake-row.tsx'), 'utf8'));
const nav = ROW.slice(ROW.indexOf('<nav'), ROW.indexOf('{doors.map('));

test('🔴 from 360 px a door is never narrower than its word', () => {
  assert.match(nav, /data-memories-keepsakes=""/);
  assert.match(nav, /\bgrid-flow-col\b/, 'the doors are no longer one row of columns');
  assert.match(nav, /min-\[360px\]:auto-cols-\[minmax\(min-content,1fr\)\]/, 'a column may be narrower than its word again');
});

test('🔴 under 360 px the columns may shrink — the row never pushes the page sideways', () => {
  assert.match(nav, /(?<![:\w])auto-cols-\[minmax\(0,1fr\)\]/, 'the smallest phones lost the shrinking column');
});

test('🔴 no inline column rule overrides them', () => {
  assert.doesNotMatch(nav, /gridTemplateColumns/, 'an inline gridTemplateColumns beats the classes — strictly equal columns are back');
});

test('the word still truncates as the last resort', () => {
  assert.match(ROW, /<span className="max-w-full truncate">\{d\.word\}<\/span>/);
});

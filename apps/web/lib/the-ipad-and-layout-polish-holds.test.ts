/**
 * 📐 THE iPAD AND LAYOUT POLISH HOLDS (lane OLD-L8, walkthrough 27 Nov 2026 — passes 1 and 2 at 375 and iPad 820).
 *
 * Each fix is small and easy to undo by accident, so each one is pinned by its shape:
 *
 *   1 · Unihome's event card is the drawing's cover-left / words-right card from a tablet's width (768), so one cover
 *       no longer fills the iPad's first screen.
 *   2 · Unihome's jump row: a tapped icon stays lit until the person scrolls by hand, and the foot-of-page rule lights
 *       the last part only once it fills the upper half of the view (it lit Discover while Events was at the top).
 *   3 · Unihome's public address is one unit with its "· off": it never breaks mid-word, "· off" never lands alone.
 *   4 · The account switcher's other accounts draw no "@" mark, and the email only under a real name.
 *   5 · The couple's Supplier contracts page draws the back (it is not a bar tab — the 16 Nov back rule).
 *   6 · The Maker's look sample card wears the plate's own ink, as a guest page's plates do.
 *
 * Source-reading, comments stripped (`stripComments`), so a docblock that MENTIONS a symbol never satisfies a pin.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

// SABOTAGE: put `.dgrid2` back under `min-width: 1024px` → RED.
// RE-AIMED (simpler My Home, owner-approved 2 Dec 2026): the Unihome v5 cover-left card left Home — only the soonest
// event keeps a photo, the rest are quiet rows. What the iPad and the computer must still get is the drawing's ONE
// 720 px column (frame 9), never a card grid of its own.
test('1 · My Home is one 720 px column at every width — no card grid of its own', () => {
  const css = read('app/dashboard/(launcher)/_components/unihome.module.css');
  assert.match(css, /\.col \{\s*width: 100%;\s*max-width: 720px;/, 'the list is not the 720 px column');
  assert.doesNotMatch(css, /grid-template-columns/, 'a card grid is back on Home');
});
test('2 · the jump row keeps a tapped icon lit, and the foot lights the last part only when it fills the view', () => {
  const src = read('app/dashboard/(launcher)/_components/unihome-jump.tsx');
  assert.match(src, /held\.current = true;/, 'a tap does not hold its icon');
  assert.doesNotMatch(src, /Date\.now\(\)/, 'the hold is a timer again — it lets go before a short page settles');
  for (const ev of ['wheel', 'touchstart', 'keydown']) {
    assert.match(src, new RegExp(`addEventListener\\('${ev}'`), `a hand on the page (${ev}) does not release the hold`);
  }
  assert.match(src, /top <= line \+ \(window\.innerHeight - line\) \/ 2\) next = last;/, 'the foot rule lights the last part regardless');
});

// SABOTAGE: move `· off` back outside the address span → RED.
// RE-AIMED (simpler My Home, owner-approved 2 Dec 2026): the public address left Home with the tall profile head — it
// lives in ⚙ › Profile now (drawing frame 4, another builder's sheet). Home draws no address, so it cannot break there.
test('3 · the public address left Home with the profile head (⚙ › Profile holds it)', () => {
  const tsx = read('app/dashboard/(launcher)/_components/unihome.tsx');
  // The one exception: the once-only "We made @handle from your name · Change it" line (the read that finds it stamps it
  // seen, so it must be said on the face). It is a sentence, not the address, and it has a test of its own
  // (unihome-is-the-drawing 4); cut it out before looking for the address.
  const once = /\{handle\?\.slug && handle\.justMade \?[\s\S]*?\) : null\}/;
  assert.match(tsx, once, 'anti-vacuity: the once-only username line moved — re-aim this cut');
  assert.doesNotMatch(tsx.replace(once, ''), /handle\.slug|className=\{u\.addr/, 'the public address is back on Home — keep it one unit that never breaks mid-word');
});
test('4 · the switcher rows draw no "@" mark and no second email', () => {
  // Main moved the other-accounts row into the shared `OtherAccountRow` (the sheet and /login draw it); the rule moved with it.
  const sheet = read('app/_components/account-switcher/account-switcher.tsx');
  assert.match(sheet, /<OtherAccountRow key=\{acct\.uid\} acct=\{acct\}/, 'anti-vacuity: the sheet no longer draws the shared row');
  const rows = read('app/_components/account-switcher/other-account-row.tsx');
  assert.doesNotMatch(rows, />\s*@\s*</, 'the "@" mark is back');
  assert.match(rows, /\{realNameOrNull\(acct\.name\) \? \(\s*<span className="mt-0\.5/, 'the email shows twice for an unnamed account');
});

// SABOTAGE: remove the BackButton from the contracts page → RED.
test('5 · Supplier contracts draws its back', () => {
  const src = read('app/dashboard/[eventId]/contracts/page.tsx');
  assert.match(src, /<BackButton route="\/dashboard\/\[eventId\]\/contracts" params=\{\{ eventId \}\}/, 'no back on the contracts page');
});

// SABOTAGE: drop `style={PLATE_INK}` from the sample card → RED.
test('6 · the look sample card wears the plate ink, never a self-naming fallback', () => {
  const src = read('app/dashboard/[eventId]/launch/_components/look-sample.tsx');
  assert.match(src, /const PLATE_INK = \{ '--color-ink': 'var\(--color-ink-on-plate, var\(--color-ink-page\)\)' \}/, 'the plate ink is not the guest plate’s');
  assert.match(src, /data-look-sample-card=""[\s\S]{0,200}?style=\{PLATE_INK\}/, 'the sample card does not wear the plate ink');
});

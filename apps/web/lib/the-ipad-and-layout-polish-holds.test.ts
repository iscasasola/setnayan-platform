/**
 * 📐 THE iPAD AND LAYOUT POLISH HOLDS (lane OLD-L8, walkthrough 27 Nov 2026 — passes 1 and 2 at 375 and iPad 820).
 *
 * Each fix is small and easy to undo by accident, so each one is pinned by its shape:
 *
 *   1 · Unihome's event card is the drawing's cover-left / words-right card from a tablet's width (768), so one cover
 *       no longer fills the iPad's first screen.
 *   2 · Unihome's jump row (retired 2 Dec 2026 with the one scroll of parts): it stays gone, and its old anchors land.
 *   3 · Unihome's public address is one unit with its "· off": it never breaks mid-word, "· off" never lands alone.
 *   4 · The account switcher's other accounts draw no "@" mark, and the email only under a real name.
 *   5 · The couple's Supplier contracts page draws the back (it is not a bar tab — the 16 Nov back rule).
 *   6 · The Maker's look sample card wears the plate's own ink, as a guest page's plates do.
 *
 * Source-reading, comments stripped (`stripComments`), so a docblock that MENTIONS a symbol never satisfies a pin.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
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
// RE-AIMED (simpler My Home, owner-approved 2 Dec 2026; map card: "the six jump icons" removed). The jump row and its
// lit-icon rules left Home with the one scroll of parts; its file is deleted, not merely unmounted. What must hold on
// the iPad now: Home draws no jump row, and the old part anchors still land somewhere real on the Yours list.
test('2 · the jump row is gone from Home, and its old anchors still land', () => {
  assert.ok(!existsSync(join(WEB, 'app/dashboard/(launcher)/_components/unihome-jump.tsx')), 'the jump row file is back');
  const tsx = read('app/dashboard/(launcher)/_components/unihome.tsx') + read('app/dashboard/(launcher)/_components/yours-list.tsx');
  assert.doesNotMatch(tsx, /UnihomeJump|data-unihome-jump/, 'a jump row is back on Home');
  const lib = read('lib/unihome.ts');
  assert.doesNotMatch(lib, /UNIHOME_JUMPS|UNIHOME_PARTS\b/, 'the jump constants are back with nothing to draw them');
  assert.match(lib, /if \(h === 'people'\) return PEOPLE_HOME;/, '#people no longer lands on the People page');
  assert.match(lib, /if \(h === 'finished' \|\| h === 'celebrated'\) return \{ show: 'celebrated' \};/, '#finished no longer opens Celebrated');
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

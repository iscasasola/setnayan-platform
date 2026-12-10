/**
 * the-tab-ink-follows-the-pill.test.ts — A TAB'S COLOUR MOVES WITH THE PILL, NEVER BEFORE IT (owner 10 Dec 2026,
 * Today → Guests: *"there seems to show a text that does not follow the transition flow"*).
 *
 * Measured on prod (`ba16f50`, 375 px): `BottomNavTab` set the lit colour from `active` at once, while `TravelPill`
 * glides on `--bn-dur` with the Spring. For a moment the Guests icon and label were white on the white bar (invisible),
 * its grey "5" badge sat alone, and the terracotta pill was still on Today.
 *
 * The motion standard's Highlight (§ 5 #36): the thumb moves on the Spring and the labels CROSS-FADE; colour uses
 * Settle and never overshoots (§ 3 rule 1). So every style that paints a tab's ink from `active` transitions its
 * `color` over the pill's own `--bn-dur`, on Settle. Reduced motion: the global freeze (`globals.css`) makes it instant.
 *
 * 🛡 SABOTAGE (each seen RED, 10 Dec 2026, then restored): the transition dropped from the flat tab's link · from its
 * icon · the ink put on the Spring · the accordion cell's ink left instant.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const nav = stripComments(readFileSync(join(WEB, 'app/_components/nav/bottom-nav.tsx'), 'utf8'));

/** The `{ … }` object literal that holds the character at `at` (counting braces outwards). */
function enclosingObject(src: string, at: number): string {
  let depth = 0;
  let start = at;
  for (; start >= 0; start--) {
    const ch = src[start];
    if (ch === '}') depth++;
    else if (ch === '{') {
      if (depth === 0) break;
      depth--;
    }
  }
  depth = 0;
  let end = at;
  for (; end < src.length; end++) {
    const ch = src[end];
    if (ch === '{') depth++;
    else if (ch === '}') {
      if (depth === 0) break;
      depth--;
    }
  }
  return src.slice(start, end + 1);
}

test('the ink cross-fades over the pill’s own duration, on Settle', () => {
  const m = /const TAB_INK_FOLLOWS_PILL = '([^']+)';/.exec(nav);
  assert.ok(m, 'the one tab-ink transition is gone');
  assert.equal(m[1], 'color var(--bn-dur) var(--sn-m-settle)', 'the tab ink is not the pill’s duration on Settle');
  assert.doesNotMatch(m[1]!, /spring/, 'colour on the Spring overshoots (motion standard § 3 rule 1)');
  assert.match(nav, /transition: 'transform var\(--bn-dur\) var\(--sn-m-spring\)'/, 'the pill no longer travels on --bn-dur');
});

test('every style that paints a tab’s ink from `active` follows the pill', () => {
  // The flat cell paints from `lit` (the address's tab, or the one just pressed — a-tap-answers-at-once.test.ts).
  const painted = [...nav.matchAll(/color:\s*(?:[^,{}]*\?\s*)?(?:active|lit)\s*\?|\?\s*(?:active|lit)\s*\?\s*'var\(--sn-dock-on-pill\)'/g)];
  assert.ok(painted.length >= 4, `expected the flat tab (link + icon) and the accordion cell (content + icon) — found ${painted.length}`);
  for (const p of painted) {
    const style = enclosingObject(nav, p.index!);
    assert.match(
      style,
      /TAB_INK_FOLLOWS_PILL/,
      `a tab's ink flips at once while the pill is still travelling:\n${style.slice(0, 240)}…`,
    );
  }
});

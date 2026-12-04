/**
 * the-hold-never-brings-back-the-callout.test.ts — 🔒 RULE R1 (27 Nov) UNDER LONG-PRESS SELECT (owner 3 Dec 2026).
 * Holding a photo to pick it must never bring back the phone's own long-press menu ("Save image", "Download image",
 * the link preview) nor text selection:
 *   1 · every tile the select machine touches wears `-webkit-touch-callout: none`, and a touch `contextmenu` is
 *       cancelled (Android Chrome's menu after a hold) — a desktop right-click is left alone;
 *   2 · the hold is OUR timer on pointerdown (half a second), and a finger that moves first is a scroll;
 *   3 · nothing in the three selecting screens turns selection or the callout back on;
 *   4 · the shared tile is a button with a non-draggable picture, never a link.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const ROOT = process.cwd();
const read = (rel: string) => stripComments(readFileSync(join(ROOT, rel), 'utf8'));
const HOOK = read('app/_components/memories/use-photo-select.ts');
const GRID = read('app/_components/memories/memories-grid.tsx');
const SCREENS = [
  'app/_components/memories/use-photo-select.ts',
  'app/_components/memories/memories-grid.tsx',
  'app/_components/memories/photo-select-bar.tsx',
  'app/_components/memories/event-memories-gallery.tsx',
  'app/dashboard/(account)/library/_components/memories-wall-viewer.tsx',
  'app/dashboard/(account)/library/_components/memories-chapters.tsx',
  'app/vendor-dashboard/collections/_components/portfolio-groups.tsx',
];

test('1 · every select tile wears touch-callout none, and a touch contextmenu is cancelled', () => {
  assert.match(HOOK, /style: \{ WebkitTouchCallout: 'none' \}/, 'a select tile no longer turns the callout off');
  assert.match(HOOK, /onContextMenu: \(e\) => \{\s*if \(lastType\.current !== 'mouse'\) e\.preventDefault\(\);/, 'a hold can raise the phone’s menu again');
  assert.match(HOOK, /lastType\.current = e\.pointerType;/, 'the contextmenu cannot tell a finger from a mouse');
});

test('2 · the hold is our own half-second timer; moving first is a scroll', () => {
  assert.match(HOOK, /window\.setTimeout\([\s\S]{0,400}?\}, PHOTO_HOLD_MS\)/, 'the hold is not our own timer');
  assert.match(HOOK, /if \(timer\.current !== null && Math\.hypot\(dx, dy\) > HOLD_SLOP_PX\) clearHold\(\);/, 'a moving finger no longer cancels the hold');
  assert.match(HOOK, /if \(pointers\.current\.size > 1\) \{\s*clearHold\(\);/, 'a second finger (pinch) no longer cancels the hold');
});

test('3 · nothing in the selecting screens brings selection or the callout back', () => {
  for (const f of SCREENS) {
    const src = read(f);
    assert.doesNotMatch(src, /touch-callout:\s*default|WebkitTouchCallout: ['"]default/, `${f}: turns the callout back on`);
    assert.doesNotMatch(src, /data-selectable|select-text|user-select:\s*(?:text|auto)|userSelect: ['"](?:text|auto)/, `${f}: turns text selection back on`);
  }
  const css = readFileSync(join(ROOT, 'app/_components/memories/photo-select.css'), 'utf8');
  assert.match(css, /\.sn-pick-ph/, 'the select styles moved — point this guard at them');
  assert.doesNotMatch(css, /touch-callout:\s*default|user-select:\s*(?:text|auto)/, 'the select styles turn selection back on');
  for (const layout of ['app/dashboard/layout.tsx', 'app/vendor-dashboard/layout.tsx']) {
    assert.match(read(layout), /import '@\/app\/_components\/memories\/photo-select\.css';/, `${layout} does not load the select styles`);
  }
});

test('4 · the shared tile is a button with a picture that cannot be dragged out', () => {
  assert.match(GRID, /<button\s+type="button"\s+\{\.\.\.\(sel \?\? \{ onClick: onOpen \?\? undefined \}\)\}/, 'the tile is not a button taking the select props');
  assert.match(GRID, /<img src=\{src\} alt="" loading="lazy" decoding="async" draggable=\{false\}/, 'the tile picture can be dragged (and long-pressed) out');
  assert.doesNotMatch(GRID, /<Link\b|<a\s/, 'a tile became a link — a link brings back the iOS link preview');
});

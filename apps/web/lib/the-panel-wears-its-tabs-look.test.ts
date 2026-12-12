/**
 * GUARD — A PAGE OPEN ON TOP OF A TAB WEARS THE TAB'S LOOK (owner 6 Dec 2026, #8833 "Fix, preview, hold": with Dark
 * chosen, a panel used to turn the whole screen light until it closed, because its own address is not dark-ready).
 *
 *   1. `themeAddress` (pure): no panel → the address itself; a panel → the tab it opened over, held while panels swap
 *      (Documents → Contracts) and let go when the last one closes.
 *   2. The theme provider asks with that address, on every screen change and when a panel lands or leaves.
 *   3. The event panel marks the root before paint and tells the provider, its "gone" a tick later.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { isDarkReady, themeAddress } from '@/lib/appearance';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string) => stripComments(readFileSync(join(web, rel), 'utf8'));
const E = '/dashboard/e0e0e0e0-0000-4000-8000-000000000001';

test('1 · the tab decides while a panel is up, and lets go when it closes', () => {
  assert.deepEqual(themeAddress(`${E}/guests`, E, null, false), { at: `${E}/guests`, held: null });
  const open = themeAddress(`${E}/guests/invite`, `${E}/guests`, null, true);
  assert.deepEqual(open, { at: `${E}/guests`, held: `${E}/guests` });
  // Documents → Contracts: the next panel keeps the tab, not the panel it replaced.
  assert.deepEqual(themeAddress(`${E}/contracts`, `${E}/documents`, `${E}`, true), { at: E, held: E });
  assert.deepEqual(themeAddress(`${E}/guests`, `${E}/guests/invite`, `${E}/guests`, false), { at: `${E}/guests`, held: null });
  // The point of it: the tab is dark-ready where the panel's own address is not.
  assert.equal(isDarkReady(`${E}/guests`), true);
  assert.equal(isDarkReady(`${E}/guests/invite`), false);
});

test('2 · the provider asks with that address, on a screen change and when a panel lands or leaves', () => {
  const p = src('app/_components/theme-provider.tsx');
  assert.match(p, /const panelOver = document\.documentElement\.hasAttribute\(PANEL_OVER_ATTR\);/);
  // A panel that lands in the same commit as its address asks before the screen-change effect ran: the screen being
  // left is still `now` (the supplier console's Shop panels turned light, 6 Dec 2026).
  assert.match(p, /const left = now\.current !== null && now\.current !== here \? now\.current : before\.current;/);
  assert.match(p, /const overAt = document\.documentElement\.getAttribute\(PANEL_OVER_ATTR\) \|\| null;/);
  assert.match(p, /const next = themeAddress\(here, left, held\.current, panelOver, overAt\);/);
  assert.match(p, /const dark = t \? t\.decide\(next\.at\) : false;/);
  assert.match(p, /window\.addEventListener\(PANEL_OVER_EVENT, apply\);/);
  assert.match(p, /t\.decide\(held\.current \?\? window\.location\.pathname\)/, 'Automatic flipping drops the tab under an open panel');
});

test('3 · the panel frame marks the root before paint with the tab it knows, and tells the provider', () => {
  const frame = src('app/_components/panels/panel-frame.tsx');
  assert.match(frame, /useWearsTheTabsLook\(Boolean\(query\)\);/);
  assert.match(frame, /useLayoutEffect\(\(\) => \{\s*document\.documentElement\.setAttribute\(PANEL_OVER_ATTR, byQuery \? window\.location\.pathname : ''\);\s*window\.dispatchEvent\(new Event\(PANEL_OVER_EVENT\)\);/);
  assert.match(frame, /removeAttribute\(PANEL_OVER_ATTR\);\s*window\.setTimeout\(\(\) => window\.dispatchEvent\(new Event\(PANEL_OVER_EVENT\)\), 0\);/);
  // A panel opened by query names the tab: its own address IS the tab's, whatever the screen before was.
  assert.deepEqual(themeAddress(`${E}/guests`, `${E}/vendors`, null, true, `${E}/guests`), { at: `${E}/guests`, held: `${E}/guests` });
});

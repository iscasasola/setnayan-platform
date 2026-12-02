/**
 * my-home-pages-lose-the-old-head.test.ts — PEOPLE AND MEMORIES ARE THEIR OWN PAGES (owner 2 Dec 2026, "yes to all 10"
 * answers 2, 7 and 8 — DECISION_LOG 2026-12-02 "MY HOME SIMPLER: YES TO ALL 10" and "MY HOME SIMPLER DRAWING APPROVED";
 * drawing `prototypes/my_home_simpler_2026-12-02/` frames 7 and 9).
 *
 *   1 · `?seg=people` and `?seg=memories` draw NO v3 profile head (`HomeProfile`) — each page draws its own top.
 *   2 · Their pickers hold no Home sections (the retired "People ▾" / "Memories ▾" with Events · People · Shop ·
 *       Memories): the bar is how you move between Home's pages now.
 *   3 · The top is your name · title · count · sliders · ⚙ (`AccountListTop`), and People's Invite lives in its ⚙.
 *   4 · The ☰ / rail lists People · Memories · Discover under Home — no Events, no Shop.
 *
 * Sabotage (2 Dec 2026, each run and reverted): `...homeGroup` back in People's pin options → 2 red; a
 * `data-home-door="shop"` row back in the ☰ → 4 red.
 */
import { accountBarTabs } from '@/lib/account-bar';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · People and Memories return before the profile head is drawn — and before its reads', () => {
  const page = src('app/(hub)/dashboard/page.tsx');
  const people = page.indexOf("if (seg === 'people') {");
  const memories = page.indexOf("if (seg === 'memories') return <MemoriesSegment");
  const head = page.indexOf('<HomeProfile');
  const reads = page.indexOf('readHomeHandle(user.id)');
  assert.ok(people > 0 && memories > 0, 'People / Memories no longer answer their own `?seg=`');
  // 2 Dec 2026 (simpler My Home cleanup): with the full board gone nothing else answers a `?seg=`, so the old profile
  // head and its reads are deleted outright. If either ever returns, People and Memories must still come before it.
  assert.ok(head === -1 || (people < head && memories < head), 'People or Memories is drawn under the old profile head again');
  assert.ok(reads === -1 || (people < reads && memories < reads), 'the old head’s reads (handle, card counts) run for People or Memories again');
  // Neither body is handed Home's sections any more.
  assert.doesNotMatch(page, /<(PeopleSegment|MemoriesSegment)[^>]*homeSegs=/, 'a page is handed Home’s sections again');
});

test('2 · no Home sections in People’s or Memories’ picker', () => {
  const people = src('app/dashboard/(account)/people/_components/people-segment.tsx');
  assert.doesNotMatch(people, /homeGroup|HOME_SEG_KEY_PREFIX|homeSegs/, 'People’s picker holds Home’s sections again');
  const thumb = src('app/dashboard/(account)/library/_components/memories-thumb.tsx');
  assert.doesNotMatch(thumb, /homeSegOptions|homeSegs|HomePinPortal/, 'Memories’ picker holds Home’s sections again');
});

test('3 · the top: name · title · count · sliders · ⚙ — Invite is in People’s ⚙, not the head', () => {
  const top = src('app/dashboard/(account)/_components/account-list-top.tsx');
  assert.match(top, /<h1 className="[^"]*font-\[family-name:var\(--font-editorial-display\)\]/, 'the title is not the shipped serif');
  assert.match(top, /trigger=\{<SlidersHorizontal/, 'the sliders are not the one SlidersHorizontal button');
  const row = src('app/dashboard/(account)/people/_components/people-pinned-row.tsx');
  assert.match(row, /<AccountListTop/, 'People no longer draws the shared top');
  assert.doesNotMatch(row, /<PinnedRow\b/, 'People draws the old pinned row again');
  const gear = row.slice(row.indexOf('<MenuSettingsButton'), row.indexOf('</MenuSettingsButton>'));
  assert.match(gear, /<PeopleSettingsDoors/, 'Invite · New group · Loved ones left People’s ⚙');
  assert.match(row, /label="Invite someone"/);
  const thumb = src('app/dashboard/(account)/library/_components/memories-thumb.tsx');
  assert.match(thumb, /<AccountListTop[\s\S]*title="Memories"/, 'Memories no longer draws the shared top');
});

test('4 · the ☰ lists Home · People · Memories · Discover — the bar’s own tabs; Events and Shop left', () => {
  // 🔁 2 Dec 2026 (owner: "the sidebars did not update like how we updated the bottom navigation bars"): the small
  // icon-less doors became the bar's four rows, drawn from the bar's own list. `lib/every-rail-is-its-bar.test.ts` holds
  // the rows equal to the bar's at every seg and page.
  const shell = src('app/_components/frontdoor/front-door-shell.tsx');
  assert.doesNotMatch(shell, /data-home-door=/, 'the small doors are back beside the bar’s rows');
  assert.match(shell, /<AccountRailTabsBySeg\b/);
  assert.deepEqual(accountBarTabs({ discoverOpen: true }), ['home', 'people', 'memories', 'discover']);
});

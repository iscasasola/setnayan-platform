/**
 * home-is-the-profile.test.ts — 🏠 HOME IS THE PROFILE (owner 11 Nov 2026, "One profile page approve" — v3 of
 * `one-profile-page`, DECISION_LOG "HOME PAGE v3 APPROVED").
 *
 *   1 · The bar and the ☰ list the SAME two entries, in the SAME order: Home, then Discover.
 *   2 · Home's sections are Events · People · Shop · Memories, Shop only for an owner.
 *   3 · Every door into People or Memories lands on Home's section — the old pages forward with every parameter,
 *       and no code links the old addresses (except the matchers that light Home on the pages still under them).
 *   4 · One header: the public `/u/[slug]` draws the shared `ProfileHeader`; Home draws NO second copy of it — since the
 *       owner's 2 Dec "MY HOME SIMPLER" (answer 6) its tall head left the face for ⚙ › Profile, and the face keeps
 *       one slim name line (drawing `my_home_simpler_2026-12-02` frame 1).
 *   5 · THE PINNED ROW IS THE ONE SWITCH (owner 13 Nov 2026: "the buttons and the menu events people memories are
 *       dupes. we want them to be simple and just 1"; then 17 Nov 2026, "Yes, all 3" on the user dashboard drawing):
 *       Home passes no pill doors and no "＋ Create an event" to the header, draws no tab row, and draws the section's
 *       pinned row AT REST under the header (it stays when the top locks). Its picker carries the numbers the tabs did —
 *       People's "N asking" as the dot that waits on you.
 *   (Home's "last view" — the section and the scroll — is the shared bar's: app/_components/nav/every-tab-keeps-its-last-view.test.ts)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { AccountBottomNav } from '@/app/dashboard/(launcher)/_components/account-bottom-nav';
import { accountBarTabs } from '@/lib/account-bar';
import { stripComments } from '@/lib/strip-comments';
import {
  HOME_HREF,
  MEMORIES_HOME,
  PEOPLE_HOME,
  forwardToHome,
  homeSegHref,
  homeSegments,
  resolveHomeSeg,
} from '@/lib/home-segments';
import { DISCOVER_HREF } from '@/lib/discover-href';
import { PEOPLE_GROUPS_HREF, peopleViewHref, pickedPeopleHref } from '@/lib/people-views';
import { personHref } from '@/lib/people-person-link';

(globalThis as unknown as { React: unknown }).React = React;

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

function barLabels(): { labels: string[]; hrefs: string[] } {
  const html = renderToStaticMarkup(createElement(AccountBottomNav, { tabs: accountBarTabs({ discoverOpen: true }) }));
  const cells = [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>[\s\S]*?<span class="line-clamp-2[^"]*"[^>]*>([^<]*)<\/span>/g)];
  return { labels: cells.map((m) => m[2]!), hrefs: cells.map((m) => m[1]!.replace(/&amp;/g, '&')) };
}

/**
 * The signed-in ☰ (UNIHOME v5, owner-approved 23 Nov 2026, DECISION_LOG "UNIHOME v5 APPROVED"; drawing
 * `unihome-v5.html`): the Home row, then Home's parts as small doors, Discover the last of them, because Discover is a
 * section of Home reached by its jump icons. Signed in, there is no Discover row of its own; the one Discover row is
 * the signed-out front door, Discover's own address.
 */
test('1 · the ☰ reads the bar\'s words in the bar\'s order — Home, then People · Memories · Discover under it', () => {
  // 🔁 RE-AIMED 2 Dec 2026 (owner, "MY HOME SIMPLER: YES TO ALL 10", answers 2 and 7; drawing frame 9): the bar is
  // Home · People · Memories · Discover, and the ☰ lists the same — the Home row, then the other three as its small
  // doors, each landing where the bar's tab does. Events (Home is the list) and Shop (a row in it) left the ☰.
  const bar = barLabels();
  assert.deepEqual(bar.labels, ['Home', 'People', 'Memories', 'Discover']);
  assert.equal(bar.hrefs[0], HOME_HREF, 'the bar\'s Home is not Home');
  const fd = src('app/_components/frontdoor/front-door-shell.tsx');
  const home = fd.match(/<Link href=\{HOME_HREF\} \{\.\.\.rowProps\('events'\)\} data-home-row="">[\s\S]*?<span className="fd-label-text">([^<]+)<\/span>/);
  assert.ok(home, 'the ☰ has no Home row (a link to HOME_HREF marked data-home-row)');
  assert.equal(home[1], bar.labels[0], `the ☰'s Home row reads ${home[1]}`);
  const signedOutRow = `<Link href={DISCOVER_HREF} {...rowProps('home')}>`;
  assert.equal(fd.split(`{...rowProps('home')}`).length - 1, 1, 'the ☰ draws more than one Discover row');
  assert.ok(fd.indexOf(signedOutRow) > home.index!, 'the signed-out Discover row is not Discover\'s own door, after Home');
  const between = fd.slice(fd.indexOf('data-home-row=""', home.index!), fd.indexOf(signedOutRow));
  assert.ok(!/rowProps\(/.test(between.slice(20)), 'a full rail row sits between Home and Discover — only Home\'s doors belong there');
  const doors = [...between.matchAll(/<Link href=\{(\w+)\} className="fd-row fd-hsub" data-home-door="([a-z]+)">\s*<span className="fd-label-text">([^<]+?)<\/span>/g)];
  assert.deepEqual(doors.map((m) => m[2]), ['people', 'memories', 'discover'], 'the ☰\'s doors under Home are not the bar\'s');
  // Each door is the bar's own address for that tab, under the bar's own word.
  const want: Record<string, string> = { PEOPLE_HOME: bar.hrefs[1]!, MEMORIES_HOME: bar.hrefs[2]!, DISCOVER_HREF: bar.hrefs[3]! };
  const real: Record<string, string> = { PEOPLE_HOME, MEMORIES_HOME, DISCOVER_HREF };
  doors.forEach((m, i) => {
    assert.equal(real[m[1]!], want[m[1]!], `the ☰'s ${m[2]} door lands somewhere the bar's tab does not`);
    if (m[2] !== 'memories') assert.equal(m[3], bar.labels[i + 1], `the ☰'s ${m[2]} door reads ${m[3]}`);
  });
});

test('2 · Home\'s sections: Events · People · Shop · Memories, Shop only for an owner', () => {
  assert.deepEqual(homeSegments({ ownsShop: true }), ['events', 'people', 'shop', 'memories']);
  assert.deepEqual(homeSegments({ ownsShop: false }), ['events', 'people', 'memories']);
  assert.equal(resolveHomeSeg('shop', { ownsShop: false }), 'events', 'a non-owner reached a Shop section');
  assert.equal(resolveHomeSeg('people', { ownsShop: false }), 'people');
  assert.equal(resolveHomeSeg('nonsense', { ownsShop: true }), 'events');
  assert.equal(homeSegHref('events'), HOME_HREF, 'Events is Home itself, and keeps ?hub=1');
  const page = src('app/(hub)/dashboard/page.tsx');
  assert.match(page, /export default async function HomePage\(/, '/dashboard is no longer Home');
  // ⚖ RE-AIMED 2 Dec 2026 (simpler My Home, map card: "the tall profile head on Home, People and Memories" is removed).
  // No section is wrapped in the profile head any more: People and Memories each draw their own top.
  assert.doesNotMatch(page, /<HomeProfile\b/, 'a section is wrapped in the retired profile head again');
  assert.match(page, /if \(seg === 'people'\) \{\s*return \(\s*<PeopleSegment/, 'People no longer answers its own `?seg=`');
  assert.match(page, /if \(seg === 'memories'\) return <MemoriesSegment/, 'Memories no longer answers its own `?seg=`');
});

test('3 · the old pages forward to Home\'s sections, every parameter kept', () => {
  assert.equal(forwardToHome('people', {}), '/dashboard?seg=people');
  assert.equal(
    forwardToHome('people', { view: 'requests', error: 'fence', person: ['S89U-ABCDEFGHJK', 'x'] }),
    '/dashboard?seg=people&view=requests&error=fence&person=S89U-ABCDEFGHJK',
  );
  assert.equal(forwardToHome('memories', { tab: 'vendors' }), '/dashboard?seg=memories&tab=vendors');
  assert.equal(forwardToHome('people', { seg: 'shop', view: 'alaga' }), '/dashboard?seg=people&view=alaga', 'a stray seg= hijacked the forward');
  for (const [file, seg] of [
    ['app/dashboard/(account)/people/page.tsx', 'people'],
    ['app/dashboard/(account)/library/page.tsx', 'memories'],
  ] as const) {
    assert.match(src(file), new RegExp(`redirect\\(forwardToHome\\('${seg}', await searchParams\\)\\)`), `${file} no longer forwards to Home`);
  }
  assert.match(src('app/dashboard/(account)/samahan/page.tsx'), /redirect\(`\/dashboard\?seg=people&view=samahan/, '/dashboard/samahan no longer goes straight to Home › People › Groups');
  // The People addresses every People door asks for.
  const g = { showConnections: true, showDependents: true };
  assert.equal(PEOPLE_GROUPS_HREF, '/dashboard?seg=people&view=samahan');
  assert.match(peopleViewHref('following', g), /^\/dashboard\?seg=people&view=following$/);
  assert.equal(pickedPeopleHref('seg:memories', g), '/dashboard?seg=memories', 'the picker\'s Home group does not open Home\'s sections');
  assert.equal(personHref('S89U-ABCDEFGHJK'), '/dashboard?seg=people&person=S89U-ABCDEFGHJK');
});

/** Code that may still NAME an old address: the matchers that light Home on pages still under it, and the forwarders. */
const MAY_NAME_OLD = new Set([
  'app/_components/frontdoor/rail-active.ts',
  'app/dashboard/(account)/_components/account-rail-context.tsx',
  'app/dashboard/(account)/_components/account-focus-paths.ts',
  'app/dashboard/(launcher)/_components/account-bottom-nav.tsx',
  'lib/appearance.ts',
  'lib/stay-ratchet.navigation.ts',
  'app/dev/bar-lab/[[...path]]/page.lab.tsx',
]);

test('3b · no code links the old People or Memories address — every door lands on Home', () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(join(WEB, dir), { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.next') continue;
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(rel);
      else if (/\.tsx?$/.test(e.name) && !/\.test\.ts$|\.harness\.ts$/.test(e.name) && !MAY_NAME_OLD.has(rel)) {
        const code = stripComments(readFileSync(join(WEB, rel), 'utf8'));
        // A door is a string that STARTS with the old address and is not a page under it (`/dashboard/people/<id>`).
        for (const m of code.matchAll(/['"`](?:\$\{[A-Z_]+\})?\/dashboard\/(people|library)(?![\w/-]|\/\$\{|\/\[)/g))
          offenders.push(`${rel} → ${m[0]}`);
      }
    }
  };
  walk('app');
  walk('lib');
  walk('components');
  assert.deepEqual(offenders, [], `these still point at an old address:\n${offenders.join('\n')}`);
});

test('4 · one header: the public page draws the shared ProfileHeader; Home only its slim name line + ⚙', () => {
  const pub = src('app/u/[userSlug]/page.tsx');
  const home = src('app/dashboard/(launcher)/_components/home-profile.tsx');
  assert.match(pub, /<ProfileHeader\b/, 'the public page no longer draws the shared header');
  assert.ok(!/<header className="uprof-head"/.test(pub), 'the public page grew its own copy of the header again');
  assert.match(pub, /\$\{PROFILE_HEADER_CSS\}/, 'the public page lost the header\'s styles');
  // Owner 2 Dec 2026 (Q6): the tall head (photo, pens, @handle, address) lives in ⚙ › Profile, not on the face.
  assert.ok(!/<ProfileHeader\b|uprof-pen|data-home-pen/.test(home), 'Home draws the tall profile head (or its pens) on the face again');
  assert.match(home, /data-home-name-line=""/, 'Home lost its one name line');
  assert.match(home, /<HomeGearSheet\b/, 'the name line lost its ⚙ (My Home settings)');
});

test('5 · the pinned row is the one switch: no tabs, no big create button, the row at rest carries the numbers', () => {
  const home = src('app/dashboard/(launcher)/_components/home-profile.tsx');
  const header = home.slice(home.indexOf('data-home-name-line'), home.indexOf('data-home-username-made'));
  assert.ok(header.length > 0, 'Home lost its name line');
  assert.ok(!/\bdoors=/.test(header), 'Home passes doors to the name line again — the same four places drawn twice (owner: "dupes")');
  assert.ok(!/Create an event/.test(header), 'Home draws "＋ Create an event" in the name line again (owner 17 Nov: "＋ Event" on the row is the way in)');
  assert.ok(!/data-home-door|HomeDoorsInView|data-home-create/.test(home), 'Home grew a door row or a create button beside its pinned row again');
  assert.ok(!/<HomeTabs\b|data-home-segments/.test(home), 'Home draws a tab row again (owner 17 Nov: the tab row goes)');
  // The top draws its row AT REST, over room the header leaves at its foot — not only once the header has gone.
  const top = home.match(/<CollapsingTop\b[\s\S]*?>/)?.[0] ?? '';
  assert.match(top, /\browAtRest\b/, 'the pinned row is drawn only once the header scrolls away — at rest Home has no switch');
  assert.match(top, /rowHeight=\{TOP_ROW_H\}/);
  assert.match(home, /const TOP_ROW_H = 44;/, 'the top reserves more than the one row (the tab row came back?)');
  assert.match(home, /data-home-pin-slot=""/, 'the row lost its seat');
  assert.match(home, /className=\{hp\.rowRoom\}/, 'the header leaves no room at its foot for the row at rest');
  // The numbers: Home reads them once and hands them to the row's picker.
  assert.match(home, /\.\.\.\(asking \? \{ people: asking \} : \{\}\)/, 'People no longer carries the asking count');
  assert.match(home, /<HomeSegCountsProvider counts=\{counts\} hot=\{hot\} unread=\{unread\}>/, 'the numbers no longer reach the row\'s picker');

  const pin = src('app/dashboard/(launcher)/_components/home-pin.tsx');
  assert.match(pin, /homeSegOptions\(segs, useHomeSegCounts\(\)\)/, 'the Events row\'s picker lost the sections\' numbers');
  // The "Home" group's rule lives in a plain module (`lib/home-seg-options.ts`, 18 Nov) that the row re-exports.
  assert.match(pin, /export \{ homeSegOptions, type HomeSegOption \} from '@\/lib\/home-seg-options';/);
  assert.match(src('lib/home-seg-options.ts'), /dot: true, dotNote: `\$\{formatCount\(n\)\} \$\{word\}`/, 'a number that waits on you is no longer the picker\'s dot');
  assert.match(pin, /action \? \{ label: action\.label/, 'the row lost its one action ("＋ Event")');
  // 🔁 2 Dec 2026 (MY HOME SIMPLER, answer 8): Memories is its own page — its picker holds no Home sections any more.
  const mem = src('app/dashboard/(account)/library/_components/memories-thumb.tsx');
  assert.doesNotMatch(mem, /homeSegOptions/, 'Memories\' picker lists Home\'s sections again');
  // 🔁 Re-aimed 2 Dec 2026 (simpler My Home): the Events section's pinned row ("Events ▾ · ＋ Event") went with the full
  // board (map card: the ▾ picker is retired; "Create an event" stays, floating). The rule kept: Home always has a way
  // to start an event — now the Yours list's one main button.
  const page = src('app/(hub)/dashboard/page.tsx');
  assert.doesNotMatch(page, /<HomePinnedRow\s+seg="events"/, 'the retired Events pinned row came back on Home');
  assert.match(
    src('app/dashboard/(launcher)/_components/unihome.tsx'),
    /<ActionButton href="\/dashboard\/create-event" tone="brand" main icon=\{<Plus aria-hidden \/>\} label="Create an event"/,
    'Home no longer carries "Create an event"',
  );

  // The CollapsingTop option itself: a row at rest is live (never inert) and visible.
  const ct = src('app/_components/collapsing-top/collapsing-top.tsx');
  assert.match(ct, /if \(!e\.atRest\) \{[\s\S]*?toggleAttribute\('inert', !pinned\)/, 'a row drawn at rest is made inert until the top locks');
  assert.match(ct, /data-ct-row-at-rest="" style=\{\{ opacity: 1, pointerEvents: 'auto' \}\}/, 'a row drawn at rest is hidden until the top locks');

  const css = readFileSync(join(WEB, 'app/dashboard/(launcher)/_components/home-profile.module.css'), 'utf8');
  assert.ok(!/^\.door\b/m.test(css), 'the pill door styles came back');
  assert.ok(!/^\.tabs?\b|^\.cta\b/m.test(css), 'the tab row or the big create button\'s styles came back');
});

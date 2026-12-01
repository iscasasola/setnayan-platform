/**
 * home-gear-sheet.test.ts — ⚙ MY HOME IS THE ONE SETTINGS PLACE ON MY HOME (owner 2 Dec 2026, DECISION_LOG "MY HOME
 * SIMPLER: YES TO ALL 10" answer 6 and "MY HOME SIMPLER DRAWING APPROVED"; drawing `my_home_simpler_2026-12-02` frames
 * 1, 4 and 5).
 *
 *   1 · The sheet's sections are Profile · Shops · Your story, in that order, and every row lands somewhere real.
 *   2 · Honest states: no @handle → "Choose your @handle"; a refused shops read says so (never "no shops"); a draft or
 *       an account at the cap is never offered "Create your own shop" — the photo sheet's own gate.
 *   3 · The name line: the name, the title in the shipped serif, "N planning · N invited" (a refused count says so,
 *       never 0), then the caller's Show & sort, then ONE ⚙ — the house `MenuSettingsButton`, menu `myhome`.
 *   4 · The old ⚙ beside the name is gone from Home's face, and nothing the photo sheet holds (Billing, Appearance,
 *       Help, Show me around, Sign out, other accounts) is copied into the ⚙ — nothing lives in two places.
 *
 * Sabotage (2 Dec 2026, each run and reverted): `<HomeGearSheet` dropped from the name line → 3 red; a "Billing" row
 * added to `homeGearSections` → 4 red; `shopsMeasured === false` treated as no shops → 2 red; `canOpenShop` ignored → 2 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React, { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { HOME_GEAR_HANDLE_HREF, HOME_GEAR_OPEN_SHOP_HREF, HOME_GEAR_PROFILE_HREF, HOME_STORY_DOORS, homeGearSections, homeNameCounts, type HomeGearShops } from '@/lib/home-gear';
import { SETTINGS_ENTRY } from '@/lib/menu-settings';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request.endsWith('.css')) {
      // A CSS module reads back its own class names (`hp.title` → "title"), so the markup can be checked by class.
      const mod: Record<string, unknown> = new Proxy({}, { get: (_t, k) => (k === 'default' ? mod : k === '__esModule' ? false : typeof k === 'string' ? k : undefined) });
      return mod;
    }
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}

const HERE = dirname(fileURLToPath(import.meta.url));
const src = (name: string) => stripComments(readFileSync(join(HERE, name), 'utf8'));

const shop = { id: 'v1', name: 'SetnaProd', logoUrl: null, publicHref: '/setnaprod', owned: true };
const shops = (over: Partial<HomeGearShops['context']> = {}, extra: Partial<HomeGearShops> = {}): HomeGearShops => ({
  isAnonymous: false,
  shopsMeasured: true,
  context: { hasVendor: true, vendorName: 'SetnaProd', isAdmin: false, canOpenShop: false, shops: [shop], ...over },
  ...extra,
});

test('1 · Profile · Shops · Your story, in order, and every row lands', () => {
  const s = homeGearSections({ handle: { slug: 'iscasasolaii', publicOn: true }, publicAddress: 'setnayan.com', shops: shops() });
  assert.deepEqual(s.map((x) => x.title), ['Profile', 'Shops', 'Your story']);
  const rows = s.flatMap((x) => x.rows);
  assert.deepEqual(rows.map((r) => r.key), ['me', 'public-page', 'shop:v1', 'untold', 'told']);
  for (const r of rows) assert.match(r.href, /^\//, `${r.key} lands nowhere (${r.href})`);
  const by = new Map(rows.map((r) => [r.key, r]));
  assert.equal(by.get('me')!.href, HOME_GEAR_PROFILE_HREF, 'Profile does not open the profile editor');
  assert.equal(by.get('me')!.line, '@iscasasolaii · photo, frame, name');
  assert.equal(by.get('me')!.end, 'pen');
  assert.match(by.get('public-page')!.line, /^setnayan\.com\/(u\/)?iscasasolaii$/);
  assert.equal(by.get('shop:v1')!.title, 'View your shop page');
  assert.equal(by.get('shop:v1')!.href, '/setnaprod');
  assert.equal(by.get('shop:v1')!.end, 'external');
  assert.equal(by.get('untold')!.href, HOME_STORY_DOORS.untold);
  assert.equal(by.get('told')!.href, HOME_STORY_DOORS.told);
  // A caller may move the story doors (the list that replaces `?seg=events`).
  const moved = homeGearSections({ handle: { slug: 'x', publicOn: true }, publicAddress: 'setnayan.com', storyDoors: { untold: '/a', told: '/b' } });
  assert.deepEqual(moved.at(-1)!.rows.map((r) => r.href), ['/a', '/b']);
});

test('2 · honest states: no handle, a refused shops read, the open-shop gate', () => {
  const none = homeGearSections({ handle: { slug: null, publicOn: null }, publicAddress: 'setnayan.com' });
  const pub = none[0]!.rows[1]!;
  assert.equal(pub.line, 'Choose your @handle');
  assert.equal(pub.href, HOME_GEAR_HANDLE_HREF);
  assert.equal(none[0]!.rows[0]!.line, 'Photo, frame, name');
  assert.ok(!none.some((x) => x.key === 'shops'), 'no shops handed → the section is not drawn (the photo sheet keeps them)');
  assert.match(homeGearSections({ handle: { slug: 'x', publicOn: false }, publicAddress: 'setnayan.com' })[0]!.rows[1]!.line, / · off$/);

  const refused = homeGearSections({ handle: { slug: 'x', publicOn: true }, publicAddress: 'setnayan.com', shops: shops({ shops: [] }, { shopsMeasured: false }) });
  const sec = refused.find((x) => x.key === 'shops');
  assert.ok(sec?.unread, 'a refused shops read is drawn as no section — it reads as "you have no shop"');
  assert.deepEqual(sec!.rows, []);

  const open = homeGearSections({ handle: { slug: 'x', publicOn: true }, publicAddress: 'setnayan.com', shops: shops({ shops: [], canOpenShop: true }) });
  assert.deepEqual(open.find((x) => x.key === 'shops')!.rows.map((r) => r.href), [HOME_GEAR_OPEN_SHOP_HREF]);
  const draft = homeGearSections({ handle: { slug: 'x', publicOn: true }, publicAddress: 'setnayan.com', shops: shops({ shops: [], canOpenShop: true }, { isAnonymous: true }) });
  assert.ok(!draft.some((x) => x.key === 'shops'), 'a draft account is offered "Create your own shop"');
  const capped = homeGearSections({ handle: { slug: 'x', publicOn: true }, publicAddress: 'setnayan.com', shops: shops({ shops: [], canOpenShop: false }) });
  assert.ok(!capped.some((x) => x.key === 'shops'), 'an account at the cap is offered "Create your own shop"');

  assert.deepEqual(homeNameCounts({ planning: 3, invited: 1 }), ['3 planning', '1 invited']);
  assert.deepEqual(homeNameCounts({}), []);
  const unread = homeNameCounts({ planning: null, invited: 0 });
  assert.ok(!/^0 planning/.test(unread[0]!) && /couldn’t/.test(unread[0]!), 'a refused planning count reads as a number');
  assert.equal(unread[1], '0 invited');
});

test('3 · the name line: name, serif title, counts, Show & sort, then ONE house ⚙', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { HomeProfile } = await import('./home-profile');
  const html = renderToStaticMarkup(
    createElement(HomeProfile, {
      seg: 'events',
      segs: ['events', 'people'],
      me: { displayName: 'Ice Casasola', email: 'a@b.c', photoUrl: null, photoFrame: null },
      handle: { slug: 'iscasasolaii', publicOn: true },
      eventCount: 3,
      asking: null,
      cardCount: null,
      planning: 3,
      invited: 1,
      sortSlot: createElement('button', { type: 'button', 'data-sort': '' }, 'Show & sort'),
      pinRow: false,
    } as Omit<React.ComponentProps<typeof HomeProfile>, 'children'> as React.ComponentProps<typeof HomeProfile>,
    createElement('p', null, 'list')),
  );
  const line = html.slice(html.indexOf('data-home-name-line'));
  const at = (re: RegExp) => line.search(re);
  assert.ok(at(/data-home-name=""[^>]*>Ice Casasola</) > 0, 'the name is not on the line');
  assert.ok(at(/>Yours</) > 0, 'the title is not "Yours"');
  assert.ok(at(/data-home-counts=""[^>]*>3 planning · 1 invited</) > 0, 'the counts are not "3 planning · 1 invited"');
  assert.ok(at(/data-sort=""/) > at(/>Yours</), 'Show & sort is not after the title');
  assert.ok(at(/data-menu-settings="myhome"/) > at(/data-sort=""/), 'the ⚙ is not at the right end, after Show & sort');
  assert.equal([...html.matchAll(/data-menu-settings="/g)].length, 1, 'the line draws more than one ⚙');
  assert.match(html, new RegExp(`aria-label="${SETTINGS_ENTRY.myhome.sheet}"`));
  assert.match(html, /data-first-row=""/, 'the ⚙ is not in a row marked as the first row');
  assert.doesNotMatch(html, /data-home-pin-slot/, 'pinRow={false} still draws an empty pinned-row seat');

  const css = readFileSync(join(HERE, 'home-profile.module.css'), 'utf8');
  assert.match(css.match(/\n\.title \{([^}]*)\}/)?.[1] ?? '', /font-family: var\(--font-editorial-display\)/, 'the title is not in the shipped serif');
  assert.equal(SETTINGS_ENTRY.myhome.live, true);
});

test('4 · the old ⚙ beside the name is gone; nothing behind the photo is copied into the ⚙', () => {
  const home = src('home-profile.tsx');
  assert.doesNotMatch(home, /<AccountSwitcher\b|trigger="gear"/, 'Home\'s name line opens the account sheet again (the near-copy the owner retired)');
  assert.doesNotMatch(home, /<ProfileHeader\b/, 'the tall head is back on the face — it lives in ⚙ › Profile');
  const all = homeGearSections({
    handle: { slug: 'x', publicOn: true },
    publicAddress: 'setnayan.com',
    shops: shops({ canOpenShop: true }),
  }).flatMap((s) => [s.title, ...s.rows.map((r) => `${r.title} ${r.href}`)]);
  for (const photoOnly of [/billing/i, /appearance/i, /\bhelp\b/i, /show me around/i, /sign out/i, /switch/i, /add another account/i]) {
    assert.ok(!all.some((w) => photoOnly.test(w)), `${photoOnly} is in the ⚙ too — it lives behind the photo (frame 5) only`);
  }
  const sheet = src('home-gear-sheet.tsx');
  assert.match(sheet, /<MenuSettingsButton menu="myhome"/, 'the ⚙ is not the house MenuSettingsButton');
  assert.doesNotMatch(sheet, /aria-modal|<Sheet\b/, 'the ⚙ draws a hand-rolled sheet');
});

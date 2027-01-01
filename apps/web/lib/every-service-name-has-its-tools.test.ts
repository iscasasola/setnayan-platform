/**
 * EVERY NAME A SHOP'S SERVICE CAN BE SAVED UNDER GIVES A PAGE KIND AND ITS TOOLS (31 Dec 2026).
 *
 * Sign-up writes the coarse category and the service, Settings writes the service, a card carries either. The Hub reads
 * tiles. When nobody translated the shop's side, a photographer's, a band's or a host's Hub started with no tool.
 * A new category or service without an answer here turns this red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VENDOR_CATEGORIES } from './vendors';
import { TAXONOMY_MAP, TILE_PARENT, type WeddingTile } from './taxonomy';
import { tilesForVendorCategories, tilesOfServiceNames } from './vendor-category-taxonomy';
import { familiesForServices, resolveModules, type DayOfFamily } from './vendor-dayof-modules';
import { resolveDayOfConsoleKind, type DayOfConsoleKind } from './vendor-day-of';
import { vendorCategoryForLeaf } from './vendor-packages';
import { BRANCH_TO_VENDOR_CATEGORY } from './vendor-branch-category';

const NAMES = [...new Set<string>([...VENDOR_CATEGORIES, ...Object.keys(TAXONOMY_MAP), ...Object.keys(TILE_PARENT)])];

/** The tools each kind of work starts with, at least. */
const AT_LEAST: Record<DayOfFamily, readonly string[]> = {
  coordinate: ['run_of_show', 'pax_headcount', 'issues_log'],
  capture: ['run_of_show', 'shot_list', 'review_qr'],
  serve: ['run_of_show', 'pax_headcount', 'review_qr'],
  perform: ['run_of_show', 'review_qr'],
  setup: ['run_of_show', 'delivery_handover', 'review_qr'],
};

/** No tile of their own, on purpose: they start with the room-setting tools. */
const NO_TILE = ['officiant', 'church_fees', 'security', 'misc'];

/** The kinds of work that have a page of their own; every other name opens the general page on purpose. */
const PAGE_OF_TILE: Partial<Record<string, DayOfConsoleKind>> = {
  coordinator: 'coordinator',
  photo_video: 'photo', editorial: 'photo', livestream: 'photo',
  catering: 'caterer', cake: 'caterer', stations: 'caterer',
  live_band: 'band', dj: 'band',
};

const on = (services: readonly string[], event: readonly string[] | null) =>
  resolveModules(services, tilesForVendorCategories(event), null).filter((m) => m.enabled).map((m) => m.id as string);

test('every name is known, or stands on the short list without a tile', () => {
  const lost = NAMES.filter((n) => familiesForServices([n]).size === 0);
  assert.deepEqual(lost.sort(), [...NO_TILE].sort());
});

test('every name starts with at least the tools of its kind, booked under itself', () => {
  for (const n of NAMES) {
    const families = familiesForServices([n]);
    const want = families.size > 0 ? [...families].flatMap((f) => AT_LEAST[f]) : AT_LEAST.setup;
    for (const event of [null, [n]]) {
      const got = on([n], event);
      for (const id of want) assert.ok(got.includes(id), `${n}: starts without ${id}`);
    }
  }
});

test('every name opens the page of its kind, or the general one on purpose', () => {
  for (const n of NAMES) {
    const own = tilesOfServiceNames([n]).map((t) => PAGE_OF_TILE[t]).find(Boolean);
    const got = resolveDayOfConsoleKind([n]);
    // The music list knows some singers and players by name, whatever tile they are filed under.
    if (!own && got === 'band') continue;
    assert.equal(got, own ?? 'general', n);
  }
});

test('a shop from sign-up, and one kept in Settings alone, get their kind on an event booked under either name', () => {
  const tax = { tileCoarseCategory: BRANCH_TO_VENDOR_CATEGORY } as unknown as Parameters<typeof vendorCategoryForLeaf>[2];
  for (const [leaf, entry] of Object.entries(TAXONOMY_MAP)) {
    const coarse = vendorCategoryForLeaf(leaf, entry.tile, tax);
    const kind = [...familiesForServices([leaf])][0]!;
    for (const id of AT_LEAST[kind]) {
      assert.ok(on([coarse, leaf], [leaf]).includes(id), `${coarse} + ${leaf}, booked as ${leaf}: no ${id}`);
      assert.ok(on([leaf], [leaf]).includes(id), `${leaf} alone: no ${id}`);
    }
    for (const event of [[coarse], [coarse, leaf]]) assert.ok(on([leaf], event).length >= 4, `${leaf} booked as ${event.join(' + ')}: fewer than four tools`);
  }
  assert.ok(on(['photographer', 'photography'], ['photographer']).includes('shot_list'));
});

test('a service the shop offers but isn’t booked for gives no tool here', () => {
  assert.ok(!on(['photographer', 'photography', 'florist'], ['florist']).includes('shot_list'));
  assert.ok(on(['photographer', 'photography', 'florist'], ['photographer']).includes('shot_list'));
});

test('a saved list stands as saved, also an empty one', () => {
  const names = ['photographer', 'photography'];
  assert.deepEqual(resolveModules(names, null, []).filter((m) => m.enabled), []);
  assert.deepEqual(resolveModules(names, null, ['issues_log']).filter((m) => m.enabled).map((m) => m.id), ['issues_log']);
});

test('every tile keeps its own name', () => {
  for (const t of Object.keys(TILE_PARENT) as WeddingTile[]) if (t !== 'av_production' as WeddingTile) assert.deepEqual(tilesOfServiceNames([t]).slice(0, 1), [t]);
});

test('a list or a role that could not be read is said, never answered with somebody else’s name or silence', () => {
  const day = (p: string) => readFileSync(new URL(`../app/vendor-dashboard/on-the-day/${p}`, import.meta.url), 'utf8');
  assert.match(day('page.tsx'), /dayPart === 'unread' \? 'We couldn’t load your role just now\. Reload to change these\.' : TOOLS_ARE_CHOSEN_BY/);
  assert.match(day('actions.ts'), /if \(reach === 'unread'\) return \{ ok: false, error: ROLE_NOT_READ_NOTHING_SAVED \};\n  if \(reach !== 'change'\) return/);
  assert.match(day('live/[eventId]/page.tsx'), /toolsUnread=\{savedTools\.state === 'unread'\}/);
  assert.match(day('live/[eventId]/_components/event-day-body.tsx'), /\{toolsUnread \? \(\s*<ReadFailedNote mark="tools">/);
  assert.match(day('live/[eventId]/page.tsx'), /noTools=\{modules\.length === 0\}/);
  // Somebody who only looks, with nothing on but tools for working with, reads that and never an empty heading.
  assert.match(day('live/[eventId]/page.tsx'), /workToolsOnly=\{look && modules\.length > 0 && modules\.every\(\(m\) => workOnly\(m\.id\)\)\}/);
});

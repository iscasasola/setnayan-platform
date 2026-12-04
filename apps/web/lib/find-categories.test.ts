/**
 * Categories made small on Find (owner 3 Dec 2026, "Yes, add it" · "Merge to 8"; drawing
 * `prototypes/suppliers_simplest_2026-12-02/` S1 · S13 · S14 · S15).
 *
 * Pins: the 8 display folders in the owner's words and order, every shipped category in exactly one; Still need
 * is at most 6, never a booked category, none at all when what is booked could not be read, most usual first; a word
 * finds its category through the admin's search words; the fits line; and the page reads the ONE scope.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildFindList, FIND_GROUP_OF_TILE, FIND_GROUP_ORDER, findGroupLabel } from './supplier-find';
import { categoriesForWord, findCategoryModelOf, fitsLineOf, STILL_NEED_MAX, allCategoriesOf } from './find-categories';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');
const src = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

const tiles = (keys: string[]) => keys.map((tile) => ({ tile, label: tile.replace(/_/g, ' ') })) as never;
const FOLDERS = [
  { tiles: tiles(['reception', 'catering', 'cake', 'photo_video', 'hmua', 'florist', 'live_band', 'dj', 'printing', 'bridal_car']) },
];

const model = (opts: { booked?: Set<string> | null; counts?: Map<string, number>; measured?: boolean } = {}) =>
  findCategoryModelOf({
    list: buildFindList({
      folders: FOLDERS,
      eventType: 'wedding',
      solemn: false,
      booked: opts.booked === undefined ? new Set(['reception']) : opts.booked,
      counts: opts.counts ?? new Map([['reception', 30], ['catering', 41], ['cake', 8], ['photo_video', 23], ['hmua', 21], ['florist', 11], ['live_band', 5], ['dj', 9], ['printing', 2], ['bridal_car', 0]]),
    }),
    usual: ['photo_video', 'catering', 'reception', 'hmua'],
    wordsByTile: new Map([['florist', ['bulaklak', 'flowers']], ['catering', ['lechon']]]),
    bookedMeasured: opts.measured ?? true,
    fits: 'Showing what fits a Catholic wedding',
  });

test('S13 · the 8 display folders, in the owner’s words and order — and every shipped category sits in exactly one', () => {
  const wedding = FIND_GROUP_ORDER.filter((id) => id !== 'farewell').map((id) => findGroupLabel(id, { solemn: false }));
  assert.deepEqual(wedding, ['Venue & church', 'Food & drinks', 'Photo & video', 'Your look', 'Styling & flowers', 'Program & people', 'Cards & gifts', 'Rides & more']);
  // A Record over WeddingTile: tsc already refuses a missing tile; here every value is a folder that is drawn.
  for (const [tile, id] of Object.entries(FIND_GROUP_OF_TILE)) assert.ok(FIND_GROUP_ORDER.includes(id), `${tile} sits in a folder nobody draws`);
});

test('S1 · Still need: at most 6, never booked, never a known 0, most usual first', () => {
  const m = model();
  const keys = m.stillNeed.map((c) => c.tile);
  assert.ok(keys.length <= STILL_NEED_MAX);
  assert.equal(keys.length, STILL_NEED_MAX);
  assert.ok(!keys.includes('reception'), 'a booked category is still needed');
  assert.ok(!keys.includes('bridal_car'), 'a category with no suppliers is offered as a chip');
  assert.deepEqual(keys.slice(0, 3), ['photo_video', 'catering', 'hmua'], 'the usual ones do not lead');
  assert.deepEqual(keys.slice(3), ['florist', 'dj', 'cake'], 'after the usual, more suppliers first');
});

test('S1 · a refused booked read offers no Still need chips — never "everything is still needed"', () => {
  assert.deepEqual(model({ booked: null, measured: false }).stillNeed, []);
  // The flag is the authority: a refused read says so even when some rows happen to carry booked marks.
  assert.deepEqual(model({ measured: false }).stillNeed, []);
});

test('S14 · a folder counts its categories, and a booked category says so', () => {
  const m = model();
  const venue = m.folders.find((f) => f.id === 'venue_church')!;
  assert.equal(venue.count, venue.categories.length);
  assert.equal(venue.categories.find((c) => c.tile === 'reception')?.booked, true);
  assert.equal(allCategoriesOf(m).length, 10);
});

test('S15 · a word finds its category through the search words; a name still matches', () => {
  const all = allCategoriesOf(model());
  assert.deepEqual(categoriesForWord(all, 'bulaklak').map((c) => c.tile), ['florist']);
  assert.deepEqual(categoriesForWord(all, 'lechon').map((c) => c.tile), ['catering']);
  assert.equal(categoriesForWord(all, 'florist')[0]?.tile, 'florist');
  assert.deepEqual(categoriesForWord(all, 'zzzz'), []);
});

test('S13 · the fits line names the ceremony, and says it plainly when there is none', () => {
  assert.equal(fitsLineOf({ eventType: 'wedding', ceremonyType: 'catholic', typeLabel: null }), 'Showing what fits a Catholic wedding');
  assert.equal(fitsLineOf({ eventType: 'wedding', ceremonyType: 'inc', typeLabel: null }), 'Showing what fits an INC wedding');
  assert.equal(fitsLineOf({ eventType: 'wedding', ceremonyType: null, typeLabel: null }), 'Showing what fits your wedding');
  assert.equal(fitsLineOf({ eventType: 'birthday', ceremonyType: null, typeLabel: 'Celebration' }), 'Showing what fits your celebration');
});

test('wiring · the page reads the ONE scope and the admin’s reviewed words; Find draws the chips and the sheet', () => {
  const server = src('lib/find-categories.server.ts');
  assert.match(server, /buildFindList\(\{ folders: args\.folders/, 'the categories are not the Find list’s own');
  assert.match(server, /reviewedAliasesByLiveTrade\(aliasRows, forwards/, 'the words are not the admin’s reviewed search words');
  assert.match(server, /fetchVendorCountsByService\(args\.admin\)/, 'the counts are not the one Find count');
  const page = src('app/dashboard/[eventId]/vendors/page.tsx');
  assert.match(page, /readFindCategories\(\{[\s\S]{0,120}folders: shortlistFolders/, 'the page hands in a scope of its own');
  assert.match(page, /categories=\{await findCategoriesRead\}/, 'Find is not handed the categories');
  const grid = src('app/dashboard/[eventId]/vendors/_components/find-grid.tsx');
  assert.match(grid, /<CategoriesButton model=\{categories\}/, 'All categories ▾ does not open the folders');
  assert.match(grid, /chips=\{categories\.stillNeed\}/, 'Still need chips are not drawn');
  assert.match(grid, /<WordChips model=\{categories\} query=\{query\}/, 'a typed word does not offer its category');
  assert.doesNotMatch(grid, /<PickMenu/, 'the long category dropdown is back');
});

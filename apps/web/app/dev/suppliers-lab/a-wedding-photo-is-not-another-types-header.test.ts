/**
 * a-wedding-photo-is-not-another-types-header.test.ts — owner 2026-12-27, verbatim: *"fix the wedding-looking photos on
 * non-wedding tiles"*.
 *
 * Find's group headers wear a category's photo (`pickFindHeaderPhotos`). A birthday's "Popular" header wore the Cake
 * category's tiered wedding cake, and its venues sat under "Venue & church". Now a non-wedding header never wears a
 * photo that shows a wedding (`findHeaderPhotosFor`), and a venues group with no church is "Venues".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildShortlistFolders } from '@/lib/shortlist-taxonomy';
import { buildFindList, findGroupLabel, pickFindHeaderPhotos } from '@/lib/supplier-find';
import { WEDDING_SCENE_CATEGORY_PHOTOS, findHeaderPhotosFor } from '@/lib/wedding-scene-photos';
import { LAB_SEED_CATEGORY_PHOTOS } from './seed-photos';
import { labScopedTaxonomy } from './category-scope';

const listFor = (eventType: string) =>
  buildFindList({
    folders: buildShortlistFolders({ vendorRows: [], eventType, faithSet: new Set(), taxonomy: labScopedTaxonomy(), eventId: 'e' }),
    eventType,
    solemn: false,
    booked: new Set(),
  });
const headersFor = (eventType: string) => {
  const refs = pickFindHeaderPhotos(listFor(eventType), findHeaderPhotosFor(eventType, LAB_SEED_CATEGORY_PHOTOS));
  return [refs.popular, ...Object.values(refs.groups)].filter((r): r is string => !!r);
};

test('every listed wedding scene is a real seed photo', () => {
  const seeds = new Set(Object.values(LAB_SEED_CATEGORY_PHOTOS));
  const stale = [...WEDDING_SCENE_CATEGORY_PHOTOS].filter((p) => !seeds.has(p));
  assert.deepEqual(stale, []);
  assert.ok(WEDDING_SCENE_CATEGORY_PHOTOS.has(LAB_SEED_CATEGORY_PHOTOS.cake!), 'the tiered wedding cake');
});

test('no non-wedding header wears a wedding scene; a wedding keeps every photo', () => {
  for (const type of ['birthday', 'debut', 'christening', 'corporate', 'gender_reveal', 'wake']) {
    const worn = headersFor(type).filter((p) => WEDDING_SCENE_CATEGORY_PHOTOS.has(p));
    assert.deepEqual(worn, [], `${type} wears ${worn.join(', ')}`);
    assert.ok(headersFor(type).length > 0 || type === 'wake', `${type} lost every header photo`);
  }
  assert.equal(findHeaderPhotosFor('wedding', LAB_SEED_CATEGORY_PHOTOS), LAB_SEED_CATEGORY_PHOTOS);
  assert.equal(findHeaderPhotosFor(null, LAB_SEED_CATEGORY_PHOTOS), LAB_SEED_CATEGORY_PHOTOS);
  // A photo the owner uploads in its place is a new path — never skipped.
  assert.equal(findHeaderPhotosFor('birthday', { cake: '/uploads/our-own-cake.webp' }).cake, '/uploads/our-own-cake.webp');
});

test('"Venue & church" only holds a church; a birthday\'s venues are "Venues"', () => {
  const label = (type: string) => listFor(type).groups.find((g) => g.id === 'venue_church')?.label;
  assert.equal(label('wedding'), 'Venue & church');
  assert.equal(label('christening'), 'Venue & church');
  assert.equal(label('birthday'), 'Venues');
  assert.equal(findGroupLabel('venue_church', { solemn: false }), 'Venue & church');
});

test('wired: the Find read hands the event type to the photo choice', () => {
  const src = readFileSync(join(__dirname, '..', '..', '..', 'lib', 'supplier-find-read.ts'), 'utf8');
  assert.match(src, /pickFindHeaderPhotos\(list, findHeaderPhotosFor\(eventType, taxonomy\.categoryPhotos\)\)/);
});

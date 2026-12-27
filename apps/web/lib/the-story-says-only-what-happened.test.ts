/**
 * THE STORY SAYS ONLY WHAT HAPPENED — five untruths found on the first real wedding's Post Event page (Dec 2026):
 * suppliers nobody booked, a September test as the replay, "nothing was shot" beside fifteen photos, a clip drawn as a
 * broken picture, and "1105 Metro Manila" for a city.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { cityFromAddress } from '@/lib/city-from-address';
import { withEmbeddedPayments } from '@/lib/booked-by-payment';
import { isBookedStatus } from '@/lib/booked-status';
import { capturedOnTheDay, storyDayWindow } from '@/lib/story-day-window';
import { stripComments } from '@/lib/strip-comments';
import { buildStoryIndex } from '@/lib/story-index';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (path: string) => stripComments(readFileSync(join(WEB, path), 'utf8'));
const DATA = code('app/[slug]/_components/editorial/data.ts');

test('the city is the city, not the province line', () => {
  const cases: Array<[string, string | null]> = [
    ['Sola corner Lux Drives, Vertis North, Diliman, Quezon City, 1105 Metro Manila, P', 'Quezon City'],
    ['221 Tandang Sora Ave, Tandang Sora, Quezon City, 1116 Metro Manila', 'Quezon City'],
    ['Ayala Ave, Makati, 1200 Metro Manila, Philippines', 'Makati'],
    ['Makati, Metro Manila', 'Makati'],
    ['Km 58 Aguinaldo Highway, Silang, 4118 Cavite, Philippines', 'Silang'],
    ['12 Session Road, Baguio, Philippines', 'Baguio'],
    ['Tagaytay', null],
    ['', null],
  ];
  for (const [address, city] of cases) assert.equal(cityFromAddress(address), city, address);
  assert.equal(cityFromAddress(null), null);
});

test('every page reads the city through the one helper', () => {
  for (const f of ['lib/recap-vendor.ts', 'lib/realstories-vendor.ts', 'lib/showcase-db.ts']) {
    assert.match(code(f), /cityFromAddress\(venueAddress\)/, f);
  }
  assert.match(DATA, /cityFromAddress\(venueAddress\)/);
});

test('a supplier still being considered is not credited; a paid hand-added one is', () => {
  const row = (vendor_id: string, status: string, paid = false) => ({
    vendor_id, status, marketplace_vendor_id: null, manual_vendor_id: 'm', vendor_payments: paid ? [{ payment_refused_at: null }] : [],
  });
  const credited = withEmbeddedPayments([
    row('considering', 'considering'), row('shortlisted', 'shortlisted'), row('booked', 'contracted'),
    row('done', 'delivered'), row('paid', 'considering', true),
  ]).filter((r) => isBookedStatus(r.status)).map((r) => r.vendor_id);
  assert.deepEqual(credited, ['booked', 'done', 'paid']);
  assert.match(DATA, /const rows = withEmbeddedPayments\([^;]*\.filter\(\(r\) => isBookedStatus\(r\.status\)\)/);
});

test('a rehearsal months before is not the replay; a stream begun on the day is, even past midnight', () => {
  const day = storyDayWindow('2026-12-18', null);
  assert.equal(capturedOnTheDay('2026-09-02T06:45:45Z', day), false);
  assert.equal(capturedOnTheDay('2026-12-18T14:30:00Z', day), true); // 10:30 PM in Manila
  assert.match(DATA, /capturedOnTheDay\(asString\(r\.went_live_at\) \?\? asString\(r\.scheduled_start_at\) \?\? asString\(r\.ended_at\), dayWindow\)/);
});

test('a clip never becomes a Memory lane tile', () => {
  const wall = code('lib/live-wall.ts');
  const source = /export function isVideoKey\(ref: string\): boolean \{\s*return (\/.*\/i)\.test\(ref\);/.exec(wall)?.[1];
  assert.ok(source, 'isVideoKey is gone from lib/live-wall.ts');
  const video = new RegExp(source.slice(1, -2), 'i');
  assert.equal(video.test('r2://m/papic/guest/a/cap-clip_web-a2aa.mp4'), true);
  assert.equal(video.test('r2://m/papic/guest/a/cap-raw.MOV'), true);
  assert.equal(video.test('r2://m/papic/guest/a/cap-display.wallsafe-179.jpg'), false);
  assert.match(wall, /async function rowToTile\([^)]*\)[^{]*\{\s*if \(isVideoKey\(row\.wall_safe_r2_key\)\) return null;/);
});

const index = (wall: string[], wallActive = true, photosExist?: boolean) =>
  buildStoryIndex({
    guestOpen: true, anchors: [], windowMs: 60_000, captures: [], voices: [], asked: [], letters: [], team: [], films: [],
    wall: wall.map((url) => ({ url })), wallActive, room: { tables: [], seatsAssigned: 0 }, palette: [], madeWith: [],
    numbers: [], captureCount: null, photosExist, words: { host: 'couple', occasion: 'wedding' },
  } as unknown as Parameters<typeof buildStoryIndex>[0]).find((t) => t.key === 'captures')?.empty;

test('an empty captures list says which: on Memory lane, not shared, or none', () => {
  assert.equal(index(['a.jpg']), 'The photos from the day are on Memory lane.');
  assert.equal(index([]), 'No shared photos yet.');
  assert.equal(index(['a.jpg'], false), 'No shared photos yet.');
  assert.equal(index([], true, true), 'No shared photos yet.', 'photos nobody has shared');
  assert.equal(index([], true, false), 'No photos yet.', 'none at all');
});

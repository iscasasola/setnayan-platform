import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveModules } from './vendor-dayof-modules';
import { serviceToolsOf } from './shop-services-summary';
import { bookedForOf } from './vendor-event-roles';
import { desksForBooking } from './vendor-specialization-gate';

/** What a host's Hub starts with, before the shop chose its own tools. */
const SONGS = ['setlist', 'set_list'];
const start = (services: string[], tiles: string[] | null = null) => resolveModules(services, tiles).filter((m) => m.enabled).map((m) => m.id as string);

test('1 · a host starts with the run, the rehearsal and the mics, not with songs', () => {
  const host = start(['host_emcee'], ['host_emcee']);
  assert.deepEqual(host, ['run_of_show', 'delivery_handover', 'review_qr', 'live_reviews', 'tech_rider', 'rehearsal_and_cues']);
  // The songs are still there to switch on.
  const offered = resolveModules(['host_emcee'], ['host_emcee']).map((m) => m.id as string);
  for (const id of SONGS) assert.ok(offered.includes(id), id);
});

test('2 · host AND band keeps the songs; a band is as it was', () => {
  const both = start(['host_emcee', 'live_band'], ['host_emcee', 'live_band']);
  for (const id of [...SONGS, 'rehearsal_and_cues']) assert.ok(both.includes(id), id);
  const band = start(['live_band'], ['live_band']);
  for (const id of SONGS) assert.ok(band.includes(id), id);
  assert.ok(!band.includes('rehearsal_and_cues'));
  // It is what they are booked for HERE that counts.
  const hostHere = start(['host_emcee', 'live_band'], ['host_emcee']);
  for (const id of SONGS) assert.ok(!hostHere.includes(id), id);
});

test('3 · a list the shop saved stays exactly as saved', () => {
  assert.deepEqual(resolveModules(['host_emcee'], ['host_emcee'], ['setlist', 'set_list']).filter((m) => m.enabled).map((m) => m.id as string), SONGS);
  assert.deepEqual(resolveModules(['host_emcee'], ['host_emcee'], []).filter((m) => m.enabled), []);
});

test('4 · the Shop’s own list of services names the same tools as the Hub', () => {
  const { tools } = serviceToolsOf(['host_emcee']);
  assert.ok(tools.includes('Rehearsal & cues') && !tools.includes('Song bank') && !tools.includes('Set list'));
});

test('5 · filed under "Other" with the band named, the guests’ button follows the desk', () => {
  const services = ['host_emcee', 'band_dj'];
  const read = (serviceCategories: string[] | 'unread') => desksForBooking(services, bookedForOf({ categories: ['misc'], serviceCategories }));
  assert.deepEqual(read(['band_dj']).sets, ['song_desk']);
  assert.deepEqual(read(['host_emcee']).sets, ['stage_script']);
  assert.deepEqual(read([]).sets, []);
  assert.equal(read('unread').none, 'booking_unread');
});

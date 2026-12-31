/**
 * Event Crew open the days they were given, and the page says who switches a day on. Every list of the shop's days asks
 * once, in `fetchVendorRoomEventsDetailed`; a read past the row rules asks `onlyMyCrewDays` first.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CREW_DAY_NOT_GIVEN, CREW_NO_DAY_AHEAD, CREW_NO_DAY_YET } from '@/lib/crew-days';

const Mod = require('node:module');
const load = Mod._load;
Mod._load = function (request: string, ...rest: unknown[]) {
  return request === 'server-only' ? {} : load.call(this, request, ...rest);
};
const { notBookedWords, onlyMyCrewDays, readCrewDaysOf } = require('@/lib/crew-days.server') as typeof import('@/lib/crew-days.server');

const SHOP = 'shop-1';
type Answer = { data: unknown; error: { code?: string; message: string } | null };
const client = (duty: Answer, given: Answer = { data: [], error: null }) =>
  ({ rpc: async (fn: string) => (fn === 'current_vendor_duty_ids' ? duty : given) }) as unknown as SupabaseClient;
const said = (data: unknown): Answer => ({ data, error: null });
const failed: Answer = { data: null, error: { message: 'no answer' } };
const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('everybody but Event Crew has every day; Event Crew the ones they were given', async () => {
  assert.equal(await readCrewDaysOf(client(said([])), SHOP), 'all');
  assert.equal(await readCrewDaysOf(client(said(['another-shop'])), SHOP), 'all');
  assert.deepEqual(await readCrewDaysOf(client(said([SHOP]), said(['e1'])), SHOP), new Set(['e1']));
  assert.deepEqual(await onlyMyCrewDays(client(said([SHOP]), said(['e1'])), SHOP, ['e1', 'e2', 'e1']), ['e1']);
  assert.deepEqual(await onlyMyCrewDays(client(said([])), SHOP, ['e1', 'e2']), ['e1', 'e2']);
});

test('not read shows nothing, and is told apart from no day', async () => {
  assert.equal(await readCrewDaysOf(client(failed), SHOP), 'unread');
  assert.equal(await readCrewDaysOf(client(said([SHOP]), failed), SHOP), 'unread');
  assert.deepEqual(await onlyMyCrewDays(client(failed), SHOP, ['e1']), []);
});

test('one line in its place: who switches it on, no event and no date', () => {
  assert.equal(CREW_DAY_NOT_GIVEN, 'This event isn’t with you. The shop’s owner or a Shop Manager can switch it on under Hub, Crew.');
  assert.doesNotMatch(CREW_DAY_NOT_GIVEN + CREW_NO_DAY_YET + CREW_NO_DAY_AHEAD, /\d|\$\{/);
  const page = src('app/vendor-dashboard/on-the-day/page.tsx');
  const line = page.indexOf('if (notWithCrew) {');
  assert.ok(line > 0 && line < page.indexOf('if (!selected) {'), 'the line comes before the empty Hub');
  assert.ok(page.lastIndexOf('eventsUnread', line) > 0, 'and after the page that says it could not load');
});

test('the one list of the shop’s days asks, and so do the reads that go past the row rules', () => {
  const room = src('lib/vendor-room-access.ts');
  const from = room.indexOf('export async function fetchVendorRoomEventsDetailed');
  assert.match(room.slice(from, room.indexOf('async function readRoomEvents', from)), /readCrewDaysOf\(client, vendorProfileId\)[\s\S]*'unread'\) return \{ events: \[\], complete: false \}/);
  assert.equal(src('app/vendor-dashboard/collections/collections-data.ts').split('onlyMyCrewDays(supabase, vendorId').length - 1, 2);
  assert.equal(src('app/vendor-dashboard/moodboard-library/actions.ts').split('onlyMyCrewDays(await createClient()').length - 1, 4);
});

test('a tool pressed on a page that was open when the switch went off says the same', async () => {
  assert.equal(await notBookedWords(client(said([SHOP]), said([])), SHOP, 'e1'), CREW_DAY_NOT_GIVEN);
  assert.equal(await notBookedWords(client(said([])), SHOP, 'e1'), 'You are not booked on this event.');
  assert.match(await notBookedWords(client(failed), SHOP, 'e1'), /couldn’t check your role/);
  for (const f of ['actions.ts', 'shot-list-actions.ts', 'live/[eventId]/_components/floor-command/actions.ts']) assert.match(src(`app/vendor-dashboard/on-the-day/${f}`), /await notBookedWords\(/, f);
});

test('a set that is no longer read is never answered as saved', () => {
  const actions = src('app/vendor-dashboard/on-the-day/actions.ts');
  const move = actions.slice(actions.indexOf('async function editSetSongs('));
  const missing = move.indexOf('!rows.some((r) => r.set_song_id === moveSong.setSongId)');
  assert.ok(missing > 0 && missing < move.indexOf('if (!swap) return { ok: true }'));
  assert.equal(actions.split('error: await setNotSaved(supabase, eventId, ').length - 1, 7);
});

test('Today tells a day that is over from no day given', () => {
  assert.match(src('app/vendor-dashboard/_components/given-clients-today.tsx'), /crew \? \(clients > 0 \? CREW_NO_DAY_AHEAD : CREW_NO_DAY_YET\)/);
  assert.match(src('lib/given-clients-today.server.ts'), /crewDayRows\(ahead, today, shortDay\), clients: given\.size/);
});

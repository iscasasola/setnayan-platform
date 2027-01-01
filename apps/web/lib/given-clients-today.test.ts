/**
 * TODAY FOR SOMEBODY WHO WORKS THEIR OWN CLIENTS, and the word to the owner when a teammate is stopped for want of a gift
 * (coordinator's rulings, 29 Dec 2026). Their list holds their clients only, says a short read, and never the shop's money.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { bookingsWithNoCallTime, crewDayRows, shopDayRows, givenTodayRows } from './given-clients-today';
import { eventHubViewHref } from './event-hub-views';
import { hubHref } from './hub-events';
import { withSomebodyElse } from './shop-notice-people';
import { giftStopWords } from './gift-stop-words';
import { stripComments } from './strip-comments';
import type { WhatsNewCard } from './vendor-overview';

const WEB = join(import.meta.dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const NOW = Date.parse('2028-03-01T00:00:00Z');
const ask = (eventId: string): WhatsNewCard => ({
  kind: 'lock_request',
  id: `ask-${eventId}`,
  eventId,
  eventVendorId: `ev-${eventId}`,
  coupleName: 'Sample Event',
  eventDate: '2028-04-15',
  requestedAt: '2028-02-28T00:00:00Z',
  expiresAt: '2028-03-02T00:00:00Z',
});
const paid = (eventId: string) =>
  ({ kind: 'later_payment', id: `pay-${eventId}`, eventId, eventVendorId: `ev-${eventId}`, coupleName: 'Sample Event', amountPhp: 15000 }) as unknown as WhatsNewCard;
const rows = (cards: WhatsNewCard[], given: string[], noCallTime: Parameters<typeof givenTodayRows>[0]['noCallTime'] = []) =>
  givenTodayRows({ cards, given: new Set(given), noCallTime, dayWords: (d) => d, now: NOW });

test('only the clients given to them are on the list', () => {
  assert.deepEqual(rows([ask('mine'), ask('theirs'), paid('theirs')], ['mine']).map((r) => r.key), ['ask-mine']);
  assert.deepEqual(rows([ask('theirs')], []), []);
});

test('the booking ask says how long is left, and opens the client', () => {
  const [row] = rows([ask('mine')], ['mine']);
  assert.match(row!.line, /24 hours|1 day/i);
  assert.deepEqual([row!.target.to, 'eventId' in row!.target && row!.target.eventId], ['card', 'mine']);
});

test('a payment to confirm and a call time not set are rows; a review and a dispute are not', () => {
  const review = { kind: 'review', id: 'r', eventId: 'mine', reviewId: 'r', coupleName: 'x', rating: 5 } as unknown as WhatsNewCard;
  const dispute = { kind: 'dispute', id: 'd', eventId: 'mine', eventName: 'x' } as unknown as WhatsNewCard;
  const out = rows([paid('mine'), review, dispute], ['mine'], [{ eventId: 'mine', eventName: 'Sample Event', date: '2028-04-15' }]);
  assert.deepEqual(out.map((r) => r.label), ['Confirm a payment', 'Set your call time']);
  assert.deepEqual(out.map((r) => r.waits), [true, false]);
});

test('a time the couple proposed for a meeting is a row, until that time has gone by', () => {
  const meeting = (passed: boolean) =>
    ({ kind: 'meeting', id: 'm', eventId: 'mine', appointmentId: 'm', coupleName: 'Sample Event', label: 'Consultation', scheduledAt: '2028-03-05T07:00:00Z', passed }) as unknown as WhatsNewCard;
  assert.match(rows([meeting(false)], ['mine'])[0]!.line, /^Consultation · .*5 Mar/, 'the row says the day');
  assert.equal(rows([meeting(true)], ['mine']).length, 0);
  const src = read('app/_components/appointments-actions.ts');
  assert.match(src, /relatedUrl: customerCardHref\(opts\.eventId, 'schedule'\)/, 'the bell opens where the meeting is answered');
  assert.doesNotMatch(src, /relationship page/);
});

test('a client whose day is today comes first, and opens the Hub', () => {
  const b = { eventId: 'mine', eventName: 'Sample Event', date: '2028-03-01' };
  const out = givenTodayRows({ cards: [paid('mine')], given: new Set(['mine']), onTheDay: [b], noCallTime: [b], dayWords: (d) => d, now: NOW });
  assert.deepEqual(out.map((r) => r.label), ['Sample Event is today', 'Confirm a payment', 'Set your call time']);
  assert.equal(out[0]!.target.to === 'given' && out[0]!.target.href, eventHubViewHref('mine', 'day'));
});

test('a call time is asked for only from the day the chat asks for it full screen, and only then read', async () => {
  const day = (date: string) => ({ eventId: date, eventName: 'Sample Event', date });
  const now = Date.parse('2028-03-01T10:00:00+08:00');
  const asked: string[] = [];
  const run = (ahead: ReturnType<typeof day>[], answer: boolean | null) =>
    bookingsWithNoCallTime(ahead, now, async (id) => {
      asked.push(id);
      return answer;
    });
  assert.deepEqual(await run([day('2029-02-01'), day('2028-03-09')], false), { none: [], short: false });
  assert.deepEqual(asked, [], 'a day further away is not even read');
  assert.deepEqual((await run([day('2028-03-01'), day('2028-03-08')], false)).none.map((b) => b.date), ['2028-03-01', '2028-03-08']);
  assert.deepEqual(await run([day('2028-03-08')], true), { none: [], short: false });
  assert.deepEqual(await run([day('2028-03-08')], null), { none: [], short: true }, 'not read is no row, and the list says it is short');
});

test('the reader cuts to the database’s own list of their clients, and says when a read fell short', () => {
  const src = read('lib/given-clients-today.server.ts');
  assert.match(src, /rpc\('my_given_clients'\)/);
  assert.match(src, /complete: holdersRead && !desk\.deskIncomplete && room\.complete && !times\.short/);
  const page = read('app/vendor-dashboard/page.tsx');
  assert.match(page, /vendorRole === 'agent' && profile\s*\?\s*await readGivenClientsToday/, 'a Helper, Marketing or Event Crew seat has no such list');
  const list = read('app/vendor-dashboard/_components/given-clients-today.tsx');
  assert.ok(list.indexOf('!complete ?') < list.indexOf('Nothing waits with your clients'), 'a short read is never “nothing waits”');
});

test('a client handed to somebody else is off the list; a paused holder leaves it with the card’s people', () => {
  const live = [{ vendor_team_member_id: 'mine', user_id: 'me' }, { vendor_team_member_id: 'hers', user_id: 'her' }];
  assert.equal(withSomebodyElse('hers', live, 'me'), true);
  assert.equal(withSomebodyElse('mine', live, 'me'), false);
  assert.equal(withSomebodyElse('paused', live, 'me'), false);
  assert.equal(withSomebodyElse(null, live, 'me'), false);
  const src = read('lib/client-handover.server.ts');
  assert.ok(src.indexOf('if (upErr)') < src.indexOf('await tellTheNewHolder('), 'told only once the change is saved');
  assert.match(src, /if \(!to \|\| to === a\.by\) return;/);
});

test('the owner is told a teammate had no gift to give, by name, once per ask', () => {
  assert.equal(giftStopWords({ teammate: 'Joy', couple: 'Sample Event' }).title, 'Joy wants to agree to Sample Event, but there is no gift left');
  assert.match(giftStopWords({ teammate: ' ', couple: null }).title, /^A teammate wants to agree to a couple,/);
  const src = read('lib/gift-stop-notice.server.ts');
  assert.match(src, /\.gte\('created_at', askedAt\)/, 'a new ask is told again, a second press is not');
  assert.ok(src.indexOf('if ((told.data ?? []).length > 0) return;') < src.indexOf('await emitNotification('));
  assert.match(src, /relatedUrl: giftStoreHref\(args\.giftCode, customerCardHref\(args\.eventId, 'details'\)\)/, 'the gift page, with the way back');
  assert.match(
    read('app/vendor-dashboard/clients/[eventId]/actions.ts'),
    /judged\.status === 'needs_stock' && !\(await resolveVendorRole[\s\S]{0,300}tellOwnerTheGiftIsMissing/,
  );
});

test('Event Crew read the days they were given, each a door to its Hub, and never a client or money', () => {
  const out = crewDayRows([{ eventId: 'a', eventName: 'Sample Event', date: '2028-03-01' }, { eventId: 'b', eventName: 'Second Event', date: '2028-04-15' }], '2028-03-01', () => 'Sat 15 Apr');
  assert.deepEqual(out.map((r) => [r.label, r.line, r.target]), [
    ['Sample Event is today', 'open the Hub', { to: 'given', href: eventHubViewHref('a', 'day') }],
    ['Second Event', 'Sat 15 Apr · open the Hub', { to: 'given', href: hubHref('b') }],
  ]);
  const src = read('lib/given-clients-today.server.ts');
  const crew = src.slice(src.indexOf('export async function readCrewDays'), src.indexOf('async function hasCallTime'));
  assert.match(crew, /readClientsGivenToMe\(supabase, vendorProfileId\)/);
  assert.match(crew, /if \(given === null \|\| given === 'before'\) return \{ rows: \[\], clients: 0, complete: false \};/);
  assert.doesNotMatch(crew, /fetchVendorOverviewData|createAdminClient/);
  assert.match(read('app/vendor-dashboard/page.tsx'), /standing\?\.duty === 'event_crew' && profile\s*\?\s*await readCrewDays/);
});

test('a role without clients and without event days is not shown the shop’s days in the Hub', () => {
  const role = read('lib/vendor-role.ts');
  assert.match(role, /standing !== 'unread' && !dutyMay\(standing\.duty, 'clients'\) && !dutyMay\(standing\.duty, 'event_day'\)/);
  const hub = read('app/vendor-dashboard/on-the-day/page.tsx');
  assert.match(hub, /const bookings = daysClosed \? \[\] : shopDays;/);
  assert.match(hub, /if \(daysClosed && runsMeasured && runEvents\.length === 0\) redirect\(CLIENTS_CLOSED_HREF\);/);
  assert.match(read('app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx'), /if \(!runs\.events\.some\(\(e\) => e\.eventId === eventId\)\) redirect\(CLIENTS_CLOSED_HREF\);/);
  assert.match(read('app/vendor-dashboard/on-the-day/live/[eventId]/papic/page.tsx'), /shopDaysAreClosed\([^)]*\)\) redirect\(back\);/);
});

test('a Helper reads the shop’s days: today’s opens the Hub, a later one its client, and none waits on them', () => {
  const out = shopDayRows([{ eventId: 'a', eventName: 'Sample Event', date: '2028-03-01' }, { eventId: 'b', eventName: 'Second Event', date: '2028-04-15' }], '2028-03-01', () => 'Sat 15 Apr');
  assert.deepEqual(out.map((r) => [r.label, r.line, r.target, r.waits]), [
    ['Sample Event is today', 'open the Hub', { to: 'given', href: eventHubViewHref('a', 'day') }, false],
    ['Second Event', 'Sat 15 Apr', { to: 'card', eventId: 'b', tab: 'schedule' }, false],
  ]);
  assert.match(read('app/vendor-dashboard/page.tsx'), /standing\?\.duty === 'helper' && profile\s*\?\s*await readShopDays/);
});

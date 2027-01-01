/**
 * hosts-get-the-guest-list.test.ts — THE HOSTS SEE THEIR GUESTS' MESSAGES ON THEIR DAY, AND CLEAR THEM (owner, 9 Dec
 * 2026, verbatim choice "Hosts get the list"; #8909 review 2, item 2).
 *
 * With no coordinator booked, "Message the coordinator" rings the hosts (`guest_send_day_message`, related_url
 * `/dashboard/<event>`). They must find the message there and mark it Seen or Done, like a coordinator — and so must a
 * coordinator who holds a seat on the event, who opens the same Home.
 *
 *   1 · Home's day-of read takes the guest lane through the caller's OWN session (RLS decides who: the database test
 *       `tests/db/a-guest-messages-the-coordinator.db.test.ts` § 6), in the same batch as the day's other reads; a
 *       refused read is null, never "No messages yet";
 *   2 · the day-of grid draws "Messages from guests" with that read, and the card says a refusal out loud;
 *   3 · ONE row: the card and the coordinator's Requests inbox draw `DayRequestItem`, and the box calls the ONE triage
 *       action, `setDayRequestStatus` (no new action: the route budget, lint-server-action-budget.mjs);
 *   4 · that action admits the event side BEFORE the shop check, keeps the hosts to the guest lane, and asks the
 *       Limited-helper gate ("may view but may not edit") on the day's area; a failed membership read refuses;
 *   5 · the row itself: a guest's message says who sent it and offers the next step (Seen, then Done).
 *
 * Sabotages seen red (each restored): the read's `.eq('origin', 'guest')` → 'vendor' (1) · `return null` on the error
 * dropped (1) · the card unmounted from the grid (2) · the inbox's own `<li>` put back (3) · the event-side branch moved
 * below `requireBookedVendor` (4) · `limitedHelperRefusal` removed (4).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DayRequestItem } from '../app/_components/day-request-item';
import type { DayRequestRow } from './day-requests';

// The tsx test runner compiles JSX to React.createElement (the fixture renderer does the same).
(globalThis as unknown as { React: unknown }).React = React;

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

test('1 · Home reads the guest lane through the caller’s own session, in the day’s one batch; refused is null', () => {
  const home = read('app/dashboard/[eventId]/page.tsx');
  const part = home.slice(home.indexOf('const guestMessagesRead'), home.indexOf('const [blocksRes'));
  assert.ok(part.length > 200, 'anti-vacuity: the hosts’ read was not found');
  assert.match(part, /supabase\s*\.from\('event_day_requests'\)/, 'the hosts’ read left their own session');
  assert.doesNotMatch(part, /createAdminClient|adminClient/, 'the hosts’ read uses the service role (RLS no longer decides who)');
  assert.match(part, /\.eq\('origin', 'guest'\)/);
  assert.match(part, /author_guest_name/, 'the list cannot say who sent it');
  assert.match(part, /if \(error\) \{[\s\S]*?return null;/, 'a refused read would read as "No messages yet"');
  assert.match(home, /const \[blocksRes, [^\]]*guestMessagesRes\] = await Promise\.all\(\[[\s\S]*?guestMessagesRead,\s*\]\)/, 'the read is not in the day’s one batch');
  assert.match(home, /guestMessages=\{dayOfGuestMessages\}/);
});

test('2 · the day-of grid draws Messages from guests, and a refusal says so', () => {
  const grid = read('app/dashboard/[eventId]/_components/day-of-mode/grid.tsx');
  assert.match(grid, /guestMessages !== undefined \? <GuestMessagesCard eventId=\{eventId\} rows=\{guestMessages\} \/> : null/);
  const card = read('app/dashboard/[eventId]/_components/day-of-mode/guest-messages-card.tsx');
  assert.match(card, /ordered === null \?/);
  assert.match(card, /Couldn’t load your guests’ messages/);
  assert.match(card, /No messages yet/);
});

test('3 · one row and one triage: the card and the coordinator’s inbox both draw DayRequestItem', () => {
  const card = read('app/dashboard/[eventId]/_components/day-of-mode/guest-messages-card.tsx');
  assert.match(card, /<DayRequestItem key=\{row\.request_id\} row=\{row\} onAdvance=\{advance\} \/>/);
  assert.match(card, /import \{ setDayRequestStatus \} from '@\/app\/vendor-dashboard\/on-the-day\/actions';/);
  assert.match(card, /await setDayRequestStatus\(eventId, row\.request_id, target\)/);
  // A failed Seen/Done puts the box back and says so.
  assert.match(card, /setError\([\s\S]*?\);\s*setLocal\(\(prev\) => prev\?\.map\(\(r\) => \(r\.request_id === row\.request_id \? \{ \.\.\.r, status: row\.status \}/);
  const inbox = read('app/vendor-dashboard/on-the-day/_components/requests-inbox.tsx');
  assert.match(inbox, /<DayRequestItem key=\{row\.request_id\} row=\{row\} onAdvance=\{canTriageHere \? advance : undefined\} \/>/);
  assert.doesNotMatch(inbox, /<li key=\{row\.request_id\}/, 'the inbox draws its own row again — two rows drift');
});

test('4 · setDayRequestStatus admits the event side first, guest lane only, behind the Limited-helper gate', () => {
  const actions = read('app/vendor-dashboard/on-the-day/actions.ts');
  const fn = actions.slice(actions.indexOf('export async function setDayRequestStatus('), actions.indexOf('\n}\n', actions.indexOf('export async function setDayRequestStatus(')));
  assert.ok(fn.length > 400, 'anti-vacuity: the triage action was not found');
  const host = fn.indexOf('await eventSideOf(eventId)');
  const shop = fn.indexOf('await requireBookedVendor(eventId, host === null)');
  assert.ok(host > 0 && shop > host, 'a host who also runs a shop is refused as "not booked" on their own event');
  const hostPart = fn.slice(host, shop);
  assert.match(hostPart, /if \(host === 'unread'\) return \{ ok: false/, 'a failed membership read is guessed');
  assert.match(hostPart, /await limitedHelperRefusal\(eventId, 'schedule'\)/, 'a Limited helper clears messages');
  assert.match(hostPart, /\.eq\('origin', 'guest'\)/, 'the hosts clear other lanes from this list');
  assert.match(hostPart, /if \(!data \|\| data\.length === 0\) return \{ ok: false/, 'a refused UPDATE (zero rows) reads as done');
  assert.match(hostPart, /revalidatePath\(`\/dashboard\/\$\{eventId\}`\)/);
  const side = actions.slice(actions.indexOf('async function eventSideOf('));
  assert.match(side, /\.in\('member_type', \['couple', 'coordinator'\]\)/, 'the event side is not the hosts and the coordinator seat');
});

const row = (over: Partial<DayRequestRow>): DayRequestRow => ({
  request_id: 'r1',
  origin: 'guest',
  kind: 'request',
  status: 'open',
  body: 'Where is the parking?',
  preset_key: null,
  author_user_id: null,
  author_vendor_profile_id: null,
  author_guest_id: 'g1',
  author_guest_name: 'Rosa Cruz',
  created_at: '2026-12-09T10:00:00Z',
  ...over,
});

test('5 · the row says who sent it and offers the next step; without triage it is read only', () => {
  const open = renderToStaticMarkup(createElement(DayRequestItem, { row: row({}), onAdvance: () => {} }));
  assert.match(open, /Where is the parking\?/);
  assert.match(open, /data-guest-author="">Rosa Cruz</);
  assert.match(open, /aria-label="Mark seen"/);
  const seen = renderToStaticMarkup(createElement(DayRequestItem, { row: row({ status: 'acknowledged' }), onAdvance: () => {} }));
  assert.match(seen, /aria-label="Mark done"/);
  const unnamed = renderToStaticMarkup(createElement(DayRequestItem, { row: row({ author_guest_name: null }) }));
  assert.match(unnamed, /data-guest-author="">A guest</);
  assert.doesNotMatch(unnamed, /<button/, 'a read-only row offers a box');
});

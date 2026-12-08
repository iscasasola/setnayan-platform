/**
 * 💬 A GUEST CAN MESSAGE THE COORDINATOR — the app's half (the database's half is
 * tests/db/a-guest-messages-the-coordinator.db.test.ts).
 *
 * The Event Hub day template, owner-approved 8 Dec 2026 (drawing PR #8894, PLAN §5.3): "an in-app message, reusing Ask
 * the hosts. No call button." · with no coordinator "the same row messages the hosts" · the sheet's failure is "Not sent
 * · tap to try again".
 *
 *   1 · the door's words follow the database's one answer, and nothing else counts as one;
 *   2 · the writer's refusals map to an honest line — an unknown failure is never "Sent";
 *   3 · Live carries the door before, during and between moments, last; never after the last moment;
 *   4 · the wiring: the route checks the guest's session and the day before the service-role writer; the page hands
 *       SiteBody the reader; the door stands only where the reader answered; the coordinator's inbox names the guest;
 *   5 · no call: nothing on the door dials or opens a call.
 *
 * 🛡 Sabotage (8 Dec 2026, restored → green): 'message' added to the `after` order → 3 red; the route's
 *    `theDayOpen` check removed → 4 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DAY_MESSAGE_COPY, DAY_MESSAGE_MAX, asDayMessageTo, dayMessageDoorLabel, dayMessageErrorFor, dayMessageLineFor } from './guest-day-message-rule';
import { DAY_REQUEST_BODY_MAX, DAY_REQUEST_ORIGINS, laneLabel } from './day-requests';
import { liveOrder } from './day-moment';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

test('1 · the door says who it reaches — the database’s two answers, nothing else', () => {
  assert.equal(dayMessageDoorLabel('coordinator'), 'Message the coordinator');
  assert.equal(dayMessageDoorLabel('hosts'), 'Message the hosts');
  assert.equal(asDayMessageTo('coordinator'), 'coordinator');
  assert.equal(asDayMessageTo('hosts'), 'hosts');
  for (const v of [null, undefined, '', 'host', 'Coordinator', 1, {}]) assert.equal(asDayMessageTo(v), null, `${JSON.stringify(v)} read as a door`);
  assert.equal(DAY_MESSAGE_MAX, DAY_REQUEST_BODY_MAX, 'the message limit drifted from the stream’s CHECK');
  assert.ok(DAY_REQUEST_ORIGINS.includes('guest'), 'the stream has no guest lane');
  assert.equal(laneLabel('guest'), 'Guest');
});

test('2 · a refusal reads as a refusal, and an unknown failure is never “Sent”', () => {
  assert.deepEqual(dayMessageErrorFor('daymsg:blocked'), { error: 'blocked', status: 403 });
  assert.deepEqual(dayMessageErrorFor('daymsg:rate_limited'), { error: 'rate_limited', status: 429 });
  assert.deepEqual(dayMessageErrorFor('daymsg:bad_body'), { error: 'bad_body', status: 400 });
  assert.deepEqual(dayMessageErrorFor('daymsg:unknown_guest'), { error: 'unauthorized', status: 401 });
  assert.deepEqual(dayMessageErrorFor('connection reset'), { error: 'save_failed', status: 500 });
  assert.equal(dayMessageLineFor('save_failed'), 'Not sent · tap to try again');
  assert.equal(dayMessageLineFor(undefined), DAY_MESSAGE_COPY.failed);
  assert.equal(dayMessageLineFor('blocked'), DAY_MESSAGE_COPY.blocked);
  assert.equal(dayMessageLineFor('rate_limited'), DAY_MESSAGE_COPY.rateLimited);
  for (const e of ['save_failed', 'blocked', 'rate_limited', 'not_live', 'keep_it_sweet', undefined]) {
    assert.ok(!/^Sent/.test(dayMessageLineFor(e)), `a failure (${e}) reads as sent`);
  }
});

test('3 · Live carries the door last before, during and between moments — never after the last one', () => {
  for (const ticketHolder of [true, false]) {
    for (const moment of ['before', 'during', 'between'] as const) {
      const order = liveOrder({ moment, ticketHolder });
      assert.equal(order.at(-1), 'message', `${moment}: the message door is not last (${order.join(' · ')})`);
    }
    assert.ok(!liveOrder({ moment: 'after', ticketHolder }).includes('message'), 'the coordinator door stays after the last moment');
  }
});

test('4 · the wiring: session and day checked before the writer; the page hands the reader; the door stands where it answered', () => {
  const route = read('app/api/guest/day-message/route.ts');
  const session = route.indexOf('readGuestSession()');
  const day = route.indexOf('.theDayOpen');
  const rpc = route.indexOf("rpc('guest_send_day_message'");
  assert.ok(session > 0 && day > session && rpc > day, 'the writer is reached before the session or the day is checked');
  assert.match(route, /moderateKwentoText\(text\)/, 'the message reaches the coordinator unmoderated');

  const page = read('app/[slug]/page.tsx');
  assert.match(page, /dayMessageReader: async \(eventId: string\) => \{[\s\S]{0,200}rpc\('guest_day_message_goes_to'/);

  const body = read('app/[slug]/_components/site-body.tsx');
  assert.match(body, /dayMessageReader && guestOnTheDay \? dayMessageReader\(event\.event_id\)/, 'the reader is called off the day or for a stranger');
  assert.match(body, /message: dayMessageTo \? group\('live', <DayMessageDoor to=\{dayMessageTo\} \/>/, 'Live draws the door without an answer');
  assert.match(body, /\{dayTemplate && dayMessageTo \? \(\s*<div data-me-day-message="">/, 'Me draws the door off the day');

  const inbox = read('app/vendor-dashboard/on-the-day/actions.ts');
  assert.match(inbox, /author_guest_id, created_at, guest:guests\(first_name, last_name, display_name\)/, 'the coordinator’s inbox does not read who wrote');
});

test('5 · no call button — the door writes, it never dials', () => {
  const doors = read('app/[slug]/_components/day-doors.tsx');
  const start = doors.indexOf('export function DayMessageDoor');
  const end = doors.indexOf('export function DayTryAgain');
  assert.ok(start > 0 && end > start);
  const door = doors.slice(start, end);
  assert.ok(!/tel:|joinCall|Phone/.test(door), 'the message door calls');
  assert.match(door, /fetch\('\/api\/guest\/day-message'/);
});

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
 *   4 · the wiring: the route checks the guest's session FOR THE PAGE'S EVENT and the day before the service-role
 *       writer, and hands the writer's notices to the one push gate; the page hands SiteBody the reader, called only
 *       when the day template draws; ONE door rule for Live and Me (Live's order), each with its own anchor; the
 *       coordinator's inbox reads the name the writer snapshotted (the bell's name), never `guests`;
 *   5 · no call: nothing on the door dials or opens a call; the door names its event.
 *   6 · the writer's `notified` rows read as phone notices, and nothing else does.
 * The two-pass case itself (a pass to another event never writes) is RUN in a-day-message-lands-on-its-own-event.test.ts.
 *
 * 🛡 Sabotage (8 Dec 2026, restored → green): 'message' added to the `after` order → 3 red; the route's
 *    `theDayOpen` check removed → 4 red; the Me door back on `dayTemplate && dayMessageTo` → 4 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DAY_MESSAGE_COPY,
  DAY_MESSAGE_MAX,
  asDayMessageTo,
  dayMessageDoorLabel,
  dayMessageErrorFor,
  dayMessageLineFor,
  dayMessageNoticesOf,
} from './guest-day-message-rule';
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

test('4 · the wiring: session for THIS event and the day before the writer; the reader on the day template; one door rule', () => {
  const route = read('app/api/guest/day-message/route.ts');
  assert.ok(!route.includes('readGuestSession()'), 'the route reads whichever pass is active, not the page’s event’s (review 1, B1)');
  const session = route.indexOf('readGuestSession({ eventId })');
  const mismatch = route.indexOf("session.event_id !== eventId) return NextResponse.json({ error: 'other_event' }, { status: 409 })");
  const day = route.indexOf('.theDayOpen');
  const rpc = route.indexOf("rpc('guest_send_day_message'");
  const push = route.indexOf('pushForBellRow(');
  assert.ok(session > 0 && mismatch > session && day > mismatch && rpc > day && push > rpc, 'the writer is reached before the session, its event or the day is checked');
  assert.match(route, /p_event_id: eventId,/, 'the writer is not told the page’s event');
  assert.match(route, /moderateKwentoText\(text\)/, 'the message reaches the coordinator unmoderated');
  assert.match(route, /Promise\.allSettled\(\s*dayMessageNoticesOf\(data\)\.map\(\(n\) =>\s*pushForBellRow\(\{ \.\.\.n, type: GUEST_DAY_MESSAGE_NOTICE, eventId \}\)/, 'the urgent notice reaches no phone');

  const page = read('app/[slug]/page.tsx');
  assert.match(page, /dayMessageReader: async \(eventId: string\) => \{[\s\S]{0,200}rpc\('guest_day_message_goes_to'/);

  const body = read('app/[slug]/_components/site-body.tsx');
  assert.match(body, /const dayTemplateOn = pageStage === 'event' && !isMakerCanvas;/);
  assert.match(body, /dayMessageReader && dayTemplateOn && guestOnTheDay \? dayMessageReader\(event\.event_id\)/, 'the reader is called off the day template or for a stranger');
  assert.match(body, /const dayTemplate = dayTemplateOn;/, 'the day template and the reader’s gate are two rules');
  assert.match(
    body,
    /const dayMessageDoorTo =\s*dayTemplate && dayMessageTo && liveOrder\(\{ moment: dayMoment, ticketHolder: dayTicketHolder \}\)\.includes\('message'\) \? dayMessageTo : null;/,
    'the door’s rule is not Live’s order',
  );
  assert.match(body, /message: dayMessageDoorTo\s*\? group\('live', <DayMessageDoor to=\{dayMessageDoorTo\} eventId=\{event\.event_id\} id="day-message" \/>/, 'Live draws the door by another rule');
  assert.match(body, /\{dayMessageDoorTo \? \(\s*<div data-me-day-message="">\s*<DayMessageDoor to=\{dayMessageDoorTo\} eventId=\{event\.event_id\} id="me-day-message" \/>/, 'Me draws the door by another rule, or with Live’s anchor');
  assert.equal((body.match(/<DayMessageDoor /g) ?? []).length, 2);

  const inbox = read('app/vendor-dashboard/on-the-day/actions.ts');
  assert.match(inbox, /author_guest_id, author_guest_name, created_at'/, 'the coordinator’s inbox does not read the name the bell said');
  assert.ok(!/guest:guests\(/.test(inbox), 'the inbox reads a second name from guests');
});

test('5 · no call button — the door writes, it never dials', () => {
  const doors = read('app/[slug]/_components/day-doors.tsx');
  const start = doors.indexOf('export function DayMessageDoor');
  const end = doors.indexOf('export function DayTryAgain');
  assert.ok(start > 0 && end > start);
  const door = doors.slice(start, end);
  assert.ok(!/tel:|joinCall|Phone/.test(door), 'the message door calls');
  assert.match(door, /fetch\('\/api\/guest\/day-message'/);
  assert.match(door, /JSON\.stringify\(\{ body, event_id: eventId \}\)/, 'the door does not name the event it was drawn on');
  assert.match(door, /id=\{id\}/, 'the door’s anchor is fixed, so Live and Me share one id');
});

test('6 · the writer’s notified rows are the phone notices owed — nothing else is one', () => {
  const ok = { title: 'Message from Ana', body: 'Hi', notified: [{ user_id: 'u1', related_url: '/dashboard/e' }, { user_id: '' }, { related_url: '/x' }, null] };
  assert.deepEqual(dayMessageNoticesOf(ok), [{ userId: 'u1', title: 'Message from Ana', body: 'Hi', relatedUrl: '/dashboard/e' }]);
  assert.deepEqual(dayMessageNoticesOf({ notified: [{ user_id: 'u1' }] }), [], 'a notice with no title was rung');
  assert.deepEqual(dayMessageNoticesOf(null), []);
  assert.deepEqual(dayMessageNoticesOf({ title: 't', notified: 'u1' }), []);
  assert.equal(dayMessageErrorFor('daymsg:other_event').error, 'other_event');
  assert.equal(dayMessageLineFor('other_event'), DAY_MESSAGE_COPY.otherEvent);
});

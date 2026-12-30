/**
 * What a person pressed is said where they read next: a payment answered "Not received", a call time already asked for, a yes
 * to a new date, and what the shop already has that day (walks of 29 and 30 Dec 2026).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withFirstPaymentAnswer } from './first-payment-answer';
import { buildPinFacts, firstBlocker, type PinFactInputs } from './chat-pin-facts';
import { dayAnswerNotice } from './date-change';
import { countNewDayHolds, newDayHoldsWords } from './new-day-holds';
import { finalWeekWords } from './supplier-schedule';

const DECLINED = '2026-12-29T10:00:00Z';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

test('a first payment the shop did not receive reads refused; every other payment is left alone', () => {
  const pay = (id: string, over: object = {}) => ({ id, vendor_id: 'v1', is_deposit_record: true, vendor_confirmed_at: null, payment_refused_at: null, ...over });
  const at = (rows: ReturnType<typeof pay>[], declined: string | null) => withFirstPaymentAnswer(rows, [{ vendor_id: 'v1', deposit_declined_at: declined }]).map((p) => p.payment_refused_at);
  assert.deepEqual(at([pay('a')], DECLINED), [DECLINED]);
  assert.deepEqual(at([pay('a')], null), [null]);
  assert.deepEqual(at([pay('a', { vendor_confirmed_at: '2026-12-30T00:00:00Z' })], DECLINED), [null]);
  assert.deepEqual(at([pay('a', { is_deposit_record: false })], DECLINED), [null]);
  assert.deepEqual(at([pay('a', { vendor_id: 'v2' })], DECLINED), [null]);
});

const NOW = Date.parse('2026-12-30T02:00:00Z');
const pins = (over: Partial<PinFactInputs>) =>
  buildPinFacts({
    side: 'vendor', themName: 'Maria & Jose', supplierName: 'Lumina', nowMs: NOW, mayReadMoney: true, money: null, callTime: null,
    eventDay: '2027-01-02', accessAsks: null, feeBills: null, coordinatorAgree: null, quote: null, decisions: null, todayPh: '2026-12-30', ...over,
  });
const asked = { suggestionId: 's1', at: '2027-01-02T16:30:00Z', since: '2026-12-30T00:00:00Z' };

test('a call time already asked for waits on the hosts and never takes the shop’s screen again', () => {
  const [f] = pins({ callTime: { at: null, asked } });
  assert.equal(f!.title, 'You asked for 4:30 PM');
  assert.equal(f!.answerer, 'them');
  assert.equal(firstBlocker(pins({ callTime: { at: null, asked } }), { nowMs: NOW, eventDate: '2027-01-02' }, ['call_time']), null);
  assert.equal(firstBlocker(pins({ callTime: { at: null, asked: null } }), { nowMs: NOW, eventDate: '2027-01-02' }, ['call_time'])?.kind, 'call_time');
  assert.deepEqual(pins({ side: 'couple', callTime: { at: null, asked } }), [], 'the hosts answer it on their Schedule');
  assert.deepEqual(pins({ callTime: { at: '2027-01-02T16:30:00Z', asked } }), []);
});

test('the date and removal answers are said on the page they were given on', () => {
  assert.equal(dayAnswerNotice({}), null);
  assert.equal(dayAnswerNotice({ date_answer: 'moved' })?.tone, 'ok');
  assert.equal(dayAnswerNotice({ date_answer: 'owner_or_manager_only' })?.tone, 'refused');
  assert.equal(dayAnswerNotice({ deletion: 'declined' })?.tone, 'ok');
  assert.equal(dayAnswerNotice({ deletion: 'withdrawn' })?.tone, 'noop');
  assert.match(dayAnswerNotice({ deletion: 'anything' })!.text, /did not go through/);
});

test('what the shop has on the new day is a number, never another client’s name, and an unread day says nothing', () => {
  assert.equal(newDayHoldsWords({ bookings: 1, closed: false }, 'Jul 6'), 'You already have a booking on Jul 6.');
  assert.equal(newDayHoldsWords({ bookings: 2, closed: true }, 'Jul 6'), 'You already have 2 bookings on Jul 6.');
  assert.equal(newDayHoldsWords({ bookings: 0, closed: true }, 'Jul 6'), 'Your calendar is closed on Jul 6.');
  assert.equal(newDayHoldsWords({ bookings: 0, closed: false }, 'Jul 6'), null);
  assert.equal(newDayHoldsWords(null, 'Jul 6'), null, 'an unread day is never called free');
  assert.equal(newDayHoldsWords(undefined, 'Jul 6'), null);
});

test('the new day is counted from this shop’s other bookings, its outside clients and its closed days', () => {
  const block = (block_source: string) => ({ block_source, blocked_at: '2027-07-05T16:00:00Z', blocked_until: '2027-07-06T15:30:00Z', repeat_rule: 'once', repeat_until: null, day_part: 'all_day' });
  assert.deepEqual(countNewDayHolds('2027-07-06', [{ event_id: 'a' }, { event_id: 'a' }], []), { bookings: 1, closed: false });
  assert.deepEqual(countNewDayHolds('2027-07-06', [], [block('external_client'), block('manual')]), { bookings: 1, closed: true });
  assert.deepEqual(countNewDayHolds('2027-07-07', [], [block('manual')]), { bookings: 0, closed: false });
});

test('the line over "Confirm my times" says how far off the day is', () => {
  assert.match(finalWeekWords('2026-12-30', '2026-12-30'), /^Today is the day\./);
  assert.match(finalWeekWords('2026-12-31', '2026-12-30'), /^Tomorrow is the day\./);
  assert.match(finalWeekWords('2027-01-02', '2026-12-30'), /^3 days to go\./);
  assert.match(finalWeekWords('2027-01-06', '2026-12-30'), /^One week to go\./);
});

test('a new date and a proposed meeting stand in the shop’s chat until they are answered', () => {
  const dateAsk = { requestId: 'r1', day: '2027-07-06', precision: 'day' as const, askedAt: '2026-12-29T00:00:00Z', dueAt: '2027-01-01T00:00:00Z' };
  const meetingAsks = [{ appointmentId: 'a1', label: 'Food tasting', at: '2027-02-11T06:00:00Z', askedAt: '2026-12-29T00:00:00Z' }];
  const facts = pins({ dateAsk, meetingAsks });
  assert.deepEqual(facts.map((f) => [f.kind, f.answerer]), [['date_ask', 'you'], ['meeting_ask', 'you']]);
  assert.match(facts[0]!.title, /^They ask to move to .*2027/);
  assert.match(facts[1]!.title, /^They propose Food tasting · Thu, Feb 11.* 2:00/);
  assert.deepEqual(pins({ side: 'couple', dateAsk, meetingAsks }), []);
});

test('Today stops asking for a call time once the shop asked the hosts for one, by the chat’s own read', () => {
  const today = read('lib/given-clients-today.server.ts');
  assert.match(today, /return Boolean\(ask\.data\) \|\| callTimeIsSet\(/);
  assert.match(today, /rpc\.error \?\? own\.error \?\? ask\.error/, 'an ask that could not be read is not "nothing asked"');
  assert.match(read('lib/chat-pin-facts.server.ts'), /openTimeAsk\(supabase, args\.eventId, args\.vendorProfileId\)/);
});

test('an ask taken back or answered on the Schedule is read again in the chat under it', () => {
  assert.match(read('app/vendor-dashboard/clients/[eventId]/_components/supplier-schedule.tsx'), /'take_back' \|\| fields\.request === 'answer'\)\) window\.dispatchEvent\(new Event\(SCHEDULE_ASKS_CHANGED\)\)/);
  assert.match(read('app/_components/chat/cards/schedule-time-ask-card.tsx'), /addEventListener\(SCHEDULE_ASKS_CHANGED, load\)/);
});

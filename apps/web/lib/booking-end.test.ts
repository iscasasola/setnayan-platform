/**
 * ENDING A BOOKING WITH A CONFIRMED PAYMENT, the words and presses each person gets (the rules themselves are proven on the
 * database: tests/db/a-paid-booking-ends-by-two-people.db.test.ts).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { askEndedBadgeWord, askEndedOf, askLine, coupleAskEndedLine } from './booking-ask-words';
import { agreeWords, bookingEndSaid, bookingEndView, endAskFormLines, waitsForAnswer, BOOKING_END_CHAT, type BookingEndAsk, type BookingEndReader, type BookingEndState } from './booking-end';
import { lockRequestStateOf } from './lock-request-state';

const NOW = Date.parse('2026-12-30T04:00:00Z');
const ask = (over: Partial<BookingEndAsk> = {}): BookingEndAsk => ({
  ask_id: 'a', event_id: 'e', event_vendor_id: 'v', vendor_profile_id: 's', asked_side: 'couple', asked_by: 'bea', reason: 'We moved abroad.',
  asked_at: '2026-12-30T01:00:00Z', answer_until: '2027-01-02T01:00:00Z', state: 'open', refused_by: null, refused_reason: null, refused_at: null,
  with_setnayan_at: null, closed_at: null, decision_reason: null, day_is_free: null, ...over,
});
const COUPLE: BookingEndReader = { side: 'couple', other: 'Kusina', userId: 'bea', mayAnswer: true, mayAsk: true };
const COORDINATOR: BookingEndReader = { ...COUPLE, userId: 'coord', mayAnswer: false, mayAsk: false };
const SHOP: BookingEndReader = { side: 'shop', other: 'Bea & Diego', userId: 'ana', mayAnswer: true, mayAsk: true };
const HOLDER: BookingEndReader = { ...SHOP, userId: 'holder', mayAnswer: false, mayAsk: true, answers: 'Ana' };
const view = (a: BookingEndAsk, r: BookingEndReader, booked = true) => bookingEndView({ ask: a, terms: ['No refund.'], booked }, r, NOW);

test('the side that asked waits and may take it back; the other side answers', () => {
  assert.deepEqual(view(ask(), COUPLE)!.presses, ['take_back']);
  const shop = view(ask(), SHOP)!;
  assert.equal(shop.title, 'Bea & Diego ask to end this booking');
  assert.deepEqual(shop.presses, ['agree', 'refuse']);
  assert.deepEqual(shop.terms, ['No refund.'], 'the terms stand beside the answer');
});

test('a coordinator reads the state and presses nothing; the holder reads who answers', () => {
  for (const state of ['open', 'taken_back', 'agreed', 'ended_by_setnayan', 'stands', 'day_came'] as BookingEndState[]) {
    const v = view(ask({ state, closed_at: '2026-12-30T02:00:00Z', asked_side: 'shop', asked_by: 'ana' }), COORDINATOR, !['agreed', 'ended_by_setnayan'].includes(state));
    assert.ok(v, state);
    assert.deepEqual(v.presses, [], state);
  }
  const holder = view(ask(), HOLDER)!;
  assert.deepEqual(holder.presses, []);
  assert.ok(holder.lines.includes('Ana answers this.'));
});

test('a holder takes back their own ask, and only that one', () => {
  assert.deepEqual(view(ask({ asked_side: 'shop', asked_by: 'holder' }), HOLDER)!.presses, ['take_back']);
  assert.deepEqual(view(ask({ asked_side: 'shop', asked_by: 'ana' }), HOLDER)!.presses, []);
});

test('one person on both sides does not answer their own ask', () => {
  assert.deepEqual(view(ask({ asked_by: 'ana' }), SHOP)!.presses, []);
});

test('with Setnayan the asker may still take it back and the other side may still agree, not refuse twice', () => {
  const a = ask({ with_setnayan_at: '2026-12-30T03:00:00Z', refused_at: '2026-12-30T03:00:00Z', refused_reason: 'The food is bought.' });
  assert.deepEqual(view(a, COUPLE)!.presses, ['take_back']);
  assert.deepEqual(view(a, SHOP)!.presses, ['agree']);
  assert.ok(view(a, COUPLE)!.words.some((w) => w.text === 'The food is bought.'), 'the reason of the no is read by the other side');
  assert.equal(waitsForAnswer(a, 'shop', NOW), false);
  assert.equal(waitsForAnswer(ask(), 'shop', NOW), true);
  assert.equal(waitsForAnswer(ask(), 'couple', NOW), false);
});

test('an ended booking is said with its day, and never with money coming back', () => {
  const a = ask({ state: 'agreed', closed_at: '2026-12-30T02:00:00Z', day_is_free: true });
  const shop = bookingEndView({ ask: a, terms: [], booked: false, ended: { paidPhp: 15000, backPhp: 0 } }, SHOP, NOW)!;
  const gaveBack = bookingEndView({ ask: a, terms: [], booked: false, ended: { paidPhp: 15000, backPhp: 15000 } }, SHOP, NOW)!;
  assert.ok(gaveBack.lines.includes('₱15,000 was paid, ₱15,000 given back.'), gaveBack.lines.join(' | '));
  assert.match(shop.title, /^This booking ended on .*You both agreed\.$/);
  assert.ok(shop.lines.includes('The day is free again.'));
  assert.ok(shop.lines.some((l) => /₱15,000(\.00)? was paid when it ended/.test(l)));
  assert.ok(!bookingEndView({ ask: { ...a, day_is_free: false }, terms: [], booked: false }, SHOP, NOW)!.lines.includes('The day is free again.'));
  assert.equal(view(a, SHOP, true), null, 'booked again: the old ending is not shown');
  const everything = JSON.stringify([shop, endAskFormLines('couple', 'Kusina', true), endAskFormLines('shop', 'Bea & Diego', true), agreeWords(SHOP), agreeWords(COUPLE), BOOKING_END_CHAT]);
  assert.doesNotMatch(everything, /refund|money back|get back|given back/i);
});

test('the form says that the other side reads the reason, and that a gift given stays', () => {
  assert.ok(endAskFormLines('couple', 'Kusina').includes('Kusina reads what you write.'));
  assert.ok(endAskFormLines('shop', 'Bea & Diego').includes('Bea & Diego read what you write.'));
  assert.ok(!endAskFormLines('shop', 'Bea & Diego').some((l) => /gift/.test(l)), 'no gift given: no word of one');
  assert.ok(endAskFormLines('shop', 'Bea & Diego', true).some((l) => /gift .*stays theirs/.test(l)));
});

test('an answer the server does not know is never read as done', () => {
  for (const r of [null, undefined, 'something_new', 'not_booked', 'you_asked', 'day_came', 'new_reason_needed']) assert.equal(bookingEndSaid(r, 'Kusina').ok, false, String(r));
  for (const r of ['asked', 'taken_back', 'ended', 'with_setnayan', 'refund_stands']) assert.equal(bookingEndSaid(r, 'Kusina').ok, true, r);
});

test('the lists say that a booking ended, not that an ask was taken back', () => {
  const row = { status: 'considering', lock_request_state: 'cancelled' };
  assert.equal(lockRequestStateOf(row, true), 'cancelled');
  const ended = lockRequestStateOf({ ...row, lock_requested_at: '2026-12-01T00:00:00Z', lock_agreed_at: '2026-12-02T00:00:00Z' }, true);
  assert.equal(ended, 'ended');
  assert.equal(lockRequestStateOf({ ...row, lock_requested_at: '2026-12-05T00:00:00Z', lock_agreed_at: '2026-12-02T00:00:00Z' }, true), 'cancelled', 'a new ask after the old yes, taken back');
  assert.equal(coupleAskEndedLine(askEndedOf(ended)!), 'Booking ended — you can ask again');
  assert.equal(askLine('ended', 'supplier'), 'Booking ended');
  assert.equal(askEndedBadgeWord('ended'), 'Booking ended');
});

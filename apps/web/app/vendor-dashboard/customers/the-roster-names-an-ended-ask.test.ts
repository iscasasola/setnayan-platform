/**
 * 📌 C5 (29 Nov re-measure, W1-12c): THE CLIENTS ROW NAMES A BOOKING ASK THAT ENDED.
 *
 * The couple's chat said "Booking ask expired" while the supplier's Clients row said "Holding · quiet 9 days": the
 * pipeline already carried `askEnded` (#8424) but the roster never drew it. Properties:
 *   1 · an ended ask (expired · declined · cancelled) is the row's line, in the shared words (`askLine(ended, 'supplier')`),
 *       drawn before the Holding and Talking lines;
 *   2 · the row reaches it from the pipeline's own derivation (`customerLaneOf`), not a second reading of the ask;
 *   3 · an open ask, no ask, or a booked row draws exactly what it drew before.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { askLine } from '@/lib/booking-ask-words';
import { customerLaneOf, type PipelineCustomer } from '@/lib/vendor-customer-pipeline';
import { eventRowLine, rosterBadge, rowLine, type RosterRow } from './_components/customers-roster';
import { BOOK_REQUEST_TITLE } from '@/lib/chat-card-lines';

const NOW = Date.parse('2026-08-20T00:00:00Z');

function pipelineRow(lockState: string | null): PipelineCustomer {
  return customerLaneOf(
    {
      eventId: 'e1',
      thread: { threadId: 't1', inquiryStatus: 'accepted', createdAt: '2026-08-01T00:00:00Z', lastActivityAt: '2026-08-01T00:00:00Z' },
      booking: { eventVendorId: 'ev1', status: 'considering', lock_request_state: lockState, requestedAt: null, expiresAt: null },
      eventName: 'Ana & Marco',
      descriptor: 'A couple',
      eventDate: null,
      place: null,
    } as Parameters<typeof customerLaneOf>[0],
    true,
    NOW,
  )!;
}

const roster = (r: PipelineCustomer, over: Partial<RosterRow> = {}): RosterRow => ({ ...r, note: null, kind: null, quoted: false, returning: false, ...over });

test('1 · an ended ask is the row’s line, in the words the couple’s side reads (turned)', () => {
  for (const ended of ['expired', 'declined', 'cancelled'] as const) {
    const r = roster(pipelineRow(ended));
    assert.notEqual(r.lane, 'booked');
    assert.deepEqual(rowLine(r, NOW), { text: askLine(ended, 'supplier'), tone: 'quiet' }, `${ended}: the row did not name the ended ask`);
    assert.ok(eventRowLine(r, NOW, null).includes(askLine(ended, 'supplier')), `${ended}: the row's one line lost it`);
    for (const lane of ['holding', 'talking'] as const) {
      const line = rowLine({ ...r, lane, waitingKind: null }, NOW)?.text;
      assert.equal(line, askLine(ended, 'supplier'), `${ended} on ${lane}: fell through to the ${lane} line`);
    }
  }
});

test('2 · an open ask, no ask, and a booked row say what they said before', () => {
  const open = roster(pipelineRow('pending'));
  assert.equal(open.askEnded, null);
  assert.equal(open.waitingKind, 'booking_ask', 'an open ask is still answered in place');
  assert.notEqual(rowLine(open, NOW)?.text, askLine('expired', 'supplier'));
  const none = roster(pipelineRow(null));
  assert.equal(none.askEnded ?? null, null);
  const booked = roster(pipelineRow('expired'), { lane: 'booked', note: { text: 'Balance due', tone: 'warn' } });
  assert.deepEqual(rowLine(booked, NOW), { text: 'Balance due', tone: 'warn' }, 'a booked row keeps its money line');
});

test('4 · an expired ask can never wear the Holding pill — the pill is the chat card’s own title (walkthrough 3, 30 Nov)', () => {
  const card = { expired: 'expired', declined: 'not_available', cancelled: 'withdrawn' } as const;
  for (const ended of ['expired', 'declined', 'cancelled'] as const) {
    const r = roster(pipelineRow(ended));
    for (const lane of ['holding', 'talking', 'waiting'] as const) {
      const badge = rosterBadge({ ...r, lane, waitingKind: null });
      assert.notEqual(badge.word, 'Holding', `${ended} on ${lane}: the pill said Holding`);
      assert.equal(badge.word, BOOK_REQUEST_TITLE[card[ended]], `${ended} on ${lane}: the pill is not the chat's word`);
    }
  }
  // A quiet accepted enquiry with no ask still holds; a booking made since outranks the ended ask.
  assert.equal(rosterBadge({ ...roster(pipelineRow(null)), lane: 'holding' }).word, 'Holding');
  assert.equal(rosterBadge({ ...roster(pipelineRow('expired')), lane: 'booked' }).word, 'Booked');
});

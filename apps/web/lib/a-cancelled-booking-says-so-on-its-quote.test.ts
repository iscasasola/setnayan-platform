/**
 * A CANCELLED BOOKING SAYS SO ON ITS QUOTE — owner, 25 Dec 2026 ("yes to all four small choices").
 *
 * After a couple cancelled, the quote went on saying "Accepted · not booked yet" with nothing to press. Both sides now
 * read "Cancelled", the couple can ask that shop again through the ONE ask, and the old accepted price can never become
 * a new booking by itself.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASK_AGAIN_MESSAGE, ASK_AGAIN_MESSAGES, ASK_AGAIN_NO_BOOKING_MESSAGE, cancelledQuoteIds, mayAskAgain, quoteWasCancelled } from './cancelled-quote';
import { askAgainMessage, retireQuoteOfCancelledBooking as retire } from './cancelled-quote.server';
import { quoteCardState } from './quote-card-state';
import { acceptedQuoteTerms } from './accepted-quote-terms';
import { proposalPaperStatus, proposalStatusWord } from './vendor-proposals';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const none = { state: 'none' as const };

test('1 · the newest quote, retired with nothing after it, was cancelled; a replaced one was not', () => {
  assert.equal(quoteWasCancelled({ status: 'superseded', isLatest: true, handshake: none }), true);
  assert.equal(quoteWasCancelled({ status: 'superseded', isLatest: false, handshake: none }), false);
  for (const status of ['sent', 'viewed', 'declined', 'expired'])
    assert.equal(quoteWasCancelled({ status, isLatest: true, handshake: { ...none, bookingGone: true } }), false, status);
});

test('2 · a booking cancelled before this shipped: accepted, and the shop is gone from the list', () => {
  assert.equal(quoteWasCancelled({ status: 'accepted', isLatest: true, handshake: { ...none, bookingGone: true } }), true);
  assert.equal(quoteWasCancelled({ status: 'accepted', isLatest: true, handshake: none }), false);
  // A read that failed proves nothing.
  assert.equal(quoteWasCancelled({ status: 'accepted', isLatest: true, handshake: null }), false);
});

test('3 · both sides read "Cancelled", and nothing on the card books at the old price', () => {
  for (const viewer of ['couple', 'vendor'] as const)
    for (const status of ['accepted', 'superseded']) {
      const s = quoteCardState({ status, isLatest: true, viewer, handshake: 'none', cancelled: true });
      assert.equal(s.note, 'Cancelled');
      assert.deepEqual([s.offerLock, s.offerLockAnswer, s.offerCounter, s.offerRevise, s.offerAcceptUpdate], [false, false, false, false, false]);
    }
  assert.equal(proposalStatusWord('superseded', true), 'Cancelled');
  assert.equal(proposalStatusWord('superseded', false), 'Superseded');
  assert.match(proposalPaperStatus('accepted', true) ?? '', /^Cancelled/);
});

test('4 · asking again is offered only while no booking stands and none is being asked for', () => {
  const q = { status: 'superseded', isLatest: true };
  assert.equal(mayAskAgain({ ...q, handshake: none }), true);
  assert.equal(mayAskAgain({ ...q, handshake: { state: 'cancelled' } }), true);
  assert.equal(mayAskAgain({ ...q, handshake: { state: 'requested' } }), false);
  assert.equal(mayAskAgain({ ...q, handshake: { state: 'locked' } }), false);
});

test('5 · a retired quote states no terms: no deposit, no schedule, no price', () => {
  assert.equal(acceptedQuoteTerms([{ status: 'superseded', total_centavos: 5_000_000, line_items: [], payment_schedule: {} }]), null);
});

test('6 · in a list, only the newest quote of each event reads "Cancelled"', () => {
  const ids = cancelledQuoteIds([
    { proposal_id: 'a1', status: 'superseded', created_at: '2026-12-01', event_id: 'a' },
    { proposal_id: 'a2', status: 'superseded', created_at: '2026-12-02', event_id: 'a' },
    { proposal_id: 'a3', status: 'draft', created_at: '2026-12-03', event_id: 'a' },
    { proposal_id: 'b1', status: 'superseded', created_at: '2026-12-01', event_id: 'b' },
    { proposal_id: 'b2', status: 'sent', created_at: '2026-12-02', event_id: 'b' },
  ]);
  assert.deepEqual([...ids], ['a2']);
});

type Row = Record<string, unknown>;
/** A two-table stand-in for the service client: enough of the builder for the one function that writes. */
function fake(tables: Record<string, Row[]>) {
  return {
    from(name: string) {
      let patch: Row | null = null;
      const filters: ((r: Row) => boolean)[] = [];
      const run = () => {
        const rows = tables[name]!.filter((r) => filters.every((f) => f(r)));
        if (patch) rows.forEach((r) => Object.assign(r, patch));
        return { data: rows.map((r) => ({ ...r })), error: null };
      };
      const q = {
        select: () => q,
        update: (p: Row) => ((patch = p), q),
        eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
        lt: (k: string, v: string) => (filters.push((r) => r[k] != null && String(r[k]) < v), q),
        limit: () => q,
        is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), q),
        then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, no),
      };
      return q;
    },
  };
}

const quote = (): Row => ({ event_id: 'e', vendor_profile_id: 'v', status: 'accepted', total_centavos: 5_000_000, resolved_at: '2026-12-10' });
const pick = (over: Row = {}): Row => ({ vendor_id: 'p', event_id: 'e', marketplace_vendor_id: 'v', status: 'considering', lock_request_state: 'cancelled', lock_agreed_at: '2026-12-11', lock_request_cancelled_at: '2026-12-12', total_cost_php: 50000, ...over });
const go = (db: Record<string, Row[]>, cancelled = false) => retire(fake(db) as never, { eventId: 'e', vendorProfileId: 'v', cancelled });

test('7 · retiring: the accepted quote goes and its price leaves the list; a standing booking is never touched', async () => {
  const gone = { event_vendors: [] as Row[], vendor_proposals: [quote()] };
  assert.equal(await go(gone), 'retired');
  assert.equal(gone.vendor_proposals[0]!.status, 'superseded');
  assert.equal(await go(gone), 'none', 'a second run finds nothing to do');

  const undone = { event_vendors: [pick()], vendor_proposals: [quote()] };
  assert.equal(await go(undone), 'retired');
  assert.equal(undone.event_vendors[0]!.total_cost_php, null, 'the old price is still waiting on the list');

  const typed = { event_vendors: [pick({ total_cost_php: 41000 })], vendor_proposals: [quote()] };
  await go(typed);
  assert.equal(typed.event_vendors[0]!.total_cost_php, 41000, 'a price somebody typed was cleared');

  for (const over of [{ status: 'contracted' }, { status: 'shortlisted', lock_request_state: 'pending' }]) {
    const booked = { event_vendors: [pick(over)], vendor_proposals: [quote()] };
    assert.equal(await go(booked), 'kept');
    assert.equal(booked.vendor_proposals[0]!.status, 'accepted');
  }
});

/** Accepted, not booked yet: the pick has never been asked to book. */
const waiting = { lock_request_state: null, lock_agreed_at: null, lock_request_cancelled_at: null };

test('7a · adding the same shop again beside a pick it already has keeps an accepted quote that was never booked', async () => {
  // `saveVendorToPicks` asks before it inserts: what is on the event at that moment decides.
  for (const over of [waiting, { ...waiting, archived_at: '2026-12-11', archived_by_lock_of: 'other' }]) {
    const db = { event_vendors: [pick(over)], vendor_proposals: [quote()] };
    assert.equal(await go(db), 'kept');
    assert.equal(db.vendor_proposals[0]!.status, 'accepted');
    assert.equal(db.event_vendors[0]!.total_cost_php, 50000, 'its price was cleared');
  }
  const src = read('app/(shell)/explore/actions.ts');
  assert.ok(src.indexOf('await retireQuoteOfCancelledBooking(') < src.indexOf('const { data: inserted, error: iError }'), 'asked after the pick was added');
});

test('7b · removing one of two picks of a shop keeps the quote; removing the last one retires it', async () => {
  const db = { event_vendors: [pick(waiting), pick({ ...waiting, vendor_id: 'p2', total_cost_php: null })], vendor_proposals: [quote()] };
  db.event_vendors.pop();
  assert.equal(await go(db), 'kept');
  assert.equal(db.vendor_proposals[0]!.status, 'accepted');
  assert.equal(db.event_vendors[0]!.total_cost_php, 50000);
  db.event_vendors.pop();
  assert.equal(await go(db), 'retired');
});

test('7c · a real cancel retires it whatever else is on the list, and a quote accepted after an undo is a new one', async () => {
  const cancelled = { event_vendors: [pick(waiting)], vendor_proposals: [quote()] };
  assert.equal(await go(cancelled, true), 'retired');
  const since = { event_vendors: [pick()], vendor_proposals: [{ ...quote(), resolved_at: '2026-12-20' } as Row] };
  assert.equal(await go(since), 'none');
  assert.equal(since.vendor_proposals[0]!.status, 'accepted');
  assert.match(read('lib/thread-lock-handshake.server.ts'), /\.eq\('status', 'accepted'\)\s*\.gte\('resolved_at', undoneAt\)/);
});

test('8 · every way a booking is cancelled, and every way the shop comes back, retires the old quote', () => {
  const vendors = read('app/dashboard/[eventId]/vendors/actions.ts');
  const body = (name: string) => {
    const at = vendors.indexOf(`export async function ${name}(`);
    assert.notEqual(at, -1, name);
    return vendors.slice(at, vendors.indexOf('\nexport async function ', at + 10));
  };
  for (const name of ['cancelBookingAsHost', 'deleteVendor', 'revertVendorToConsidering'])
    assert.match(body(name), /await retireQuoteOfCancelledBooking\(createAdminClient\(\)/, name);
  for (const name of ['cancelBookingAsHost', 'revertVendorToConsidering']) assert.match(body(name), /cancelled: true/, name);
  assert.doesNotMatch(body('deleteVendor'), /cancelled: true/, 'taking one pick off is not by itself a cancel');
  assert.match(read('app/(shell)/explore/actions.ts'), /await retireQuoteOfCancelledBooking\(admin,/);

  const ask = read('app/v/[slug]/inquiry-actions.ts');
  const retireAt = ask.indexOf('const old = await retireQuoteOfCancelledBooking(admin');
  assert.ok(retireAt > 0 && retireAt < ask.indexOf('.upsert('), 'the old quote must be retired before the shop is asked');
  assert.match(ask, /if \(old === 'failed'\) return \{ status: 'error'/, 'a quote that could not be retired must stop the ask');
});

test('9 · the button is the existing ask, and the message names no price', () => {
  const chat = read('app/_components/chat-message-stream.tsx');
  assert.match(chat, /const askAgain = viewerRole === 'couple' && !readOnly && mayAskAgain\(quoteFacts\)/);
  for (const file of ['app/_components/chat-message-stream.tsx', 'app/proposals/[publicId]/page.tsx'])
    assert.match(read(file), /<ContactShortlistVendorButton[\s\S]{0,400}?askAgain=\{\{/, file);
  for (const words of ASK_AGAIN_MESSAGES) assert.doesNotMatch(words, /₱|\d/);
});

test('10 · asking again says "we cancelled" only where a booking was cancelled', async () => {
  const says = (picks: Row[], released: Row[] = []) =>
    askAgainMessage(fake({ event_vendors: picks, event_vendor_packages: released }) as never, { eventId: 'e', vendorProfileId: 'v' });
  assert.equal(await says([pick()]), ASK_AGAIN_MESSAGE);
  assert.equal(await says([pick({ lock_agreed_at: null })]), ASK_AGAIN_NO_BOOKING_MESSAGE, 'an ask that was taken back was no booking');
  assert.equal(await says([]), ASK_AGAIN_NO_BOOKING_MESSAGE);
  const booking = (status: string, shop = 'v') => ({ event_id: 'e', status, 'vendor_packages.vendor_profile_id': shop });
  assert.equal(await says([], [booking('released')]), ASK_AGAIN_MESSAGE);
  assert.equal(await says([], [booking('considering'), booking('released', 'other')]), ASK_AGAIN_NO_BOOKING_MESSAGE);
});

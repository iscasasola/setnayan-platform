/**
 * WALK OF 29 DEC 2026: a new couple gave no guest count, and the supplier read "Est. pax 2" — the couple's own two names.
 * Nobody gave a count → "Not set yet", everywhere a supplier reads it. A real guest on the list, a number the hosts typed
 * or a closed list → as before. The quote maker and the send hold the same line.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { askedCountOf, heldPax, nobodyGaveACount, pricedCounts, type GivenCountRow } from './guest-count-given';
import { billedPax, needsGuestCount, openingPax } from './quote-money';

const PLATE = [{ basis: 'per_pax', rate_centavos: 50_000 }];

const row = (o: Partial<GivenCountRow> = {}): GivenCountRow => ({
  event_id: 'e',
  estimated_pax: null,
  final_pax: null,
  guest_count_locked_at: null,
  guests: [{ guest_id: 'b', role: 'bride' }, { guest_id: 'g', role: 'groom' }],
  event_members: [],
  ...o,
});

test('only the hosts’ own names on the list is no count', () => {
  assert.equal(nobodyGaveACount(row()), true);
  assert.equal(nobodyGaveACount(row({ guests: [] })), true);
  assert.equal(nobodyGaveACount(row({ guests: [{ guest_id: 'c', role: 'celebrant' }] })), true);
  const cousin = [{ guest_id: 'b', role: 'bride' }, { guest_id: 'x', role: 'guest' }];
  assert.equal(nobodyGaveACount(row({ guests: cousin, event_members: [{ guest_id: 'x', member_type: 'couple' }] })), true, 'a co-host is a host');
  assert.equal(nobodyGaveACount(row({ guests: cousin, event_members: [{ guest_id: 'x', member_type: 'guest' }] })), false);
});

test('one real guest, a typed number or a closed list is a count', () => {
  assert.equal(nobodyGaveACount(row({ guests: [{ guest_id: 'b', role: 'bride' }, { guest_id: 'x', role: 'guest' }] })), false);
  assert.equal(nobodyGaveACount(row({ estimated_pax: 120 })), false);
  assert.equal(nobodyGaveACount(row({ final_pax: 2 })), false);
  assert.equal(nobodyGaveACount(row({ guest_count_locked_at: '2026-12-01' })), false);
});

const src = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');
test('every place a supplier reads the count asks first', () => {
  for (const [rel, says] of [
    ['lib/supplier-event-lines.server.ts', /pricedCounts\(\{ live: t\?\.pax_current, atInquiry: t\?\.pax_at_inquiry \}, noCount\.get\(eventId\)\)/],
    ['lib/vendor-overview.ts', /paxAtInquiry: askedCountOf\(t\.pax_at_inquiry, noCount\.get\(t\.event_id\)\)/],
    ['app/api/v1/vendor/leads/route.ts', /pricedCounts\(\{ live: r\.pax_current, atInquiry: r\.pax_at_inquiry \}, noCount\.get\(r\.event_id\)\)/],
    ['app/vendor-dashboard/clients/[eventId]/page.tsx', /pricedCounts\(\{ live: thread\?\.pax_current, atInquiry: thread\?\.pax_at_inquiry \}, hostNames\)/],
    ['app/vendor-dashboard/messages/[threadId]/page.tsx', /guestCounts: GuestCounts = pricedCounts\(\{ live: headerPax, atInquiry: thread\.pax_at_inquiry \}, hostNames\)/],
    ['app/dashboard/[eventId]/messages/[threadId]/page.tsx', /guestCounts = pricedCounts\(\{ live: livePaxUnread \? null : \(livePax \?\? thread\.pax_current\), atInquiry: thread\.pax_at_inquiry \}, livePaxSourced\.hostNames\)/],
    ['app/_components/cake-maker/cake-actions.ts', /eventsWithNoCountGiven\(createAdminClient\(\), \[t\.event_id\]\)/],
  ] as const) assert.match(src(rel), says, rel);
});

test('no number: the maker gets none, and the send holds the sender to it', () => {
  assert.deepEqual(pricedCounts({ live: 2, atInquiry: 2 }, 2), { live: null, atInquiry: null });
  const sent = { live: 2, min: 0, billed: 2 };
  assert.deepEqual(heldPax(sent, 2, 2), { live: 0, min: 0, billed: 0 });
  assert.equal(needsGuestCount(PLATE, heldPax(sent, 2, 2)!.billed), true, 'Send waits for a "Bill at least"');
  assert.equal(heldPax(null, 2, 2), null, 'a sent quote changed in the chat says no count, and goes as before');
  assert.equal(needsGuestCount(PLATE, heldPax({ live: 2, min: 50, billed: 50 }, 2, 2)!.billed), false, 'the supplier’s own minimum is a count');
  const chat = src('app/vendor-dashboard/messages/[threadId]/page.tsx');
  assert.match(chat, /requestedPax=\{guestCounts\.atInquiry \?\? guestCounts\.live\}\s*livePax=\{guestCounts\.live\}\s*paxKnown=\{guestCounts\.atInquiry != null \|\| guestCounts\.live != null\}/);
  const send = src('lib/proposal-send.ts');
  assert.match(send, /heldPax\(input\.pax, thread\.pax_at_inquiry \?\? null, hostNames\)/);
  assert.match(send, /\.\.\.quotePaxSnapshot\(paxSent\)/);
});

test('a number given, or a real guest: the live count is used as before', () => {
  assert.deepEqual(pricedCounts({ live: 120, atInquiry: 100 }, undefined), { live: 120, atInquiry: 100 });
  assert.deepEqual(pricedCounts({ live: 3, atInquiry: 2 }, undefined), { live: 3, atInquiry: 2 });
  const sent = { live: 3, min: 0, billed: 3 };
  assert.equal(heldPax(sent, 2, undefined), sent);
});

test('a number they gave when they asked stands, also when the list is empty again', () => {
  assert.equal(askedCountOf(150, 2), 150);
  assert.equal(askedCountOf(2, 1), null, 'the couple’s own two names, one taken off since');
  assert.equal(heldPax({ live: 0, min: 0, billed: 150 }, 150, 2)!.billed, 150);
});

test('an old quote revised opens at the minimum it was sent with, and waits when it had none', () => {
  const opens = (minPax: number) => billedPax(openingPax(null, null) ?? 0, minPax);
  assert.equal(opens(50), 50);
  assert.equal(needsGuestCount(PLATE, opens(0)), true);
});

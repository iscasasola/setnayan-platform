/**
 * WALK OF 29 DEC 2026: a new couple gave no guest count, and the supplier read "Est. pax 2" — the couple's own two names.
 * Nobody gave a count → "Not set yet", everywhere a supplier reads it. A real guest on the list, a number the hosts typed
 * or a closed list → as before. Words only: the quote's own count is not decided here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { nobodyGaveACount, type GivenCountRow } from './guest-count-given';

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
    ['lib/supplier-event-lines.server.ts', /noCount\.has\(eventId\) \? null : t\?\.pax_current/],
    ['lib/vendor-overview.ts', /paxAtInquiry: noCount\.has\(t\.event_id\) \? null :/],
    ['app/api/v1/vendor/leads/route.ts', /pax: noCount\.has\(r\.event_id\) \? null :/],
    ['app/vendor-dashboard/clients/[eventId]/page.tsx', /const paxAsked = noCount \? null :/],
    ['app/vendor-dashboard/messages/[threadId]/page.tsx', /live: noCount \? null : [\s\S]{0,40}\n\s*atInquiry: noCount \? null :/],
  ] as const) assert.match(src(rel), says, rel);
});

test('the quote starts from the count it started from', () => {
  const chat = src('app/vendor-dashboard/messages/[threadId]/page.tsx');
  assert.match(chat, /requestedPax=\{thread\.pax_at_inquiry \?\? headerPax \?\? null\}\s*livePax=\{headerPax \?\? null\}\s*paxKnown=\{thread\.pax_at_inquiry != null \|\| headerPax != null\}/);
});

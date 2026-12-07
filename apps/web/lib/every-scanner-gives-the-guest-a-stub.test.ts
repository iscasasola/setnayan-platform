/**
 * 🎟 EVERY SCANNER GIVES THE GUEST A STUB — owner 2026-12-07 ("whichever scanner they choose, [each guest] gets
 * virtual claim stubs"; "OK all" on `qr_ticket_and_event_day_2026-12-07_fable.html`, frame B).
 *
 *   1 · one stub per service, every state in the drawing: To claim · Claimed · Being made · Ready · Received ·
 *       Unlimited (not yet, counted) · timed (Later · Open · Ends soon · Closed).
 *       "1 claim gives 2" food is Once (owner, 7 Dec): the same words as a souvenir.
 *   2 · "Ends soon" is the last 15 minutes, said on the stub only; Closed still shows the number (owner Q4, Q5).
 *   3 · Ready lifts to the top, then what ends soon, then what is open, then what is done.
 *   4 · the stubs are built from the event's list + the guest's own numbers: grouped per service, newest first, a
 *       received print timed when it was handed over, and a number whose service is no longer listed still shown.
 *   5 · a read that failed says so ("Couldn't read your stubs" + Try again) — never an empty list.
 *   6 · the timed end comes ONLY through the guests' schedule fence; a task's words are never read.
 *
 * Sabotage (recorded in the PR): make Closed say Open → 1 red; make "Ends soon" 30 min → 2 red; drop the RANK sort
 * → 3 red; return [] instead of null on a failed read → 5 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildClaimStubs, claimStubView, sortedStubViews, STUB_ENDS_SOON_MS, type ClaimStub } from './claim-stubs';
import { stripComments } from './strip-comments';
import type { GuestScanNumber } from './supplier-scan.server';

const NOW = Date.parse('2026-12-18T12:30:00Z');
const MIN = 60_000;
const base = { key: 'k', service: 'Photo booth', tile: 'photo_booth', shop: 'Sample Booth', claims: [], window: null } as const;
const stub = (s: Partial<ClaimStub>): ClaimStub => ({ ...base, mode: 'once', ...s }) as ClaimStub;
const said = (s: Partial<ClaimStub>, now = NOW) => {
  const v = claimStubView(stub(s), now);
  return `${v.badge} | ${v.number ?? '-'} | ${v.line}`;
};
const timed = (startMin: number, endMin: number) => ({
  mode: 'unlimited' as const,
  window: { startMs: NOW + startMin * MIN, endMs: NOW + endMin * MIN, start: '9:00 pm', end: '11:00 pm' },
});
const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

test('1 · every state of the stub, in the drawing’s words', () => {
  assert.equal(said({ mode: 'once' }), 'To claim | - | Show your QR at the booth.');
  assert.equal(said({ mode: 'once', claims: [{ number: 89, state: 'received', at: '6:05 pm' }] }), 'Claimed | #0089 | Claimed 6:05 pm');
  assert.equal(said({ mode: 'ordered_received' }), 'To claim | - | Show your QR at the booth.');
  assert.equal(said({ mode: 'ordered_received', claims: [{ number: 42, state: 'ordered', at: '7:41 pm' }] }), 'Being made | #0042 | Being prepared');
  assert.equal(said({ mode: 'ordered_received', claims: [{ number: 42, state: 'ready', at: '7:41 pm' }] }), 'Ready | #0042 | Ready — claim it now');
  assert.equal(said({ mode: 'ordered_received', claims: [{ number: 42, state: 'received', at: '8:20 pm' }] }), 'Received | #0042 | Received 8:20 pm');
  assert.equal(said({ mode: 'unlimited' }), 'Unlimited | - | Claim as often as you like.');
  assert.equal(claimStubView(stub({ mode: 'unlimited' }), NOW).tone, 'todo', 'not used yet: the hollow dot, as To claim');
  assert.equal(claimStubView(stub({ mode: 'unlimited', claims: [{ number: 1, state: 'received', at: '7:00 pm' }] }), NOW).tone, 'live');
  assert.equal(said({ mode: 'unlimited', claims: [{ number: 97, state: 'received', at: '7:20 pm' }] }), 'Unlimited | #0097 | Claimed once · 7:20 pm');
  assert.equal(
    said({
      mode: 'group_session',
      claims: [
        { number: 131, state: 'received', at: '8:12 pm' },
        { number: 97, state: 'received', at: '7:20 pm' },
        { number: 54, state: 'received', at: '6:48 pm' },
      ],
    }),
    'Unlimited | #0131 | Claimed 3 times · last 8:12 pm',
    'a donut wall counts, so the guest (and the supplier) know it was claimed',
  );
  assert.equal(said(timed(30, 150)), 'Later | - | Open 9:00 pm to 11:00 pm');
  assert.equal(said(timed(-60, 90)), 'Open | - | Open until 11:00 pm');
  assert.equal(said({ ...timed(-60, -1), claims: [{ number: 40, state: 'received', at: '7:10 pm' }] }), 'Closed | #0040 | Closed · ended 11:00 pm');
});

test('2 · "Ends soon" is the last fifteen minutes; a moment past the end is Closed', () => {
  assert.equal(STUB_ENDS_SOON_MS, 15 * MIN);
  assert.equal(said(timed(-60, 16)), 'Open | - | Open until 11:00 pm', 'sixteen minutes left is still Open');
  assert.equal(said(timed(-60, 15)), 'Ends soon | - | Ends in 15 min');
  assert.equal(said({ ...timed(-60, 0) }, NOW - 30_000), 'Ends soon | - | Ends in 1 min', 'never "Ends in 0 min"');
  assert.equal(said(timed(-60, 0)), 'Closed | - | Closed · ended 11:00 pm', 'the end itself is Closed');
  assert.equal(claimStubView(stub(timed(-60, 10)), NOW).tone, 'soon');
  assert.equal(claimStubView(stub(timed(-60, 10)), NOW + 10 * MIN).tone, 'done', 'the same stub turns on its own: the phone asks again');
});

test('3 · Ready first, then what ends soon, then open, then done — each group in its order', () => {
  const rows = sortedStubViews(
    [
      stub({ key: 'claimed', claims: [{ number: 1, state: 'received', at: '6:00 pm' }] }),
      stub({ key: 'todo' }),
      stub({ key: 'soon', ...timed(-60, 5) }),
      stub({ key: 'ready', mode: 'ordered_received', claims: [{ number: 2, state: 'ready', at: '7:00 pm' }] }),
      stub({ key: 'open', ...timed(-60, 90) }),
    ],
    NOW,
  ).map((r) => r.stub.key);
  assert.deepEqual(rows, ['ready', 'soon', 'todo', 'open', 'claimed']);
});

test('4 · the stubs: one per listed service, newest number first, and a held number never disappears', () => {
  const n = (number: number, coverageId: string | null, at: string, state: GuestScanNumber['state'] = 'received', receivedAt: string | null = null): GuestScanNumber => ({
    number,
    service: 'Old desk',
    shop: 'Old shop',
    at,
    state,
    coverageId,
    mode: 'once',
    receivedAt,
  });
  const stubs = buildClaimStubs({
    services: [
      { key: '1', service: 'Donut wall', tile: 'dessert', shop: 'Sample Donuts', mode: 'unlimited', window: null },
      { key: '2', service: 'Photo prints', tile: 'prints', shop: 'Sample Prints', mode: 'ordered_received', window: null },
      { key: '3', service: 'Souvenir', tile: null, shop: 'Sample Gifts', mode: 'once', window: null },
      { key: '4', service: 'Odd', tile: null, shop: null, mode: 'not_a_mode', window: null },
    ],
    numbers: [
      n(5, '1', '2026-12-18T10:00:00Z'),
      n(9, '1', '2026-12-18T11:00:00Z'),
      n(7, '2', '2026-12-18T10:30:00Z', 'received', '2026-12-18T12:20:00Z'),
      n(3, null, '2026-12-18T09:00:00Z'),
    ],
    clock: (iso) => iso.slice(11, 16),
  });
  assert.deepEqual(
    stubs.map((s) => [s.key, s.claims.map((c) => `${c.number}@${c.at}`)]),
    [
      ['1', ['9@11:00', '5@10:00']],
      ['2', ['7@12:20']],
      ['3', []],
      ['4', []],
      ['n3', ['3@09:00']],
    ],
    'grouped per service, newest first; a print is timed when handed over; an old desk number keeps its own stub',
  );
  assert.equal(stubs[3]!.mode, null, 'an unknown mode is not trusted');
  assert.equal(stubs[4]!.service, 'Old desk');
});

test('5 · a failed read says so, with Try again — never an empty list', () => {
  const reader = src('lib/guest-claim-stubs.server.ts');
  assert.equal((reader.match(/return null;/g) ?? []).length, 2, 'both failure paths return null (an error, a throw)');
  assert.doesNotMatch(reader, /return \[\];/, 'a failed read never becomes "nothing to claim"');
  const card = src('app/[slug]/_components/your-number-card.tsx');
  assert.match(card, /stubs === null \?/);
  assert.match(card, /Couldn&rsquo;t read your stubs/);
  assert.match(card, /<SeatReloadButton label="Try again" \/>/);
});

test('6 · the end time comes only through the guests’ schedule fence; a task’s words are never read', () => {
  const reader = src('lib/guest-claim-stubs.server.ts');
  assert.match(reader, /fetchPublicScheduleBlocks\(admin, eventId, staged\)/);
  assert.doesNotMatch(reader, /from\('event_schedule_blocks'\)/, 'never the blocks table directly');
  assert.match(reader, /from\('event_schedule_tasks'\)\.select\('block_id, vendor_id'\)/, 'only which booking a moment is for');
  assert.match(reader, /admin\.rpc\('event_claim_stub_services'/);
});

/**
 * ONE HONEST ANSWER TO "IS THIS SHOP BOOKED?" — the rule, and the wiring.
 *
 * Two halves, because either one alone passes while the product is broken:
 *
 *   1. THE RULE. `admitRoomBookings` is pure, so the two booking paths that
 *      write no schedule-pool row can be proved without a database.
 *   2. THE WIRING. Every rule in this file would still pass if the day-of
 *      screens quietly went back to asking the pool — which is the exact state
 *      this piece exists to end. So the ten call sites are counted, and the two
 *      readers that must NEVER widen are counted too.
 *
 * Source scans strip comments FIRST: this change deliberately writes the words
 * `fetchVendorPoolBookings` and `fetchVendorRoomEvents` into prose at the very
 * files it is counting, so a raw-source match would report the defect it just
 * fixed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  admitRoomBookings,
  dedupe,
  type BookingRow,
  type RoomEventRow,
  type VendorRoomEvent,
} from './vendor-room-access-rule';
import { BOOKED_VENDOR_STATUSES } from './vendors';

const ROOT = join(import.meta.dirname, '..');
const code = (p: string) =>
  readFileSync(join(ROOT, p), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const DAY = (over: Partial<RoomEventRow> = {}): RoomEventRow => ({
  display_name: 'Ana & Marco',
  event_date: '2026-12-12',
  event_date_precision: 'day',
  ...over,
});

const events = (m: Record<string, RoomEventRow>) => new Map(Object.entries(m));
const threads = (m: Record<string, string> = {}) => new Map(Object.entries(m));

// ── 1 · THE RULE ───────────────────────────────────────────────────────────

test('ARM 2 — a supplier who pressed Agree is booked, with no pool row anywhere', () => {
  const rows: BookingRow[] = [
    { vendor_id: 'ev-1', event_id: 'e-1', lock_request_state: 'agreed' },
  ];
  const out = admitRoomBookings(rows, new Set(), events({ 'e-1': DAY() }), threads());
  assert.equal(out.length, 1);
  const [only] = out;
  assert.ok(only);
  assert.equal(only.via, 'lock_agreed');
  assert.equal(only.eventId, 'e-1');
  assert.equal(only.bookedDate, '2026-12-12');
  assert.equal(only.poolBookingId, null, 'an agreed booking holds no pool row');
});

test('ARM 3 — a claimed Locked QR books the shop, and this is the arm the build note MISSED', () => {
  // vendor_claim_locked_qr (read out of prod) writes status='deposit_paid' and
  // NEVER writes lock_request_state. The specified arm 2 alone would leave this
  // supplier invisible with money already moved.
  const rows: BookingRow[] = [
    { vendor_id: 'ev-2', event_id: 'e-2', lock_request_state: null },
  ];
  const viaArm2Only = admitRoomBookings(rows, new Set(), events({ 'e-2': DAY() }), threads());
  assert.equal(viaArm2Only.length, 0, 'arm 2 cannot see a Locked QR booking — this is why arm 3 exists');

  const out = admitRoomBookings(rows, new Set(['ev-2']), events({ 'e-2': DAY() }), threads());
  assert.equal(out.length, 1);
  assert.equal(out[0]?.via, 'locked_qr');
});

test('ARM 4 — a supplier the couple added by hand, who joined from their link and was APPROVED, is booked', () => {
  // answer_claim_access_request bonds the record and (paid) books it, but writes no pool row, no
  // lock_request_state and no Locked QR. Without arm 4 the day-of console said "not yet" on the day itself.
  const rows: BookingRow[] = [
    { vendor_id: 'ev-9', event_id: 'e-9', lock_request_state: null },
    { vendor_id: 'ev-10', event_id: 'e-9', lock_request_state: null },
  ];
  const before = admitRoomBookings(rows, new Set(), events({ 'e-9': DAY() }), threads());
  assert.equal(before.length, 0, 'arms 2 and 3 cannot see an approved claim — this is why arm 4 exists');
  const out = admitRoomBookings(rows, new Set(), events({ 'e-9': DAY() }), threads(), new Set(['ev-9']));
  assert.equal(out.length, 1, 'arm 4 is keyed by ROW: another row on the same event is not admitted by it');
  assert.equal(out[0]?.via, 'claim_approved');
  assert.equal(out[0]?.eventVendorId, 'ev-9');
});

test('ARM 4 needs the shop\'s own acts, never the couple\'s writable columns alone (controller review of #9022)', () => {
  const src = code('lib/vendor-room-reads.ts');
  const fn = src.slice(src.indexOf('export async function readApprovedClaimEventVendorIds('));
  assert.match(fn, /from\('event_access_requests'\)[\s\S]*\.eq\('vendor_profile_id', vendorProfileId\)[\s\S]*\.eq\('kind', 'claim'\)/);
  assert.match(fn, /decisions\?\.access !== 'granted'/, 'a declined ask must not admit');
  assert.match(fn, /from\('vendor_event_unlocks'\)/, 'the shop-side unlock was dropped');
  assert.match(fn, /from\('vendor_team_members'\)[\s\S]*members\.has\(a\.requester_user_id\)/, 'the requester is not checked to be the shop\'s own');
  assert.match(fn, /from\('vendor_invites'\)[\s\S]*\.eq\('claimed_vendor_profile_id', vendorProfileId\)[\s\S]*\.eq\('status', 'claimed'\)/);
  assert.match(fn, /claimedBy\.has\(`\$\{a\.event_id\}::\$\{a\.requester_user_id\}`\)/, 'the claimed invite must be the requester\'s own');
  assert.match(fn, /ids\.add\(a\.event_vendor_id\)/, 'arm 4 must be keyed by the ask\'s row (not browser-writable), never by event');
  assert.doesNotMatch(fn, /ids\.add\(a\.event_id\)/);
  const rule = code('lib/vendor-room-access-rule.ts');
  assert.match(rule, /approvedClaimEventVendorIds\.has\(row\.vendor_id\)/);
  const wire = code('lib/vendor-room-access.ts');
  assert.match(wire, /admitRoomBookings\(candidates, claimed, eventById, threadByEvent, claimApproved\.ids\)/);
});

test('a claimed token pointing at a booking that does NOT name this shop admits nothing', () => {
  // A shop can write its own vendor_locked_qr_tokens rows (the RLS policy is
  // FOR ALL on vendor_profile_id), so the token alone is not the proof. The
  // candidate set is scoped in SQL to marketplace_vendor_id = this shop, so a
  // token naming a foreign booking has no candidate row to match.
  const out = admitRoomBookings([], new Set(['someone-elses-ev']), events({}), threads());
  assert.equal(out.length, 0);
});

test('a booking the couple merely typed in is NOT booked', () => {
  // event_vendors_couple_write is FOR ALL with no column list, so a couple can
  // set any status they like. Status alone is never the answer.
  const rows: BookingRow[] = [
    { vendor_id: 'ev-3', event_id: 'e-3', lock_request_state: null },
    { vendor_id: 'ev-4', event_id: 'e-4', lock_request_state: 'pending' },
    { vendor_id: 'ev-5', event_id: 'e-5', lock_request_state: 'declined' },
    { vendor_id: 'ev-6', event_id: 'e-6', lock_request_state: 'cancelled' },
    { vendor_id: 'ev-7', event_id: 'e-7', lock_request_state: 'expired' },
  ];
  const out = admitRoomBookings(
    rows,
    new Set(),
    events(Object.fromEntries(rows.map((r) => [r.event_id, DAY()]))),
    threads(),
  );
  assert.deepEqual(out, [], 'only the shop saying yes admits a booking');
});

test('an event with no SETTLED day is refused — a placeholder date is not a booking day', () => {
  // Production holds a 'year'-precision event carrying an event_date right now.
  // Without this filter a supplier would get a full day-of console on a date
  // nobody has agreed to.
  const rows: BookingRow[] = [
    { vendor_id: 'ev-8', event_id: 'e-8', lock_request_state: 'agreed' },
    { vendor_id: 'ev-9', event_id: 'e-9', lock_request_state: 'agreed' },
    { vendor_id: 'ev-10', event_id: 'e-10', lock_request_state: 'agreed' },
  ];
  const out = admitRoomBookings(
    rows,
    new Set(),
    events({
      'e-8': DAY({ event_date_precision: 'year' }),
      'e-9': DAY({ event_date_precision: 'month' }),
      'e-10': DAY({ event_date: null }),
    }),
    threads(),
  );
  assert.deepEqual(out, []);
});

test('an event row that could not be read admits nothing rather than guessing a date', () => {
  const rows: BookingRow[] = [
    { vendor_id: 'ev-11', event_id: 'e-missing', lock_request_state: 'agreed' },
  ];
  assert.deepEqual(admitRoomBookings(rows, new Set(), events({}), threads()), []);
});

test('the chat thread rides along when there is one, and null is not an error', () => {
  const rows: BookingRow[] = [
    { vendor_id: 'ev-12', event_id: 'e-12', lock_request_state: 'agreed' },
    { vendor_id: 'ev-13', event_id: 'e-13', lock_request_state: 'agreed' },
  ];
  const out = admitRoomBookings(
    rows,
    new Set(),
    events({ 'e-12': DAY(), 'e-13': DAY() }),
    threads({ 'e-12': 't-12' }),
  );
  assert.equal(out.find((e) => e.eventId === 'e-12')?.threadId, 't-12');
  assert.equal(out.find((e) => e.eventId === 'e-13')?.threadId, null);
});

test('an unnamed event still reads as a Setnayan event, never as empty', () => {
  const out = admitRoomBookings(
    [{ vendor_id: 'ev-14', event_id: 'e-14', lock_request_state: 'agreed' }],
    new Set(),
    events({ 'e-14': DAY({ display_name: null }) }),
    threads(),
  );
  assert.equal(out[0]?.eventName, 'A Setnayan event');
});

// ── dedupe: a pool row and an agreed row for the same day are ONE booking ───

test('a pool booking WINS over an agreed row for the same day, so poolId survives', () => {
  const pool: VendorRoomEvent = {
    poolBookingId: 'pb-1',
    poolId: 'p-1',
    eventId: 'e-1',
    bookedDate: '2026-12-12',
    eventName: 'Ana & Marco',
    threadId: null,
    via: 'schedule_pool',
    eventVendorId: null,
  };
  const agreed = admitRoomBookings(
    [{ vendor_id: 'ev-1', event_id: 'e-1', lock_request_state: 'agreed' }],
    new Set(),
    events({ 'e-1': DAY() }),
    threads(),
  );
  const out = dedupe([pool, ...agreed]);
  assert.equal(out.length, 1, 'one booking, not two');
  assert.equal(out[0]?.poolId, 'p-1', 'the pool row must not be replaced by a null-pool one');
});

test('a multi-day celebration keeps every day it is booked for', () => {
  const mk = (date: string): VendorRoomEvent => ({
    poolBookingId: `pb-${date}`,
    poolId: 'p-1',
    eventId: 'e-1',
    bookedDate: date,
    eventName: 'Ana & Marco',
    threadId: null,
    via: 'schedule_pool',
    eventVendorId: null,
  });
  const out = dedupe([mk('2026-12-13'), mk('2026-12-12')]);
  assert.equal(out.length, 2, 'dedupe is on (event, date), never on event alone');
  assert.deepEqual(out.map((e) => e.bookedDate), ['2026-12-12', '2026-12-13'], 'sorted by day');
});

// ── 2 · THE WIRING ─────────────────────────────────────────────────────────

const ROOM_SITES: ReadonlyArray<readonly [string, number]> = [
  ['app/vendor-dashboard/on-the-day/page.tsx', 1],
  // 4 → 5 (23 Nov): `hubToolEntry`, the hub tools' one writer, asks the room read like every other day-of write.
  ['app/vendor-dashboard/on-the-day/actions.ts', 5],
  ['app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx', 2],
  ['app/vendor-dashboard/on-the-day/live/[eventId]/papic/page.tsx', 1],
  ['app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-command/actions.ts', 1],
  ['app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-command/access-actions.ts', 1],
  // SUP-8 · the Overview's "Upcoming" list — not day-of, but the same question
  // ("which events is this shop booked on?"), and it was the one leave-behind
  // named as a real gap rather than a deliberate choice.
  ['lib/vendor-overview.ts', 1],
  // (S43 · My Customers → Clients, "Booked via Setnayan" sat here. Retired by
  // S-PR2, 2026-10-13: those customers are People rows, whose booked lane is
  // `customerLaneOf` over the shop's `event_vendors` rows — `lockRequestStateOf`
  // reads `contracted` (an agreed lock) and `deposit_paid` (a claimed Locked QR)
  // as booked, so neither arm needs the room read there.)
];

test('every day-of screen asks the room read, and none of them still asks the pool', () => {
  let total = 0;
  for (const [file, expected] of ROOM_SITES) {
    const src = code(file);
    // `fetchVendorRoomEventsDetailed` is the same room read, plus whether it
    // reached the end (the uncapped reads, 2026-09-20).
    const calls = [...src.matchAll(/fetchVendorRoomEvents(?:Detailed)?\(/g)].length;
    assert.equal(calls, expected, `${file} should call fetchVendorRoomEvents ${expected}×, got ${calls}`);
    assert.equal(
      [...src.matchAll(/fetchVendorPoolBookings\(/g)].length,
      0,
      `${file} went back to the raw pool read — an agreed or Locked-QR booking is invisible again`,
    );
    total += calls;
  }
  assert.equal(total, 12, 'eleven day-of call sites in six files (the hub tools’ writer joined 23 Nov), plus the Overview’s Upcoming');
});

test('the Upcoming row id does not depend on a pool row (SUP-8)', () => {
  // An agreed or Locked-QR booking has no poolBookingId; keyed on it, every
  // such row would render as `up-null` and React would collapse them.
  const src = code('lib/vendor-overview.ts');
  assert.equal([...src.matchAll(/poolBookingId/g)].length, 0, 'the Overview still reads poolBookingId');
  assert.match(src, /id: upcomingRowId\(b\)/);
  assert.match(src, /return `up-\$\{b\.eventId\}-\$\{b\.bookedDate\}`/, 'the id must be the dedupe key: (event, date)');
});

test('⛔ THE PUBLIC SHOP PAGE MUST NEVER USE THE ROOM READ', () => {
  // The room read admits an AGREED-but-unpaid booking. app/v/[slug] is served to
  // strangers, so widening it here publishes weddings nobody has paid a
  // downpayment on.
  const src = code('app/v/[slug]/page.tsx');
  assert.equal([...src.matchAll(/fetchVendorRoomEvents/g)].length, 0);
  assert.equal([...src.matchAll(/fetchVendorPoolBookings\(/g)].length, 1);
});

test('the interconnection probe keeps watching the pool reader it was written for', () => {
  const src = code('lib/interconnect/probes.ts');
  assert.equal([...src.matchAll(/fetchVendorRoomEvents/g)].length, 0);
  assert.equal([...src.matchAll(/fetchVendorPoolBookings\(/g)].length, 1);
});

test('every reader left on the pool read carries a stated reason', () => {
  // A leave-behind with no reason is indistinguishable from one that was missed.
  const LEFT = [
    'app/vendor-dashboard/customers/page.tsx',
    'app/vendor-dashboard/shop/promote/_components/share-your-work-data.ts',
    'app/vendor-dashboard/proposals/surface.tsx',
    'lib/offer-maker.server.ts',
    'app/v/[slug]/page.tsx',
    'lib/interconnect/probes.ts',
  ];
  // 12 → 11: lib/vendor-overview.ts moved to the room read (SUP-8).
  // 11 → 10: clients/surface.tsx moved to the room read (S43).
  // 10 → 8: calendar/surface.tsx retired and calendar/[date] became a redirect (S-PR3) — their month and their one
  //         day are Customers › Dates now, whose every pool read states the same CAPACITY reason.
  // 8 → 7: shop/page.tsx no longer reads the pool — its only use fed the Stories and Recap number tiles, which left
  //        Shop › Services for Shop › How it is going (owner "Yes to all", 2026-10-21, item 4).
  // 7 → 6: the Recaps and Stories pages became forwards to Shop › Promote › Share your work (owner 2026-11-06), whose
  //        ONE loader reads the pool once for both lists, with the same stated reason.
  // 6 → 6: services-manager.tsx's off-season nudge left (DECISION_LOG 2026-11-11, Build 6 Lane D); its DEMAND read of the
  //         slow months moved with the off-season offer into the Offer Maker (lib/offer-maker.server.ts), same reason.
  assert.equal(LEFT.length, 6, 'six readers stay on the pool read — measured, not remembered');
  for (const file of LEFT) {
    const raw = readFileSync(join(ROOT, file), 'utf8');
    const idx = raw.search(/fetchVendorPoolBookings(Detailed)?\(/);
    assert.ok(idx > 0, `${file} no longer reads the pool at all — update this list`);
    const preamble = raw.slice(Math.max(0, idx - 900), idx);
    assert.match(
      preamble,
      /\/\/[^\n]*(CAPACITY|DEMAND|LEFT|MUST NEVER)/,
      `${file} stays on the pool read with no stated reason`,
    );
  }
});

// The room read's queries live in `vendor-room-reads.ts` since they were paged
// (2026-09-20) — split out because this module is `server-only` and a test
// cannot execute it. Both files ARE the room read.
const roomRead = () => code('lib/vendor-room-access.ts') + '\n' + code('lib/vendor-room-reads.ts');

test('the room read imports the TYPED status set and never retypes the four strings', () => {
  const src = roomRead();
  assert.match(
    src,
    /import \{ BOOKED_VENDOR_STATUSES \} from '@\/lib\/vendors'/,
    "the typed copy in lib/vendors is the one to import — a second, untyped copy lives in lib/event-deletion-gate",
  );
  assert.match(src, /\.in\('status', BOOKED_VENDOR_STATUSES/, 'the query stopped using it');
  for (const s of ['contracted', 'deposit_paid', 'delivered', 'complete']) {
    assert.ok(
      !new RegExp(`'${s}'`).test(src),
      `'${s}' is retyped in vendor-room-access — import the set instead`,
    );
  }
  assert.deepEqual(
    [...BOOKED_VENDOR_STATUSES].sort(),
    ['complete', 'contracted', 'delivered', 'deposit_paid'],
    'the imported set changed shape — re-read what "booked" now means',
  );
});

test('the RULE file stays pure — no client, no io, so it can keep being imported here', () => {
  // This test file imports vendor-room-access-rule directly. The moment that
  // file reaches for a Supabase client or `server-only`, every behaviour test
  // above dies with MODULE_NOT_FOUND rather than a useful failure.
  const src = code('lib/vendor-room-access-rule.ts');
  assert.ok(!/server-only/.test(src), 'the rule file must never import server-only');
  assert.ok(
    !/createAdminClient|SupabaseClient|createClient\(/.test(src),
    'the rule file must never touch a database client',
  );
});

test('the room read is scoped in SQL by the id it was handed, and resolves no session', () => {
  const src = roomRead();
  // The grantee path in on-the-day/live passes an admin client and a vendor id
  // derived from an access GRANT. Resolving the caller from the session in here
  // would break that role silently.
  assert.ok(!/auth\.getUser|fetchOwnVendorProfile|createClient\(/.test(src),
    'fetchVendorRoomEvents must take the shop id in, never resolve it from the session');
  assert.match(
    src,
    /\.eq\('marketplace_vendor_id', vendorProfileId\)/,
    'the authorization read must be scoped in SQL to the id the caller proved',
  );
  assert.match(
    src,
    /\.eq\('vendor_profile_id', vendorProfileId\)/,
    'the token read must be scoped to this shop too',
  );
});

test('a failed widening degrades to the pool and is logged, never swallowed', () => {
  const src = code('lib/vendor-room-access.ts');
  assert.equal(
    [...src.matchAll(/logQueryError\(/g)].length,
    4,
    'each of the four added reads must report its own failure',
  );
});

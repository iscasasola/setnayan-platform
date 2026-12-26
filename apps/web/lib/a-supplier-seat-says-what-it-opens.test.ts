/**
 * A SUPPLIER'S SEAT SAYS WHAT IT OPENS (25 Dec 2026) — to the hosts and to the supplier, in the same words.
 *
 * Run: npx tsx --test lib/a-supplier-seat-says-what-it-opens.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { COORDINATOR_AREAS } from './delegate-areas';
import { limitedHelperRefusalWith, supplierProposesRefusal } from './limited-helper-gate';
import { buildPeopleWithAccess, ownAccessOf, supplierCells, type SeatInput } from './people-with-access';
import { SUPPLIER_SEAT_NOTE, openedParts, openedPartsWords, type SupplierSeat } from './supplier-seat';

const EVENT = '00000000-0000-4000-8000-000000000001';
const perms = (areas: Record<string, 'edit' | 'view' | null>) => ({ edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false, areas });
const seat = (userId: string, areas: Record<string, 'edit' | 'view' | null>): SeatInput =>
  ({ moderatorId: `m-${userId}`, userId, guestId: null, roleSubtype: 'wedding_planner_external', displayLabel: null, invitationEmail: null, invitationToken: null, invitationExpiresAt: null, permissions: perms(areas) }) as SeatInput;
const people = (seats: SeatInput[], supplierSeats: Map<string, SupplierSeat>) =>
  buildPeopleWithAccess({
    hosts: [],
    seats,
    seatGuests: new Map(),
    userNames: new Map([['cat', 'cat@example.test'], ['coo', 'coo@example.test'], ['own', 'Liza']]),
    suppliers: [
      { vendorId: 'v1', name: 'Hapag Catering', categoryLabel: 'Catering', isPlanner: false, shopId: 'shop-cat' },
      { vendorId: 'v2', name: 'Sulyap Photo', categoryLabel: 'Photography', isPlanner: false, shopId: 'shop-photo' },
    ],
    window: { eventDate: null, eventEndDate: null, precision: null },
    viewerUserId: 'host',
    now: new Date('2026-12-25T00:00:00Z'),
    supplierSeats,
  });

test('a caterer with a part is one supplier row with its parts, not a coordinator', () => {
  const rows = people([seat('cat', { seat_plan: 'view' })], new Map([['cat', { kind: 'supplier', vendorProfileId: 'shop-cat', shopName: 'Hapag' }]]));
  assert.deepEqual(rows.map((r) => [r.kind, r.name, r.roleWord]), [
    ['supplier', 'Hapag Catering', 'Catering'],
    ['supplier', 'Sulyap Photo', 'Photography'],
  ]);
  assert.equal(rows[0]!.moderatorId, 'm-cat');
  assert.deepEqual(rows[0]!.areas!.filter((c) => c.choice !== 'off' && c.area !== 'mood_board').map((c) => c.area), ['seat_plan']);
  assert.ok(!rows[0]!.areas!.some((c) => c.area === 'payments' || c.area === 'photos'), 'a part the seat can never open is not offered');
  assert.equal(rows[1]!.areas, null);
});

test('a coordination shop not booked yet keeps the switch and says so; the hosts’ own planner reads as before', () => {
  const rows = people([seat('coo', COORDINATOR_AREAS as never), seat('own', COORDINATOR_AREAS as never)], new Map([['coo', { kind: 'coordination', vendorProfileId: 'shop-coo', shopName: 'Tahanan Events' }]]));
  assert.deepEqual(rows.slice(0, 2).map((r) => [r.kind, r.name, r.roleWord, r.supplierSeat]), [
    ['coordinator', 'Tahanan Events', 'Coordinator · not booked yet', 'coordination'],
    ['coordinator', 'Liza', 'Coordinator', null],
  ]);
  assert.match(SUPPLIER_SEAT_NOTE.coordination, /The rest opens once you book them/);
});

test('the supplier reads which parts are open, and when the rest is', () => {
  const some = perms({ seat_plan: 'view', schedule: 'edit', payments: 'view' });
  assert.equal(openedPartsWords(openedParts(some, 'supplier'), 'supplier'), 'Opened to you: Seats, Schedule. Seats opens together with Guests. To change something, propose it from your client page.');
  assert.equal(openedPartsWords(['seat_plan'], 'coordination'), 'Opened to you: Seats. Seats opens together with Guests. The rest opens once the hosts book you.');
  assert.equal(openedPartsWords(['guest_list', 'seat_plan'], 'supplier'), 'Opened to you: Guests, Seats. To change something, propose it from your client page.');
  assert.equal(openedPartsWords([], 'supplier').startsWith('Opened to you: nothing yet.'), true);
  const own = ownAccessOf({ roleSubtype: 'wedding_planner_external', permissions: some, window: { eventDate: null, eventEndDate: null, precision: null }, supplierSeat: 'supplier' });
  assert.equal(own.roleWord, 'Supplier');
});

test('a refused change still tells a supplier where to propose it, now that its seat is limited too', async () => {
  const client = { rpc: () => Promise.resolve({ data: true, error: null }), ownSeatLevel: () => Promise.resolve({ data: null, error: null }) };
  assert.equal(await limitedHelperRefusalWith(client, EVENT, 'seat_plan'), supplierProposesRefusal('seat_plan'));
});

test('Today never calls a part the hosts kept closed an empty one', () => {
  const src = readFileSync(join(process.cwd(), 'lib/event-today-read.server.ts'), 'utf8');
  assert.match(src, /guestList: eventNeeds\.guestList && !raw\.closed\.guests/);
  assert.match(src, /homeSchedule = raw\.closed\.schedule \? null : raw\.schedule/, 'a closed schedule invites them to start one');
  assert.equal(src.match(/needs: shownNeeds,/g)?.length, 2, 'the next step and the numbers both leave it out');
});

test('the hosts read that Seats opens with Guests before they press it', () => {
  const src = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/details/_components/people-with-access.tsx'), 'utf8');
  assert.match(src, /cell\.area === 'seat_plan' && !row\.ended && \(shown\.guest_list \?\? 'off'\) === 'off' \? \(/, 'the line follows what the screen shows, not only what is saved');
});

test('a booked supplier proposes: Edit is not offered, and a saved Edit reads as View', () => {
  const cells = supplierCells(perms({ schedule: 'edit', guest_list: 'view' }), 'supplier');
  assert.ok(cells.every((c) => !c.choices?.includes('edit') && c.choice !== 'edit'));
  assert.equal(cells.find((c) => c.area === 'schedule')!.choice, 'view');
  assert.ok(supplierCells(perms({ schedule: 'edit' }), 'coordination').some((c) => c.choices?.includes('edit')));
});

test('a failed read of the supplier seats is said, never drawn as a coordinator with the switch', () => {
  const read = readFileSync(join(process.cwd(), 'lib/supplier-seat.server.ts'), 'utf8');
  assert.match(read, /error\.code !== 'PGRST202'\) \{[\s\S]*?return null;/, 'only a database without the function yet answers "nobody"');
  assert.match(readFileSync(join(process.cwd(), 'lib/people-with-access.server.ts'), 'utf8'), /if \(supplierSeats === null\) return \{ measured: false \};/);
});

/**
 * 🧭 THE COORDINATOR'S SEAT FOLLOWS WHAT WAS BOOKED, in the app (owner 30 Nov 2026). The one rule is the database's
 * (`booking_is_a_coordinators`, tests/db/the-seat-follows-what-was-booked.db.test.ts); this holds what the app does with
 * the answer, and with an answer that could not be read.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { askIsBookedCoordinator, bookedSupplierFacts, onlyCoordinates, shopCoordinatesEvent } from './coordinator-trade';

type Client = Parameters<typeof shopCoordinatesEvent>[0];
const quiet = async <T,>(run: () => Promise<T>): Promise<T> => {
  const was = console.error;
  console.error = () => {};
  try { return await run(); } finally { console.error = was; }
};
/** An admin client with this shop's booked rows, and the database's answer for each. */
const admin = (rows: string[] | 'refused', answers: Record<string, boolean | 'refused'> = {}): Client => {
  const chain = { select: () => chain, eq: () => chain, in: async () => (rows === 'refused' ? { data: null, error: { message: 'no' } } : { data: rows.map((vendor_id) => ({ vendor_id })), error: null }) };
  return {
    from: () => chain,
    rpc: async (_: string, a: { p_event_vendor_id: string }) => {
      const v = answers[a.p_event_vendor_id];
      return v === 'refused' ? { data: null, error: { message: 'no' } } : { data: v ?? false, error: null };
    },
  } as unknown as Client;
};
const HERE = { eventId: 'e', vendorProfileId: 'v' };

test('the shop is the coordinator of an event when one of its bookings there is', async () => {
  assert.equal(await shopCoordinatesEvent(admin(['a'], { a: true }), HERE), true);
  assert.equal(await shopCoordinatesEvent(admin(['a', 'b'], { a: false, b: true }), HERE), true);
  assert.equal(await shopCoordinatesEvent(admin(['a'], { a: false }), HERE), false);
  assert.equal(await shopCoordinatesEvent(admin([]), HERE), false, 'not booked');
});

test('an answer that could not be read is neither yes nor no', async () => {
  await quiet(async () => {
    assert.equal(await shopCoordinatesEvent(admin('refused'), HERE), null);
    assert.equal(await shopCoordinatesEvent(admin(['a', 'b'], { a: false, b: 'refused' }), HERE), null);
    assert.equal(await shopCoordinatesEvent(admin(['a', 'b'], { a: 'refused', b: true }), HERE), true, 'one yes is enough');
  });
});

test('not read, only a shop that does nothing but coordination is taken for the coordinator', async () => {
  assert.equal(onlyCoordinates(['planner_coordinator', 'day_of_coordinator']), true);
  assert.equal(onlyCoordinates(['photographer', 'planner_coordinator']), false);
  assert.equal(onlyCoordinates([]), false);
  assert.equal(onlyCoordinates(null), false);
  const refused = { rpc: async () => ({ data: null, error: { message: 'no' } }) } as unknown as Client;
  await quiet(async () => {
    assert.equal(await askIsBookedCoordinator(refused, 'e', ['planner_coordinator']), true);
    assert.equal(await askIsBookedCoordinator(refused, 'e', ['photographer', 'planner_coordinator']), false);
    assert.equal(await askIsBookedCoordinator(refused, 'e', null), false);
  });
  const facts = (services: string[], coordinatorBooking?: boolean) =>
    bookedSupplierFacts([{ status: 'contracted', services, userIds: ['u'], coordinatorBooking }]).get('u')?.bookedCoordinator;
  assert.equal(facts(['photographer', 'planner_coordinator']), false);
  assert.equal(facts(['photographer', 'planner_coordinator'], true), true);
  assert.equal(facts(['planner_coordinator']), true);
});

const src = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('the day asks the booking, not the shop’s list: the inbox’s side, the crew panel and the crew’s own phone', () => {
  const actions = src('app/vendor-dashboard/on-the-day/actions.ts');
  assert.doesNotMatch(actions, /isCoordinatorTrade|vendorInboxSide/);
  assert.equal(actions.match(/await inboxSideOf\(|= inboxSideOf\(/g)?.length, 3);
  assert.equal(actions.match(/if \(side === null\) return \{ ok: false/g)?.length, 2, 'a write on an unread side is refused, in words');
  const page = src('app/vendor-dashboard/on-the-day/page.tsx');
  assert.match(page, /const coordinator = coordinates \?\? onlyCoordinates\(services\);/);
  // The shop's own settings, and the seat finder's door: there its list only decides whether the booking is asked.
  assert.equal(page.match(/isCoordinatorTrade\(/g)?.length, 2, 'nothing else on the day is about the shop’s list');
  assert.match(page, /isCoordinatorTrade\(profile\.services\) \? shopCoordinatesEvent\(admin, \{ eventId: booking\.eventId/);
  assert.doesNotMatch(src('app/join/crew/[token]/page.tsx'), /isCoordinatorTrade/);
});

test('a booked supplier on the hosts’ address goes to their client page, after the seat and the guest are asked', () => {
  const layout = src('app/dashboard/[eventId]/layout.tsx');
  const guest = layout.indexOf('if (hub) redirect(hub);');
  const supplier = layout.indexOf('const clientPage = await supplierClientPageFor(');
  const refused = layout.indexOf('notFound();', supplier);
  assert.ok(guest > 0 && guest < supplier && supplier < refused);
  assert.match(layout.slice(supplier, refused), /if \(clientPage\) redirect\(clientPage\);/);
});

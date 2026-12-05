/**
 * 💍 A VIP TABLE SEATS THE COUPLE FIRST WHEN THERE IS NO SWEETHEART (owner 5 Dec 2026, DECISION_LOG "SEAT PLAN WALK
 * FIXES" ruling 2; Ship's walk of the live seat plan).
 *
 * The fault: the only unseated guests were the Bride and Groom; adding a VIP long banquet ("Role holders sit here
 * first") left it at 0 of 6 although the banner said "auto-seating fills them as you add". Cause: `computeAutoSeat`
 * leaves the couple roles out of EVERY pass (their place is the Sweetheart, which the seater never fills) — the VIP
 * pass included. Now, with no Sweetheart table in the plan, the unseated couple take the VIP table's first chairs,
 * side by side, through the same seater the add runs (`reconcileProvisionalSeats` from `createTable`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAutoSeat, reconcileProvisionalSeats, type AutoSeatGuest, type EventTableRow } from '@/lib/seating';

const table = (id: string, n: number, over: Partial<EventTableRow> = {}): EventTableRow => ({
  table_id: id,
  public_id: `S89T-${id}`,
  event_id: 'e',
  table_label: `Table ${n}`,
  table_type: 'round_10',
  capacity: 10,
  sort_order: n,
  x_pos: 20 * n,
  y_pos: 30,
  ...over,
});
const guest = (id: string, role = 'guest'): AutoSeatGuest => ({
  guest_id: id,
  role,
  group_category: 'friends',
  rsvp_status: 'attending',
  plus_one_of_guest_id: null,
  last_name: id,
  first_name: id,
  group_id: null,
});

const couple = [guest('bride', 'bride'), guest('groom', 'groom')];
const vipBanquet = table('vip', 2, { table_type: 'long_banquet_6', capacity: 6, table_kind: 'vip', is_vip: true });

test('the walk: Bride and Groom unseated, a VIP banquet added → they sit there, side by side', () => {
  const tables = [table('t1', 1), vipBanquet];
  const { assign } = reconcileProvisionalSeats({ tables, guests: [...couple, guest('ana')], assignments: [{ assignment_id: 'a', guest_id: 'ana', table_id: 't1', seat_number: 0 }] });
  const at = assign.filter((r) => r.table_id === 'vip');
  assert.deepEqual(at.map((r) => r.guest_id).sort(), ['bride', 'groom'], 'the VIP table stayed empty');
  assert.equal(Math.abs(at[0]!.seat_number - at[1]!.seat_number), 1, 'the couple are not side by side');
});

test('the couple come before every other role holder at the VIP table', () => {
  const small = table('vip', 2, { capacity: 2, table_kind: 'vip', is_vip: true });
  const rows = computeAutoSeat([table('t1', 1), small], [guest('sp', 'principal_sponsor'), ...couple], []);
  assert.deepEqual(rows.filter((r) => r.table_id === 'vip').map((r) => r.guest_id).sort(), ['bride', 'groom']);
});

test('with a Sweetheart table the seater still never places the couple', () => {
  const sw = table('sw', 0, { table_type: 'sweetheart_2', capacity: 2 });
  const rows = computeAutoSeat([sw, table('t1', 1), vipBanquet], [...couple, guest('ana')], []);
  assert.ok(!rows.some((r) => r.guest_id === 'bride' || r.guest_id === 'groom'), 'the couple were moved off their Sweetheart');
});

test('no VIP table → the couple are left for the host, as before', () => {
  const rows = computeAutoSeat([table('t1', 1)], [...couple, guest('ana')], []);
  assert.deepEqual(rows.map((r) => r.guest_id), ['ana']);
});

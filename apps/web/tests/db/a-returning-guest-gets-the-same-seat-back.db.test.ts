/**
 * 🪑 A RETURNING GUEST GETS THE SAME SEAT BACK (owner, 25 Dec 2026 Manila: "yes to all four small choices"; migration
 * `…_a_returning_guest_gets_the_same_seat_back`). Against the replayed migrations:
 *
 *   · decline, then yes → the same table and the same chair, whoever changed the reply;
 *   · the chair is given to somebody else, taken away, or the table is gone or full → they stay unseated, and nobody
 *     else moves;
 *   · once seated anywhere the old seat is forgotten; nobody but the triggers can read the memory.
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let eventId = '';
let tableA = '';
let tableB = '';
let ana = '';
let ben = '';
let carla = '';

const one = async (sql: string, args: unknown[]) => Object.values((await db.query<Record<string, string>>(sql, args)).rows[0]!)[0]!;
const table = (label: string, capacity: number) =>
  one(
    `INSERT INTO public.event_tables (event_id, table_label, table_type, capacity) VALUES ($1, $2, 'round_8', $3) RETURNING table_id`,
    [eventId, label, capacity],
  );
const guest = (first: string) =>
  one(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, role, rsvp_status)
     VALUES ($1, $2, 'Test', 'bride', 'family', 'guest', 'attending') RETURNING guest_id`,
    [eventId, first],
  );
const reply = (g: string, status: string) => db.query(`UPDATE public.guests SET rsvp_status = $2::public.rsvp_status WHERE guest_id = $1`, [g, status]);
const sit = (g: string, t: string, chair: number | null, placedBy: string | null = 'couple') =>
  db.query(
    `INSERT INTO public.event_seat_assignments (event_id, table_id, guest_id, seat_number, locked, placed_by, placed_at)
     VALUES ($1, $2, $3, $4, true, $5, '2027-01-02T03:04:05Z')`,
    [eventId, t, g, chair, placedBy],
  );
const seats = async () =>
  (
    await db.query<{ guest_id: string; table_id: string; seat_number: number | null; locked: boolean; placed_by: string | null }>(
      `SELECT guest_id, table_id, seat_number, locked, placed_by FROM public.event_seat_assignments WHERE event_id = $1`,
      [eventId],
    )
  ).rows;
const seatOf = async (g: string) => (await seats()).find((s) => s.guest_id === g) ?? null;
const remembered = async (g: string) =>
  Number(await one(`SELECT count(*)::text FROM public.guest_seat_before_decline WHERE guest_id = $1`, [g]));

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});
beforeEach(async () => {
  eventId = await one(`INSERT INTO public.events (display_name, event_type, event_date) VALUES ('Seat back', 'birthday', '2027-02-14') RETURNING event_id`, []);
  tableA = await table('Table 1', 8);
  tableB = await table('Table 2', 8);
  ana = await guest('Ana');
  ben = await guest('Ben');
  carla = await guest('Carla');
  await sit(ana, tableA, 3);
  await sit(ben, tableA, 4);
});

test('declines, then says yes: the same table, the same chair, as it was placed', async () => {
  await reply(ana, 'declined');
  assert.equal(await seatOf(ana), null, 'a decline still frees the chair');
  await reply(ana, 'attending');
  const back = await seatOf(ana);
  assert.deepEqual({ ...back, guest_id: 0 }, { guest_id: 0, table_id: tableA, seat_number: 3, locked: true, placed_by: 'couple' });
  assert.equal(await remembered(ana), 0);
});

test('a chair remembered as 0 (the first chair) and a seat with no chair number both come back', async () => {
  await sit(carla, tableB, 0);
  await reply(carla, 'declined');
  await reply(carla, 'attending');
  assert.equal((await seatOf(carla))?.seat_number, 0);
  const dan = await guest('Dan');
  await sit(dan, tableB, null);
  await reply(dan, 'declined');
  await reply(dan, 'attending');
  assert.equal((await seatOf(dan))?.table_id, tableB);
});

test('a host who resets the reply first: the seat waits, and comes back on the yes only', async () => {
  await reply(ana, 'declined');
  await reply(ana, 'pending');
  assert.equal(await seatOf(ana), null, '"No reply" is not a yes');
  await reply(ana, 'attending');
  assert.equal((await seatOf(ana))?.seat_number, 3);
});

test('the chair was given to someone else: they stay unseated and nobody moves', async () => {
  await reply(ana, 'declined');
  await sit(carla, tableA, 3);
  const before = (await seats()).sort((a, b) => a.guest_id.localeCompare(b.guest_id));
  await reply(ana, 'attending');
  assert.equal(await seatOf(ana), null);
  assert.deepEqual((await seats()).sort((a, b) => a.guest_id.localeCompare(b.guest_id)), before, 'another guest was moved');
  // …and it does not turn up by itself once that chair frees.
  await db.query(`DELETE FROM public.event_seat_assignments WHERE guest_id = $1`, [carla]);
  await reply(ana, 'pending');
  await reply(ana, 'attending');
  assert.equal(await seatOf(ana), null);
});

test('the chair was taken away, or the table was made smaller: unseated', async () => {
  await reply(ana, 'declined');
  await db.query(`UPDATE public.event_tables SET removed_seats = '{3}' WHERE table_id = $1`, [tableA]);
  await reply(ana, 'attending');
  assert.equal(await seatOf(ana), null);
  await reply(ben, 'declined');
  await db.query(`UPDATE public.event_tables SET capacity = 4, removed_seats = '{}' WHERE table_id = $1`, [tableA]);
  await reply(ben, 'attending');
  assert.equal(await seatOf(ben), null, 'chair 4 of a table of 4 (0 to 3) does not exist');
});

test('the table is full, counting seats with no chair number: unseated', async () => {
  await reply(ana, 'declined');
  await db.query(`UPDATE public.event_tables SET capacity = 5, removed_seats = '{0,1,2}' WHERE table_id = $1`, [tableA]);
  await sit(carla, tableA, null); // Ben in 4, Carla somewhere: two chairs, two people
  await reply(ana, 'attending');
  assert.equal(await seatOf(ana), null);
});

test('the table is gone: the reply still saves, unseated', async () => {
  await reply(ana, 'declined');
  await db.query(`DELETE FROM public.event_tables WHERE table_id = $1`, [tableA]);
  await reply(ana, 'attending');
  assert.equal(await seatOf(ana), null);
  assert.equal(await one(`SELECT rsvp_status::text FROM public.guests WHERE guest_id = $1`, [ana]), 'attending');
});

test('seated somewhere else meanwhile: the old seat is forgotten and never moves them', async () => {
  await reply(ana, 'declined');
  await reply(ana, 'pending');
  await sit(ana, tableB, 1);
  assert.equal(await remembered(ana), 0);
  await reply(ana, 'attending');
  assert.equal((await seatOf(ana))?.table_id, tableB);
});

test('two guests who both held the chair: the first yes gets it', async () => {
  await reply(ana, 'declined');
  await sit(carla, tableA, 3);
  await reply(carla, 'declined');
  await reply(carla, 'attending');
  await reply(ana, 'attending');
  assert.equal((await seatOf(carla))?.seat_number, 3);
  assert.equal(await seatOf(ana), null);
});

test('many replies in one write (the host’s Set reply): each gets their own chair back', async () => {
  await db.query(`UPDATE public.guests SET rsvp_status = 'declined' WHERE guest_id = ANY ($1::uuid[])`, [[ana, ben]]);
  assert.equal((await seats()).length, 0);
  await db.query(`UPDATE public.guests SET rsvp_status = 'attending' WHERE guest_id = ANY ($1::uuid[])`, [[ana, ben]]);
  assert.equal((await seatOf(ana))?.seat_number, 3);
  assert.equal((await seatOf(ben))?.seat_number, 4);
});

test('nobody reads the memory but the triggers', async () => {
  for (const role of ['anon', 'authenticated']) {
    for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
      assert.equal(
        (await db.query<{ ok: boolean }>(`SELECT has_table_privilege($1, 'public.guest_seat_before_decline', $2) AS ok`, [role, p])).rows[0]!.ok,
        false,
        `${role} may ${p}`,
      );
    }
  }
  assert.equal(
    (await db.query<{ on: boolean }>(`SELECT relrowsecurity AS on FROM pg_class WHERE oid = 'public.guest_seat_before_decline'::regclass`)).rows[0]!.on,
    true,
  );
});

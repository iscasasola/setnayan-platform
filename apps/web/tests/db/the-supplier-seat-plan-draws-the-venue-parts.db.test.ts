/**
 * 🏛 U12 · THE SUPPLIER'S SEAT PLAN SENDS THE VENUE PARTS (8 Dec 2026 · migration
 * 20271381303764_supplier_seat_plan_sends_the_venue_parts).
 *
 * The supplier's read-only seat plan drew none of the six venue parts the couple saves (drawing
 * `seat_plan_venue_parts_2026-12-05`) and clipped the foyer. `get_vendor_seat_plan` now also sends the layout the hosts'
 * drawing needs. Against the replayed migrations:
 *
 *   1 · a booked caterer reads the saved doors, the tunnel, the sections, the free-standing pieces WITH their kind, the
 *       truss, a round raised dance floor, and each booth's shape and size;
 *   2 · a plan that never saved a part sends NULL doors / tunnels / sections and empty lists (drawn as before);
 *   3 · the answer carries no new guest data: the same keys as before plus the layout ones, and no guest's name;
 *   4 · every gate still refuses, unchanged: a supplier not booked (`not_booked`), a booked category that is not on the
 *       floor (`category_not_floor`), a plan not yet shown (`not_published`);
 *   5 · a plan that saved parts but never a door / tunnel list sends its old Entrance as the couple set it — a
 *       Walk-through of its depth, at its own width — and the Service door's width; the supplier's reader
 *       (`supplierMapOf`) draws that tunnel and those widths from the answer itself, as the hosts' plan does.
 *
 * SABOTAGE (proved red once): drop the `'standing'` line from the migration → 1 RED · drop the dance floor's
 * `'shape'` → 1 RED · drop the entrance's `'kind'` → 5 RED.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';
import { supplierMapOf, type Plan } from '@/lib/supplier-seat-plan';

let replay: ReplayResult;
let db: ReplayResult['db'];
let partsEvent = '';
let plainEvent = '';
let hiddenEvent = '';
let walkEvent = '';
const uidOf = new Map<string, string>();

const DOORS = [
  { id: 'q1-door-b', kind: 'main', room: 'hall', wall: 'bottom', at: 92, width_m: 2 },
  { id: 'q3-service', kind: 'service', room: 'hall', wall: 'top', at: 12.6, width_m: 3.5 },
  { id: 'foyer-left', kind: 'main', room: 'second', wall: 'left', at: 60.1, width_m: 3.5 },
];
const TUNNELS = [{ id: 'foyer-tunnel', door_id: 'q1-door-b', side: 'out', width_m: 3.5, length_m: 4.5 }];
const SECTIONS = {
  names: ['Quezon 3', 'Quezon 2', 'Quezon 1'],
  dividers: [
    { id: 'div-q3-q2', at: 30.6, open: true },
    { id: 'div-q2-q1', at: 68.7, open: true },
  ],
};
const STANDING = [
  { id: 'foyer-standing-1', x: 20.8, y: 130 },
  { id: 'foyer-coffee-1', x: 30, y: 126, kind: 'coffee' },
];
const TRUSSES = [{ id: 'truss-vip', x: 48.9, y: 52.2, width_m: 15.5, length_m: 13, from: 'stylist' }];
const GUEST_NAME = 'Leonora Villafuerte';

async function newEvent(name: string, published: boolean): Promise<string> {
  const e = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ($1, 'birthday', ((now() AT TIME ZONE 'Asia/Manila')::date + 30), 'day') RETURNING event_id`,
    [name],
  );
  const id = e.rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_floor_plan (event_id, published_at) VALUES ($1, ${published ? 'NOW()' : 'NULL'})`, [id]);
  await db.query(
    `INSERT INTO public.event_tables (event_id, table_label, table_type, capacity, sort_order)
     VALUES ($1, 'Table 1', 'round_10', 10, 1)`,
    [id],
  );
  return id;
}

/** A supplier with its own login and shop, booked (contracted) on each given event under `category`. */
async function supplier(key: string, category: string, events: string[]): Promise<void> {
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${key}@venue-parts.test`],
  );
  const uid = u.rows[0]!.id;
  const v = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles
       (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY[$3]::text[], 'verified', NOW(), 'verified')
     RETURNING vendor_profile_id`,
    [uid, `Shop ${key}`, category],
  );
  for (const ev of events) {
    await db.query(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id)
       VALUES ($1, $2::public.vendor_category, $3, 'contracted'::public.vendor_status, $4)`,
      [ev, category, `Shop ${key}`, v.rows[0]!.vendor_profile_id],
    );
  }
  uidOf.set(key, uid);
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  partsEvent = await newEvent('Cale & Ice', true);
  plainEvent = await newEvent('Bea & Paolo', true);
  hiddenEvent = await newEvent('Ana & Miguel', false);
  walkEvent = await newEvent('Rica & Jun', true);

  await db.query(
    `UPDATE public.event_floor_plan
        SET venue_width_m = 42.93, venue_length_m = 14.7,
            cocktail_enabled = TRUE, cocktail_label = 'Foyer', cocktail_x = 62.21, cocktail_y = 123.81,
            cocktail_w = 100.163, cocktail_h = 47.619,
            dance_enabled = TRUE, dance_x = 48.9, dance_y = 52, dance_w = 12.8, dance_h = 37.4,
            dance_shape = 'round', dance_raised = TRUE, dance_height_m = 0.3,
            doors = $2::jsonb, tunnels = $3::jsonb, hall_sections = $4::jsonb,
            standing_tables = $5::jsonb, trusses = $6::jsonb
      WHERE event_id = $1`,
    [partsEvent, JSON.stringify(DOORS), JSON.stringify(TUNNELS), JSON.stringify(SECTIONS), JSON.stringify(STANDING), JSON.stringify(TRUSSES)],
  );
  await db.query(
    `INSERT INTO public.event_floor_booths (event_id, booth_type, label, x_pos, y_pos, zone, shape, width_m, length_m)
     VALUES ($1, 'dessert_station', 'Cake', 60.7, 17.3, 'reception', 'round', 1.5, 1.5),
            ($1, 'custom', 'Poco', 28.5, 145.4, 'cocktail', 'rect', 3, 0.5)`,
    [partsEvent],
  );
  // A seated guest with a name: the supplier gets the COUNT, never the name.
  const g = await db.query<{ guest_id: string }>(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, meal_preference)
     VALUES ($1, 'Leonora', 'Villafuerte', 'both', 'friends', 'fish') RETURNING guest_id`,
    [partsEvent],
  );
  await db.query(
    `INSERT INTO public.event_seat_assignments (event_id, table_id, guest_id, seat_number)
     SELECT $1, et.table_id, $2, 1 FROM public.event_tables et WHERE et.event_id = $1 AND et.table_label = 'Table 1'`,
    [partsEvent, g.rows[0]!.guest_id],
  );

  // The old Entrance set to Walk-through, 4 m wide and 5 m deep, and a 3 m Service door; then sections saved, so the
  // plan has parts but its doors and tunnels lists stay NULL.
  await db.query(
    `UPDATE public.event_floor_plan
        SET venue_width_m = 30, venue_length_m = 20,
            entrance_enabled = TRUE, entrance_x = 50, entrance_y = 100,
            entrance_kind = 'tunnel', entrance_depth_m = 5, entrance_width_m = 4,
            service_entrance_enabled = TRUE, service_entrance_x = 20, service_entrance_y = 0,
            service_entrance_width_m = 3,
            hall_sections = $2::jsonb
      WHERE event_id = $1`,
    [walkEvent, JSON.stringify(SECTIONS)],
  );

  await supplier('caterer', 'catering', [partsEvent, plainEvent, hiddenEvent, walkEvent]);
  await supplier('crewmeals', 'crew_meals', [partsEvent]);
  await supplier('stranger', 'catering', []);
});

after(async () => {
  await setAuthUid(db, null);
  await db?.close();
});

type Answer = Record<string, unknown> & {
  doors: unknown;
  tunnels: unknown;
  hall_sections: unknown;
  standing: unknown;
  trusses: unknown;
  dance: Record<string, unknown> | null;
  tables: Array<Record<string, unknown>>;
  objects: Array<Record<string, unknown>>;
};

/** The seat plan as this supplier sees it, or the message it is refused with. */
async function planAs(key: string, eventId: string): Promise<Answer | string> {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, uidOf.get(key)!);
  try {
    const r = await db.query<{ p: Answer }>(`SELECT public.get_vendor_seat_plan($1) AS p`, [eventId]);
    return r.rows[0]!.p;
  } catch (err) {
    return String((err as Error).message);
  } finally {
    await setAuthUid(db, null);
  }
}

test('1 · a booked caterer reads every venue part the couple saved, and each booth\'s shape and size', async () => {
  const p = await planAs('caterer', partsEvent);
  assert.equal(typeof p, 'object', `the caterer was refused: ${String(p)}`);
  const a = p as Answer;
  assert.deepEqual(a.doors, DOORS, 'the saved doors did not reach the supplier');
  assert.deepEqual(a.tunnels, TUNNELS, 'the tunnel did not reach the supplier');
  assert.deepEqual(a.hall_sections, SECTIONS, 'the sections did not reach the supplier');
  assert.deepEqual(a.standing, STANDING, 'the standing pieces (with their kind) did not reach the supplier');
  assert.deepEqual(a.trusses, TRUSSES, 'the truss did not reach the supplier');
  assert.equal(a.dance?.shape, 'round', 'the round dance floor reads as a rectangle');
  assert.equal(a.dance?.raised, true, 'the raised dance floor reads flat');
  assert.equal(Number(a.dance?.height_m), 0.3);
  const cake = a.objects.find((o) => o.label === 'Cake')!;
  assert.deepEqual([cake.shape, Number(cake.width_m), Number(cake.length_m)], ['round', 1.5, 1.5]);
  const poco = a.objects.find((o) => o.label === 'Poco')!;
  assert.deepEqual([poco.zone, poco.shape, Number(poco.width_m), Number(poco.length_m), Number(poco.y)], ['cocktail', 'rect', 3, 0.5, 145.4]);
});

test('2 · a plan that never saved a part sends NULL lists — its old Entrance and Service are drawn, as before', async () => {
  const p = await planAs('caterer', plainEvent);
  assert.equal(typeof p, 'object', `the caterer was refused: ${String(p)}`);
  const a = p as Answer;
  assert.equal(a.doors, null);
  assert.equal(a.tunnels, null);
  assert.equal(a.hall_sections, null);
  assert.deepEqual(a.standing, []);
  assert.deepEqual(a.trusses, []);
});

test('3 · layout only: the same keys as before plus the parts, and no guest\'s name anywhere', async () => {
  const a = (await planAs('caterer', partsEvent)) as Answer;
  assert.deepEqual(
    Object.keys(a).sort(),
    [
      'cocktail', 'dance', 'dietary_included', 'doors', 'entrance', 'hall_sections', 'objects', 'published_at',
      'service_entrance', 'stage', 'standing', 'tables', 'trusses', 'tunnels', 'venue',
    ],
    'the answer grew a key that is not layout',
  );
  assert.deepEqual(
    Object.keys(a.tables[0]!).sort(),
    [
      'capacity', 'label', 'link_group_id', 'link_group_label', 'meal_counts', 'removed_seats', 'rotation_deg', 'seated',
      'sort_order', 'table_id', 'table_type', 'x', 'y',
    ],
    'a table grew a key',
  );
  assert.deepEqual(
    Object.keys(a.objects[0]!).sort(),
    ['is_mine', 'label', 'length_m', 'object_id', 'object_type', 'shape', 'vendor_name', 'width_m', 'x', 'y', 'zone'],
    'a booth grew a key that is not its footprint',
  );
  assert.equal(a.tables[0]!.seated, 1, 'the seated COUNT still arrives');
  assert.deepEqual(a.tables[0]!.meal_counts, { fish: 1 }, 'the caterer\'s covers (a count per meal) still arrive');
  const text = JSON.stringify(a);
  for (const bit of [GUEST_NAME, 'Leonora', 'Villafuerte']) assert.ok(!text.includes(bit), `a guest's name reached the supplier: ${bit}`);
});

test('4 · every gate still refuses: not booked, a category off the floor, a plan not yet shown', async () => {
  assert.match(String(await planAs('stranger', partsEvent)), /not_booked/, 'a supplier not booked opened the plan');
  assert.match(String(await planAs('crewmeals', partsEvent)), /category_not_floor/, 'a crew-meals supplier opened the plan');
  assert.match(String(await planAs('caterer', hiddenEvent)), /not_published/, 'a plan not yet shown opened');
});

test('5 · the old Walk-through Entrance and the old doors\' widths reach the supplier, and its map draws them', async () => {
  const p = await planAs('caterer', walkEvent);
  assert.equal(typeof p, 'object', `the caterer was refused: ${String(p)}`);
  const a = p as Answer & { entrance: Record<string, unknown> | null; service_entrance: Record<string, unknown> | null };
  assert.equal(a.doors, null, 'the plan never saved a door list');
  assert.equal(a.tunnels, null, 'the plan never saved a tunnel list');
  assert.deepEqual(Object.keys(a.entrance ?? {}).sort(), ['depth_m', 'kind', 'width_m', 'x', 'y'], 'the old Entrance is not sent whole (layout only)');
  assert.deepEqual([a.entrance?.kind, Number(a.entrance?.depth_m), Number(a.entrance?.width_m)], ['tunnel', 5, 4]);
  assert.deepEqual(Object.keys(a.service_entrance ?? {}).sort(), ['width_m', 'x', 'y'], 'the old Service door is not sent whole (layout only)');
  assert.equal(Number(a.service_entrance?.width_m), 3);
  // The answer itself, read by the supplier's page: the Walk-through is drawn as a tunnel and each door at its width.
  const m = supplierMapOf(a as unknown as Plan);
  assert.ok(m.parts, 'a plan with saved sections drew no parts');
  assert.equal(m.parts.tunnels.length, 1, 'the old Walk-through Entrance is not drawn as a tunnel');
  assert.equal(m.parts.tunnels[0]!.lengthM, 5, 'the Walk-through is not its own depth');
  const span = (id: string) => m.parts!.doors.find((d) => d.id === id)?.span;
  assert.ok(Math.abs((span('entrance') ?? 0) - (4 / 30) * 100) < 1e-6, `the Entrance is not 4 m wide: ${span('entrance')}`);
  assert.ok(Math.abs((span('service') ?? 0) - (3 / 30) * 100) < 1e-6, `the Service door is not 3 m wide: ${span('service')}`);
});

/**
 * 🚪 THE FOYER BELOW THE HALL KEEPS ITS SIGNS, AND THE SUPPLIER CANNOT MOVE ITS ROOM (7 Dec 2026) — migration
 * 20271381157723_foyer_signs_keep_their_spot_and_the_supplier_sees_the_foyer.sql, against the replayed migrations.
 *
 * Owner, 6 Dec 2026: "the elements on a room can be dragged freely to another room" · "Still cannot move items in
 * foyer" · "they keep getting misplaced. rooms are locked by venue."
 *
 * On a Cale-Ice-like plan (hall 54 × 18 m, a full-width foyer 54 × 8 m BELOW the hall, `cocktail_y` ≈ 122):
 *   · a sign saved at y 120 (in the foyer) is kept — the 0..100 CHECK refused it; -80..180 now, past that refused;
 *   · a booked stylist (ARRANGE tier) moves and adds a sign IN the foyer and it stays there (the RPCs clamped to 100);
 *   · the same stylist's room write is refused with rooms_locked, and the foyer keeps `cocktail_w` 100 (it was 96 after
 *     one tap on the room's name); a booth-tier supplier is still refused for who they are (`not_arranger`) first;
 *   · the editor's read carries the doors, the free-standing pieces with their kind, and each booth's shape and size.
 *
 * SABOTAGE: put the 0..100 CHECK back → the y 120 sign is refused · clamp `vendor_move_sign` to 100 → it reads 100 ·
 * restore the UPDATE in `vendor_set_cocktail_area` → cocktail_w reads 96 · drop `'doors'` from the read → RED.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

const MIGRATION = join(
  __dirname, '..', '..', '..', '..', 'supabase', 'migrations',
  '20271381157723_foyer_signs_keep_their_spot_and_the_supplier_sees_the_foyer.sql',
);

let replay: ReplayResult;
let db: ReplayResult['db'];
let eventId = '';
const uidOf = new Map<string, string>();

const FOYER_Y = 100 + (4 / 18) * 100; // the foyer's centre, 4 m below the hall's front wall
const FOYER_H = (8 / 18) * 100;

async function bookSupplier(category: string): Promise<void> {
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${category}@foyer-keeps-its-signs.test`],
  );
  const uid = u.rows[0]!.id;
  const v = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles
       (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY[$3]::text[], 'verified', NOW(), 'verified')
     RETURNING vendor_profile_id`,
    [uid, `Shop ${category}`, category],
  );
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id)
     VALUES ($1, $2::public.vendor_category, $3, 'contracted'::public.vendor_status, $4)`,
    [eventId, category, `Shop ${category}`, v.rows[0]!.vendor_profile_id],
  );
  uidOf.set(category, uid);
}

/** Call as this supplier: its answer, or the message it was refused with. */
async function as<T>(category: string, sql: string, params: unknown[]): Promise<{ ok: true; r: T } | { ok: false; err: string }> {
  await setAuthUid(db, uidOf.get(category)!);
  try {
    const r = await db.query<{ r: T }>(sql, params);
    return { ok: true, r: r.rows[0]?.r as T };
  } catch (err) {
    return { ok: false, err: String((err as Error).message) };
  } finally {
    await setAuthUid(db, null);
  }
}
const errOf = (a: { ok: true } | { ok: false; err: string }) => (a.ok ? 'answered' : a.err);

async function refused(sql: string, params: unknown[]): Promise<boolean> {
  try {
    await db.query(sql, params);
    return false;
  } catch {
    return true;
  }
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  const e = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Cale & Ice', 'birthday', ((now() AT TIME ZONE 'Asia/Manila')::date + 30), 'day') RETURNING event_id`,
  );
  eventId = e.rows[0]!.event_id;
  await db.query(
    `INSERT INTO public.event_floor_plan
       (event_id, venue_width_m, venue_length_m, cocktail_enabled, cocktail_vendor_edit, cocktail_linked,
        cocktail_label, cocktail_x, cocktail_y, cocktail_w, cocktail_h, doors, standing_tables)
     VALUES ($1, 54, 18, TRUE, TRUE, FALSE, 'Foyer', 50, $2, 100, $3, $4::jsonb, $5::jsonb)`,
    [
      eventId,
      FOYER_Y,
      FOYER_H,
      JSON.stringify([
        { id: 'q2-door-a', kind: 'main', room: 'hall', wall: 'bottom', at: 44.1, width_m: 2 },
        { id: 'foyer-west', kind: 'main', room: 'second', wall: 'left', at: 50, width_m: 2 },
      ]),
      JSON.stringify([
        { id: 's1', x: 22, y: 118 },
        { id: 'c1', x: 30, y: 126, kind: 'coffee' },
      ]),
    ],
  );
  await db.query(
    `INSERT INTO public.event_floor_booths (event_id, booth_type, label, x_pos, y_pos, zone, shape, width_m, length_m)
     VALUES ($1, 'mobile_bar', 'Tipsy Fella', 26.5, 106.9, 'cocktail', 'rect', 3.5, 1),
            ($1, 'dessert_station', 'Latte Bar', 60, 110, 'cocktail', 'round', 2, NULL)`,
    [eventId],
  );
  await bookSupplier('reception_decor'); // ARRANGE tier: the stylist
  await bookSupplier('mobile_bar'); // BOOTH tier
});

after(async () => {
  await setAuthUid(db, null);
  await db?.close();
});

test('a sign in the foyer below the hall is kept; past the room band it is refused', async () => {
  const s = await db.query<{ y_pos: string }>(
    `INSERT INTO public.event_floor_signs (event_id, label, x_pos, y_pos, rotation_deg)
     VALUES ($1, 'Restrooms', 40, 120, 0) RETURNING y_pos`,
    [eventId],
  );
  assert.equal(Number(s.rows[0]!.y_pos), 120, 'a sign in the foyer was refused or moved');
  assert.ok(await refused(`INSERT INTO public.event_floor_signs (event_id, label, x_pos, y_pos) VALUES ($1, 'Far', 50, 181)`, [eventId]));
  assert.ok(await refused(`INSERT INTO public.event_floor_signs (event_id, label, x_pos, y_pos) VALUES ($1, 'Far', -81, 50)`, [eventId]));
});

test('the stylist moves a sign into the foyer and adds one there, and both stay', async () => {
  const sign = await db.query<{ sign_id: string }>(
    `INSERT INTO public.event_floor_signs (event_id, label, x_pos, y_pos) VALUES ($1, 'Exit', 50, 50) RETURNING sign_id`,
    [eventId],
  );
  const signId = sign.rows[0]!.sign_id;
  const moved = await as<null>('reception_decor', `SELECT public.vendor_move_sign($1, $2, 50, 130, 0) AS r`, [eventId, signId]);
  assert.ok(moved.ok, `the move was refused: ${errOf(moved)}`);
  const at = await db.query<{ y_pos: string }>(`SELECT y_pos FROM public.event_floor_signs WHERE sign_id = $1`, [signId]);
  assert.equal(Number(at.rows[0]!.y_pos), 130, 'a supplier\'s sign in the foyer was pulled back to the hall');

  const added = await as<string>('reception_decor', `SELECT public.vendor_upsert_sign($1, NULL, 'Coat check', 20, 140, 0) AS r`, [eventId]);
  assert.ok(added.ok, `the add was refused: ${errOf(added)}`);
  const row = await db.query<{ y_pos: string }>(`SELECT y_pos FROM public.event_floor_signs WHERE sign_id = $1`, [added.r]);
  assert.equal(Number(row.rows[0]!.y_pos), 140);

  const far = await as<null>('reception_decor', `SELECT public.vendor_move_sign($1, $2, 500, -500, 0) AS r`, [eventId, signId]);
  assert.ok(far.ok, errOf(far));
  const held = await db.query<{ x_pos: string; y_pos: string }>(`SELECT x_pos, y_pos FROM public.event_floor_signs WHERE sign_id = $1`, [signId]);
  assert.deepEqual([Number(held.rows[0]!.x_pos), Number(held.rows[0]!.y_pos)], [180, -80], 'held to the room band');
});

test('rooms are locked by the venue: the stylist\'s room write is refused and the foyer keeps its full width', async () => {
  const r = await as<null>('reception_decor', `SELECT public.vendor_set_cocktail_area($1, 50, $2, 100, $3, 'Foyer') AS r`, [eventId, FOYER_Y, FOYER_H]);
  assert.ok(!r.ok, 'a supplier wrote the room');
  assert.match(errOf(r), /rooms_locked/);
  const fp = await db.query<{ cocktail_w: string; cocktail_y: string }>(`SELECT cocktail_w, cocktail_y FROM public.event_floor_plan WHERE event_id = $1`, [eventId]);
  assert.equal(Number(fp.rows[0]!.cocktail_w), 100, 'the full-width foyer shrank');
  assert.equal(Number(fp.rows[0]!.cocktail_y), FOYER_Y, 'the foyer moved');

  // The gate still answers first: a booth-tier supplier is refused for who they are, as before.
  const booth = await as<null>('mobile_bar', `SELECT public.vendor_set_cocktail_area($1, 50, 50, 50, 50, 'x') AS r`, [eventId]);
  assert.match(errOf(booth), /not_arranger/);
});

test('the editor\'s read carries the doors, the pieces with their kind, and each booth\'s shape and size', async () => {
  type Ed = {
    doors: Array<{ id: string; room: string }> | null;
    standing: Array<{ id: string; kind?: string }>;
    booths: Array<{ label: string; shape: string; width_m: string | number | null; length_m: string | number | null; y: string | number }>;
    cocktail: { w: string | number; y: string | number };
  };
  const ed = await as<Ed>('mobile_bar', `SELECT public.get_vendor_cocktail_editor($1) AS r`, [eventId]);
  assert.ok(ed.ok, `the editor was refused: ${errOf(ed)}`);
  const e = ed.r;
  assert.deepEqual(e.doors?.map((d) => `${d.id}:${d.room}`), ['q2-door-a:hall', 'foyer-west:second']);
  assert.deepEqual(e.standing.map((s) => `${s.id}:${s.kind ?? 'standing'}`), ['s1:standing', 'c1:coffee']);
  const tipsy = e.booths.find((b) => b.label === 'Tipsy Fella')!;
  assert.deepEqual([tipsy.shape, Number(tipsy.width_m), Number(tipsy.length_m), Number(tipsy.y)], ['rect', 3.5, 1, 106.9]);
  const latte = e.booths.find((b) => b.label === 'Latte Bar')!;
  assert.equal(latte.shape, 'round');
  assert.equal(Number(e.cocktail.w), 100);
});

test('a plan that never saved a door list reads as null — its doors stay the old columns', async () => {
  await db.query(`UPDATE public.event_floor_plan SET doors = NULL WHERE event_id = $1`, [eventId]);
  const ed = await as<{ doors: unknown }>('reception_decor', `SELECT public.get_vendor_cocktail_editor($1) AS r`, [eventId]);
  assert.ok(ed.ok, errOf(ed));
  assert.equal(ed.r.doors, null);
});

test('the migration runs again without harm', async () => {
  await db.exec(readFileSync(MIGRATION, 'utf8'));
  const r = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.event_floor_signs WHERE event_id = $1 AND y_pos > 100`, [eventId]);
  assert.ok(r.rows[0]!.n >= 2, 'a re-run moved the foyer signs');
});

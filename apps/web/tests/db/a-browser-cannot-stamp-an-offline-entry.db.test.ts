/**
 * 🔒 A BROWSER CANNOT STAMP AN OFFLINE ENTRY (owner 5 Dec 2026, "Tighten it"; migration 20271378836744).
 *
 * The supplier offline engine (#8284) added nine columns to vendor_calendar_blocks / vendor_calendar_day_states, and
 * they inherited the tables' table-level browser INSERT/UPDATE. Only the engine (SECURITY DEFINER doors), the version
 * trigger and the column defaults may set them. This holds:
 *   1 · a signed-in supplier still adds, edits and removes their own "not available" block and day state the shipped
 *       way, and the stamps fill themselves (created_by = them, version 1 → 2 on a real change, updated_by = them);
 *   2 · the same session cannot set any of the nine columns, on INSERT or UPDATE;
 *   3 · every OTHER column keeps exactly the browser INSERT/UPDATE it had, SELECT is untouched on all of them, and the
 *       anon role (blocks only) moved the same way.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let owner: string;
let shop: string;

const ENGINE_ONLY = {
  vendor_calendar_blocks: ['version', 'created_by', 'updated_by', 'made_offline', 'phone_time', 'offline_code_id', 'offline_item_id'],
  vendor_calendar_day_states: ['version', 'updated_by'],
} as const satisfies Record<string, readonly string[]>;
type Table = keyof typeof ENGINE_ONLY;
const ROLES: Record<Table, readonly string[]> = {
  vendor_calendar_blocks: ['anon', 'authenticated'],
  vendor_calendar_day_states: ['authenticated'],
};

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const r = await db.query<Record<string, unknown>>(sql, params);
  const row = r.rows[0];
  if (!row) throw new Error(`no row: ${sql}`);
  return (row.v ?? Object.values(row)[0]) as T;
}

/** Run `fn` as a signed-in browser session of `uid`. */
async function asUser<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`SET ROLE authenticated`);
  await setAuthUid(db, uid);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
  }
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await setAuthUid(db, null);
  owner = await one<string>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ('stamp-owner@example.com', '{"account_type":"vendor"}'::jsonb) RETURNING id AS v`,
  );
  // A vendor account may already have its shop row (made at sign-up); use it, else make one.
  const existing = await db.query<{ vendor_profile_id: string }>(`SELECT vendor_profile_id FROM public.vendor_profiles WHERE user_id = $1`, [owner]);
  shop =
    existing.rows[0]?.vendor_profile_id ??
    (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services)
       VALUES ($1, 'Stamp Studio', 'Manila', ARRAY['photography']::text[]) RETURNING vendor_profile_id AS v`,
      [owner],
    ));
});

after(async () => {
  await replay?.db.close();
});

test('1 · the shipped writes still work, and the stamps fill themselves', async () => {
  const block = await asUser(owner, () =>
    one<string>(
      `INSERT INTO public.vendor_calendar_blocks
         (vendor_profile_id, blocked_at, blocked_until, block_label, block_source, is_private, repeat_rule, day_part)
       VALUES ($1, '2027-03-10T00:00:00+08:00', '2027-03-10T23:30:00+08:00', 'Closed', 'manual', TRUE, 'once', 'all_day')
       RETURNING block_id AS v`,
      [shop],
    ),
  );
  const made = await db.query<{ version: number; created_by: string; made_offline: boolean }>(
    `SELECT version, created_by, made_offline FROM public.vendor_calendar_blocks WHERE block_id = $1`,
    [block],
  );
  assert.deepEqual(made.rows[0], { version: 1, created_by: owner, made_offline: false });

  await asUser(owner, () => db.query(`UPDATE public.vendor_calendar_blocks SET block_label = 'Closed for a fitting' WHERE block_id = $1`, [block]));
  const edited = await db.query<{ version: number; updated_by: string }>(
    `SELECT version, updated_by FROM public.vendor_calendar_blocks WHERE block_id = $1`,
    [block],
  );
  assert.deepEqual(edited.rows[0], { version: 2, updated_by: owner }, 'the version trigger no longer stamps a browser edit');

  const day = await asUser(owner, () =>
    one<string>(
      `INSERT INTO public.vendor_calendar_day_states (vendor_profile_id, state_date, day_state, note)
       VALUES ($1, '2027-03-11', 'locked', 'Family day') RETURNING day_state_id AS v`,
      [shop],
    ),
  );
  await asUser(owner, () => db.query(`UPDATE public.vendor_calendar_day_states SET note = 'Family lunch' WHERE day_state_id = $1`, [day]));
  assert.equal(Number(await one<string>(`SELECT version::text AS v FROM public.vendor_calendar_day_states WHERE day_state_id = $1`, [day])), 2);

  await asUser(owner, () => db.query(`DELETE FROM public.vendor_calendar_blocks WHERE block_id = $1`, [block]));
  assert.equal(Number(await one<string>(`SELECT COUNT(*)::text AS v FROM public.vendor_calendar_blocks WHERE block_id = $1`, [block])), 0);
});

test('2 · a browser session cannot set an engine-only column, on INSERT or UPDATE', async () => {
  const block = await one<string>(
    `INSERT INTO public.vendor_calendar_blocks (vendor_profile_id, blocked_at, blocked_until, block_label, block_source, is_private)
     VALUES ($1, '2027-04-01T00:00:00+08:00', '2027-04-01T23:30:00+08:00', 'x', 'manual', TRUE) RETURNING block_id AS v`,
    [shop],
  );
  const day = await one<string>(
    `INSERT INTO public.vendor_calendar_day_states (vendor_profile_id, state_date, day_state) VALUES ($1, '2027-04-02', 'locked') RETURNING day_state_id AS v`,
    [shop],
  );
  const VALUE: Record<string, string> = {
    version: '9',
    created_by: `'${owner}'::uuid`,
    updated_by: `'${owner}'::uuid`,
    made_offline: 'TRUE',
    phone_time: 'NOW()',
    offline_code_id: 'gen_random_uuid()',
    offline_item_id: 'gen_random_uuid()',
  };
  for (const col of ENGINE_ONLY.vendor_calendar_blocks) {
    await asUser(owner, async () => {
      await assert.rejects(
        db.query(`UPDATE public.vendor_calendar_blocks SET ${col} = ${VALUE[col]} WHERE block_id = $1`, [block]),
        /permission denied/,
        `a browser session updated vendor_calendar_blocks.${col}`,
      );
      await assert.rejects(
        db.query(
          `INSERT INTO public.vendor_calendar_blocks (vendor_profile_id, blocked_at, blocked_until, block_label, block_source, is_private, ${col})
           VALUES ($1, '2027-04-03T00:00:00+08:00', '2027-04-03T23:30:00+08:00', 'x', 'manual', TRUE, ${VALUE[col]})`,
          [shop],
        ),
        /permission denied/,
        `a browser session inserted vendor_calendar_blocks.${col}`,
      );
    });
  }
  for (const col of ENGINE_ONLY.vendor_calendar_day_states) {
    await asUser(owner, async () => {
      await assert.rejects(
        db.query(`UPDATE public.vendor_calendar_day_states SET ${col} = ${VALUE[col]} WHERE day_state_id = $1`, [day]),
        /permission denied/,
        `a browser session updated vendor_calendar_day_states.${col}`,
      );
      await assert.rejects(
        db.query(`INSERT INTO public.vendor_calendar_day_states (vendor_profile_id, state_date, day_state, ${col}) VALUES ($1, '2027-04-04', 'locked', ${VALUE[col]})`, [shop]),
        /permission denied/,
        `a browser session inserted vendor_calendar_day_states.${col}`,
      );
    });
  }
});

test('3 · every other column keeps its browser INSERT/UPDATE; SELECT is untouched everywhere', async () => {
  for (const table of Object.keys(ROLES) as Table[]) {
    const roles = ROLES[table];
    const engineCols: readonly string[] = ENGINE_ONLY[table];
    const cols = (
      await db.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY 1`,
        [table],
      )
    ).rows.map((r) => r.column_name);
    assert.ok(cols.length >= engineCols.length + 5, `the column read of ${table} found too little — the read is wrong`);
    for (const role of roles) {
      for (const col of cols) {
        const engineOnly = engineCols.includes(col);
        for (const priv of ['INSERT', 'UPDATE']) {
          const has = await one<boolean>(`SELECT has_column_privilege($1, $2, $3, $4) AS v`, [role, `public.${table}`, col, priv]);
          assert.equal(has, !engineOnly, `${role} ${priv} on ${table}.${col}: expected ${!engineOnly}`);
        }
        assert.equal(await one<boolean>(`SELECT has_column_privilege($1, $2, $3, 'SELECT') AS v`, [role, `public.${table}`, col]), true, `${role} lost SELECT on ${table}.${col}`);
      }
      assert.equal(await one<boolean>(`SELECT has_table_privilege($1, $2, 'DELETE') AS v`, [role, `public.${table}`]), true, `${role} lost DELETE on ${table}`);
    }
  }
});

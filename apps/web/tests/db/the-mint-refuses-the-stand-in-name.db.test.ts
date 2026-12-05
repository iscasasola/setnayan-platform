/**
 * the-mint-refuses-the-stand-in-name.db.test.ts — G6b (walk 27 Nov 2026): a live person's handle was "＠someone".
 * Migration 20271368021300_the_mint_refuses_the_stand_in_name.
 *
 * "Someone" is People's stand-in for a name it does not show (`ROSTER_UNNAMED`, lib/no-name.ts), never a name.
 * Held here, against the replayed schema:
 *   1. `mint_user_username` refuses the stand-in — the word read from `ROSTER_UNNAMED` itself, so the SQL and the
 *      TS cannot drift — alone, in any case, with marks; a real name that merely contains it still mints;
 *   2. the one-time re-mint (the migration's own `DO $remint$` block, run again here) moves a `someone` handle to
 *      one made from the person's real name, logs the old word in `slug_change_log` so shared links forward, clears
 *      `username_minted_seen_at` so the app says it once, and leaves a person whose name is only the stand-in with
 *      no handle and no dangling forward;
 *   3. the re-mint is idempotent and never touches a chosen handle that merely starts with the word.
 *
 * MUTATIONS (each turns this red): drop the `IF lower(v_base) = v_stand_in` guard (tests 1, 2); drop the
 * `INSERT INTO public.slug_change_log` (test 2); widen the re-mint's WHERE to every `^someone` slug (test 3).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { ROSTER_UNNAMED, realNameOrNull } from '../../lib/no-name';

const MIGRATION = join(
  import.meta.dirname,
  '../../../../supabase/migrations/20271368021300_the_mint_refuses_the_stand_in_name.sql',
);

let replay: ReplayResult;
let db: PGlite;
let seq = 0;

async function person(displayName: string | null, slug: string | null = null, minted = false): Promise<string> {
  seq += 1;
  const u = await db.query<{ id: string }>(`INSERT INTO auth.users (email) VALUES ($1) RETURNING id`, [
    `stand-in-${seq}@example.test`,
  ]);
  const id = u.rows[0]!.id;
  await db.query(
    `UPDATE public.users SET display_name = $2, slug = $3,
            username_minted_at = CASE WHEN $4 THEN now() END,
            username_minted_seen_at = CASE WHEN $4 THEN now() END
      WHERE user_id = $1`,
    [id, displayName, slug, minted],
  );
  return id;
}

async function mint(userId: string): Promise<string | null> {
  return (await db.query<{ s: string | null }>(`SELECT public.mint_user_username($1) AS s`, [userId])).rows[0]!.s;
}

async function row(userId: string) {
  return (
    await db.query<{ slug: string | null; minted: string | null; seen: string | null }>(
      `SELECT slug, username_minted_at AS minted, username_minted_seen_at AS seen FROM public.users WHERE user_id = $1`,
      [userId],
    )
  ).rows[0]!;
}

async function forwards(userId: string) {
  return (
    await db.query<{ old_slug: string; new_slug: string; live: boolean }>(
      `SELECT old_slug, new_slug, redirect_until > now() AS live FROM public.slug_change_log
        WHERE entity_type = 'user' AND entity_id = $1 ORDER BY id`,
      [userId],
    )
  ).rows;
}

/** The migration's own re-mint, verbatim — so the test runs the code prod runs, not a copy. */
function remintBlock(): string {
  const sql = readFileSync(MIGRATION, 'utf8');
  const m = sql.match(/DO \$remint\$[\s\S]*?\$remint\$;/);
  assert.ok(m, 'the migration lost its DO $remint$ block');
  return m[0];
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

test('1 · the mint refuses the stand-in word — and only the stand-in', async () => {
  const word = ROSTER_UNNAMED;
  assert.equal(realNameOrNull(word), null, 'precondition: the app treats ROSTER_UNNAMED as no name');
  for (const name of [word, word.toUpperCase(), word.toLowerCase(), `${word} —`, `  ${word}!  `]) {
    const p = await person(name);
    assert.equal(await mint(p), null, `a username was minted from the stand-in "${name}"`);
    assert.equal((await row(p)).slug, null);
  }
  const real = await person(`${word} Santos`);
  assert.equal(await mint(real), `${word.toLowerCase()}santos`, 'a real name containing the word must still mint');
});

test('2 · the re-mint moves a "someone" handle to the real name and forwards the old word', async () => {
  const stuck = await person('Paolo Mendoza', 'someone', true);
  const onlyStandIn = await person(ROSTER_UNNAMED, 'someone2', true);

  await db.exec(remintBlock());

  const r = await row(stuck);
  assert.equal(r.slug, 'paolomendoza');
  assert.ok(r.minted, 'the new handle is not marked as made by us');
  assert.equal(r.seen, null, 'the app would never say the new username once');
  assert.deepEqual(await forwards(stuck), [{ old_slug: 'someone', new_slug: 'paolomendoza', live: true }]);

  const o = await row(onlyStandIn);
  assert.equal(o.slug, null, 'a stand-in name was given a stand-in handle again');
  assert.deepEqual(await forwards(onlyStandIn), [], 'a forward was logged with no destination');

  // The old word is out of the pool while it forwards.
  const avail = await db.query<{ a: boolean }>(`SELECT public.business_slug_is_available('someone') AS a`);
  assert.equal(avail.rows[0]!.a, false);
});

test('3 · the re-mint is idempotent and leaves chosen look-alikes alone', async () => {
  const chosen = await person('Someone Else', 'someone-else');
  const chosenNumbered = await person('Ria Cruz', 'someone7');

  await db.exec(remintBlock());
  await db.exec(remintBlock());

  assert.equal((await row(chosen)).slug, 'someone-else', 'a chosen handle was re-minted');
  assert.equal((await row(chosenNumbered)).slug, 'someone7', 'a chosen numbered handle was re-minted');
  const logged = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM public.slug_change_log WHERE entity_type = 'user' AND old_slug = 'someone'`,
  );
  assert.equal(logged.rows[0]!.n, 1, 'a second run logged the move again');
});

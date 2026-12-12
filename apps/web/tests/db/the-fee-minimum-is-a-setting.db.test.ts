/**
 * THE MINIMUM IS AN ADMIN SETTING (owner, 9 Dec 2026: "keep the amount, make it a setting beside the other four"),
 * executed against the replayed migrations (20271384437958).
 *
 *   1 · The setting starts at the amount the code charged, so no fee moves on the day it ships.
 *   2 · Both SQL twins and the bill's sentence floor at the setting, and agree with `bookingFeePhp` /
 *       `unverifiedBookingFeePhp` given the same minimum.
 *   3 · A new charge freezes the minimum on its basis; a basis stamped before this file keeps the old floor.
 *   4 · A minimum of zero is refused by the table.
 *
 * WITHOUT THE MIGRATION every test here fails: the column does not exist and the floor is a typed 5000.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { BOOKING_FEE, bookingFeePhp, unverifiedBookingFeePhp } from '../../lib/booking-fee';

let replay: ReplayResult;
let db: PGlite;
before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const r = await db.query<T>(sql, params);
  return r.rows[0] as T;
}

async function setMin(php: number): Promise<void> {
  await db.query(`UPDATE public.platform_settings SET booking_fee_min_php = $1 WHERE id = 1`, [php]);
}

test('1 · the setting starts at the amount the code charged', async () => {
  const s = await one<{ m: string }>(`SELECT booking_fee_min_php::text AS m FROM public.platform_settings WHERE id = 1`);
  assert.equal(Number(s.m), BOOKING_FEE.minPhp, 'the column default is not the code’s minimum');
  const f = await one<{ c: string }>(`SELECT public.booking_fee_centavos(100) AS c`);
  assert.equal(Number(f.c), BOOKING_FEE.minPhp * 100, 'a ₱1 booking no longer pays the minimum');
});

test('2 · both twins and the sentence floor at the setting, and TypeScript agrees', async () => {
  const raised = BOOKING_FEE.minPhp + 25;
  await setMin(raised);
  try {
    const schedule = { ...BOOKING_FEE, minPhp: raised };
    for (const php of [1, 100, 1_000, 1_499]) {
      const v = await one<{ c: string }>(`SELECT public.booking_fee_centavos($1) AS c`, [php * 100]);
      const u = await one<{ c: string }>(`SELECT public.booking_fee_flat_centavos($1) AS c`, [php * 100]);
      assert.equal(Number(v.c), bookingFeePhp(php, schedule) * 100, `verified ₱${php}: SQL and TS disagree`);
      assert.equal(Number(u.c), unverifiedBookingFeePhp(php, schedule) * 100, `unverified ₱${php}: SQL and TS disagree`);
    }
    const tiny = await one<{ c: string }>(`SELECT public.booking_fee_centavos(100) AS c`);
    assert.equal(Number(tiny.c), raised * 100, 'the verified fee is not floored at the setting');
    const flat = await one<{ c: string }>(`SELECT public.booking_fee_flat_centavos(100) AS c`);
    assert.equal(Number(flat.c), raised * 100, 'the unverified fee is not floored at the setting');
    const sentence = await one<{ s: string }>(`SELECT public.booking_fee_schedule_summary() AS s`);
    assert.match(sentence.s, new RegExp(`minimum ₱${raised},`), 'the bill’s sentence still names the old minimum');
    const zero = await one<{ c: string }>(`SELECT public.booking_fee_centavos(0) AS c`);
    assert.equal(Number(zero.c), 0, 'a zero booking must still pay nothing');
  } finally {
    await setMin(BOOKING_FEE.minPhp);
  }
});

test('3 · a charge keeps the minimum it was made under', async () => {
  const raised = BOOKING_FEE.minPhp + 25;
  await setMin(raised);
  try {
    const b = await one<{ b: { min_php: number } }>(
      `SELECT public.booking_fee_basis_now(gen_random_uuid()) AS b`,
    );
    assert.equal(Number(b.b.min_php), raised, 'the basis does not freeze the minimum');
    const onNew = await one<{ c: string }>(
      `SELECT public.booking_fee_centavos_on_basis(100, public.booking_fee_basis_now(gen_random_uuid())) AS c`,
    );
    assert.equal(Number(onNew.c), raised * 100, 'a new basis does not floor at its own minimum');
  } finally {
    await setMin(BOOKING_FEE.minPhp);
  }
  // A basis stamped before 9 Dec has no min_php: it keeps the floor it was locked on, whatever the setting says now.
  await setMin(BOOKING_FEE.minPhp + 100);
  try {
    const old = await one<{ c: string }>(
      `SELECT public.booking_fee_centavos_on_basis(100,
         '{"flat": false, "head_pct": 5, "tail_pct": 3, "band_php": 100000, "cap_php": 100000}'::jsonb) AS c`,
    );
    assert.equal(Number(old.c), 5000, 'an old booking’s amendment moved with today’s minimum');
  } finally {
    await setMin(BOOKING_FEE.minPhp);
  }
});

test('4 · a minimum of zero is refused', async () => {
  await assert.rejects(setMin(0), /check/i, 'a ₱0 minimum saved');
});

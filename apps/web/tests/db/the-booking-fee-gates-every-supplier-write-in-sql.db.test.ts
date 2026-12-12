/**
 * ⛔ THE BOOKING FEE GATES EVERY SUPPLIER WRITE — IN SQL TOO (owner ruling 2026-09-20), against the replayed
 * migrations. Covers 20271383915451_the_booking_fee_gates_every_supplier_write_in_sql.sql.
 *
 *   · the rule for a NAMED shop (`vendor_event_fee_gate_stage_for_shop`) answers like the caller's door
 *     (`vendor_event_fee_gate_stage`) and needs no signed-in shop member — the crew phone's case;
 *   · the cocktail room, the booth poster and the schedule refuse while the fee is unsettled, and answer exactly as
 *     before while the switch is off or the fee is paid;
 *   · 'seen' on the schedule stays open (the chat's card answers with it);
 *   · the RESTRICTIVE write policies refuse a shop's own row, never a non-member, and never sharing OFF.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let n = 0;
const uniq = () => `feegate-${Date.now()}-${++n}`;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});

after(async () => {
  await db?.close();
});

async function setSwitch(on: boolean | null): Promise<void> {
  // Since 20271268087628 the switch is refused unless the fee is being made — the fixture stamps it.
  await db.query(`UPDATE public.platform_settings SET booking_fee_minting_live = TRUE WHERE id = 1`);
  await db.query(`UPDATE public.platform_settings SET fee_unlocks_event_enforced = $1 WHERE id = 1`, [on]);
}

async function newUser(): Promise<string> {
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${uniq()}@fee.test`],
  );
  return u.rows[0]!.id;
}

type Shop = { userId: string; vpid: string; eventId: string; evId: string };

/** A shop, booked (contracted) on a fresh, dateless event. */
async function bookedShop(): Promise<Shop> {
  const userId = await newUser();
  const v = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'Fee Gate Co', 'Manila', ARRAY['photography']::text[], 'verified', NOW(), 'verified')
     RETURNING vendor_profile_id`,
    [userId],
  );
  const vpid = v.rows[0]!.vendor_profile_id;
  const e = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type) VALUES ($1, 'birthday') RETURNING event_id`,
    [uniq()],
  );
  const eventId = e.rows[0]!.event_id;
  const r = await db.query<{ vendor_id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id)
     VALUES ($1, 'photographer', 'Fee Gate Co', 'contracted', $2) RETURNING vendor_id`,
    [eventId, vpid],
  );
  return { userId, vpid, eventId, evId: r.rows[0]!.vendor_id };
}

/** This shop's fee for this event, in an exact status (the gate reads only the status). */
async function setCharge(s: Shop, status: 'paid' | 'pending'): Promise<void> {
  await db.query(`DELETE FROM public.booking_fee_charges WHERE event_id = $1`, [s.eventId]);
  await db.query(
    `INSERT INTO public.booking_fee_ledger (vendor_profile_id, event_id) VALUES ($1, $2)
     ON CONFLICT (vendor_profile_id, event_id) DO NOTHING`,
    [s.vpid, s.eventId],
  );
  await db.query(
    `INSERT INTO public.booking_fee_charges
       (ledger_id, event_vendor_id, vendor_profile_id, event_id,
        proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos, schedule_version, status, source)
     SELECT l.ledger_id, $3, $1, $2, 1000000, 50000, 50000, 'test', $4, 'lock'
       FROM public.booking_fee_ledger l WHERE l.vendor_profile_id = $1 AND l.event_id = $2`,
    [s.vpid, s.eventId, s.evId, status],
  );
}

/** Run `sql` with `uid` signed in (the SECURITY DEFINER functions); the error message, or 'ok'. */
async function callAs(uid: string | null, sql: string, params: unknown[] = []): Promise<string> {
  await setAuthUid(db, uid);
  try {
    await db.query(sql, params);
    return 'ok';
  } catch (e) {
    return String((e as { message?: string }).message ?? 'error');
  } finally {
    await setAuthUid(db, null);
  }
}

/** Run `sql` under RLS as the authenticated user `uid`; the error message, or 'ok'. */
async function rlsAs(uid: string, sql: string, params: unknown[] = []): Promise<string> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
  try {
    await db.query(sql, params);
    return 'ok';
  } catch (e) {
    return String((e as { message?: string }).message ?? 'error');
  } finally {
    await db.exec(`RESET ROLE`).catch(() => {});
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
  }
}

async function value(uid: string | null, sql: string, params: unknown[]): Promise<string> {
  await setAuthUid(db, uid);
  try {
    return (await db.query<{ s: string }>(sql, params)).rows[0]!.s;
  } finally {
    await setAuthUid(db, null);
  }
}

const DOOR = `SELECT public.vendor_event_fee_gate_stage($1, TRUE) AS s`;
const NAMED = `SELECT public.vendor_event_fee_gate_stage_for_shop($1, $2, TRUE) AS s`;

test('the rule for a named shop answers like the caller’s door, with nobody signed in (the crew phone)', async () => {
  const s = await bookedShop();
  await setSwitch(true);
  assert.equal(await value(s.userId, DOOR, [s.eventId]), 'booked_fee_due', 'a booked shop with no charge owes the fee');
  assert.equal(await value(null, NAMED, [s.eventId, s.vpid]), 'booked_fee_due');
  await setCharge(s, 'paid');
  assert.equal(await value(s.userId, DOOR, [s.eventId]), 'unlocked');
  assert.equal(await value(null, NAMED, [s.eventId, s.vpid]), 'unlocked');
  await setCharge(s, 'pending');
  assert.equal(await value(s.userId, DOOR, [s.eventId]), 'booked_fee_due');
  assert.equal(await value(null, NAMED, [s.eventId, s.vpid]), 'booked_fee_due');
  assert.equal(await value(null, NAMED, [s.eventId, null]), 'unlocked', 'no shop fails open');
  assert.equal(await value(null, DOOR, [s.eventId]), 'unlocked', 'nobody signed in: the door still fails open');
  await setSwitch(false);
  assert.equal(await value(null, NAMED, [s.eventId, s.vpid]), 'unlocked', 'switch off');
});

test('the cocktail room refuses while the fee is unsettled; off or paid it answers as before', async () => {
  const s = await bookedShop();
  const move = `SELECT public.vendor_move_sign($1, gen_random_uuid(), 10, 10, 0)`;
  await setSwitch(true);
  assert.match(await callAs(s.userId, move, [s.eventId]), /fee_unsettled/);
  await setCharge(s, 'paid');
  assert.match(await callAs(s.userId, move, [s.eventId]), /vendor_edit_off/, 'paid: the next check speaks');
  await setCharge(s, 'pending');
  await setSwitch(false);
  assert.match(await callAs(s.userId, move, [s.eventId]), /vendor_edit_off/, 'switch off: a no-op');
});

test('the booth poster waits for the fee', async () => {
  const s = await bookedShop();
  const set = `SELECT public.vendor_set_booth_poster($1, 'posters/a.webp')`;
  await setSwitch(true);
  assert.match(await callAs(s.userId, set, [s.eventId]), /fee_unsettled/);
  await setCharge(s, 'paid');
  assert.equal(await callAs(s.userId, set, [s.eventId]), 'ok');
  await setCharge(s, 'pending');
  await setSwitch(false);
  assert.equal(await callAs(s.userId, set, [s.eventId]), 'ok', 'switch off');
});

test('the schedule: Lock and the where-ask wait for the fee, Seen never does', async () => {
  const s = await bookedShop();
  await setSwitch(true);
  assert.match(await callAs(s.userId, `SELECT public.supplier_mark_schedule($1, 'lock')`, [s.eventId]), /fee_unsettled/);
  assert.equal(await callAs(s.userId, `SELECT public.supplier_mark_schedule($1, 'seen')`, [s.eventId]), 'ok');
  assert.match(
    await callAs(s.userId, `SELECT public.supplier_ask_where($1, ARRAY[]::uuid[], NULL)`, [s.evId]),
    /fee_unsettled/,
  );
  await setCharge(s, 'paid');
  assert.equal(await callAs(s.userId, `SELECT public.supplier_mark_schedule($1, 'lock')`, [s.eventId]), 'ok');
  await setSwitch(false);
});

test('the write policies: the shop’s own row waits, sharing OFF never does, a non-member is never touched', async () => {
  const s = await bookedShop();
  const stranger = await newUser();
  await setSwitch(true);

  const share = (on: boolean) =>
    rlsAs(
      s.userId,
      `INSERT INTO public.vendor_event_album_shares (vendor_profile_id, event_id, shared) VALUES ($1, $2, $3)
       ON CONFLICT (vendor_profile_id, event_id) DO UPDATE SET shared = EXCLUDED.shared`,
      [s.vpid, s.eventId, on],
    );
  assert.match(await share(true), /row-level security/, 'sharing ON waits for the fee');
  assert.equal(await share(false), 'ok', 'sharing OFF is never gated');

  const times = () =>
    rlsAs(
      s.userId,
      // `updated_by` = the caller, as the shipped permissive policy asks — so a refusal here is the fee's alone.
      `INSERT INTO public.supplier_own_times (event_id, vendor_profile_id, call_clock, updated_by) VALUES ($1, $2, '08:00', $3)
       ON CONFLICT (event_id, vendor_profile_id) DO UPDATE SET call_clock = '09:00', updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [s.eventId, s.vpid, s.userId],
    );
  assert.match(await times(), /row-level security/, 'own times wait for the fee');

  // The door itself: FALSE only for a member of that shop; TRUE for anyone else and for nobody.
  const OPEN = `SELECT public.caller_shop_fee_open($1, $2)::text AS s`;
  assert.equal(await value(s.userId, OPEN, [s.eventId, s.vpid]), 'false');
  assert.equal(await value(stranger, OPEN, [s.eventId, s.vpid]), 'true');
  assert.equal(await value(null, OPEN, [s.eventId, s.vpid]), 'true');

  await setCharge(s, 'paid');
  assert.equal(await share(true), 'ok', 'paid: sharing ON goes through');
  assert.equal(await times(), 'ok', 'paid: own times save');
  await setSwitch(false);
});

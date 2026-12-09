/**
 * 🕰 A CREW QR ENDS WITH THE DAY — B5 (live walk, prod 9814061, 9 Dec 2026), B1's twin for the crew's phones.
 *
 * Migration `…_crew_qr_ends_with_the_day.sql` replaces `vendor_crew_codes_derive_end()`: a crew QR (and every pass under
 * it — `crew_pass_request`, `current_vendor_crew_pass`, `crew_seat_by_guest_qr` all ask `NOW() < ends_at`) ends when
 * The Day closes on the one event clock — 06:00 the morning after the LAST day, Manila (`lib/event-clock.ts`,
 * `clockPartOpen(…, 'supplier_today')`) — not at the midnight before, which dropped every crew phone mid-reception.
 *
 *   1. a one-day event: the code ends 06:00 the next morning; 00:30 that morning is still inside it, 06:00 is not;
 *   2. a two-day event: it ends 06:00 the morning after the SECOND day;
 *   3. a code is never issued dead: made, or its token replaced, after The Day closed → refused with a plain reason;
 *      any other update of an old row (the FK's `created_by → NULL` on an account's erasure) still passes;
 *   4. the codes already made move to the new end (the migration's own UPDATE, run again here).
 *
 * Run: cd apps/web && npx tsx --test tests/db/a-crew-qr-ends-with-the-day.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
const F = { owner: '', admin: '', shop: '', oneDay: '', twoDays: '', over: '' };

async function reset(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`).catch(() => {});
}
async function asUser<T>(uid: string, fn: () => Promise<T>): Promise<T | { err: string }> {
  try {
    await setAuthUid(db, uid);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
    await db.exec('SET ROLE authenticated');
    return await fn();
  } catch (e) {
    return { err: (e as Error).message };
  } finally {
    await reset();
  }
}
const ok = <T,>(r: T | { err: string }): T => {
  assert.ok(!(r && typeof r === 'object' && 'err' in (r as object)), JSON.stringify(r));
  return r as T;
};
async function mkUser(email: string): Promise<string> {
  return (
    await db.query<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', 'vendor')) RETURNING id`,
      [email],
    )
  ).rows[0]!.id;
}
async function mkEvent(name: string, date: string, end: string | null = null): Promise<string> {
  const e = (
    await db.query<{ e: string }>(
      `INSERT INTO public.events (display_name, event_type, event_date, event_end_date) VALUES ($1, 'birthday', $2::date, $3::date) RETURNING event_id AS e`,
      [name, date, end],
    )
  ).rows[0]!.e;
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id)
     VALUES ($1, 'misc', 'Crew Day Shop', 'contracted', $2)`,
    [e, F.shop],
  );
  return e;
}
const make = (event: string) =>
  asUser(F.admin, () =>
    db.query<{ token: string; ends: string }>(
      `INSERT INTO public.vendor_crew_codes (vendor_profile_id, event_id) VALUES ($1, $2) RETURNING token, ends_at::text AS ends`,
      [F.shop, event],
    ),
  );
/** Is this Manila wall-clock time inside the code's window (`NOW() < ends_at`, asked at that instant)? */
async function openAt(event: string, manila: string): Promise<boolean> {
  const r = await db.query<{ open: boolean }>(
    `SELECT ($2::timestamp AT TIME ZONE 'Asia/Manila') < ends_at AS open FROM public.vendor_crew_codes WHERE vendor_profile_id = $1 AND event_id = $3`,
    [F.shop, manila, event],
  );
  return r.rows[0]!.open;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await reset();
  F.owner = await mkUser('crewday-owner@crew.test');
  F.admin = await mkUser('crewday-admin@crew.test');
  F.shop = (
    await db.query<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, 'Crew Day Shop')
       ON CONFLICT (user_id) DO UPDATE SET business_name = EXCLUDED.business_name RETURNING vendor_profile_id AS v`,
      [F.owner],
    )
  ).rows[0]!.v;
  await db.query(
    `UPDATE public.vendor_profiles SET verification_state = 'verified'::public.vendor_verification_state,
            last_verified_at = NOW(), public_visibility = 'verified'::public.vendor_public_visibility
      WHERE vendor_profile_id = $1`,
    [F.shop],
  );
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'admin')`, [F.shop, F.admin]);
  F.oneDay = await mkEvent('One day', '2099-12-12');
  F.twoDays = await mkEvent('Two days', '2099-12-12', '2099-12-13');
  F.over = await mkEvent('Over', '2099-12-12');
});

after(async () => {
  await reset();
  await db?.close?.();
});

test('1 · one day: the code ends 06:00 the next morning, Manila — 00:30 is still inside, 06:00 is not', async () => {
  const r = ok(await make(F.oneDay));
  const end = await db.query<{ ok: boolean }>(
    `SELECT ($1::timestamptz) = TIMESTAMPTZ '2099-12-13 06:00+08' AS ok`,
    [r.rows[0]!.ends],
  );
  assert.equal(end.rows[0]!.ok, true, `the code ends at ${r.rows[0]!.ends}, not 06:00 the morning after (Manila)`);
  assert.equal(await openAt(F.oneDay, '2099-12-12 22:00'), true, 'shut during the reception');
  assert.equal(await openAt(F.oneDay, '2099-12-13 00:30'), true, 'B5: the crew phones drop at midnight, mid-reception');
  assert.equal(await openAt(F.oneDay, '2099-12-13 05:59'), true);
  assert.equal(await openAt(F.oneDay, '2099-12-13 06:00'), false, 'still open after The Day closed');
});

test('2 · two days: it ends 06:00 the morning after the SECOND day', async () => {
  ok(await make(F.twoDays));
  assert.equal(await openAt(F.twoDays, '2099-12-13 14:00'), true, 'day 2 is shut');
  assert.equal(await openAt(F.twoDays, '2099-12-14 00:30'), true, 'shut at midnight after the last day');
  assert.equal(await openAt(F.twoDays, '2099-12-14 06:00'), false, 'still open after the last day closed');
});

test('3 · a code is never issued dead — made or replaced after The Day closed, it is refused in plain words', async () => {
  // The event is over (its day moved into the past after the shop was booked).
  await db.query(`UPDATE public.events SET event_date = DATE '2001-01-01' WHERE event_id = $1`, [F.over]);
  const made = await make(F.over);
  assert.ok('err' in made && /day is over/.test(made.err), `a dead crew QR was issued: ${JSON.stringify(made)}`);
  // A code made while the day was ahead, then the day passes: replacing its token is refused the same way…
  await db.query(`UPDATE public.events SET event_date = DATE '2099-12-12' WHERE event_id = $1`, [F.over]);
  const live = ok(await make(F.over));
  await db.query(`UPDATE public.events SET event_date = DATE '2001-01-01' WHERE event_id = $1`, [F.over]);
  const replaced = await asUser(F.admin, () =>
    db.query(`UPDATE public.vendor_crew_codes SET token = md5(random()::text) WHERE token = $1`, [live.rows[0]!.token]),
  );
  assert.ok('err' in replaced && /day is over/.test(replaced.err), `a dead token was issued: ${JSON.stringify(replaced)}`);
  // …but any other update of the old row still passes (an account's erasure sets created_by to NULL), and re-derives.
  ok(await asUser(F.admin, () => db.query(`UPDATE public.vendor_crew_codes SET token = token WHERE token = $1`, [live.rows[0]!.token])));
  await db.query(`UPDATE public.vendor_crew_codes SET created_by = NULL WHERE token = $1`, [live.rows[0]!.token]);
  const ended = await db.query<{ ok: boolean }>(
    `SELECT ends_at = TIMESTAMPTZ '2001-01-02 06:00+08' AS ok FROM public.vendor_crew_codes WHERE token = $1`,
    [live.rows[0]!.token],
  );
  assert.equal(ended.rows[0]!.ok, true, 'an old row did not re-derive its end');
});

test('4 · codes already made move to the new end — the migration’s own UPDATE', async () => {
  // A code still carrying the OLD rule's end (the midnight after the last day), as every code made before B5 does.
  await db.exec(`ALTER TABLE public.vendor_crew_codes DISABLE TRIGGER vendor_crew_codes_derive_end`);
  await db.query(
    `UPDATE public.vendor_crew_codes SET ends_at = TIMESTAMPTZ '2099-12-13 00:00+08' WHERE vendor_profile_id = $1 AND event_id = $2`,
    [F.shop, F.oneDay],
  );
  await db.exec(`ALTER TABLE public.vendor_crew_codes ENABLE TRIGGER vendor_crew_codes_derive_end`);
  assert.equal(await openAt(F.oneDay, '2099-12-13 00:30'), false, 'the old end was not set up');
  // The migration's last statement, read from the file itself, run again.
  const dir = join(import.meta.dirname, '..', '..', '..', '..', 'supabase', 'migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_crew_qr_ends_with_the_day.sql'));
  assert.ok(file, 'the migration is missing');
  const sql = readFileSync(join(dir, file!), 'utf8');
  const backfill = /UPDATE public\.vendor_crew_codes[\s\S]*?;/.exec(sql)?.[0];
  assert.ok(backfill, 'the migration no longer moves the codes already made');
  await db.exec(backfill!);
  assert.equal(await openAt(F.oneDay, '2099-12-13 00:30'), true, 'a code made before B5 still drops at midnight');
  assert.equal(await openAt(F.oneDay, '2099-12-13 06:00'), false);
});

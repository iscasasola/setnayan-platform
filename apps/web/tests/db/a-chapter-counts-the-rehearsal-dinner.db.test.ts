/**
 * 👥 A COUPLE-ADDED CHAPTER MAY COUNT THE REHEARSAL DINNER — asserted against the DATABASE (owner 30 Nov 2026, "yes they
 * should"; migration chapter_guest_part_allows_rehearsal_dinner). The check takes the five invitation words, still only
 * on a top-level custom chapter.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let eventId = '';
let couple = '';

async function asCouple(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, couple);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
}

async function insert(row: Record<string, unknown>): Promise<string> {
  await asCouple();
  const cols = ['event_id', ...Object.keys(row)];
  const r = await db.query<{ block_id: string }>(
    `INSERT INTO public.event_schedule_blocks (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING block_id`,
    [eventId, ...Object.values(row)],
  );
  return r.rows[0]!.block_id;
}


before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  couple = (
    await db.query<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ('couple@tba.test', jsonb_build_object('account_type','customer')) RETURNING id`,
    )
  ).rows[0]!.id;
  eventId = (
    await db.query<{ event_id: string }>(
      `INSERT INTO public.events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision)
       VALUES ('Sample Wedding','wedding','catholic','banquet_hall', DATE '2099-12-18', 'day') RETURNING event_id`,
    )
  ).rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [eventId, couple]);
});

after(async () => {
  await replay?.db.close();
});

test('1 · a custom chapter may count the rehearsal dinner; an unknown word is still refused', async () => {
  const id = await insert({ label: 'Welcome dinner', block_type: 'custom', start_at: '2099-12-10T18:00:00Z', guest_part: 'rehearsal_dinner' });
  assert.ok(id);
  await assert.rejects(
    insert({ label: 'Brunch', block_type: 'custom', start_at: '2099-12-11T10:00:00Z', guest_part: 'brunch' }),
    /guest_part_check|violates/i,
  );
});

test('2 · a default chapter or a sub-row still cannot carry a part', async () => {
  await assert.rejects(
    insert({ label: 'Ceremony', block_type: 'ceremony', start_at: '2099-12-18T14:00:00Z', guest_part: 'rehearsal_dinner' }),
    /guest_part_check|violates/i,
  );
});

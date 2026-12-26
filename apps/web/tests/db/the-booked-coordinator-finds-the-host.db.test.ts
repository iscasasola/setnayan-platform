/**
 * "Tell the host" on the coordinator's live page finds the event's host without a share of the suppliers — run against
 * the replayed schema and its real rules.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/the-booked-coordinator-finds-the-host.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { stripComments } from '@/lib/strip-comments';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
const F = { event: '', coordinator: '', caterer: '', emceeShop: '' };

const id = async (sql: string, args: unknown[] = []) => String(Object.values((await db.query<Record<string, unknown>>(sql, args as never[])).rows[0]!)[0]);
async function as<T>(uid: string, sql: string, args: unknown[] = []): Promise<T[]> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec('SET ROLE authenticated');
  try {
    return (await db.query<T>(sql, args as never[])).rows;
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
const coordinates = async (uid: string) => (await as<{ e: string }>(uid, `SELECT public.current_coordinator_booked_event_ids() AS e`)).map((r) => r.e);

before(async () => {
  db = (await createReplayedDb()).db;
  const shop = async (name: string, service: string) => {
    const uid = await id(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [`${service}@finds-the-host.test`]);
    return { uid, shop: await id(`INSERT INTO public.vendor_profiles (user_id, business_name, services) VALUES ($1, $2, ARRAY[$3]::text[]) RETURNING vendor_profile_id`, [uid, name, service]) };
  };
  const coordinator = await shop('Lab Coordinator', 'coordinator');
  const caterer = await shop('Lab Caterer', 'catering');
  const emcee = await shop('Lab Host', 'host');
  await db.exec(`SET session_replication_role = replica`);
  F.event = await id(`INSERT INTO public.events (display_name, event_type) VALUES ('Lab event', 'birthday') RETURNING event_id`);
  for (const [s, category] of [
    [coordinator, 'planner_coordinator'],
    [caterer, 'catering'],
    [emcee, 'host_emcee'],
  ] as const) {
    await db.query(
      `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, linked_vendor_profile_id) VALUES ($1, 'Lab shop', $2::public.vendor_category, 'contracted', $3, $3)`,
      [F.event, category, s.shop],
    );
  }
  await db.exec(`SET session_replication_role = origin`);
  Object.assign(F, { coordinator: coordinator.uid, caterer: caterer.uid, emceeShop: emcee.shop });
});
after(async () => {
  await db?.close();
});

test('a booked coordinator with no share reads no booking, with no error to notice it by', async () => {
  assert.deepEqual(await as(F.coordinator, `SELECT vendor_id FROM public.event_vendors WHERE event_id = $1`, [F.event]), []);
});

test('the question the page asks is the one the note is judged by: the coordinator yes, another booked shop no', async () => {
  assert.deepEqual(await coordinates(F.coordinator), [F.event]);
  assert.deepEqual(await coordinates(F.caterer), []);
  const send = (uid: string) => as(uid, `INSERT INTO public.event_stage_notes (event_id, recipient_vendor_profile_id, author_user_id, body) VALUES ($1, $2, $3, 'Cake in five')`, [F.event, F.emceeShop, uid]);
  await send(F.coordinator);
  await assert.rejects(send(F.caterer), /row-level security/);
});

test('the box is read by the server for that coordinator only', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/vendor-dashboard/on-the-day/live/[eventId]/_components/stage-note-compose.tsx'), 'utf8'));
  assert.match(src, /supabase\.rpc\('current_coordinator_booked_event_ids'\)/);
  assert.match(src, /fetchEmceeRecipients\(theirs \? admin : supabase, eventId, admin\)/);
});

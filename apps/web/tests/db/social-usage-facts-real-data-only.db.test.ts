/**
 * SOCIAL USAGE FACTS COUNT REAL DATA ONLY (owner, 30 Nov 2026: posts state "true facts of the effectiveness of the
 * platform"). `social_usage_real_facts()` (migration 20271369549022) is the ONE reader of every fact a Claude-drafted
 * post may state (lib/social/usage-facts.server.ts). This file proves, against the replayed schema, that:
 *   • its totals EQUAL `social_milestone_real_counts()` on the same data — the two copies of "real" cannot drift;
 *   • usage rows (checklist, schedule) on a sample event or an internal couple's event are left out;
 *   • only service_role may call it, the snapshot table is admin-only, and the switch defaults OFF.
 *
 * 🔑 Each exclusion is a DELTA from a measured baseline, so a count that ignored the rules fails on every line.
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

type Facts = Record<string, unknown>;

async function facts(): Promise<Facts> {
  return (await db.query<{ f: Facts }>(`SELECT public.social_usage_real_facts() AS f`)).rows[0]!.f;
}
async function milestones(): Promise<Facts> {
  return (await db.query<{ c: Facts }>(`SELECT public.social_milestone_real_counts() AS c`)).rows[0]!.c;
}
const n = (v: unknown) => Number(v);

let seq = 0;
async function user(kind: 'real' | 'internal' = 'real'): Promise<string> {
  seq += 1;
  const id = (
    await db.query<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
      [`usage-${kind}-${seq}@facts.test`],
    )
  ).rows[0]!.id;
  if (kind === 'internal') await db.query(`UPDATE public.users SET is_internal = TRUE WHERE user_id = $1`, [id]);
  return id;
}

async function event(opts: { couple: string; sample?: boolean; type?: string }): Promise<string> {
  const id = (
    await db.query<{ e: string }>(
      `INSERT INTO public.events (display_name, event_type, is_sample) VALUES ('Usage event', $2, $1) RETURNING event_id AS e`,
      [opts.sample === true, opts.type ?? 'birthday'],
    )
  ).rows[0]!.e;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [id, opts.couple]);
  return id;
}

async function use(eventId: string, items: number, moments: number, done = 0): Promise<void> {
  for (let i = 0; i < items; i += 1) {
    await db.query(
      `INSERT INTO public.event_checklist_items (event_id, title, status) VALUES ($1, $2, $3)`,
      [eventId, `Task ${i}`, i < done ? 'done' : 'pending'],
    );
  }
  for (let i = 0; i < moments; i += 1) {
    await db.query(`INSERT INTO public.event_schedule_blocks (event_id, label, start_at) VALUES ($1, $2, NOW())`, [eventId, `Moment ${i}`]);
  }
}

let base: Facts;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  base = await facts();
});

after(async () => {
  await db?.close?.();
});

test('POSITIVE CONTROL: a real event\'s checklist and schedule count, and its kind is listed', async () => {
  const e = await event({ couple: await user(), type: 'debut' });
  await use(e, 3, 2, 1);
  const now = await facts();
  assert.equal(n(now.events_created) - n(base.events_created), 1);
  assert.equal(n(now.checklist_items) - n(base.checklist_items), 3);
  assert.equal(n(now.checklist_done) - n(base.checklist_done), 1);
  assert.equal(n(now.checklist_events) - n(base.checklist_events), 1);
  assert.equal(n(now.schedule_moments) - n(base.schedule_moments), 2);
  assert.ok((now.event_kinds as string[]).includes('debut'));
  base = now;
});

test('a sample event\'s and an internal couple\'s usage is left out', async () => {
  await use(await event({ couple: await user(), sample: true }), 4, 4, 4);
  await use(await event({ couple: await user('internal') }), 4, 4, 4);
  const now = await facts();
  for (const key of ['events_created', 'checklist_items', 'checklist_done', 'checklist_events', 'schedule_moments', 'schedule_events']) {
    assert.equal(n(now[key]), n(base[key]), `${key} counted test data`);
  }
});

test('its totals equal social_milestone_real_counts() — one meaning of "real"', async () => {
  const [f, m] = await Promise.all([facts(), milestones()]);
  for (const key of ['events_created', 'vendors_verified', 'guests_invited', 'users_joined']) {
    assert.equal(n(f[key]), n(m[key]), `${key} differs from the milestone count`);
  }
});

test('only service_role may call it; the snapshot table is admin-only; the switch defaults OFF', async () => {
  const r = await db.query<{ anon: boolean; authed: boolean; service: boolean }>(
    `SELECT has_function_privilege('anon', 'public.social_usage_real_facts()', 'EXECUTE') AS anon,
            has_function_privilege('authenticated', 'public.social_usage_real_facts()', 'EXECUTE') AS authed,
            has_function_privilege('service_role', 'public.social_usage_real_facts()', 'EXECUTE') AS service`,
  );
  assert.deepEqual(r.rows[0], { anon: false, authed: false, service: true });

  const rls = await db.query<{ on: boolean }>(
    `SELECT relrowsecurity AS on FROM pg_class WHERE oid = 'public.social_usage_fact_snapshots'::regclass`,
  );
  assert.equal(rls.rows[0]!.on, true);

  const s = await db.query<{ on: boolean }>(
    `SELECT usage_fact_autopost_enabled AS on FROM public.social_publish_settings WHERE id`,
  );
  assert.equal(s.rows[0]!.on, false);

  await db.query(
    `INSERT INTO public.social_posts (source_type, source_ref, title, body) VALUES ('usage_fact', 'usage:2026-W49:checklist_items', 't', 'b')`,
  );
  await db.query(
    `INSERT INTO public.social_usage_fact_snapshots (day, fact_key, value) VALUES ('2026-12-01', 'checklist_items', 342)`,
  );
  await assert.rejects(
    db.query(`INSERT INTO public.social_usage_fact_snapshots (day, fact_key, value) VALUES ('2026-12-01', 'checklist_items', 1)`),
    /duplicate key|unique/i,
  );
});

/**
 * THE GUEST CAMERA'S CALLS GO THROUGH THE SERVER (migration 20271399119077, 25 Dec 2026).
 *
 * Five functions take the guest's id from whoever calls. The routes that call them check the guest's own signed pass
 * first and call as the server, so the server is the only caller they answer — and every step still works for it.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { stripComments } from '../../lib/strip-comments';

let db: ReplayResult['db'];
const FIVE = ['papic_complete_mission', 'papic_guest_missions', 'papic_record_guest_capture', 'papic_set_completion_consent', 'papic_tag_guest_capture'];
const WEB = process.cwd();

before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db.close();
});

test('the five answer the server and no browser session, one overload each', async () => {
  const rows = (
    await db.query<{ n: string; anon: boolean; authed: boolean; server: boolean; pub: boolean }>(
      `SELECT p.proname AS n, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
              has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed,
              has_function_privilege('service_role', p.oid, 'EXECUTE') AS server,
              EXISTS (SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
                       WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE') AS pub
         FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY($1) ORDER BY 1`,
      [FIVE],
    )
  ).rows;
  assert.deepEqual(rows, FIVE.map((n) => ({ n, anon: false, authed: false, server: true, pub: false })));
});

test('signed in or signed out, a browser session is refused', async () => {
  const calls = [
    `SELECT * FROM public.papic_guest_missions(gen_random_uuid())`,
    `SELECT public.papic_complete_mission(gen_random_uuid(), gen_random_uuid())`,
    `SELECT public.papic_set_completion_consent(gen_random_uuid(), gen_random_uuid(), true)`,
    `SELECT public.papic_tag_guest_capture(gen_random_uuid(), gen_random_uuid(), 'x', NULL)`,
    `SELECT public.papic_record_guest_capture(p_guest_id => gen_random_uuid(), p_r2_object_key => 'r2://x', p_points_cost => 1)`,
  ];
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`SET ROLE ${role}`);
    try {
      for (const sql of calls) await assert.rejects(db.query(sql), /permission denied for function/, `${role}: ${sql}`);
    } finally {
      await db.exec('RESET ROLE');
    }
  }
});

test('no database function that runs as its caller reaches them', async () => {
  const r = await db.query<{ n: string }>(
    `SELECT proname AS n FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND NOT prosecdef AND prosrc ~ $1`,
    [`(${FIVE.join('|')})\\s*\\(`],
  );
  assert.deepEqual(r.rows, []);
});

test('the app calls them only from the server, on the admin client, after the pass is read', () => {
  const callers = new Set<string>();
  const walk = (dir: string) => {
    for (const e of readdirSync(join(WEB, dir), { withFileTypes: true })) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) {
        const src = stripComments(readFileSync(join(WEB, p), 'utf8'));
        if (new RegExp(`rpc\\(\\s*['"](${FIVE.join('|')})['"]`).test(src)) callers.add(p);
      }
    }
  };
  walk('app');
  walk('lib');
  assert.deepEqual([...callers].sort(), ['app/api/papic/guest-tag/route.ts', 'lib/papic-games.ts', 'lib/papic-upload/guest-lane.server.ts']);
  // `lib/papic-games.ts` takes the client from its caller: each of those hands in the admin client.
  for (const [route, call] of [
    ['app/api/papic/guest-missions/route.ts', 'fetchGuestMissions(admin, session.guest_id)'],
    ['app/api/papic/guest-complete-mission/route.ts', 'completeMission(admin, {'],
    ['app/api/papic/guest-mission-consent/route.ts', 'setCompletionConsent(admin, {'],
    ['app/api/papic/guest-tag/route.ts', "admin.rpc('papic_tag_guest_capture'"],
    ['app/papic/seat/[token]/page.tsx', 'fetchSeatChallenges(admin, {'],
  ] as const) {
    const src = stripComments(readFileSync(join(WEB, route), 'utf8'));
    assert.ok(src.includes(call), `${route}: ${call}`);
    if (route.startsWith('app/api/')) assert.ok(src.indexOf('await readGuestSession(') > -1 && src.indexOf('await readGuestSession(') < src.indexOf(call), `${route} reads the pass first`);
  }
});

/**
 * THE TWO PRIVATE DEFINER VIEWS WAIT FOR THE CODE TOO
 * (migration 20271382375281_events_host_and_shop_view_wait_for_the_code.sql — follow-up 1 of #8900).
 *
 * #8900 puts the restrictive `two_step_required` policy on every public RLS table, so a session that still owes its
 * code (aal1 on an account with a verified code factor) reads nothing from a TABLE. A view with
 * `security_invoker = false` runs as its owner and never meets that policy. The two such views that are granted to
 * `authenticated` and NOT to anon (`events_host`, `vendor_profiles_self`) project columns the base table hides, so
 * they cannot become invoker views; their row filter asks `two_step_satisfied()` instead. This proves, on the full
 * replayed schema:
 *
 *   · an owed session reads ZERO rows from either view;
 *   · the same account after its code (aal2), or a passkey sign-in, reads its rows as before;
 *   · an account with no code factor reads its rows as before, at aal1;
 *   · the service role still reads every row;
 *   · NEUTRALISATION: without the added line, the owed session reads its private rows (the line is the gate);
 *   · RATCHET: every definer view (or materialized view) readable by `authenticated` and NOT by anon calls
 *     `two_step_satisfied()`. A definer view also open to anon shows an owed session only what a visitor sees, so it
 *     is exempt (vendor_completed_events and the three public review / track-record stats today).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

type Token = { aal: 'aal1' | 'aal2'; amr?: unknown };

async function reset(): Promise<void> {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claims', '', false)`).catch(() => {});
}

async function asUser<T>(uid: string, token: Token, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.query(`SELECT set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify({ sub: uid, role: 'authenticated', aal: token.aal, amr: token.amr ?? [{ method: 'password' }] }),
  ]);
  await db.exec('SET ROLE authenticated');
  try {
    return await fn();
  } finally {
    await reset();
  }
}

async function asService<T>(fn: () => Promise<T>): Promise<T> {
  await db.query(`SELECT set_config('request.jwt.claim.role', 'service_role', false)`);
  await db.query(`SELECT set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ role: 'service_role' })]);
  await db.exec('SET ROLE service_role');
  try {
    return await fn();
  } finally {
    await reset();
  }
}

let seq = 0;
async function mkUser(label: string): Promise<string> {
  const email = `${label}-${++seq}@two-step-views.test`;
  const uid = (
    await db.query<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data)
       VALUES ($1, jsonb_build_object('account_type', 'customer')) RETURNING id`,
      [email],
    )
  ).rows[0]!.id;
  await db.query(`INSERT INTO public.users (user_id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [uid, email]);
  return uid;
}

/** A host with their own event (with a private budget on it) and their own shop. */
async function mkHostWithShop(label: string): Promise<{ uid: string; eventId: string; shopId: string }> {
  const uid = await mkUser(label);
  const eventId = (
    await db.query<{ event_id: string }>(
      `INSERT INTO public.events (display_name, event_type, venue_name, estimated_budget_centavos)
       VALUES ($1, 'birthday', 'Manila Hotel', 50000000) RETURNING event_id`,
      [`${label} event`],
    )
  ).rows[0]!.event_id;
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple') ON CONFLICT DO NOTHING`,
    [eventId, uid],
  );
  const shopId = (
    await db.query<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET business_name = EXCLUDED.business_name RETURNING vendor_profile_id AS v`,
      [uid, `${label} Studio`],
    )
  ).rows[0]!.v;
  return { uid, eventId, shopId };
}

/** What this person reads through the two private views: their event (with its budget) and their shop. */
async function sees(eventId: string, shopId: string): Promise<{ event: number; shop: number }> {
  const event = (
    await db.query(`SELECT estimated_budget_centavos FROM public.events_host WHERE event_id = $1`, [eventId])
  ).rows.length;
  const shop = (
    await db.query(`SELECT vendor_profile_id FROM public.vendor_profiles_self WHERE vendor_profile_id = $1`, [shopId])
  ).rows.length;
  return { event, shop };
}

let held: { uid: string; eventId: string; shopId: string }; // a verified code factor
let plain: { uid: string; eventId: string; shopId: string }; // no factor

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  held = await mkHostWithShop('held');
  plain = await mkHostWithShop('plain');
  await db.query(`INSERT INTO auth.mfa_factors (user_id, factor_type, status) VALUES ($1, 'totp', 'verified')`, [
    held.uid,
  ]);
});
after(async () => {
  await reset();
  await replay?.db.close();
});

test('a session that still owes its code reads nothing through events_host or vendor_profiles_self', async () => {
  assert.deepEqual(
    await asUser(held.uid, { aal: 'aal1' }, () => sees(held.eventId, held.shopId)),
    { event: 0, shop: 0 },
  );
});

test('the same account after its code (aal2), or signed in with a passkey, reads its own rows as before', async () => {
  assert.deepEqual(
    await asUser(held.uid, { aal: 'aal2' }, () => sees(held.eventId, held.shopId)),
    { event: 1, shop: 1 },
  );
  assert.deepEqual(
    await asUser(held.uid, { aal: 'aal1', amr: [{ method: 'passkey' }] }, () => sees(held.eventId, held.shopId)),
    { event: 1, shop: 1 },
  );
});

test('an account with no code factor reads its own rows at aal1, exactly as before', async () => {
  assert.deepEqual(
    await asUser(plain.uid, { aal: 'aal1' }, () => sees(plain.eventId, plain.shopId)),
    { event: 1, shop: 1 },
  );
});

test('the service role still reads every row of events_host', async () => {
  const n = await asService(
    async () =>
      (
        await db.query(`SELECT event_id FROM public.events_host WHERE event_id IN ($1, $2)`, [
          held.eventId,
          plain.eventId,
        ])
      ).rows.length,
  );
  assert.equal(n, 2);
});

test('NEUTRALISATION: without the two-step line, the owed session reads its private rows (the line is the gate)', async () => {
  const LINE = /\s+AND \(\s*SELECT two_step_satisfied\(\) AS two_step_satisfied\s*\)/i;
  const defs = new Map<string, string>();
  for (const view of ['events_host', 'vendor_profiles_self']) {
    const d = (
      await db.query<{ d: string }>(`SELECT pg_get_viewdef($1::regclass, true) AS d`, [`public.${view}`])
    ).rows[0]!.d;
    assert.match(d, LINE, `${view} has no two_step_satisfied() line to remove; the pattern is wrong`);
    defs.set(view, d);
  }
  try {
    for (const [view, d] of defs) {
      await db.exec(`CREATE OR REPLACE VIEW public.${view} AS ${d.replace(LINE, '')}`);
    }
    assert.deepEqual(
      await asUser(held.uid, { aal: 'aal1' }, () => sees(held.eventId, held.shopId)),
      { event: 1, shop: 1 },
      'with the line removed the owed session still reads nothing, so this test proves nothing',
    );
  } finally {
    for (const [view, d] of defs) await db.exec(`CREATE OR REPLACE VIEW public.${view} AS ${d}`);
  }
  assert.deepEqual(
    await asUser(held.uid, { aal: 'aal1' }, () => sees(held.eventId, held.shopId)),
    { event: 0, shop: 0 },
    'restored',
  );
});

test('RATCHET: every definer view readable by authenticated and not by anon asks two_step_satisfied()', async () => {
  const rows = (
    await db.query<{ name: string; kind: string; def: string }>(
      `SELECT c.relname AS name, c.relkind::text AS kind, pg_get_viewdef(c.oid, true) AS def
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind IN ('v', 'm')
          AND NOT coalesce(c.reloptions @> ARRAY['security_invoker=true'] OR c.reloptions @> ARRAY['security_invoker=on'], false)
          AND has_table_privilege('authenticated', c.oid, 'SELECT')
          AND NOT has_table_privilege('anon', c.oid, 'SELECT')
        ORDER BY 1`,
    )
  ).rows;
  const names = rows.map((r) => r.name);
  assert.ok(names.includes('events_host') && names.includes('vendor_profiles_self'), `scan is wrong: ${names.join(', ')}`);
  const unheld = rows.filter((r) => !/two_step_satisfied\(\)/.test(r.def)).map((r) => `${r.name} (${r.kind})`);
  assert.deepEqual(
    unheld,
    [],
    'a view that runs as its owner, open to signed-in sessions only, skips the two_step_required policy. ' +
      'Add `AND (SELECT public.two_step_satisfied())` to its row filter, or make it security_invoker = true.',
  );
});

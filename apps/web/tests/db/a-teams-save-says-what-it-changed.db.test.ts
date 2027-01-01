/**
 * A TEAM'S SAVE SAYS WHAT IT CHANGED — on the replayed schema, each write under that person's own session:
 *   1 · a change or a removal of somebody whose role doesn't change the row reaches no row and no error; `notLanded` says so,
 *       and the row stands. The owner's and a Shop Manager's own write lands and is said as saved.
 *   2 · a Shop Manager who adds or takes away a service in "what you do" changes the shop's listing too: the coverage under
 *       the person's session, the listing by the server after it. Somebody else's press writes neither.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';
import { makeAdminClient } from './supabase-over-pglite'; // also installs the `server-only` shim
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let write: typeof import('../../lib/vendor-coverage-write');
let words: typeof import('../../lib/shop-refusal');
let shop = '';
let event = '';
const who: Record<string, string> = {};

async function newUser(name: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', 'customer')) RETURNING id`,
    [`${name}@rows.test`],
  );
  return r.rows[0]!.id;
}
async function asUser<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
  }
}
/** The server's own client inside a person's call: it steps out of their role first (the statements queue in order). */
const server = {
  from: (table: string) => {
    void db.exec(`RESET ROLE`);
    return makeAdminClient(db).from(table);
  },
} as unknown as SupabaseClient;
const services = async () =>
  [...((await db.query<{ s: string[] }>(`SELECT services AS s FROM vendor_profiles WHERE vendor_profile_id = $1`, [shop])).rows[0]!.s ?? [])].sort();
const covered = async () =>
  (await db.query<{ c: string }>(`SELECT canonical_service AS c FROM vendor_coverages WHERE vendor_profile_id = $1 ORDER BY 1`, [shop])).rows.map((r) => r.c);

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  write = await import('../../lib/vendor-coverage-write');
  words = await import('../../lib/shop-refusal');
  who.owner = await newUser('owner');
  shop = (
    await db.query<{ id: string }>(
      `INSERT INTO vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, 'Lab Rows Studio', 'Manila', ARRAY['catering']::text[]) RETURNING vendor_profile_id AS id`,
      [who.owner],
    )
  ).rows[0]!.id;
  for (const [duty, role] of [['shop_manager', 'admin'], ['account_manager', 'agent'], ['marketing', 'viewer'], ['helper', 'viewer']] as const) {
    who[duty] = await newUser(duty);
    await db.query(`INSERT INTO vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1, $2, $3, $4)`, [shop, who[duty], role, duty]);
  }
  await db.query(
    `INSERT INTO vendor_coverages (vendor_profile_id, canonical_service, event_types, faiths) VALUES ($1, 'catering', ARRAY['wedding']::text[], ARRAY[]::text[])`,
    [shop],
  );
  event = (
    await db.query<{ id: string }>(
      `INSERT INTO events (display_name, event_type, ceremony_type, venue_setting, event_date, event_date_precision)
       VALUES ('Sample Wedding', 'wedding', 'catholic', 'banquet_hall', DATE '2099-12-18', 'day') RETURNING event_id AS id`,
    )
  ).rows[0]!.id;
  await db.query(
    `INSERT INTO vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id, granted_by) VALUES ($1, $2, $3, $4)`,
    [shop, event, who.helper, who.owner],
  );
});
after(async () => {
  await db?.close();
});

/** What `setEventAccessGrant` writes when a teammate is switched off. */
const takeBack = (uid: string) =>
  asUser(uid, async () =>
    words.notLanded(
      'test',
      (await makeAdminClient(db)
        .from('vendor_event_access_grants')
        .update({ revoked_at: new Date().toISOString() })
        .eq('vendor_profile_id', shop)
        .eq('event_id', event)
        .eq('grantee_user_id', who.helper)
        .select('grantee_user_id')) as never,
    ),
  );
const grantStands = async () =>
  (await db.query<{ ok: boolean }>(`SELECT revoked_at IS NULL AS ok FROM vendor_event_access_grants WHERE event_id = $1`, [event])).rows[0]!.ok;

test('1 · a teammate who doesn’t change the row reads that nothing was changed, and nothing was', async () => {
  for (const duty of ['account_manager', 'marketing', 'helper']) {
    assert.equal(await takeBack(who[duty]!), words.REACHED_NO_ROW, duty);
    assert.equal(await grantStands(), true, duty);
  }
  assert.equal(await takeBack(who.shop_manager!), null, 'a Shop Manager’s own change lands');
  assert.equal(await grantStands(), false);
});

test('2 · a Shop Manager’s added service is on the shop’s listing; somebody else’s is nowhere', async () => {
  const row = { canonicalService: 'photography', eventTypes: ['wedding'], faiths: [] };
  for (const duty of ['account_manager', 'marketing', 'helper']) {
    const res = await asUser(who[duty]!, () => write.insertCoverage(makeAdminClient(db), shop, row, server));
    assert.equal(res.status, 'error', duty);
    assert.match(res.status === 'error' ? res.message : '', /^The shop’s owner or a Shop Manager does this\. Ask them\. Nothing was changed\.$/, duty);
    assert.deepEqual([await covered(), await services()], [['catering'], ['catering']], duty);
  }
  // Under the manager's session alone the listing isn't theirs to write: the coverage stands and no client finds it.
  const before = await services();
  await asUser(who.shop_manager!, () => write.syncProfileFromCoverages(makeAdminClient(db), shop));
  assert.deepEqual(await services(), before);

  const res = await asUser(who.shop_manager!, () => write.insertCoverage(makeAdminClient(db), shop, row, server));
  assert.equal(res.status, 'added', JSON.stringify(res));
  assert.deepEqual(await covered(), ['catering', 'photography']);
  assert.ok((await services()).includes('photography'), 'the listing gained it');
});

test('2b · a list that couldn’t be read takes no service off the listing', async () => {
  const before = await services();
  const failing = {
    from: (table: string) =>
      table === 'vendor_coverages'
        ? { select: () => ({ eq: async () => ({ data: null, error: { message: 'connection lost' } }) }) }
        : makeAdminClient(db).from(table),
  } as unknown as SupabaseClient;
  await write.syncProfileFromCoverages(failing, shop);
  assert.deepEqual(await services(), before);
});

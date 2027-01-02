/**
 * THE ACCOUNT LIST KEEPS ITS GROUPS (migration 20271419180370).
 *
 * `identity_clusters`: one row per account, with the smallest id among the accounts that share a device, an address or a
 * payment reference, directly or through another account. Every case reads the view after the shipped refresh.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';

let db: PGlite;
let n = 0;
before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db?.close();
});

const account = async (): Promise<string> =>
  (await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`account-list-${++n}@test.local`],
  )).rows[0]!.id;
const accounts = async (count: number) => {
  const ids: string[] = [];
  for (let i = 0; i < count; i++) ids.push(await account());
  return ids;
};
const device = (id: string, hash: string) => db.query(`INSERT INTO public.user_devices (user_id, device_hash) VALUES ($1,$2)`, [id, hash]);
const address = (id: string, at: string) => db.query(`UPDATE public.users SET address_normalized = $2 WHERE user_id = $1`, [id, at]);
/** account → the label the view gives it, after a refresh. */
const labels = async (ids: string[]): Promise<Array<string | undefined>> => {
  await db.query(`SELECT public.refresh_identity_clusters()`);
  const rows = (await db.query<{ user_id: string; cluster_id: string }>(`SELECT user_id, cluster_id FROM public.identity_clusters WHERE user_id = ANY($1::uuid[])`, [ids])).rows;
  return ids.map((id) => rows.find((r) => r.user_id === id)?.cluster_id);
};
const smallest = (ids: string[]) => [...ids].sort()[0]!;

test('an account that shares nothing is its own group', async () => {
  const [a, b] = await accounts(2);
  await device(a!, 'own-1'); await address(b!, 'own-1');
  assert.deepEqual(await labels([a!, b!]), [a, b], 'the same words under another kind are not shared');
});

test('a chain, a circle, and two circles joined by one account are one group each', async () => {
  const chain = await accounts(5);
  for (let i = 0; i < 4; i++) { await device(chain[i]!, `c${i}`); await device(chain[i + 1]!, `c${i}`); }
  const circle = await accounts(4);
  for (let i = 0; i < 4; i++) { await device(circle[i]!, `r${i}`); await device(circle[(i + 1) % 4]!, `r${i}`); }
  const joined = await accounts(7);
  for (const id of joined.slice(0, 4)) await device(id, 'left');
  for (const id of joined.slice(3)) await address(id, 'right');
  for (const group of [chain, circle, joined]) assert.deepEqual(await labels(group), group.map(() => smallest(group)));
  assert.equal(new Set(await labels([...chain, ...circle, ...joined])).size, 3);
});

test('thirty accounts at one address are one group, and a booking saves with them', async () => {
  const many = await accounts(30);
  for (const id of many) await address(id, 'one house');
  assert.deepEqual(await labels(many), many.map(() => smallest(many)));
  const event = (await db.query<{ id: string }>(
    `INSERT INTO public.events (for_whom, display_name, event_type, event_date) VALUES ('someone','A celebration','birthday','2030-05-15') RETURNING event_id AS id`,
  )).rows[0]!.id;
  await db.query(`INSERT INTO public.event_vendors (event_id, category, vendor_name) VALUES ($1,'photographer','Test Studio')`, [event]);
});

test('one row per account, and only the service reads it', async () => {
  const c = (await db.query<{ rows: number; ids: number; users: number }>(
    `SELECT (SELECT count(*) FROM public.identity_clusters)::int rows, (SELECT count(DISTINCT user_id) FROM public.identity_clusters)::int ids, (SELECT count(*) FROM public.users)::int users`,
  )).rows[0]!;
  assert.deepEqual([c.rows, c.ids], [c.users, c.users]);
  const may = async (role: string) =>
    (await db.query<{ y: boolean }>(`SELECT has_table_privilege($1,'public.identity_clusters','SELECT') y`, [role])).rows[0]!.y;
  assert.deepEqual([await may('anon'), await may('authenticated'), await may('service_role')], [false, false, true]);
  const idx = (await db.query<{ d: string }>(`SELECT indexdef d FROM pg_indexes WHERE tablename = 'identity_clusters' ORDER BY indexname`)).rows.map((r) => r.d);
  assert.equal(idx.length, 2);
  assert.match(idx[1]!, /UNIQUE INDEX identity_clusters_user_id_uidx .*\(user_id\)/);
});

test('nothing in the database is built on it but its two indexes and its own row type', async () => {
  const on = (await db.query<{ what: string }>(
    `SELECT DISTINCT pg_describe_object(d.classid, d.objid, 0) AS what FROM pg_depend d
      WHERE d.refclassid = 'pg_class'::regclass AND d.refobjid = 'public.identity_clusters'::regclass
         OR d.refclassid = 'pg_type'::regclass AND d.refobjid IN (SELECT reltype FROM pg_class WHERE oid = 'public.identity_clusters'::regclass)
      ORDER BY 1`,
  )).rows.map((r) => r.what);
  assert.deepEqual(on, [
    'index identity_clusters_cluster_id_idx', 'index identity_clusters_user_id_uidx',
    'rule _RETURN on materialized view identity_clusters', 'type identity_clusters', 'type identity_clusters[]',
  ]);
});

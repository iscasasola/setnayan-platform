/**
 * THE PORTFOLIO IS CHANGED BY THE PEOPLE WHO WORK ON THE SHOP'S PAGE (six roles, owner 19 Nov 2026), on the replayed
 * schema, each call as that person's own session:
 *   1 · the owner, a Shop Manager and Marketing save the list; every other role, a paused seat, a seat of another shop
 *       and nobody are refused and nothing changes;
 *   2 · Marketing adds, moves and reorders: what its list leaves out stays and is counted, unless it is on a card now;
 *   3 · a photo somebody else added while the page was open stays, whoever saves; a list without "seen" works as before;
 *   3b· a photo that somebody took away meanwhile isn't put back; two saves in a row on one open page keep their own photos;
 *   4 · only files of that shop go in, whoever saves;
 *   5 · album photos and view counts: the owner and a Shop Manager only;
 *   6 · one save function, with the grants and the search_path it had.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let shop: string;
let other: string;
let owner: string;
const who: Record<string, string> = {};

async function newUser(name: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', 'customer')) RETURNING id`,
    [`${name}@portfolio.test`],
  );
  return r.rows[0]!.id;
}
async function newShop(userId: string, name: string): Promise<string> {
  const r = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, $2, 'Manila', ARRAY['photography']::text[]) RETURNING vendor_profile_id`,
    [userId, name],
  );
  return r.rows[0]!.vendor_profile_id;
}
async function seat(at: string, duty: string, name: string): Promise<string> {
  const id = await newUser(name);
  const rank = duty === 'shop_manager' ? 'admin' : duty === 'account_manager' || duty === 'branch_manager' ? 'agent' : 'viewer';
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1, $2, $3, $4)`, [at, id, rank, duty]);
  return id;
}
async function asUser<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.exec(`SET ROLE authenticated`);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
  }
}
type Answer = { status: string; kept?: number; others?: number; gone?: number; photos?: number };
const ref = (n: string, at = shop) => `r2://setnayan-media/vendors/${at}/portfolio/${n}.jpg`;
const save = (uid: string | null, list: string[], seen: string[] | null = null) =>
  asUser(uid, async () =>
    (await db.query<{ j: Answer }>(`SELECT public.shop_portfolio_commit(p_vendor_profile_id => $1, p_refs => $2::text[], p_spend_ref => 'portfolio:t', p_seen => $3::text[]) AS j`, [shop, list, seen])).rows[0]!.j,
  );
const stored = async () => (await db.query<{ k: string[] }>(`SELECT portfolio_r2_keys AS k FROM public.vendor_profiles WHERE vendor_profile_id = $1`, [shop])).rows[0]!.k;
const put = (list: string[]) => db.query(`UPDATE public.vendor_profiles SET portfolio_r2_keys = $2 WHERE vendor_profile_id = $1`, [shop, list]);

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await setAuthUid(db, null);
  owner = await newUser('owner');
  shop = await newShop(owner, 'Portfolio Sample');
  other = await newShop(await newUser('other-owner'), 'Another Sample');
  for (const duty of ['shop_manager', 'marketing', 'account_manager', 'branch_manager', 'event_crew', 'helper']) who[duty] = await seat(shop, duty, duty);
  who.elsewhere = await seat(other, 'marketing', 'elsewhere');
  who.paused = await seat(shop, 'marketing', 'paused');
  await db.query(`UPDATE public.vendor_team_members SET deactivated_at = NOW() WHERE user_id = $1`, [who.paused]);
});
after(async () => {
  await db?.close();
});

test('1 · who saves the list', async () => {
  for (const uid of [owner, who.shop_manager!, who.marketing!]) {
    await put([]);
    assert.equal((await save(uid, [ref('a')], [])).status, 'ok');
    assert.deepEqual(await stored(), [ref('a')]);
  }
  await put([ref('a')]);
  for (const name of ['account_manager', 'branch_manager', 'event_crew', 'helper', 'elsewhere', 'paused']) {
    assert.equal((await save(who[name]!, [ref('b')], [ref('a')])).status, 'not_owner', name);
    assert.deepEqual(await stored(), [ref('a')], name);
  }
  assert.equal((await save(null, [ref('b')])).status, 'not_owner');
  assert.deepEqual(await stored(), [ref('a')]);
});

test('2 · Marketing adds and reorders; what its list leaves out stays and is counted, unless it is on a card now', async () => {
  const [a, b, c, d] = [ref('a'), ref('b'), ref('c'), ref('d')];
  await put([a, b, c]);
  const moved = await save(who.marketing!, [c, b, a, d], [a, b, c]);
  assert.equal(moved.kept, 0);
  assert.deepEqual(await stored(), [c, b, a, d], 'the order or the new photo was lost');
  const left = await save(who.marketing!, [d], [c, b, a, d]);
  assert.deepEqual([left.status, left.kept, left.others], ['ok', 3, 0]);
  assert.deepEqual(await stored(), [d, c, b, a]);
  // No "seen" at all: still nothing goes.
  assert.equal((await save(who.marketing!, [])).kept, 4);
  assert.equal((await stored()).length, 4);
  // Moved to a card first, then off the page: that is a move.
  const card = (await db.query<{ id: string }>(
    `INSERT INTO public.vendor_services (vendor_profile_id, category, title, primary_photo_r2_key, is_active) VALUES ($1, 'photography', 'Sample', $2, false) RETURNING vendor_service_id AS id`, [shop, a])).rows[0]!.id;
  assert.equal((await save(who.marketing!, [d, c, b], [d, c, b, a])).kept, 0);
  assert.deepEqual(await stored(), [d, c, b]);
  await db.query(`UPDATE public.vendor_services SET primary_photo_r2_key = NULL WHERE vendor_service_id = $1`, [card]);
  // The owner and a Shop Manager take photos away.
  for (const uid of [owner, who.shop_manager!]) {
    await put([a, b]);
    const r = await save(uid, [b], [a, b]);
    assert.deepEqual([r.kept, r.others], [0, 0]);
    assert.deepEqual(await stored(), [b]);
  }
});

test('3 · a photo added while the page was open stays, whoever saves', async () => {
  const [a, b, late, mine] = [ref('a'), ref('b'), ref('late'), ref('mine')];
  for (const uid of [owner, who.shop_manager!, who.marketing!]) {
    await put([a, b, late]);
    const r = await save(uid, [b, a, mine], [a, b]);
    assert.deepEqual([r.status, r.others, r.photos], ['ok', 1, 4]);
    assert.deepEqual(await stored(), [b, a, mine, late]);
  }
  // A page from before this argument: the owner's list is the list.
  await put([a, b]);
  await asUser(owner, () => db.query(`SELECT public.shop_portfolio_commit($1, $2::text[], 'portfolio:old')`, [shop, [b]]));
  assert.deepEqual(await stored(), [b]);
});

test('3b · a photo taken away while the page was open isn’t put back; the next save on that page keeps its own', async () => {
  const [a, b, c, one, two] = [ref('a'), ref('b'), ref('c'), ref('one'), ref('two')];
  for (const uid of [owner, who.shop_manager!, who.marketing!]) {
    await put([a, b, c]);
    // The page shows A, B, C. Somebody deletes B for good.
    await put([a, c]);
    const r = await save(uid, [a, c, b], [a, b, c]);
    assert.deepEqual([r.status, r.gone, r.kept, r.others, r.photos], ['ok', 1, 0, 0, 2]);
    assert.deepEqual(await stored(), [a, c], 'a deleted photo is on the page again');
    // Two saves in a row, a new photo each: what the page shows after a save is what it has seen at the next.
    let shown = [a, c];
    for (const mine of [one, two]) {
      const next = [...shown, mine];
      const s = await save(uid, next, shown);
      assert.deepEqual([s.gone, s.kept, s.others], [0, 0, 0]);
      assert.deepEqual(await stored(), next);
      shown = next;
    }
    // Delete in between: the second save keeps its own new photo and doesn't bring the first back.
    await put([a, c, two]);
    const last = await save(uid, [two, one, c, a], shown);
    assert.equal(last.gone, 1);
    assert.deepEqual(await stored(), [two, c, a]);
  }
});

test('4 · only files of that shop go in, whoever saves', async () => {
  await put([ref('a')]);
  for (const uid of [owner, who.shop_manager!, who.marketing!]) {
    assert.equal((await save(uid, [ref('a'), ref('x', other)], [ref('a')])).status, 'invalid');
    assert.deepEqual(await stored(), [ref('a')]);
  }
});

test('5 · album photos and view counts: the owner and a Shop Manager', async () => {
  const gone = '00000000-0000-4000-8000-000000000001';
  const remove = (uid: string) => asUser(uid, async () => (await db.query<{ j: Answer }>(`SELECT public.shop_album_photos_remove($1, $2::uuid[]) AS j`, [shop, [gone]])).rows[0]!.j.status);
  const forget = (uid: string) => asUser(uid, async () => (await db.query<{ j: Answer }>(`SELECT public.shop_portfolio_forget_views($1, $2::text[]) AS j`, [shop, [ref('gone')]])).rows[0]!.j.status);
  for (const uid of [owner, who.shop_manager!]) assert.deepEqual([await remove(uid), await forget(uid)], ['ok', 'ok']);
  for (const name of ['marketing', 'account_manager', 'branch_manager', 'event_crew', 'helper', 'elsewhere', 'paused']) {
    assert.deepEqual([await remove(who[name]!), await forget(who[name]!)], ['not_owner', 'not_owner'], name);
  }
});

test('6 · one save function, with the grants and the search_path it had', async () => {
  const r = await db.query<{ n: string; cfg: string[]; def: boolean; anon: boolean; auth: boolean }>(
    `SELECT proname AS n, proconfig AS cfg, prosecdef AS def, has_function_privilege('anon', oid, 'EXECUTE') AS anon, has_function_privilege('authenticated', oid, 'EXECUTE') AS auth
       FROM pg_proc WHERE proname IN ('shop_portfolio_commit', 'shop_album_photos_remove', 'shop_portfolio_forget_views')`);
  assert.equal(r.rows.length, 3, 'a second signature makes the older call undecided');
  for (const f of r.rows) assert.deepEqual([f.cfg, f.def, f.anon, f.auth], [['search_path=public, pg_temp'], true, false, true], f.n);
});

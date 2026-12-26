/**
 * THE MAIN PAYMENT OPTION CHANGES IN ONE STEP (20271406933718).
 *
 *   · the new option is checked first; a refusal, or a failure in the middle, leaves the old main as it was;
 *   · the main option is removed only with the one that takes its place, or when the page said none is left;
 *   · the caller's own rights decide: another shop, or a session that has not entered its code, changes nothing.
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
const T = 'public.vendor_payment_methods';
const SHOP = { uid: '', vid: '' };
const OTHER = { uid: '', vid: '' };

async function reset() {
  await db.exec('RESET ROLE');
  await setAuthUid(db, null);
  await db.query(`SELECT set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.role', '', false)`);
}

async function as(who: typeof SHOP, sql: string, params: unknown[], aal = 'aal2'): Promise<string> {
  await setAuthUid(db, who.uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false), set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify({ sub: who.uid, role: 'authenticated', aal, amr: [{ method: 'password', timestamp: 1 }] }),
  ]);
  await db.exec('SET ROLE authenticated');
  try {
    return (await db.query<{ w: string }>(sql, params)).rows[0]!.w;
  } finally {
    await reset();
  }
}
const setMain = (id: string, who = SHOP, vid = SHOP.vid, aal = 'aal2') =>
  as(who, 'SELECT public.vendor_set_main_payment_method($1,$2) AS w', [vid, id], aal);
const remove = (id: string, next: string | null = null, leaveNone = false, aal = 'aal2') =>
  as(SHOP, 'SELECT public.vendor_remove_payment_method($1,$2,$3,$4) AS w', [SHOP.vid, id, next, leaveNone], aal);

async function add(label: string, o: { shown?: boolean; state?: string; main?: boolean; vid?: string } = {}): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO ${T} (vendor_profile_id, method_type, label, account_number, is_shown, is_primary) VALUES ($1,'bank',$2,'0917 000',$3,$4) RETURNING payment_method_id AS id`,
    [o.vid ?? SHOP.vid, label, o.shown ?? true, o.main ?? false],
  );
  const id = r.rows[0]!.id;
  await db.query(`UPDATE ${T} SET moderation_status = $2 WHERE payment_method_id = $1`, [id, o.state ?? 'approved']);
  return id;
}
/** Every option of the shop, the main one with a star. */
const now = async (vid = SHOP.vid) =>
  (await db.query<{ l: string }>(`SELECT label || CASE WHEN is_primary THEN '*' ELSE '' END AS l FROM ${T} WHERE vendor_profile_id = $1 ORDER BY label`, [vid])).rows.map((r) => r.l);

before(async () => {
  db = (await createReplayedDb()).db;
  for (const [s, n] of [[SHOP, 'one'], [OTHER, 'two']] as const) {
    s.uid = (await db.query<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"vendor"}') RETURNING id`, [`main-${n}@test.test`])).rows[0]!.id;
    s.vid = (await db.query<{ id: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET business_name = EXCLUDED.business_name RETURNING vendor_profile_id AS id`,
      [s.uid, `Main ${n}`],
    )).rows[0]!.id;
  }
});
beforeEach(async () => {
  await reset();
  await db.query(`DELETE FROM ${T}`);
});
after(async () => db?.close?.());

test('the first option ever added can become the main one', async () => {
  const a = await add('A');
  assert.deepEqual(await now(), ['A']);
  assert.equal(await setMain(a), 'ok');
  assert.deepEqual(await now(), ['A*']);
  assert.equal(await setMain(a), 'ok', 'pressing it again changes nothing');
  assert.deepEqual(await now(), ['A*']);
});

test('the mark moves both ways, whichever row the database reads first', async () => {
  const a = await add('A', { main: true });
  const b = await add('B');
  assert.equal(await setMain(b), 'ok');
  assert.deepEqual(await now(), ['A', 'B*']);
  assert.equal(await setMain(a), 'ok');
  assert.deepEqual(await now(), ['A*', 'B']);
});

test('an option clients can’t see is refused, and the old main stays', async () => {
  await add('A', { main: true });
  for (const o of [{ shown: false }, { state: 'pending_review' }, { state: 'held' }, { state: 'removed' }]) {
    const b = await add('B', o);
    assert.equal(await setMain(b), 'clients_cannot_see_it', JSON.stringify(o));
    assert.deepEqual(await now(), ['A*', 'B']);
    await db.query(`DELETE FROM ${T} WHERE payment_method_id = $1`, [b]);
  }
});

test('a failure in the middle: the old main stays, for the move and for the removal', async () => {
  const a = await add('A', { main: true });
  const b = await add('B');
  await db.exec(`CREATE FUNCTION public.tmp_no() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.is_primary AND NEW.label = 'B' THEN RAISE EXCEPTION 'stopped in the middle'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER tmp_no BEFORE UPDATE ON ${T} FOR EACH ROW EXECUTE FUNCTION public.tmp_no();`);
  try {
    await assert.rejects(setMain(b), /stopped in the middle/);
    assert.deepEqual(await now(), ['A*', 'B']);
    await assert.rejects(remove(a, b), /stopped in the middle/);
    assert.deepEqual(await now(), ['A*', 'B']);
  } finally {
    await db.exec(`DROP TRIGGER tmp_no ON ${T}; DROP FUNCTION public.tmp_no();`);
  }
});

test('removing the main option asks for the next one, and moves the mark with it', async () => {
  const a = await add('A', { main: true });
  const b = await add('B');
  const hidden = await add('C', { shown: false });
  assert.equal(await remove(a), 'needs_next');
  assert.equal(await remove(a, a), 'needs_next');
  assert.equal(await remove(a, hidden), 'next_clients_cannot_see_it');
  assert.equal(await remove(a, SHOP.vid), 'next_not_found');
  assert.deepEqual(await now(), ['A*', 'B', 'C']);
  assert.equal(await remove(a, b), 'removed_and_moved');
  assert.deepEqual(await now(), ['B*', 'C']);
});

test('removing the only option: refused until the page has said none is left, then gone', async () => {
  const a = await add('A', { main: true });
  assert.equal(await remove(a), 'needs_next');
  assert.equal(await remove(a, null, true), 'removed_none_left');
  assert.deepEqual(await now(), []);
  const b = await add('B');
  assert.equal(await remove(b), 'removed', 'an option without the mark needs no answer');
});

test('removing another option leaves the main one alone', async () => {
  await add('A', { main: true });
  assert.equal(await remove(await add('B')), 'removed');
  assert.deepEqual(await now(), ['A*']);
});

test('another shop, and a session that has not entered its code, change nothing', async () => {
  const a = await add('A', { main: true });
  const b = await add('B');
  const theirs = await add('Theirs', { vid: OTHER.vid });
  assert.equal(await setMain(b, OTHER), 'not_found');
  assert.equal(await setMain(theirs), 'not_found');
  assert.equal(await setMain(b, SHOP, SHOP.vid, 'aal1'), 'not_found');
  assert.equal(await remove(a, b, false, 'aal1'), 'not_found');
  assert.deepEqual(await now(), ['A*', 'B']);
  assert.deepEqual(await now(OTHER.vid), ['Theirs']);
});

test('both run as the caller, and only a signed-in person may call them', async () => {
  const r = await db.query<{ n: string; def: boolean; anon: boolean; auth: boolean }>(
    `SELECT proname AS n, prosecdef AS def, has_function_privilege('anon', oid, 'EXECUTE') AS anon, has_function_privilege('authenticated', oid, 'EXECUTE') AS auth
       FROM pg_proc WHERE proname IN ('vendor_set_main_payment_method','vendor_remove_payment_method') ORDER BY 1`,
  );
  assert.equal(r.rows.length, 2);
  for (const f of r.rows) assert.deepEqual([f.def, f.anon, f.auth], [false, false, true], f.n);
});

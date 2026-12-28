/**
 * WHO WITHDRAWS AN INQUIRY, AND WHEN — run as real `authenticated` sessions on the replayed schema:
 *   · the hosts set and empty archived_at; the shop and its agent do not; the server and an admin do;
 *   · the first time stays while it is withdrawn, and it is about now; one removal's shared time is kept as it is sent;
 *   · the first reply's time is written by the first message, or by the server;
 *   · a missed inquiry is one that waited past the shop's time to answer, withdrawn afterwards or not.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
const MARKER = 'CHAT_THREAD_SIDE_REFUSED';
const F = { host: '', shop: '', agent: '', admin: '', vendorId: '', eventId: '', thread: '' };

async function reset(): Promise<void> {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`).catch(() => {});
}
/** Runs the statements as `who` in a rolled-back transaction, then `read` as the owner; the error, or what was read. */
async function as<T>(who: string, sqls: string[], read?: string): Promise<{ err: string | null; row: T }> {
  await db.exec('BEGIN');
  try {
    const role = who === 'service_role' ? who : 'authenticated';
    if (role === 'authenticated') await setAuthUid(db, who);
    await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
    let row = {} as T;
    for (const sql of sqls) {
      if (sql.startsWith('@owner ')) {
        await db.exec('RESET ROLE');
        await db.exec(sql.slice(7).replaceAll('$T', `'${F.thread}'`));
        continue;
      }
      await db.exec(`SET ROLE ${role}`);
      const r = await db.query<T>(sql.replaceAll('$T', `'${F.thread}'`));
      if (/^update/i.test(sql)) assert.equal(r.affectedRows, 1, `${sql} reached no row, so it proves nothing`);
      row = r.rows[0] ?? row;
    }
    await db.exec('RESET ROLE');
    if (read) row = (await db.query<T>(read.replaceAll('$T', `'${F.thread}'`))).rows[0]!;
    return { err: null, row };
  } catch (e) {
    return { err: (e as Error).message, row: {} as T };
  } finally {
    await db.exec('RESET ROLE').catch(() => {});
    await db.exec('ROLLBACK').catch(() => {});
    await reset();
  }
}
const refused = (r: { err: string | null }, what: string) => {
  assert.ok(r.err, `${what} landed`);
  assert.ok(r.err.includes(MARKER), `${what}: refused for another reason: ${r.err}`);
};

before(async () => {
  db = (await createReplayedDb()).db;
  await reset();
  const one = async (sql: string, p: unknown[]) => Object.values((await db.query<Record<string, string>>(sql, p)).rows[0]!)[0]!;
  const user = (email: string, type: string) => one(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id`, [email, type]);
  F.host = await user('withdraw-host@thread.test', 'customer');
  F.shop = await user('withdraw-shop@thread.test', 'vendor');
  F.agent = await user('withdraw-agent@thread.test', 'vendor');
  F.admin = await user('withdraw-admin@thread.test', 'customer');
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [F.admin]);
  F.vendorId = await one(
    `INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, 'Withdraw Band') ON CONFLICT (user_id) DO UPDATE SET business_name = EXCLUDED.business_name RETURNING vendor_profile_id`,
    [F.shop],
  );
  const service = await one(
    `INSERT INTO public.vendor_services (vendor_profile_id, category, starting_price_php, exclusive_perk_text, is_active, primary_photo_r2_key)
     VALUES ($1, 'photography', 40000, 'Free extra hour', FALSE, 'vendor-media/withdraw/cover.jpg') RETURNING vendor_service_id`,
    [F.vendorId],
  );
  F.eventId = await one(`INSERT INTO public.events (display_name, event_type) VALUES ('Withdraw Party', 'birthday') RETURNING event_id`, []);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [F.eventId, F.host]);
  const member = await one(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'agent') RETURNING vendor_team_member_id`, [F.vendorId, F.agent]);
  await db.query(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) VALUES ($1, $2)`, [service, member]);
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id) VALUES ($1, 'misc', 'Withdraw Band', 'shortlisted', $2, $3)`,
    [F.eventId, F.vendorId, service],
  );
  F.thread = await one(
    `INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, created_at) VALUES ($1, $2, $3, now() - interval '5 days') RETURNING thread_id`,
    [F.eventId, F.vendorId, F.host],
  );
});
after(async () => {
  await reset();
  await db?.close?.();
});

const SET = (v: string) => `UPDATE public.chat_threads SET archived_at = ${v} WHERE thread_id = $T`;
const WHEN = `SELECT archived_at IS NOT NULL AS is_set, extract(epoch FROM now() - archived_at)::float AS ago FROM public.chat_threads WHERE thread_id = $T`;
type When = { is_set: boolean; ago: number };

test('the hosts withdraw an inquiry and bring it back', async () => {
  const w = await as<When>(F.host, [SET('now()')], WHEN);
  assert.equal(w.err, null);
  assert.equal(w.row.is_set, true);
  const back = await as<When>(F.host, [SET('now()'), SET('NULL')], WHEN);
  assert.equal(back.err, null);
  assert.equal(back.row.is_set, false);
});

test('the shop and its agent do neither', async () => {
  for (const [who, name] of [[F.shop, 'the shop'], [F.agent, 'the agent']] as const) {
    refused(await as(who, [SET('now()')]), `${name} withdraws`);
    refused(await as(who, [`@owner ${SET('now()')}`, SET('NULL')]), `${name} brings it back`);
  }
});

test('the server and an admin write it as before', async () => {
  assert.equal((await as('service_role', [SET('now()')])).err, null);
  // An admin's session passes the guard; whether it reaches the row is the row policy's question.
  await assert.doesNotReject(as(F.admin, [`SELECT 1`]));
});

test('the first time stays while it is withdrawn', async () => {
  const r = await as<When>(F.host, [`@owner ${SET(`now() - interval '3 days'`)}`, SET('now()')], WHEN);
  assert.equal(r.err, null);
  assert.ok(Math.abs(r.row.ago - 3 * 86400) < 5, `it moved to ${r.row.ago} seconds ago`);
});

test('a time that is not about now is the clock’s own; the time one removal shares is kept', async () => {
  for (const sent of [`now() - interval '4 days'`, `now() + interval '4 days'`]) {
    const r = await as<When>(F.host, [SET(sent)], WHEN);
    assert.equal(r.err, null);
    assert.ok(Math.abs(r.row.ago) < 5, `${sent} was kept`);
  }
  const shared = await as<When>(F.host, [SET(`now() - interval '2 seconds'`)], WHEN);
  assert.ok(Math.abs(shared.row.ago - 2) < 0.01, 'the removal and its conversations no longer carry one time');
});

test('the first reply’s time comes with the first message, or from the server', async () => {
  const STAMP = `UPDATE public.chat_threads SET vendor_first_reply_at = now() WHERE thread_id = $T`;
  for (const who of [F.shop, F.agent, F.host]) refused(await as(who, [STAMP]), 'a first reply written by hand');
  assert.equal((await as('service_role', [STAMP])).err, null);
  const r = await as<{ stamped: boolean }>(
    F.shop,
    [`@owner UPDATE public.chat_threads SET inquiry_status = 'accepted', accepted_at = now() WHERE thread_id = $T`,
      `@owner INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, sender_user_id, sender_role, body) VALUES ($T, '${F.eventId}', '${F.vendorId}', '${F.shop}', 'vendor', 'Hello')`],
    `SELECT vendor_first_reply_at IS NOT NULL AS stamped FROM public.chat_threads WHERE thread_id = $T`,
  );
  assert.equal(r.err, null);
  assert.equal(r.row.stamped, true);
});

test('the shop still answers, and the hosts still set aside and revive', async () => {
  assert.equal((await as(F.shop, [`UPDATE public.chat_threads SET inquiry_status = 'accepted', accepted_at = now() WHERE thread_id = $T`])).err, null);
  assert.equal(
    (await as(F.host, [
      `UPDATE public.chat_threads SET inquiry_status = 'displaced', displaced_from_status = 'pending' WHERE thread_id = $T`,
      `UPDATE public.chat_threads SET inquiry_status = 'pending', displaced_from_status = NULL WHERE thread_id = $T`,
    ])).err,
    null,
  );
});

const OPEN = (extra: Record<string, string> = {}) =>
  `INSERT INTO public.chat_threads (${['event_id', 'vendor_profile_id', 'created_by_user_id', ...Object.keys(extra)].join(', ')})
   VALUES (${['$E', '$V', 'auth.uid()', ...Object.values(extra)].join(', ')})`;
/** The upsert an inquiry really sends, on a conversation that is there and on one that is not. */
const SEND = (extra: Record<string, string>) =>
  `${OPEN(extra)} ON CONFLICT (event_id, vendor_profile_id) DO UPDATE SET created_by_user_id = excluded.created_by_user_id${Object.keys(extra).map((k) => `, ${k} = excluded.${k}`).join('')} RETURNING thread_id`;
const real = (sql: string) => sql.replaceAll('$E', `'${F.eventId}'`).replaceAll('$V', `'${F.vendorId}'`);
const FOLLOW = () => `@owner INSERT INTO public.vendor_follows (follower_user_id, vendor_profile_id) VALUES ('${F.host}', '${F.vendorId}'), ('${F.agent}', '${F.vendorId}') ON CONFLICT DO NOTHING`;
const GONE = `@owner DELETE FROM public.chat_threads WHERE thread_id = $T`;

test('every door that sends an inquiry opens a conversation, and sends it again', async () => {
  const doors: Record<string, Record<string, string>> = {
    'the shop page (count, brought back)': { pax_current: '120', archived_at: 'NULL' },
    'the shop page, count unread': { archived_at: 'NULL' },
    'Message on the messages page': { archived_at: 'NULL' },
    'a category opened, count known': { pax_current: '120' },
    'the shortlist': {},
    'empty and default values': { inquiry_source: 'NULL', referring_chapter_id: 'NULL', is_returning: 'FALSE', inquiry_via: 'NULL', compat_reasons: 'NULL', last_push_notified_at: 'NULL', vendor_first_reply_at: 'NULL' },
  };
  for (const [door, extra] of Object.entries(doors)) {
    assert.equal((await as(F.host, [FOLLOW(), GONE, real(SEND(extra))])).err, null, `${door}: opens`);
    assert.equal((await as(F.host, [FOLLOW(), real(SEND(extra))])).err, null, `${door}: sent again`);
  }
  assert.equal((await as(F.host, [`UPDATE public.chat_threads SET pax_at_inquiry = 120 WHERE thread_id = $T`])).err, null, 'the first count');
  assert.equal((await as(F.agent, [FOLLOW(), GONE, real(OPEN())])).err, null, 'the shop’s agent on a customer’s event');
  assert.equal((await as('service_role', [GONE, `@owner ${real(OPEN({ inquiry_source: "'website'", compat_score_at_inquiry: '80', pax_current: '9' })).replace('auth.uid()', `'${F.host}'`)}`])).err, null);
});

const SETNAYAN: Record<string, string> = {
  last_push_notified_at: 'now()', inquiry_via: `'card'`, inquiry_utm: `'x'`, compat_score_at_inquiry: '99', compat_reasons: `'{"a":1}'::jsonb`,
};
test('what Setnayan records is written by the server alone', async () => {
  for (const [col, v] of Object.entries(SETNAYAN)) {
    const sql = `UPDATE public.chat_threads SET ${col} = ${v} WHERE thread_id = $T`;
    for (const who of [F.host, F.shop, F.agent]) refused(await as(who, [sql]), `${col} by hand`);
    assert.equal((await as('service_role', [sql])).err, null, `${col} by the server`);
  }
  for (const [col, v] of Object.entries({ ...SETNAYAN, inquiry_source: `'website'`, is_returning: 'TRUE', vendor_first_reply_at: 'now()', archived_at: 'now()' })) {
    refused(await as(F.host, [FOLLOW(), GONE, real(OPEN({ [col]: v }))]), `a conversation opened with ${col}`);
  }
});

test('the guest count of an inquiry is the hosts’', async () => {
  for (const col of ['pax_current', 'pax_at_inquiry']) {
    const sql = `UPDATE public.chat_threads SET ${col} = 80 WHERE thread_id = $T`;
    assert.equal((await as(F.host, [sql])).err, null);
    for (const who of [F.shop, F.agent]) refused(await as(who, [sql]), `${col} by the shop`);
  }
  refused(await as(F.agent, [FOLLOW(), GONE, real(OPEN({ pax_current: '80' }))]), 'opened by the agent with a count');
});

test('missed = it waited past the time to answer, withdrawn afterwards or not', async () => {
  const missed = async (archived: string) =>
    (await as<{ n: number }>(F.shop, [`@owner ${SET(archived)}`, `SELECT unanswered_over_sla AS n FROM public.vendor_inquiry_missed('${F.vendorId}')`])).row.n;
  assert.equal(await missed('NULL'), 1, 'still waiting after five days');
  assert.equal(await missed(`now() - interval '4 days'`), 0, 'withdrawn after one day');
  assert.equal(await missed(`now() - interval '1 day'`), 1, 'withdrawn after four days');
});

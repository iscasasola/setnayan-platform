/**
 * WHO IS ON THE GUEST LIST IS ASKED THE SAME WAY EVERYWHERE (20271415063372): a live guest who has been accepted. A request counts for
 * nothing until it is accepted (`REQUEST_ENTRY_SOURCE`, lib/guests.ts), and for nothing again when an accept is undone.
 *
 * Each function is asked about ONE guest as the row goes: accepted → a request → accepted.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let event = '';
let host = '';
let ana = '';
let guest = '';
let chapter = '';

const one = async <T>(q: string, args: unknown[] = []): Promise<T> => Object.values((await db.query<Record<string, unknown>>(q, args)).rows[0]!)[0] as T;
const account = (email: string) =>
  one<string>(`INSERT INTO auth.users (email, raw_user_meta_data, email_confirmed_at) VALUES ($1, '{"account_type":"customer"}', now()) RETURNING id`, [email]);
const from = (source: 'host_seeded' | 'self_added_unlisted') => db.query(`UPDATE public.guests SET entry_source = $2 WHERE guest_id = $1`, [guest, source]);
const asAna = async <T>(q: string): Promise<T[]> => {
  await db.exec('SET ROLE authenticated');
  await setAuthUid(db, ana);
  try {
    return (await db.query<T>(q)).rows;
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
};
/** What a function answers for an accepted guest, for a request, and once accepted again. */
async function through<T>(ask: () => Promise<T>): Promise<T[]> {
  const got: T[] = [];
  for (const source of ['host_seeded', 'self_added_unlisted', 'host_seeded'] as const) {
    await from(source);
    got.push(await ask());
  }
  return got;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  host = await account('host@onlist.test');
  ana = await account('ana@onlist.test');
  event = await one(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, region) VALUES ('Lab party', 'birthday', '2027-06-06', 'day', 'NCR') RETURNING event_id`);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type, joined_via) VALUES ($1, $2, 'couple', 'created_event')`, [event, host]);
  guest = await one(`INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, email) VALUES ($1, 'Lab', 'Ana', 'both', 'friends', 'ana@onlist.test') RETURNING guest_id`, [event]);
  chapter = await one(`INSERT INTO public.event_schedule_blocks (event_id, block_type, label, start_at, photo_who, photo_when) VALUES ($1, 'custom', 'Lab chapter', '2027-06-06T10:00:00+08', 'everybody', 'right_away') RETURNING block_id`, [event]);
});
after(async () => {
  await db?.close();
});

test('an invitation reaches its account; a request is not one, and cannot be answered as one', async () => {
  const listed = await through(async () => (await asAna(`SELECT guest_id FROM public.incoming_requests_for_me()`)).length);
  assert.deepEqual(listed, [1, 0, 1]);
  await from('self_added_unlisted');
  await assert.rejects(asAna(`SELECT * FROM public.answer_incoming_request('${guest}', true)`), /not_your_request/);
  assert.equal(await one<number>(`SELECT count(*)::int FROM public.event_members WHERE guest_id = $1`, [guest]), 0, 'and no seat was written');
  await from('host_seeded');
  assert.equal((await asAna(`SELECT * FROM public.answer_incoming_request('${guest}', true)`)).length, 1);
  assert.equal(await one<number>(`SELECT count(*)::int FROM public.event_members WHERE guest_id = $1 AND user_id = $2`, [guest, ana]), 1);
});

test('the account’s own guest rows, and what is read through them', async () => {
  assert.deepEqual(await through(async () => (await asAna(`SELECT * FROM public.current_user_guest_ids()`)).length), [1, 0, 1]);
  assert.deepEqual(await through(async () => (await asAna(`SELECT guest_id FROM public.guests WHERE guest_id = '${guest}'`)).length), [1, 0, 1]);
});

test('reading guest rows signed in ends, for a guest, a host and a supplier: the rows are read by a function the rows’ own rules call', async () => {
  const shop = await account('shop@onlist.test');
  await db.query(`INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, 'Lab shop') ON CONFLICT DO NOTHING`, [shop]);
  const tables = ['guests', 'event_song_requests', 'guest_push_subscriptions', 'scan_events', 'event_members'];
  const seen: Record<string, number> = {};
  for (const [who, uid] of [['guest', ana], ['host', host], ['supplier', shop]] as const) {
    await db.exec('SET ROLE authenticated');
    await setAuthUid(db, uid);
    try {
      for (const t of tables) seen[`${who} ${t}`] = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.${t}`)).rows[0]!.n;
    } finally {
      await db.exec('RESET ROLE');
      await setAuthUid(db, null);
    }
  }
  assert.deepEqual([seen['guest guests'], seen['host guests'], seen['supplier guests']], [1, 1, 0]);
});

test('a chapter’s photos, and who a person is in a chat', async () => {
  assert.deepEqual(await through(() => one(`SELECT public.papic_chapter_viewer_sees($1, $2)`, [chapter, ana])), ['all', null, 'all']);
  await db.query(`INSERT INTO public.event_schedule_tasks (event_id, block_id, what, guest_id) VALUES ($1, $2, 'Lab task', $3)`, [event, chapter, guest]);
  assert.deepEqual(await through(() => one(`SELECT public.papic_chapter_person_in($1, NULL, $2, FALSE)`, [chapter, ana])), [true, false, true]);
  assert.deepEqual(await through(() => one(`SELECT public.chat_group_person_kind($1, $2)`, [event, ana])), ['guest', null, 'guest']);
});

test('finalize_guest_claim is the server’s alone', async () => {
  const may = (role: string) => one<boolean>(`SELECT has_function_privilege($1, 'public.finalize_guest_claim(uuid,uuid,uuid)', 'EXECUTE')`, [role]);
  assert.deepEqual([await may('anon'), await may('authenticated'), await may('service_role')], [false, false, true]);
});

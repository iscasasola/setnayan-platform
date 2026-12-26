/**
 * WHO SENT A COUNTER (migration 20271408402963, 25 Dec 2026). The hosts' side reads the sender's first name and seat from
 * the saved ask; the shop reads neither. The line a nameless sender leaves is named by their seat.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { FULL_COHOST_SEAT_KINDS } from '../../lib/guest-access';
import { COORDINATOR_AREAS } from '../../lib/delegate-areas';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
let event = '';
let shop = '';
let thread = '';
let quote = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

/** Send a counter as this person, look at it as the readers, put everything back. */
async function sent(by: string, readers: string[]): Promise<{ line: string; reads: Record<string, string> }> {
  await db.exec('SAVEPOINT t');
  try {
    await setAuthUid(db, uid[by]!);
    await db.query(`SELECT public.ask_for_a_change(p_thread_id => $1, p_subject => 'quote', p_note => '', p_proposal_id => $2, p_amount_centavos => 90000)`, [thread, quote]);
    const reads: Record<string, string> = {};
    for (const who of readers) {
      await setAuthUid(db, uid[who]!);
      await db.exec('SAVEPOINT r; SET LOCAL ROLE authenticated');
      reads[who] = (await one<string>(`SELECT concat_ws(' · ', sender_is_you, sender_name, sender_seat) AS v FROM public.change_asks_read($1)`, [thread]))!;
      await db.exec('ROLLBACK TO SAVEPOINT r');
    }
    await setAuthUid(db, null);
    return { line: (await one<string>(`SELECT body AS v FROM public.chat_messages WHERE thread_id = $1 AND sender_role = 'system' AND body LIKE 'Counter%' LIMIT 1`, [thread]))!, reads };
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const [who, first] of [['host', 'Ana'], ['cohost', 'Ben'], ['coord', 'Carla'], ['nameless', null], ['owner', 'Olive']] as const) {
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@sender.test`]))!;
    await db.query(`UPDATE public.users SET first_name = $2, display_name = $2 WHERE user_id = $1`, [uid[who], first]);
  }
  shop = (await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'Photos', 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
    [uid.owner],
  ))!;
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`, [shop, uid.owner]);
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('Counter', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  for (const [who, type] of [['host', 'couple'], ['cohost', 'couple'], ['coord', 'coordinator'], ['nameless', 'coordinator']])
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, $3::public.member_type)`, [event, uid[who!], type]);
  for (const who of ['coord', 'nameless'])
    await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, 'wedding_planner_external', now(), jsonb_build_object('areas', $3::jsonb))`, [
      event,
      uid[who],
      JSON.stringify(COORDINATOR_AREAS),
    ]);
  thread = (await one<string>(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status) VALUES ($1, $2, 'accepted') RETURNING thread_id AS v`, [event, shop]))!;
  for (const who of ['host', 'cohost']) await db.query(`INSERT INTO public.chat_thread_members (thread_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [thread, uid[who]]);
  quote = (await one<string>(
    `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, sent_at, line_items, merge_snapshot, valid_until, payment_schedule)
     VALUES ($1, $2, 'Quote', 'sent', 100000, now(), '[]'::jsonb, '{}'::jsonb, (NOW() AT TIME ZONE 'Asia/Manila')::date + 7, '{}'::jsonb) RETURNING proposal_id AS v`,
    [event, shop],
  ))!;
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('the hosts’ side reads who sent it; the shop does not', async () => {
  const c = await sent('coord', ['coord', 'host', 'owner']);
  assert.deepEqual(c.reads, { coord: 't · Carla · coordinator', host: 'f · Carla · coordinator', owner: 'f' });
  const b = await sent('cohost', ['host', 'coord']);
  assert.deepEqual(b.reads, { host: 'f · Ben · host', coord: 'f · Ben · host' });
});

test('a sender with no saved name is named by the seat, in the line and on the card', async () => {
  const n = await sent('nameless', ['host']);
  assert.equal(n.reads.host, 'f · coordinator');
  assert.match(n.line, / · The coordinator$/);
  assert.match((await sent('host', [])).line, / · Ana$/);
});

/** What each seat reads as. A seat added to the table's CHECK is missing here, and fails the test below until somebody says. */
const HOST = 'host · A host';
const OTHER = 'other · Somebody on the hosts’ side';
const READS_AS: Record<string, string> = {
  ...Object.fromEntries(FULL_COHOST_SEAT_KINDS.map((k) => [k, HOST])),
  wedding_planner_external: 'coordinator · The coordinator',
  viewer: 'helper · A limited helper',
  family_helper: 'family_helper · A family helper',
  parent: OTHER,
  parent_of_bride: OTHER,
  parent_of_groom: OTHER,
  maid_of_honor: OTHER,
  man_of_honor: OTHER,
  best_man: OTHER,
  best_woman: OTHER,
  ninong: OTHER,
  ninang: OTHER,
};

test('every seat the table allows is named by what it is, and only a host or a co-host is called a host', async () => {
  const allowed = await one<string>(`SELECT pg_get_constraintdef(oid) AS v FROM pg_constraint WHERE conrelid = 'public.event_moderators'::regclass AND conname = 'event_moderators_role_subtype_check'`);
  const kinds = [...allowed!.matchAll(/'([a-z0-9_]+)'::text/g)].map((m) => m[1]!).sort();
  assert.ok(kinds.length > 10, `the seats were not read: ${allowed}`);
  assert.deepEqual(kinds, Object.keys(READS_AS).sort(), 'a seat was added or taken away: say here what it reads as');

  const lines: string[] = [];
  for (const kind of kinds) {
    await db.exec('SAVEPOINT k');
    // A person with this seat and no saved name.
    const who = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ('seat@sender.test', now()) RETURNING id AS v`))!;
    await db.query(`UPDATE public.users SET first_name = NULL, display_name = NULL WHERE user_id = $1`, [who]);
    await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), jsonb_build_object('areas', $4::jsonb))`, [event, who, kind, JSON.stringify(COORDINATOR_AREAS)]);
    await db.query(`INSERT INTO public.chat_thread_members (thread_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [thread, who]);
    const [seat, line] = READS_AS[kind]!.split(' · ');
    await db.query(`INSERT INTO public.booking_change_asks (thread_id, event_id, vendor_profile_id, subject, proposal_id, note, asked_by, amount_centavos, raised_by) VALUES ($1, $2, $3, 'quote', $4, '', $5, 80000, 'host')`, [thread, event, shop, quote, who]);
    await setAuthUid(db, uid.host!);
    assert.equal(await one(`SELECT sender_seat AS v FROM public.change_asks_read($1) WHERE amount_centavos = 80000`, [thread]), seat, kind);
    // The saved line, for every seat that may send a counter.
    await setAuthUid(db, who);
    await db.exec('SAVEPOINT s');
    const sentIt = await db.query(`SELECT public.ask_for_a_change(p_thread_id => $1, p_subject => 'quote', p_note => '', p_proposal_id => $2, p_amount_centavos => 90000)`, [thread, quote]).then(
      () => true,
      (e: Error) => { assert.match(e.message, /PRICE_IS_THE_HOSTS|AMOUNTS_ARE_THE_HOSTS|READ|NOT_IN_THIS_CHAT/, `${kind}: ${e.message}`); return false; },
    );
    if (!sentIt) await db.exec('ROLLBACK TO SAVEPOINT s');
    await setAuthUid(db, null);
    if (sentIt) {
      const said = await one<string>(`SELECT body AS v FROM public.chat_messages WHERE thread_id = $1 AND sender_role = 'system' AND body LIKE 'Counter%' LIMIT 1`, [thread]);
      assert.ok(said!.endsWith(` · ${line}`), `${kind}: ${said}`);
      lines.push(kind);
    }
    await db.exec('ROLLBACK TO SAVEPOINT k');
  }
  for (const kind of ['family_helper', 'co_host', 'wedding_planner_external', 'maid_of_honor']) assert.ok(lines.includes(kind), `${kind} sent no counter, so its line was not read (${lines.join(', ')})`);
});

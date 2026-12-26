/**
 * WHO THE HOSTS CLOSED OUT OF THE SUPPLIER CHATS (migration 20271404008570, 25 Dec 2026), split by who holds the seat.
 *
 * A helper: Suppliers saved as Off is Off, a part nobody set closes nothing. A coordinator: only the hosts' one switch,
 * Off as a whole (21 Nov 2026). Their own shop's chat stays theirs. Read as the person, and in the lists the chat asks:
 * who is in it, who is told, which side somebody is on.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { COORDINATOR_AREAS, levelOfChoice, withArea, type ModeratorPermissions } from '../../lib/delegate-areas';
import { areaCells, coordinatorSwitchWrites } from '../../lib/people-with-access';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

const seatOf = (areas: ModeratorPermissions['areas']): ModeratorPermissions => ({ edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false, areas });

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const shop: Record<string, string> = {};
const thread: Record<string, string> = {};
let event = '';

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
const save = (who: string, permissions: unknown) =>
  db.query(`UPDATE public.event_moderators SET permissions_json = $3::jsonb WHERE event_id = $1 AND user_id = $2`, [event, uid[who], JSON.stringify(permissions)]);

/** The chats this person reads, by shop. */
async function reads(who: string): Promise<string> {
  await setAuthUid(db, uid[who]!);
  await db.exec('SAVEPOINT t; SET LOCAL ROLE authenticated');
  try {
    const r = await db.query<{ thread_id: string }>(`SELECT DISTINCT thread_id FROM public.chat_messages WHERE event_id = $1`, [event]);
    const got = new Set(r.rows.map((x) => x.thread_id));
    return Object.keys(thread).filter((k) => got.has(thread[k]!)).sort().join(' ');
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}
/** In the chat, told of a line, and on the hosts' side — the three lists agree. */
async function listed(who: string): Promise<boolean> {
  const answers = [
    await one<boolean>(`SELECT public.thread_chat_hosts($1)::text LIKE '%' || $2 || '%' AS v`, [thread.other, uid[who]]),
    await one<boolean>(`SELECT $4::uuid IN (SELECT public.chat_message_recipient_ids($1, $2, $3, NULL, NULL)) AS v`, [thread.other, event, shop.other, uid[who]]),
    (await one<string>(`SELECT public.chat_whisper_side_of($1, $2) AS v`, [thread.other, uid[who]])) === 'hosts',
  ];
  assert.equal(new Set(answers).size, 1, `${who}: ${answers.join()}`);
  return answers[0]!;
}

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'coord', 'helper', 'owner'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@saved-off.test`]))!;
  for (const [key, who, service] of [['own', 'coord', 'planner_coordinator'], ['other', 'owner', 'photography']] as const) {
    shop[key] = (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY[$3]::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
      [uid[who], `Shop ${key}`, service],
    ))!;
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING`, [shop[key], uid[who]]);
  }
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Saved', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator'), ($1, $4, 'coordinator')`,
    [event, uid.host, uid.coord, uid.helper],
  );
  await db.query(
    `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id) VALUES ($1, 'Shop own', 'planner_coordinator', 'contracted', $2)`,
    [event, shop.own],
  );
  for (const [who, role] of [['coord', 'wedding_planner_external'], ['helper', 'viewer']] as const)
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), '{}'::jsonb)
       ON CONFLICT (event_id, user_id) DO UPDATE SET role_subtype = EXCLUDED.role_subtype, accepted_at = now()`,
      [event, uid[who], role],
    );
  for (const key of ['own', 'other']) {
    thread[key] = (await one<string>(
      `INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status) VALUES ($1, $2, 'accepted')
       ON CONFLICT (event_id, vendor_profile_id) DO UPDATE SET inquiry_status = 'accepted' RETURNING thread_id AS v`,
      [event, shop[key]],
    ))!;
    await db.query(`INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, sender_user_id, sender_role) VALUES ($1, $2, $3, 'Hello', $4, 'couple')`, [
      thread[key],
      event,
      shop[key],
      uid.host,
    ]);
  }
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('a helper: a saved Off closes the supplier chats, a part nobody set does not', async () => {
  for (const [areas, open] of [
    [{ vendors: 'view' }, true],
    [{ guest_list: 'view' }, true],
    [{ guest_list: 'view', vendors: null }, true],
    [undefined, true],
  ] as const) {
    await save('helper', areas ? { areas } : { edit_all: false });
    assert.equal(await reads('helper'), open ? 'other own' : '', JSON.stringify(areas));
    assert.equal(await listed('helper'), open, JSON.stringify(areas));
  }
  await save('helper', withArea(seatOf({ guest_list: 'view', vendors: 'edit' }), 'vendors', null));
  assert.equal(await reads('helper'), '', 'the press on the hosts’ screen');
  assert.equal(await listed('helper'), false);
  await save('helper', withArea(withArea(seatOf({ vendors: 'edit' }), 'vendors', null), 'vendors', 'view'));
  assert.equal(await reads('helper'), 'other own', 'opened again');
});

test('a helper: a pressed Off closes the rows of any part, a part nobody set closes none', async () => {
  const closed = async (who: string, area: string | null) => {
    await setAuthUid(db, uid[who]!);
    const v = await one<boolean>(`SELECT $1::uuid IN (SELECT public.seat_closed_event_ids($2)) AS v`, [event, area]);
    await setAuthUid(db, null);
    return v;
  };
  const all = seatOf({ guest_list: 'view', seat_plan: 'view', schedule: 'view', vendors: 'view', photos: 'view', payments: 'view', budget: 'view' });
  for (const area of ['guest_list', 'seat_plan', 'schedule', 'vendors', 'photos', 'payments', 'budget'] as const) {
    await save('helper', withArea(all, area, null));
    assert.equal(await closed('helper', area), true, area);
    assert.equal(await closed('helper', area === 'photos' ? 'guest_list' : 'photos'), false, `${area} closes nothing else`);
    assert.equal(await closed('helper', null), false, 'the event stays theirs');
    await save('helper', seatOf({ [area]: null }));
    assert.equal(await closed('helper', area), false, `${area}: nobody pressed Off`);
  }
  assert.equal(await closed('host', 'guest_list'), false);
});

test('changing another part never closes the chats, picking Off does', async () => {
  const partial = seatOf({ guest_list: 'view' });
  await save('helper', withArea(partial, 'seat_plan', 'edit'));
  assert.equal(await listed('helper'), true);
  await save('helper', withArea(partial, 'vendors', null));
  assert.equal(await listed('helper'), false);
});

test('a booked coordinator: one saved Off closes nothing, the whole switch does — and their own shop’s chat stays', async () => {
  const booked = seatOf({ ...COORDINATOR_AREAS });
  await save('coord', booked);
  assert.equal(await reads('coord'), 'other own');
  await save('coord', withArea(booked, 'vendors', null));
  assert.equal(await reads('coord'), 'other own');
  assert.equal(await listed('coord'), true);
  await save('coord', coordinatorSwitchWrites(areaCells(booked), false).reduce((p, w) => withArea(p, w.area, levelOfChoice(w.choice)), booked));
  assert.equal(await reads('coord'), 'own');
  assert.equal(await listed('coord'), false);
  await save('coord', booked);
  assert.equal(await reads('coord'), 'other own', 'On again, everything is back');
});

test('the hosts and the shop are never asked', async () => {
  assert.equal(await one<number>(`SELECT count(*)::int AS v FROM (SELECT public.chat_message_recipient_ids($1, $2, $3, $4, NULL) x) q WHERE x = $5`, [thread.other, event, shop.other, uid.host, uid.owner]), 1);
  assert.equal(await reads('owner'), 'other');
});

test('the group chats: the whole switch ends the coordinator’s place, their shop’s place stays', async () => {
  const booked = seatOf({ ...COORDINATOR_AREAS });
  const kind = (who: string) => one<string>(`SELECT public.chat_group_person_kind($1, $2) AS v`, [event, uid[who]]);
  await save('coord', booked);
  assert.equal(await kind('coord'), 'coordinator');
  await save('coord', withArea(booked, 'vendors', null));
  assert.equal(await kind('coord'), 'coordinator', 'one part Off is not the switch');
  await save('coord', coordinatorSwitchWrites(areaCells(booked), false).reduce((p, w) => withArea(p, w.area, levelOfChoice(w.choice)), booked));
  assert.equal(await kind('coord'), 'supplier');
  await setAuthUid(db, uid.coord!);
  await db.exec('SAVEPOINT g; SET LOCAL ROLE authenticated');
  await assert.rejects(db.query(`SELECT public.chat_group_open($1)`, [event]), /only the hosts and the coordinator/);
  await db.exec('ROLLBACK TO SAVEPOINT g');
  await setAuthUid(db, null);
  await save('coord', booked);
  await save('helper', withArea(seatOf({ guest_list: 'view' }), 'vendors', null));
  assert.equal(await kind('helper'), 'coordinator', 'a helper’s Suppliers Off is about the supplier chats');
});

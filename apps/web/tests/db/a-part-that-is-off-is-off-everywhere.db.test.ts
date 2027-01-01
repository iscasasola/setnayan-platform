/**
 * A PART THAT IS OFF IS OFF EVERYWHERE (migration 20271404008570, 26 Dec 2026): a helper's pressed Off closes that part's
 * rows, one test per part, over one row in every table of the event. Then the supplier chats, by who holds the seat.
 *
 * A helper: Suppliers saved as Off is Off, a part nobody set closes nothing. A coordinator: only the hosts' one switch,
 * Off as a whole (21 Nov 2026). Their own shop's chat stays theirs. Read as the person, and in the lists the chat asks:
 * who is in it, who is told, which side somebody is on.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { COORDINATOR_AREAS, DELEGATE_AREAS, levelOfChoice, withArea, type DelegateArea, type ModeratorPermissions } from '../../lib/delegate-areas';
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
  for (const who of ['host', 'coord', 'helper', 'owner', 'guest'])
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

// ── Every table of the event ────────────────────────────────────────────────

const FILL = readFileSync(join(process.cwd(), 'tests/db/one-row-in-every-event-table.sql'), 'utf8');
const every = (level: 'view' | 'edit') => seatOf(Object.fromEntries(DELEGATE_AREAS.map((a) => [a, level])));
const off = (...areas: DelegateArea[]) => areas.reduce((p, a) => withArea(p, a, null), every('view'));

/** The tables with a row this person can read, with one row in every table of the event. */
async function tables(who: string, permissions?: ModeratorPermissions): Promise<string[]> {
  await db.exec('SAVEPOINT s');
  try {
    if (permissions) await save(who, permissions);
    await db.query(`SELECT set_config('sweep.event', $1, true)`, [event]);
    await db.exec(FILL);
    await db.exec('CREATE TEMP TABLE seen(t text); GRANT ALL ON seen TO public');
    await setAuthUid(db, uid[who]!);
    await db.exec(`SET LOCAL ROLE authenticated;
      DO $d$ DECLARE r record; n int; BEGIN
        FOR r IN SELECT t FROM filled LOOP
          BEGIN EXECUTE format('SELECT count(*) FROM (SELECT 1 FROM public.%I LIMIT 1) q', r.t) INTO n;
            IF n > 0 THEN INSERT INTO seen VALUES (r.t); END IF;
          EXCEPTION WHEN insufficient_privilege THEN NULL; END;
        END LOOP; END $d$;`);
    return (await db.query<{ t: string }>('SELECT t FROM seen ORDER BY 1')).rows.map((r) => r.t);
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT s');
    await setAuthUid(db, null);
  }
}
const closedBy = async (area: DelegateArea) => {
  const now = new Set(await tables('helper', off(area)));
  return (await tables('helper', every('view'))).filter((t) => !now.has(t));
};
/** What each part's Off closes. A new table of a part belongs in its line. */
const CLOSES: Record<DelegateArea, string> = {
  guest_list: 'guest_chapter_not_invited guest_chapter_replies guest_checkins guest_columns guest_group_memberships guest_groups guest_message_blocks guest_not_counted_for guest_souvenir_claims guests hub_guest_views march_not_walking march_walks supplier_scan_claims',
  seat_plan: 'event_floor_booths event_floor_plan event_floor_signs event_seat_assignments event_tables event_walkthrough_zones',
  schedule: 'event_day_requests event_preparation_items event_schedule_blocks event_schedule_tasks event_song_picks event_song_requests event_stage_notes event_supplier_schedule_marks papic_chapter_windows supplier_own_times',
  vendors: 'booking_change_asks booking_end_asks booking_handovers chat_decision_messages chat_decision_topics chat_messages chat_poll_choices chat_poll_votes chat_polls chat_thread_members chat_threads event_appointments event_date_change_answers event_manual_vendors event_vendor_working_notes event_vendors proposal_amendment_items proposal_amendments vendor_change_orders vendor_lock_proposals',
  invitations: 'event_editorial event_site_drafts event_std_views hub_guest_views invitation_widgets',
  mood_board: 'event_colour_changes event_inspiration_assets',
  budget: 'event_costs event_gift_records event_vendor_line_items event_vendor_payments orders vendor_change_orders vendor_payment_asks',
  payments: 'vendor_payment_asks',
  photos: 'event_recaps event_shot_list_items kwento_assignments live_studio_highlights live_studio_overlay_settings live_studio_roam_zones live_watch_venue_checks panood_camera_operators panood_control_state panood_moments panood_screens papic_guest_captures papic_mission_completions papic_missions papic_photos patiktok_render_job_clips patiktok_render_jobs patiktok_source_clips photo_messages photo_tags render_jobs supplier_shot_photos wall_display_sessions wall_feed',
};

for (const area of DELEGATE_AREAS)
  test(`${area} Off closes every row of that part, and back on opens them`, async () => {
    assert.equal((await closedBy(area)).join(' '), CLOSES[area]);
    assert.deepEqual(await tables('helper', withArea(off(area), area, 'view')), await tables('helper', every('view')));
  });

/** What a seat with every part Off still reads: how a gift is sent (every guest sees it), the song brief's drafts, what the team is told, the catalogs. */
const STAYS = 'coordinator_broadcasts creator_chapters event_colour_grants event_colour_grants_coordinator event_egift_methods event_feature_policy_override event_part_editor_locks feature_reviews moodboard_asset_color_ranges moodboard_library_assets pakanta_intake_drafts registered_crew_devices supplier_scan_sessions vendor_questions vendor_recommendations vendor_reviews';

test('everything Off: what is left belongs to no part', async () => {
  assert.equal((await tables('helper', off(...DELEGATE_AREAS))).join(' '), STAYS);
});

/** The hosts' own: read by a helper with any part On, or with one never pressed. */
const NO_PART = ['event_checklist_items', 'event_meaningful_dates', 'event_paperwork', 'event_wish_items'];

test('“every part” is all nine, pressed: eight and one never pressed closes nothing of what belongs to no part', async () => {
  for (const spared of DELEGATE_AREAS) {
    const eight = off(...DELEGATE_AREAS.filter((a) => a !== spared));
    const unpressed = { ...eight, areas: { ...eight.areas, [spared]: null } };
    for (const seat of [eight, unpressed]) {
      const left = await tables('helper', seat);
      for (const t of NO_PART) assert.ok(left.includes(t), `${spared}: ${t}`);
    }
  }
});

test('the database’s nine parts are the screens’ parts — a tenth fails here until somebody decides what it closes', async () => {
  const fn = await one<string>(`SELECT pg_get_functiondef('public.helper_off_event_ids(text)'::regprocedure) AS v`);
  assert.deepEqual([...fn!.match(/THEN ARRAY\[([^\]]*)\]/)![1]!.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort(), [...DELEGATE_AREAS].sort());
});

test('only a helper’s own Off is answered: a coordinator, a supplier’s seat and the hosts keep their tools and Live Watch', async () => {
  const none = off(...DELEGATE_AREAS);
  const answers = async (who: string, permissions?: ModeratorPermissions) => {
    await db.exec('SAVEPOINT s');
    try {
      if (permissions) await save(who, permissions);
      await setAuthUid(db, uid[who]!);
      await db.exec('SET LOCAL ROLE authenticated');
      const out: string[] = [];
      for (const a of [...DELEGATE_AREAS, null]) if (await one<boolean>(`SELECT $1::uuid IN (SELECT public.helper_off_event_ids($2)) AS v`, [event, a])) out.push(a ?? 'all');
      return out.sort();
    } finally {
      await db.exec('ROLLBACK TO SAVEPOINT s');
      await setAuthUid(db, null);
    }
  };
  assert.deepEqual(await answers('helper', none), [...DELEGATE_AREAS, 'all'].sort());
  assert.deepEqual(await answers('helper', off('photos')), ['photos']);
  for (const who of ['host', 'owner', 'guest']) assert.deepEqual(await answers(who), [], who);
  assert.deepEqual(await answers('coord', none), []);
  // The booked photographer, whose seat holds the parts the hosts opened to it.
  await db.exec('SAVEPOINT q');
  try {
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, 'wedding_planner_external', now(), '{}'::jsonb)
       ON CONFLICT (event_id, user_id) DO UPDATE SET role_subtype = EXCLUDED.role_subtype, accepted_at = now()`,
      [event, uid.owner],
    );
    assert.deepEqual(await answers('owner', none), []);
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT q');
  }
});

test('Live Watch with a helper’s Memories Off: their control room closes; a camera they claimed, the hosts and a watching guest stay', async () => {
  const topics = async (who: string) => {
    await setAuthUid(db, uid[who]!);
    await db.exec('SAVEPOINT r; SET LOCAL ROLE authenticated');
    try {
      return [
        await one<boolean>(`SELECT public.panood_rtc_can_access('panood-rtc:' || $1) AS v`, [event]),
        await one<boolean>(`SELECT public.live_studio_guest_rtc_can_access('panood-guest:' || $1) AS v`, [event]),
        await one<number>(`SELECT count(*)::int AS v FROM public.panood_camera_operators WHERE event_id = $1`, [event]),
      ];
    } finally {
      await db.exec('ROLLBACK TO SAVEPOINT r');
      await setAuthUid(db, null);
    }
  };
  await db.exec('SAVEPOINT s');
  try {
    await save('helper', every('view'));
    await save('coord', seatOf({ ...COORDINATOR_AREAS }));
    const camera = await one<string>(`INSERT INTO public.panood_camera_operators (event_id, camera_index, claim_qr_token) VALUES ($1, 1, 'lab-camera-one') RETURNING id AS v`, [event]);
    assert.deepEqual(await topics('helper'), [true, true, 1]);
    const others = { host: await topics('host'), coord: await topics('coord') };
    assert.deepEqual(others, { host: [true, true, 1], coord: [true, true, 1] });

    for (const seat of [off('photos'), off(...DELEGATE_AREAS)]) {
      await save('helper', seat);
      assert.deepEqual(await topics('helper'), [false, false, 0]);
      assert.deepEqual({ host: await topics('host'), coord: await topics('coord') }, others);
      await db.query(`UPDATE public.panood_camera_operators SET claimer_user_id = $2 WHERE id = $1`, [camera, uid.helper]);
      assert.deepEqual(await topics('helper'), [true, true, 1], 'the camera they claimed');
      await db.query(`UPDATE public.panood_camera_operators SET claimer_user_id = NULL WHERE id = $1`, [camera]);
    }

    // A guest watching: guest-pick on, a camera beating now.
    await db.query(`UPDATE public.events SET live_studio_guest_pick_enabled = TRUE WHERE event_id = $1`, [event]);
    await db.query(`UPDATE public.panood_camera_operators SET last_seen_at = now() WHERE id = $1`, [camera]);
    await db.query(`INSERT INTO public.live_studio_roam_zones (event_id, zone_index, label, camera_operator_id, status) VALUES ($1, 1, 'Aisle', $2, 'live')`, [event, camera]);
    assert.deepEqual((await topics('guest')).slice(0, 2), [false, true]);
    assert.deepEqual((await topics('helper')).slice(0, 2), [false, true], 'they watch like any guest');
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT s');
  }
});

test('every part Off: a suggestion of their own stays theirs, somebody else’s closes', async () => {
  await db.exec('SAVEPOINT s');
  try {
    await save('helper', off(...DELEGATE_AREAS));
    for (const [who, key] of [['helper', 'mine'], ['coord', 'theirs']] as const)
      await db.query(`INSERT INTO public.coordinator_feature_recommendations (event_id, recommended_by_user_id, addon_key) VALUES ($1, $2, $3)`, [event, uid[who], key]);
    await setAuthUid(db, uid.helper!);
    await db.exec('SET LOCAL ROLE authenticated');
    assert.equal(await one<string>(`SELECT string_agg(addon_key, ' ') AS v FROM public.coordinator_feature_recommendations WHERE event_id = $1`, [event]), 'mine');
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT s');
    await setAuthUid(db, null);
  }
});

test('a part nobody pressed closes nothing new, and the hosts, the coordinator and the guests read what they read', async () => {
  const nobody = seatOf(Object.fromEntries(DELEGATE_AREAS.map((a) => [a, null])));
  const left = await tables('helper', nobody);
  // The stories are read by whom the photos part was opened to, not by everybody it wasn't closed for (20271417500491).
  assert.ok(!left.includes('photo_messages'), 'photo_messages: photos was never opened to this helper');
  for (const who of ['host', 'coord']) assert.ok((await tables(who, who === 'coord' ? seatOf({ ...COORDINATOR_AREAS }) : undefined)).includes('photo_messages'), `${who}: photo_messages`);
  for (const t of ['guest_checkins', 'photo_tags', 'chat_messages', 'patiktok_source_clips', 'supplier_scan_claims', 'event_vendor_working_notes']) {
    assert.ok(left.includes(t), `${t}: nobody pressed Off`);
    for (const who of t === 'event_vendor_working_notes' ? ['coord'] : ['host', 'coord']) assert.ok((await tables(who, who === 'coord' ? seatOf({ ...COORDINATOR_AREAS }) : undefined)).includes(t), `${who}: ${t}`);
  }
});

test('the live call, the change log and the people list follow the same Off', async () => {
  const asHelper = async (permissions: ModeratorPermissions) => {
    await db.exec('SAVEPOINT s');
    try {
      await save('helper', permissions);
      const guest = await one<string>(`INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, role) VALUES ($1, 'Ana', 'Lab', 'both', 'friends', 'guest') RETURNING guest_id AS v`, [event]);
      await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type, guest_id) VALUES ($1, $2, 'guest', $3)`, [event, uid.guest, guest]);
      for (const area of ['guest_list', 'seat_plan', 'schedule', 'vendors'])
        await db.query(`INSERT INTO public.event_action_log (event_id, action_type, performed_by_role, notes, payload_json) VALUES ($1, 'delegate_update', 'coordinator', $2, jsonb_build_object('area', $2::text))`, [event, area]);
      await setAuthUid(db, uid.helper!);
      await db.exec('SET LOCAL ROLE authenticated');
      return {
        call: await one<boolean>(`SELECT public.call_rtc_can_access('call:' || $1) AS v`, [thread.other]),
        log: await one<string>(`SELECT string_agg(notes, ' ' ORDER BY notes) AS v FROM public.event_action_log WHERE event_id = $1`, [event]),
        people: await one<string>(`SELECT string_agg(DISTINCT p ->> 'kind', ' ') AS v FROM jsonb_array_elements(public.chat_group_people($1)) p`, [event]),
      };
    } finally {
      await db.exec('ROLLBACK TO SAVEPOINT s');
      await setAuthUid(db, null);
    }
  };
  assert.deepEqual(await asHelper(every('view')), { call: true, log: 'guest_list schedule seat_plan vendors', people: 'coordinator guest host supplier' });
  assert.deepEqual(await asHelper(off('guest_list')), { call: true, log: 'schedule seat_plan vendors', people: 'coordinator host supplier' });
  assert.deepEqual(await asHelper(off('vendors')), { call: false, log: 'guest_list schedule seat_plan', people: 'coordinator guest host' });
  assert.deepEqual(await asHelper(off('seat_plan', 'schedule')), { call: true, log: 'guest_list vendors', people: 'coordinator guest host supplier' });
});

// ── The Offs pressed before the mark ────────────────────────────────────────

const MIGRATION = readFileSync(join(process.cwd(), '../../supabase/migrations/20271404008570_a_part_that_is_off_is_off_everywhere.sql'), 'utf8');

test('an Off pressed before the mark was written gets it, once, and only a helper’s', async () => {
  await db.exec('SAVEPOINT s');
  try {
    const row = (who: string) => one<Record<string, unknown>>(`SELECT to_jsonb(m) AS v FROM public.event_moderators m WHERE event_id = $1 AND user_id = $2`, [event, uid[who]]);
    // Guests pressed Off the old way, Payments saved empty beside it, Hub empty, Photos already marked, Budget never named.
    const old = { ...seatOf({ guest_list: null, seat_plan: 'view', vendors: '' as never, payments: null, invitations: null, photos: null }), hosts_off: ['photos'] };
    await save('helper', old);
    await save('coord', seatOf({ guest_list: 'edit', vendors: null }));
    const waiting = await one<string>(
      `INSERT INTO public.event_moderators (event_id, role_subtype, permissions_json, invitation_email) VALUES ($1, 'viewer', $2::jsonb, 'waiting@saved-off.test') RETURNING moderator_id AS v`,
      [event, JSON.stringify(seatOf({ schedule: null, photos: 'view' }))],
    );
    const plain = await one<string>(
      `INSERT INTO public.event_moderators (event_id, role_subtype, permissions_json, invitation_email) VALUES ($1, 'viewer', $2::jsonb, 'plain@saved-off.test') RETURNING moderator_id AS v`,
      [event, JSON.stringify({ edit_all: false })],
    );
    const seat = (id: string | null) => one<ModeratorPermissions>(`SELECT permissions_json AS v FROM public.event_moderators WHERE moderator_id = $1`, [id]);
    const before = { helper: await row('helper'), coord: await row('coord') };
    assert.ok((await tables('helper')).includes('guest_checkins'), 'without the mark it did not reach them');

    const notices = () => one<number>(`SELECT (SELECT count(*) FROM public.notifications) + (SELECT count(*) FROM public.event_action_log) AS v`);
    const told = await notices();
    await db.exec(MIGRATION);
    const helper = await row('helper');
    assert.deepEqual(helper, { ...before.helper, permissions_json: { ...old, hosts_off: ['photos', 'guest_list', 'vendors', 'payments'] } }, 'the mark, and nothing else on the seat');
    assert.deepEqual(await row('coord'), before.coord, 'a coordinator’s seat is not touched');
    assert.deepEqual((await seat(waiting))?.hosts_off, ['schedule'], 'somebody who has not accepted yet');
    assert.deepEqual(await seat(plain), { edit_all: false }, 'nobody named a part');
    assert.equal(await notices(), told, 'nobody is told');

    await db.exec(MIGRATION);
    assert.deepEqual(await row('helper'), helper, 'a second run changes nothing');
    const left = await tables('helper');
    for (const t of ['guest_checkins', 'chat_messages', 'vendor_payment_asks', 'photo_messages']) assert.ok(!left.includes(t), t);
    // Opened by the host, on their screen.
    const opened = withArea(helper!.permissions_json as ModeratorPermissions, 'guest_list', 'view');
    assert.ok((await tables('helper', opened)).includes('guest_checkins'));

    // A host's own seat keeps its row as it is.
    await db.query(`UPDATE public.event_members SET member_type = 'couple' WHERE event_id = $1 AND user_id = $2`, [event, uid.helper]);
    await save('helper', old);
    await db.exec(MIGRATION);
    assert.deepEqual((await row('helper'))?.permissions_json, old);
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT s');
  }
});

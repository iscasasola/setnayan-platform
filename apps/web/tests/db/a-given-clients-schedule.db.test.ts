/**
 * A GIVEN CLIENT'S SCHEDULE (migration 20271416650440). Somebody who works their own clients asks for a time, takes the ask
 * back, answers a host's ask, marks and confirms the shop's times, asks for chapters and ticks a control-room note, for the
 * clients given to them and no others. The booking fee's gate, the final week and the hosts' own say stay. Real sessions.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const U: Record<string, string> = {};
const SEAT: Record<string, string> = {};
let shop = '';
let second = '';
let card = '';
type Client = { event: string; booking: string; mine: string; theirs: string; thread: string };
let client = {} as Client;
let other = {} as Client;

const GIVEN = ['accountManager', 'handles', 'branchManager'] as const;
const YES = ['owner', 'manager', ...GIVEN] as const;
const NO = ['otherAccountManager', 'pausedManager', 'pausedAccountManager', 'helper', 'helperWithTheCard', 'marketing', 'eventCrewWithTheCard', 'anotherShop', 'stranger'] as const;

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
const run = async (sql: string, args: unknown[] = []) => (await db.query(sql, args)).affectedRows ?? 0;

/** Something put in place and thrown away. */
async function aside<T>(fn: () => Promise<T>): Promise<T> {
  await db.exec('SAVEPOINT s');
  try {
    return await fn();
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT s; RELEASE SAVEPOINT s');
  }
}
/** As this person: what came back, or the refusal in words. What they did stays until the outer `aside` ends. */
async function as(who: string, fn: () => Promise<unknown>): Promise<string> {
  await db.exec('SAVEPOINT a');
  try {
    await setAuthUid(db, U[who]!);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', true)`);
    await db.exec('SET LOCAL ROLE authenticated');
    const value = await fn();
    await db.exec('RESET ROLE');
    return value ? 'yes' : 'nothing';
  } catch (e) {
    if ((e as Error).name === 'AssertionError') throw e;
    await db.exec('ROLLBACK TO SAVEPOINT a');
    return `refused: ${(e as Error).message}`;
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
/** The same step by everybody: whoever has the client yes, the others no, and nobody on somebody else's client. */
async function byWhom(step: (c: Client, who: string) => Promise<unknown>, first?: (c: Client) => Promise<void>, no: readonly string[] = NO) {
  const tryIt = (who: string, c: Client) => aside(async () => (await first?.(c), as(who, () => step(c, who))));
  for (const who of YES) assert.equal(await tryIt(who, client), 'yes', who);
  for (const who of no) assert.notEqual(await tryIt(who, client), 'yes', `${who} went through`);
  for (const who of GIVEN) assert.notEqual(await tryIt(who, other), 'yes', `${who} on somebody else's client`);
}

const ask = (c: Client, by: string, set: Record<string, unknown> = {}) => {
  const row: Record<string, unknown> = { event_id: c.event, vendor_profile_id: shop, suggested_by_user_id: U[by], kind: 'new', proposed_label: 'Call time', proposed_start_at: '2028-01-01T01:00:00Z', note: 'Setup', ...set };
  const cols = Object.keys(row);
  return one<string>(`INSERT INTO public.event_schedule_suggestions (${cols.join(',')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')}) RETURNING suggestion_id AS v`, Object.values(row));
};
const waiting = async (c: Client) => void (await ask(c, 'owner'));
const mark = (c: Client, m: string) => one(`SELECT public.supplier_mark_schedule($1,$2) AS v`, [c.event, m]);
const note = async (c: Client) =>
  void (await db.query(`INSERT INTO public.event_stage_notes (event_id, recipient_vendor_profile_id, author_user_id, body) VALUES ($1,$2,$3,'Doors in ten')`, [c.event, shop, U.host]));

async function newClient(name: string, days: number, handledBy: string, serviceId: string | null): Promise<Client> {
  const event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ($1, 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + $2::int, 'day') RETURNING event_id AS v`,
    [name, days],
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, U.host]);
  const booking = (await one<string>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id) VALUES ($1,'photographer','Sample shop','contracted',$2,$3) RETURNING vendor_id AS v`,
    [event, shop, serviceId],
  ))!;
  const block = async (label: string, who: string[]) =>
    (await one<string>(`INSERT INTO public.event_schedule_blocks (event_id, label, start_at, responsible_vendor_ids) VALUES ($1,$2,'2028-01-01T09:00:00Z',$3) RETURNING block_id AS v`, [event, label, who]))!;
  const mine = await block('Photos', [booking]);
  const theirs = await block('Dinner', []);
  const thread = (await one<string>(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status, handled_by_member_id) VALUES ($1,$2,'accepted',$3) RETURNING thread_id AS v`, [event, shop, SEAT[handledBy]]))!;
  return { event, booking, mine, theirs, thread };
}

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of [...YES, ...NO, 'host', 'elsewhere'])
    U[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.toLowerCase()}@times.test`]))!;
  const newShop = async (owner: string, name: string) =>
    (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
      [U[owner], name],
    ))!;
  const seat = async (at: string, who: string, role: string, duty: string, paused = false) =>
    (await one<string>(
      `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty, deactivated_at) VALUES ($1,$2,$3,$4,CASE WHEN $5 THEN now() END) RETURNING vendor_team_member_id AS v`,
      [at, U[who], role, duty, paused],
    ))!;
  shop = await newShop('owner', 'Sample shop');
  for (const [who, role, duty, paused] of [
    ['manager', 'admin', 'shop_manager', false],
    ['accountManager', 'agent', 'account_manager', false],
    ['handles', 'agent', 'account_manager', false],
    ['branchManager', 'agent', 'branch_manager', false],
    ['otherAccountManager', 'agent', 'account_manager', false],
    ['pausedManager', 'admin', 'shop_manager', true],
    ['pausedAccountManager', 'agent', 'account_manager', true],
    ['helper', 'viewer', 'helper', false],
    ['helperWithTheCard', 'viewer', 'helper', false],
    ['marketing', 'viewer', 'marketing', false],
    ['eventCrewWithTheCard', 'viewer', 'event_crew', false],
  ] as const)
    SEAT[who] = await seat(shop, who, role, duty, paused);
  card = (await one<string>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active, starting_price_php) VALUES ($1, 'photography', false, 50000) RETURNING vendor_service_id AS v`, [shop]))!;
  for (const who of ['accountManager', 'branchManager', 'pausedAccountManager', 'helperWithTheCard', 'eventCrewWithTheCard'])
    await db.query(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [card, SEAT[who]]);
  client = await newClient('Sample', 3, 'handles', card);
  other = await newClient('Second', 4, 'otherAccountManager', null);
  // Another shop booked on the same event, with an Account Manager who holds that client there.
  second = await newShop('elsewhere', 'Second shop');
  const secondSeat = await seat(second, 'anotherShop', 'agent', 'account_manager');
  await db.query(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1,'photographer','Second shop','contracted',$2)`, [client.event, second]);
  await db.query(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status, handled_by_member_id) VALUES ($1,$2,'accepted',$3)`, [client.event, second, secondSeat]);
});
after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('a call time is asked for, read and taken back by whoever has the client', async () => {
  await byWhom((c, who) => ask(c, who));
  await byWhom((c) => one(`SELECT suggestion_id AS v FROM public.event_schedule_suggestions WHERE event_id = $1 AND vendor_profile_id = $2`, [c.event, shop]), waiting);
  const ids = new Map<string, string>();
  await byWhom((c) => one(`SELECT public.withdraw_schedule_request($1::uuid) AS v`, [ids.get(c.event)]), async (c) => void ids.set(c.event, (await ask(c, 'owner'))!));
  // An own moment is changed and an own chapter filled; a word is said about somebody else's.
  await byWhom((c, who) => ask(c, who, { kind: 'adjust', block_id: c.mine }));
  await byWhom((c, who) => ask(c, who, { proposed_parent_block_id: c.mine }));
  await byWhom((c, who) => ask(c, who, { kind: 'adjust', block_id: c.theirs, proposed_label: null, proposed_start_at: null }));
});

test('a request says who asks, waits for an answer, and stays inside what the shop may ask', async () => {
  for (const who of GIVEN)
    for (const [why, set] of [
      ['in somebody else’s name', { suggested_by_user_id: U.owner }],
      ['already agreed', { status: 'accepted' }],
      ['agreed by itself', { auto_agreed: true }],
      ['as if a host asked', { direction: 'to_supplier', asked_as: 'host' }],
      ['another’s moment moved', { kind: 'adjust', block_id: client.theirs }],
      ['another’s moment taken out', { kind: 'remove', block_id: client.theirs, proposed_label: null, proposed_start_at: null }],
      ['inside another’s chapter', { proposed_parent_block_id: client.theirs }],
      ['a moment of another event', { kind: 'adjust', block_id: other.mine }],
      ['the venue’s hours', { kind: 'hours', block_id: client.mine }],
    ] as [string, Record<string, unknown>][])
      assert.match(await aside(() => as(who, () => ask(client, who, set))), /^refused/, `${who}: ${why}`);
});

test('nobody at the shop answers their own request as the host', async () => {
  for (const who of [...GIVEN, 'manager'])
    for (const status of ['accepted', 'declined'])
      await aside(async () => {
        await waiting(client);
        assert.notEqual(await as(who, () => run(`UPDATE public.event_schedule_suggestions SET status = $2, resolved_at = now() WHERE event_id = $1`, [client.event, status])), 'yes', `${who} ${status}`);
        assert.equal(await one(`SELECT status AS v FROM public.event_schedule_suggestions WHERE event_id = $1`, [client.event]), 'open');
      });
});

test('a host’s ask is answered by whoever has the client; the shop’s own ask is not', async () => {
  const ids = new Map<string, string>();
  const answer = (c: Client) => one(`SELECT public.may_answer_schedule_ask($1::uuid) AS v`, [ids.get(c.event)]);
  await byWhom(answer, async (c) =>
    void ids.set(c.event, (await ask(c, 'host', { direction: 'to_supplier', asked_as: 'host', kind: 'adjust', block_id: c.mine, proposed_label: null }))!),
  );
  await aside(async () => {
    ids.set(client.event, (await ask(client, 'owner'))!);
    for (const who of GIVEN) assert.equal(await as(who, () => answer(client)), 'nothing', who);
  });
});

test('Seen, Confirm my times and the lock are pressed and read by whoever has the client', async () => {
  // The other shop's Account Manager marks his own shop's row (below), so he is not among the refused here.
  for (const m of ['seen', 'confirm', 'lock', 'unlock']) await byWhom((c) => mark(c, m), undefined, NO.filter((who) => who !== 'anotherShop'));
  await byWhom(
    (c) => one(`SELECT seen_at AS v FROM public.event_supplier_schedule_marks WHERE event_id = $1 AND vendor_profile_id = $2`, [c.event, shop]),
    async (c) => void (await db.query(`INSERT INTO public.event_supplier_schedule_marks (event_id, vendor_profile_id, seen_at) VALUES ($1,$2,now())`, [c.event, shop])),
  );
  // A mark is the pressing shop's own, whichever of the two shops presses.
  const marked = async () => (await db.query<{ v: string }>(`SELECT vendor_profile_id AS v FROM public.event_supplier_schedule_marks WHERE event_id = $1`, [client.event])).rows.map((x) => x.v);
  for (const [who, whose] of [['handles', shop], ['anotherShop', second]] as const)
    await aside(async () => {
      assert.equal(await as(who, () => mark(client, 'confirm')), 'yes');
      assert.deepEqual(await marked(), [whose]);
    });
});

test('times are confirmed in the last week only, for them as for the owner', async () => {
  for (const [days, says] of [[8, /one week before/], [-1, /one week before/], [7, /^yes$/], [0, /^yes$/]] as const)
    await aside(async () => {
      await db.exec(`SET LOCAL session_replication_role = 'replica'`);
      await db.query(`UPDATE public.events SET event_date = (NOW() AT TIME ZONE 'Asia/Manila')::date + $2::int WHERE event_id = $1`, [client.event, days]);
      await db.exec(`SET LOCAL session_replication_role = 'origin'`);
      for (const who of ['owner', ...GIVEN]) assert.match(await aside(() => as(who, () => mark(client, 'confirm'))), says, `${who}, ${days} days`);
    });
});

test('chapters are asked for by whoever has the client', async () => {
  await byWhom((c) => one(`SELECT public.supplier_ask_where($1, $2::uuid[]) AS v`, [c.booking, [c.mine, c.theirs]]));
});

test('while the booking fee waits, their schedule waits with it, as the owner’s does', async () => {
  await aside(async () => {
    await db.query(`UPDATE public.platform_settings SET booking_fee_minting_live = TRUE, fee_unlocks_event_enforced = TRUE WHERE id = 1`);
    for (const who of ['owner', ...GIVEN]) {
      for (const m of ['confirm', 'lock']) assert.match(await aside(() => as(who, () => mark(client, m))), /fee_unsettled/, `${who} ${m}`);
      assert.match(await aside(() => as(who, () => one(`SELECT public.supplier_ask_where($1, $2::uuid[]) AS v`, [client.booking, [client.theirs]]))), /fee_unsettled/, who);
      assert.equal(await aside(() => as(who, () => mark(client, 'seen'))), 'yes', `${who}: Seen answers the chat`);
    }
  });
});

test('a control-room note is read and ticked by whoever has the client, and its words stay', async () => {
  await byWhom((c) => one(`SELECT note_id AS v FROM public.event_stage_notes WHERE event_id = $1`, [c.event]), note);
  await byWhom((c) => run(`UPDATE public.event_stage_notes SET read_at = now() WHERE event_id = $1`, [c.event]), note);
  await aside(async () => {
    await note(client);
    for (const who of GIVEN) {
      for (const set of [`body = 'x'`, `event_id = '${other.event}'`, `recipient_vendor_profile_id = gen_random_uuid()`])
        assert.match(await as(who, () => run(`UPDATE public.event_stage_notes SET ${set} WHERE event_id = $1`, [client.event])), /^refused/, `${who}: ${set}`);
      assert.match(await as(who, () => run(`INSERT INTO public.event_stage_notes (event_id, recipient_vendor_profile_id, author_user_id, body) VALUES ($1,$2,$3,'x')`, [client.event, shop, U[who]])), /^refused/, who);
    }
  });
});

test('a client taken back in the middle: the next press is refused, and the open ask stays with the shop', async () => {
  const takenBack: Record<(typeof GIVEN)[number], () => Promise<unknown>> = {
    handles: () => db.query(`UPDATE public.chat_threads SET handled_by_member_id = $2 WHERE thread_id = $1`, [client.thread, SEAT.otherAccountManager]),
    accountManager: () => db.query(`DELETE FROM public.vendor_service_agents WHERE vendor_team_member_id = $1`, [SEAT.accountManager]),
    branchManager: () => db.query(`UPDATE public.vendor_team_members SET deactivated_at = now() WHERE vendor_team_member_id = $1`, [SEAT.branchManager]),
  };
  for (const who of GIVEN)
    await aside(async () => {
      let id = '';
      assert.equal(await as(who, async () => (id = (await ask(client, who))!)), 'yes', who);
      assert.equal(await as(who, () => mark(client, 'confirm')), 'yes', who);
      await note(client);
      await takenBack[who]();
      assert.notEqual(await as(who, () => one(`SELECT public.withdraw_schedule_request($1) AS v`, [id])), 'yes', who);
      assert.match(await as(who, () => ask(client, who)), /^refused/, who);
      assert.match(await as(who, () => mark(client, 'seen')), /^refused/, who);
      for (const t of ['event_schedule_suggestions', 'event_supplier_schedule_marks', 'event_stage_notes'])
        assert.equal(await as(who, () => one<number>(`SELECT count(*)::int AS v FROM public.${t} WHERE event_id = $1`, [client.event])), 'nothing', `${who} ${t}`);
      assert.equal(await as('owner', () => one(`SELECT public.withdraw_schedule_request($1) AS v`, [id])), 'yes', 'the shop can still take it back');
    });
});

const TIMES = `INSERT INTO public.supplier_own_times (event_id, vendor_profile_id, call_clock, updated_by) VALUES ($1,$2,$3,$4)
  ON CONFLICT (event_id, vendor_profile_id) DO UPDATE SET call_clock = EXCLUDED.call_clock, updated_by = EXCLUDED.updated_by`;
const setTimes = (c: Client, who: string, call = '06:00') => run(TIMES, [c.event, shop, call, U[who]]);
const callTime = (c: Client) => one<string>(`SELECT call_clock AS v FROM public.supplier_own_times WHERE event_id = $1 AND vendor_profile_id = $2`, [c.event, shop]);
/** Times a teammate wrote before the rule. */
const older = async (c: Client) => void (await db.query(TIMES, [c.event, shop, '05:00', U.helper]));

test('the shop’s own times are set and changed by whoever has the client; the rest of the shop reads them', async () => {
  await byWhom((c, who) => setTimes(c, who));
  await byWhom((c, who) => setTimes(c, who), older);
  await byWhom((c, who) => run(`UPDATE public.supplier_own_times SET call_clock = '07:00', updated_by = $2 WHERE event_id = $1`, [c.event, U[who]]), older);
  for (const who of [...YES, 'otherAccountManager', 'helper', 'helperWithTheCard', 'eventCrewWithTheCard', 'marketing'])
    assert.equal(await aside(async () => (await older(client), as(who, () => callTime(client)))), 'yes', `${who} reads`);
  for (const who of ['pausedManager', 'pausedAccountManager', 'anotherShop', 'stranger'])
    assert.notEqual(await aside(async () => (await older(client), as(who, () => callTime(client)))), 'yes', `${who} reads`);
});

test('times a Helper set before stay, the holder can change them, and nobody signs as somebody else', async () => {
  await aside(async () => {
    await older(client);
    assert.match(await as('helper', () => setTimes(client, 'helper')), /^refused/);
    assert.equal(await callTime(client), '05:00');
    assert.match(await as('handles', () => setTimes(client, 'owner')), /^refused/);
    assert.equal(await as('handles', () => setTimes(client, 'handles')), 'yes');
    assert.equal(await callTime(client), '06:00');
  });
});

test('a client taken back between opening the form and saving: the save is refused and the times stay', async () => {
  await aside(async () => {
    assert.equal(await as('handles', () => setTimes(client, 'handles')), 'yes');
    await db.query(`UPDATE public.chat_threads SET handled_by_member_id = $2 WHERE thread_id = $1`, [client.thread, SEAT.otherAccountManager]);
    assert.match(await as('handles', () => setTimes(client, 'handles', '09:00')), /^refused/);
    assert.equal(await callTime(client), '06:00');
    assert.equal(await as('otherAccountManager', () => setTimes(client, 'otherAccountManager', '10:00')), 'yes', 'whoever has the client now');
  });
});

test('while the booking fee waits, the times wait too, for them as for the owner', async () => {
  await aside(async () => {
    await db.query(`UPDATE public.platform_settings SET booking_fee_minting_live = TRUE, fee_unlocks_event_enforced = TRUE WHERE id = 1`);
    for (const who of ['owner', ...GIVEN]) assert.match(await aside(() => as(who, () => setTimes(client, who))), /^refused/, who);
  });
});

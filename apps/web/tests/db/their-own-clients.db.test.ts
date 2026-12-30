/**
 * THEIR OWN CLIENTS (migration 20271416650400). An Account Manager and a Branch Manager read and write quotes, changes,
 * payments, meetings and notes for the clients given to them, and for no others. Every seat, table by table, verb by verb.
 * Real sessions.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const U: Record<string, string> = {};
const SEAT: Record<string, string> = {};
let shop = '';
let event = '';
let thread = '';
let quote = '';
let booking = '';
let card = '';
let other = { event: '', booking: '', thread: '', quote: '' };
const GIVEN = ['accountManager', 'handles', 'branchManager'] as const;

/** Seats that answer for this client, and seats that do not. */
const YES = ['owner', 'manager', 'accountManager', 'handles', 'branchManager'] as const;
const NO = ['eventCrewWithTheCard', 'otherAccountManager', 'pausedManager', 'pausedAccountManager', 'helper', 'helperWithTheCard', 'marketing', 'eventCrew', 'stranger'] as const;

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

/** Do something as this person, then put everything back. */
async function as<T>(who: string, fn: () => Promise<T>, look?: () => Promise<void>): Promise<{ value?: T; error?: string }> {
  await db.exec('SAVEPOINT a');
  try {
    await setAuthUid(db, U[who]!);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', true)`);
    await db.exec('SET LOCAL ROLE authenticated');
    const value = await fn();
    await db.exec('RESET ROLE');
    await look?.();
    return { value };
  } catch (e) {
    if ((e as Error).name === 'AssertionError') throw e;
    return { error: (e as Error).message };
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT a');
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
const PLAN = JSON.stringify({
  installments: [
    { seq: 0, label: 'First payment', kind: 'fixed', amount_centavos: 3_000_000, raw_centavos: 3_000_000, percent_bps: null, due: 'on_lock', offset_days: 0, is_downpayment: true, is_auto_balance: false, credit_applied_centavos: 0 },
    { seq: 1, label: 'Final balance', kind: 'auto', amount_centavos: 3_000_000, raw_centavos: 3_000_000, percent_bps: null, due: 'on_lock', offset_days: 0, is_downpayment: false, is_auto_balance: true, credit_applied_centavos: 0 },
  ],
});
before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of [...YES, ...NO, 'host'])
    U[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.toLowerCase()}@answers.test`]))!;
  shop = (await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'Sample shop', 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
    [U.owner],
  ))!;
  const seats: [string, string, string | null, boolean][] = [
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
    ['eventCrew', 'viewer', 'event_crew', false],
    ['eventCrewWithTheCard', 'viewer', 'event_crew', false],
  ];
  for (const [who, role, duty, paused] of seats)
    SEAT[who] = (await one<string>(
      `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty, deactivated_at) VALUES ($1,$2,$3,$4,CASE WHEN $5 THEN now() END) RETURNING vendor_team_member_id AS v`,
      [shop, U[who], role, duty, paused],
    ))!;
  card = (await one<string>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active, starting_price_php) VALUES ($1, 'photography', false, 50000) RETURNING vendor_service_id AS v`, [shop]))!;
  for (const who of ['accountManager', 'branchManager', 'pausedAccountManager', 'helperWithTheCard', 'eventCrewWithTheCard'])
    await db.query(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [card, SEAT[who]]);
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('Sample', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 200, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, U.host]);
  booking = (await one<string>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id) VALUES ($1,'photographer','Sample shop','contracted',$2,$3) RETURNING vendor_id AS v`,
    [event, shop, card],
  ))!;
  thread = (await one<string>(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status, handled_by_member_id) VALUES ($1,$2,'accepted',$3) RETURNING thread_id AS v`, [event, shop, SEAT.handles]))!;
  await db.query(`INSERT INTO public.chat_thread_members (thread_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [thread, U.host]);
  await db.query(`INSERT INTO public.vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id, granted_by) VALUES ($1,$2,$3,$4)`, [shop, event, U.eventCrew, U.owner]);
  quote = (await one<string>(
    `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, sent_at, line_items, merge_snapshot, valid_until, payment_schedule)
     VALUES ($1,$2,'Quote','sent',6000000,now(),'[]'::jsonb,'{}'::jsonb,(NOW() AT TIME ZONE 'Asia/Manila')::date + 7,$3::jsonb) RETURNING proposal_id AS v`,
    [event, shop, PLAN],
  ))!;
  // Another client of the same shop, given to the other Account Manager only.
  other.event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('Second', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 260, 'day') RETURNING event_id AS v`,
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [other.event, U.host]);
  other.booking = (await one<string>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1,'photographer','Sample shop','contracted',$2) RETURNING vendor_id AS v`,
    [other.event, shop],
  ))!;
  other.thread = (await one<string>(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status, handled_by_member_id) VALUES ($1,$2,'accepted',$3) RETURNING thread_id AS v`, [other.event, shop, SEAT.otherAccountManager]))!;
  other.quote = (await one<string>(
    `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, sent_at, line_items, merge_snapshot, valid_until)
     VALUES ($1,$2,'Quote','sent',6000000,now(),'[]'::jsonb,'{}'::jsonb,(NOW() AT TIME ZONE 'Asia/Manila')::date + 7) RETURNING proposal_id AS v`,
    [other.event, shop],
  ))!;
  await db.query(`INSERT INTO public.vendor_proposal_templates (vendor_profile_id, template_name, body) VALUES ($1,'Usual','Hello')`, [shop]);
});
after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});


const mine = () => ({ event, booking, thread, quote });
type Client = ReturnType<typeof mine>;
const run = async (sql: string, args: unknown[]) => (await db.query(sql, args)).affectedRows ?? 0;

/** The same step by everybody: the people who have the client yes; the others, and everybody who has only the other client, no. */
async function byWhom(step: (c: Client, who: string) => Promise<unknown>, before?: (c: Client) => Promise<void>, yes: readonly string[] = YES) {
  const tryIt = async (who: string, c: Client) => {
    await db.exec('SAVEPOINT b');
    try {
      await before?.(c);
      const r = await as(who, () => step(c, who));
      return r.error ?? (r.value ? 'yes' : 'nothing');
    } finally {
      await db.exec('ROLLBACK TO SAVEPOINT b');
    }
  };
  for (const who of [...YES, ...NO]) {
    const said = await tryIt(who, mine());
    if (yes.includes(who)) assert.equal(said, 'yes', `${who}: ${said}`);
    else assert.notEqual(said, 'yes', `${who} went through`);
  }
  for (const who of GIVEN) assert.notEqual(await tryIt(who, other), 'yes', `${who} on somebody else's client`);
}
const draft = (c: Client, by = 'owner') =>
  one<string>(
    `INSERT INTO public.vendor_proposals (event_id, vendor_profile_id, title, status, total_centavos, line_items, merge_snapshot, valid_until, payment_schedule)
     VALUES ($1,$2,$3,'draft',6000000,'[]'::jsonb,'{}'::jsonb,(NOW() AT TIME ZONE 'Asia/Manila')::date + 7,$4::jsonb) RETURNING proposal_id AS v`,
    [c.event, shop, `Draft by ${by}`, PLAN],
  );

test('a quote is read, written, changed, sent and thrown away by whoever has the client', async () => {
  await byWhom((c) => one(`SELECT proposal_id AS v FROM public.vendor_proposals WHERE proposal_id = $1`, [c.quote]));
  await byWhom((c) => draft(c));
  await byWhom((c) => run(`UPDATE public.vendor_proposals SET title = 'Another title' WHERE event_id = $1 AND status = 'draft'`, [c.event]), async (c) => void (await draft(c)));
  await byWhom((c) => run(`UPDATE public.vendor_proposals SET status = 'sent' WHERE event_id = $1 AND status = 'draft'`, [c.event]), async (c) => void (await draft(c)));
  await byWhom((c) => run(`DELETE FROM public.vendor_proposals WHERE event_id = $1 AND status = 'draft'`, [c.event]), async (c) => void (await draft(c)));
  await byWhom((c) => one(`SELECT coalesce(public.vendor_may_requote($1,$2),'may') AS v`, [c.event, shop]));
  await byWhom(async (c) => (await one(`SELECT public.supersede_prior_vendor_proposals($1,$2,gen_random_uuid()) AS v`, [c.event, shop])) !== null);
  // A sent quote is not rewritten, and a draft does not move to a client who is not his.
  for (const who of GIVEN) {
    assert.equal((await as(who, () => run(`UPDATE public.vendor_proposals SET title = 'x' WHERE proposal_id = $1`, [quote]))).value, 0, who);
    const moved = await as(who, async () => {
      const id = await draft(mine());
      return run(`UPDATE public.vendor_proposals SET event_id = $2 WHERE proposal_id = $1`, [id, other.event]);
    });
    assert.ok(moved.error, who);
  }
});

test('the shop’s saved wordings are used by whoever works clients, and written by the owner and a manager', async () => {
  // A price or a cost added here would be read by people who may not see it: decide who reads it first.
  assert.deepEqual(
    (await db.query<{ v: string }>(`SELECT column_name AS v FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'vendor_proposal_templates' ORDER BY 1`)).rows.map((r) => r.v),
    ['body', 'created_at', 'default_package_id', 'is_active', 'quote_draft', 'template_id', 'template_name', 'terms', 'updated_at', 'vendor_profile_id'],
  );
  const read = () => one(`SELECT template_id AS v FROM public.vendor_proposal_templates WHERE vendor_profile_id = $1`, [shop]);
  for (const who of [...YES, 'otherAccountManager']) assert.ok((await as(who, read)).value, who);
  for (const who of ['pausedAccountManager', 'helper', 'marketing', 'eventCrew', 'stranger']) assert.equal((await as(who, read)).value, null, who);
  for (const who of GIVEN) {
    assert.equal((await as(who, () => run(`UPDATE public.vendor_proposal_templates SET body = 'x' WHERE vendor_profile_id = $1`, [shop]))).value, 0);
    assert.ok((await as(who, () => run(`INSERT INTO public.vendor_proposal_templates (vendor_profile_id, template_name, body) VALUES ($1,'x','x')`, [shop]))).error);
  }
});

test('a change to a booking is raised and answered by whoever has the client, in their own name', async () => {
  const order = (c: Client, by: string) =>
    run(`INSERT INTO public.vendor_change_orders (event_vendor_id, event_id, vendor_profile_id, raised_by, title, delta_amount_php, proposed_by_user_id) VALUES ($1,$2,$3,'vendor','Two more hours',1000,$4)`, [c.booking, c.event, shop, U[by]]);
  await byWhom((c, who) => order(c, who));
  await byWhom((c) => one(`SELECT change_order_id AS v FROM public.vendor_change_orders WHERE event_id = $1`, [c.event]), async (c) => void (await order(c, 'owner')));
  for (const who of GIVEN) assert.ok((await as(who, () => order(mine(), 'owner'))).error, `${who} in somebody else's name`);

  const amendment = (c: Client, by: string, side = 'vendor') =>
    one<string>(`INSERT INTO public.proposal_amendments (event_id, event_vendor_id, vendor_profile_id, raised_by, proposed_by_user_id, note) VALUES ($1,$2,$3,$4,$5,'A change') RETURNING amendment_id AS v`, [c.event, c.booking, shop, side, U[by]]);
  const item = (c: Client, a: string | null, kind = 'freebie') =>
    run(`INSERT INTO public.proposal_amendment_items (amendment_id, event_id, vendor_profile_id, item_kind, label) VALUES ($1,$2,$3,$4,'An hour')`, [a, c.event, shop, kind]);
  await byWhom(async (c, who) => item(c, await amendment(c, who)));
  const hosts = async (c: Client) => void (await amendment(c, 'host', 'couple'));
  await byWhom((c) => one(`SELECT amendment_id AS v FROM public.proposal_amendments WHERE event_id = $1`, [c.event]), hosts);
  await byWhom((c) => run(`UPDATE public.proposal_amendments SET status = 'accepted' WHERE event_id = $1`, [c.event]), hosts);
  const accepted = async (c: Client) => {
    const a = await amendment(c, 'host', 'couple');
    await item(c, a, 'request');
    await run(`UPDATE public.proposal_amendments SET status = 'accepted' WHERE amendment_id = $1`, [a]);
  };
  await byWhom((c) => run(`UPDATE public.proposal_amendment_items SET delivered_at = now() WHERE event_id = $1`, [c.event]), accepted);
  // His own is the hosts' to answer, not his.
  for (const who of GIVEN)
    assert.ok((await as(who, async () => run(`UPDATE public.proposal_amendments SET status = 'accepted' WHERE amendment_id = $1`, [await amendment(mine(), who)]))).error, who);
});

test('a payment is asked for and taken back, and one that arrived is said to have, by whoever has the client', async () => {
  const ask = (c: Client, by: string) =>
    run(`INSERT INTO public.vendor_payment_asks (event_vendor_id, event_id, vendor_profile_id, amount_php, asked_by_user_id) VALUES ($1,$2,$3,1000,$4)`, [c.booking, c.event, shop, U[by]]);
  const asked = async (c: Client) => void (await ask(c, 'owner'));
  await byWhom((c, who) => ask(c, who));
  await byWhom((c) => one(`SELECT ask_id AS v FROM public.vendor_payment_asks WHERE event_id = $1`, [c.event]), asked);
  await db.exec('SAVEPOINT t');
  for (const c of [mine(), other]) await asked(c);
  const askId = (c: Client) => one<string>(`SELECT ask_id AS v FROM public.vendor_payment_asks WHERE event_id = $1`, [c.event]);
  const ids = { [event]: await askId(mine()), [other.event]: await askId(other) };
  await byWhom(async (c) => (await one<{ ok: boolean }>(`SELECT public.withdraw_vendor_payment_ask($1) AS v`, [ids[c.event]]))?.ok);
  const paid = async (c: Client) => one<string>(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, paid_at) VALUES ($1,$2,1000,now()) RETURNING payment_id AS v`, [c.event, c.booking]);
  const pays = { [event]: await paid(mine()), [other.event]: await paid(other) };
  await byWhom((c) => one(`SELECT payment_id AS v FROM public.event_vendor_payments WHERE payment_id = $1`, [pays[c.event]]));
  await byWhom(async (c, who) => {
    await db.query(`SELECT public.confirm_vendor_payment($1)`, [pays[c.event]]);
    return (await one(`SELECT vendor_confirmed_by AS v FROM public.event_vendor_payments WHERE payment_id = $1`, [pays[c.event]])) === U[who];
  });
  for (const who of ['owner', 'manager']) assert.match((await as(who, () => db.query(`SELECT public.clear_vendor_payment_plan($1)`, [booking]))).error ?? '', /no_payment_plan/, who);
  for (const who of [...GIVEN, ...NO]) assert.match((await as(who, () => db.query(`SELECT public.clear_vendor_payment_plan($1)`, [booking]))).error ?? '', /not_your_booking/, who);
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('gift lines, refunds, papers and what moved are read for one’s own client, and never written', async () => {
  const rows: Record<string, string> = {
    booking_gift_lines: `INSERT INTO public.booking_gift_lines (event_vendor_id, event_id, vendor_profile_id, service_code, gift_kind, credits, price_centavos, title, from_stock) VALUES ($1,$2,$3,'x','papic',1,100,'Gift',true)`,
    event_vendor_refunds: `INSERT INTO public.event_vendor_refunds (event_vendor_id, event_id, vendor_profile_id, amount_php, refunded_on, reason) VALUES ($1,$2,$3,1,CURRENT_DATE,'Fewer hours')`,
    booking_changes: `INSERT INTO public.booking_changes (subject_id, event_id, vendor_profile_id, field, from_value, to_value) VALUES ($1,$2,$3,'meeting_time','a','b')`,
    vendor_contracts: `INSERT INTO public.vendor_contracts (event_vendor_id, event_id, vendor_profile_id, title, file_url, file_name, file_size_bytes) VALUES ($1,$2,$3,'Paper','x','x',1)`,
  };
  for (const [table, sql] of Object.entries(rows)) {
    await byWhom((c) => one(`SELECT 1 AS v FROM public.${table} WHERE event_id = $1`, [c.event]), async (c) => void (await run(sql, [c.booking, c.event, shop])),
      // What moved was already read by a Helper or Event Crew who has the card.
      table === 'booking_changes' ? [...YES, 'helperWithTheCard', 'eventCrewWithTheCard'] : YES);
    for (const who of GIVEN) assert.ok((await as(who, () => run(sql, [booking, event, shop]))).error, `${who} writes ${table}`);
  }
});

test('the ways the shop is paid stay closed: only yes or no', async () => {
  const has = () => one(`SELECT public.my_shop_has_a_way_to_be_paid($1) AS v`, [shop]);
  for (const who of [...YES, 'otherAccountManager']) assert.equal((await as(who, has)).value, false, who);
  for (const who of ['pausedAccountManager', 'helper', 'marketing', 'eventCrew', 'stranger']) assert.equal((await as(who, has)).value, null, who);
  await db.exec('SAVEPOINT t');
  await db.query(`INSERT INTO public.vendor_payment_methods (vendor_profile_id, method_type, label) VALUES ($1,'bank','Bank')`, [shop]).catch(async () => {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await db.query(`INSERT INTO public.vendor_payment_methods (vendor_profile_id, method_type, label, link_url) VALUES ($1,'link','Link','https://pay.test')`, [shop]);
  });
  for (const who of GIVEN) {
    assert.equal((await as(who, has)).value, true, who);
    assert.equal((await as(who, () => one(`SELECT 1 AS v FROM public.vendor_payment_methods`))).value, null, who);
  }
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('a meeting is proposed and answered by whoever has the client, from the shop’s side', async () => {
  const meet = (c: Client, by: string, side = 'vendor') =>
    one<string>(`INSERT INTO public.event_appointments (event_id, vendor_profile_id, kind, type, scheduled_at, duration_min, status, initiated_by, proposed_by_user_id) VALUES ($1,$2,'voice','other',now() + interval '9 days',30,'proposed',$3,$4) RETURNING appointment_id AS v`, [c.event, shop, side, U[by]]);
  await byWhom((c, who) => meet(c, who));
  await byWhom((c) => run(`UPDATE public.event_appointments SET status = 'confirmed' WHERE event_id = $1`, [c.event]), async (c) => void (await meet(c, 'host', 'couple')));
  await byWhom((c) => run(`UPDATE public.event_appointments SET status = 'cancelled' WHERE event_id = $1`, [c.event]), async (c) => void (await meet(c, 'owner')));
});

test('notes on a client: read and added by whoever has them; an Account Manager changes and removes only their own', async () => {
  const note = (c: Client, by: string) => one<string>(`INSERT INTO public.vendor_client_notes (vendor_profile_id, event_id, author_user_id, body) VALUES ($1,$2,$3,'Note') RETURNING note_id AS v`, [shop, c.event, U[by]]);
  const owners = async (c: Client) => void (await note(c, 'owner'));
  await byWhom((c, who) => note(c, who));
  await byWhom((c) => one(`SELECT note_id AS v FROM public.vendor_client_notes WHERE event_id = $1`, [c.event]), owners);
  await byWhom((c) => run(`UPDATE public.vendor_client_notes SET done_at = now() WHERE event_id = $1`, [c.event]), owners, ['owner', 'manager']);
  await byWhom((c) => run(`DELETE FROM public.vendor_client_notes WHERE event_id = $1`, [c.event]), owners, ['owner', 'manager']);
  for (const who of GIVEN) {
    assert.ok((await as(who, () => note(mine(), 'owner'))).error, `${who} in somebody else's name`);
    assert.equal((await as(who, async () => run(`DELETE FROM public.vendor_client_notes WHERE note_id = $1`, [await note(mine(), who)]))).value, 1, who);
    assert.equal((await as(who, async () => run(`UPDATE public.vendor_client_notes SET done_at = now() WHERE note_id = $1`, [await note(mine(), who)]))).value, 1, who);
  }
});

test('an inquiry is answered by whoever has the card or was given the chat', async () => {
  const wait = async (c: Client) => void (await run(`UPDATE public.chat_threads SET inquiry_status = 'pending' WHERE thread_id = $1`, [c.thread]));
  for (const a of [`inquiry_status = 'accepted', accepted_at = now()`, `inquiry_status = 'declined', declined_at = now()`])
    await byWhom((c) => run(`UPDATE public.chat_threads SET ${a} WHERE thread_id = $1`, [c.thread]), wait);
  await byWhom((c) => one(`SELECT public.unlock_vendor_event_free($1,$2) AS v`, [shop, c.event]));
});

test('the chat of a client is read and written, from the shop’s side, by whoever has them', async () => {
  const chat = [...YES, 'helperWithTheCard', 'eventCrewWithTheCard'];
  const say = (c: Client, by = 'x') => one<string>(`INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, sent_as) VALUES ($1,$2,$3,$4,'vendor') RETURNING sender_role AS v`, [c.thread, c.event, shop, by]);
  const line = async (c: Client) => void (await run(`INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, sender_role, sender_user_id) VALUES ($1,$2,$3,'Hello','couple',$4)`, [c.thread, c.event, shop, U.host]));
  await byWhom((c) => one(`SELECT 1 AS v FROM public.chat_threads WHERE thread_id = $1`, [c.thread]), undefined, chat);
  // The role decides the rest (20271417500495): a Helper reads what people typed; Event Crew has no clients, and neither writes.
  await byWhom((c) => one(`SELECT 1 AS v FROM public.chat_messages WHERE thread_id = $1`, [c.thread]), line, [...YES, 'helperWithTheCard']);
  await byWhom(async (c, who) => (await say(c, who)) === 'vendor');
  for (const who of [...YES, ...NO])
    for (const c of [mine(), other]) {
      await setAuthUid(db, U[who]!);
      const inIt = await one(`SELECT public.chat_message_caller_is_in_chat($1,$2,$3) AS v`, [c.thread, shop, c.event]);
      await setAuthUid(db, null);
      assert.equal(inIt, c === other ? ['owner', 'manager', 'otherAccountManager'].includes(who) : (chat as readonly string[]).includes(who), who);
    }
  const team = async (e: string) => (await db.query<{ v: string }>(`SELECT public.chat_shop_team_user_ids($1,$2) AS v`, [shop, e])).rows.map((r) => r.v).sort();
  assert.deepEqual(await team(event), chat.map((w) => U[w]).sort());
  assert.deepEqual(await team(other.event), ['owner', 'manager', 'otherAccountManager'].map((w) => U[w]).sort());
});

test('a new date is agreed to by whoever has the client; letting the booking go stays with the owner and a manager', async () => {
  const asked = async (c: Client) => {
    const r = await one<string>(`INSERT INTO public.event_date_change_requests (event_id, from_date, proposed_date, proposed_precision, asked_by_user_id) SELECT event_id, event_date, event_date + 7, 'day', $2 FROM public.events WHERE event_id = $1 RETURNING request_id AS v`, [c.event, U.host]);
    await run(`INSERT INTO public.event_date_change_answers (request_id, event_id, event_vendor_id, vendor_profile_id) VALUES ($1,$2,$3,$4)`, [r, c.event, c.booking, shop]);
  };
  const say = (a: string) => async (c: Client) => (await one<{ ok: boolean }>(`SELECT public.answer_event_date_change($1,$2) AS v`, [c.booking, a]))?.ok;
  await byWhom(say('moved'), asked);
  await byWhom(say('unlocked'), asked, ['owner', 'manager']);
});

test('a form is locked, and a review answered, by whoever has the client', async () => {
  const q = async (c: Client) => void (await run(`INSERT INTO public.event_question_requests (event_id, vendor_profile_id, thread_id) VALUES ($1,$2,$3)`, [c.event, shop, c.thread]));
  await byWhom(async (c) => (await one(`SELECT public.vendor_set_form_lock('questions',$1,NULL,true) AS v`, [c.event])) === 'ok', q);
  await db.exec('SAVEPOINT t');
  const review = async (c: Client) => {
    const guest = await one<string>(`INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1,'A','B','both','friends') RETURNING guest_id AS v`, [c.event]);
    return one<string>(`INSERT INTO public.vendor_guest_reviews (vendor_profile_id, event_id, guest_id, rating_overall, line, shown_as, door) VALUES ($1,$2,$3,5,'Good','initials','scan') RETURNING review_id AS v`, [shop, c.event, guest]);
  };
  const ids = { [event]: await review(mine()), [other.event]: await review(other) };
  await byWhom(async (c) => {
    await db.query(`SELECT public.vendor_guest_review_reply($1,'Thank you')`, [ids[c.event]]);
    return true;
  });
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('the shop’s words against a dispute come from the owner and a manager', async () => {
  await db.exec('SAVEPOINT t');
  const order = await one(`INSERT INTO public.orders (user_id, event_id, description, requested_total_php, reference_code) VALUES ($1,$2,'Sample',1,'TOC1') RETURNING order_id AS v`, [U.host, event]);
  const id = await one(`INSERT INTO public.vendor_disputes (vendor_profile_id, order_id, opened_by_user_id, category, description) VALUES ($1,$2,$3,'other','Late') RETURNING dispute_id AS v`, [shop, order, U.host]);
  const contest = () => run(`UPDATE public.vendor_disputes SET vendor_contest = 'Our side', vendor_contested_at = now() WHERE dispute_id = $1`, [id]);
  for (const who of ['owner', 'manager']) assert.equal((await as(who, contest)).value, 1, who);
  for (const who of [...GIVEN, ...NO]) assert.equal((await as(who, contest)).value ?? 0, 0, who);
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('how a fee stands is told without an amount, for one’s own client; the bill stays with the owner and a manager', async () => {
  const charge = (c: Client, status: string) =>
    run(
      `WITH l AS (INSERT INTO public.booking_fee_ledger (event_id, vendor_profile_id) VALUES ($2,$3) RETURNING ledger_id)
       INSERT INTO public.booking_fee_charges (ledger_id, event_id, vendor_profile_id, event_vendor_id, kind, source, status, proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos, schedule_version)
       SELECT ledger_id, $2, $3, $1, 'primary', 'lock', $4, 100, 1, 1, 'test' FROM l`,
      [c.booking, c.event, shop, status],
    );
  const state = async (c: Client) => (await db.query(`SELECT * FROM public.my_client_fee_state($1,$2)`, [shop, c.event])).rows[0];
  const said = async (status: string | null, gift = false) => {
    await db.exec('SAVEPOINT f');
    if (status) await charge(mine(), status);
    if (gift) await run(`INSERT INTO public.booking_gift_lines (event_vendor_id, event_id, vendor_profile_id, service_code, gift_kind, credits, price_centavos, title, from_stock) VALUES ($1,$2,$3,'x','papic',1,100,'Gift',true)`, [booking, event, shop]);
    const r = (await as('handles', () => state(mine()))).value;
    await db.exec('ROLLBACK TO SAVEPOINT f');
    return r;
  };
  assert.deepEqual(await said(null), { fee_open: false, fee_state: 'none', due_on: null, has_gift: false });
  assert.deepEqual(await said('pending'), { fee_open: true, fee_state: 'open', due_on: null, has_gift: false });
  assert.deepEqual(await said('paid', true), { fee_open: false, fee_state: 'paid', due_on: null, has_gift: true });
  assert.deepEqual(await said('waived_free5'), { fee_open: false, fee_state: 'waived', due_on: null, has_gift: false });
  assert.deepEqual(await said('cancelled_unbilled'), { fee_open: false, fee_state: 'none', due_on: null, has_gift: false });
  // What was sent and is being checked is not asked for again; part of it, a bare placeholder and a refused one still are.
  for (const [amount, ref, status, says] of [[1000, 'R1', 'pending', 'sent'], [400, 'R1', 'pending', 'open'], [1000, null, 'pending', 'open'], [1000, 'R1', 'rejected', 'open'], [1000, 'R1', 'resubmit_requested', 'sent']] as const) {
    await db.exec('SAVEPOINT f');
    await charge(mine(), 'pending');
    const order = await one<string>(`INSERT INTO public.orders (user_id, description, requested_total_php, reference_code, service_key) SELECT $1, 'Bill', 1000, 'TOC2', 'vendor_booking_fee__' || charge_id FROM public.booking_fee_charges WHERE event_id = $2 RETURNING order_id AS v`, [U.owner, event]);
    await run(`INSERT INTO public.payments (order_id, user_id, amount_php, channel, reference_number, status) VALUES ($1,$2,$3,'bank',$4,$5)`, [order, U.owner, amount, ref, status]);
    const r = (await as('handles', () => state(mine()))).value as { fee_open: boolean; fee_state: string };
    assert.deepEqual([r.fee_open, r.fee_state], [true, says], `${amount} ${ref} ${status}`);
    await db.exec('ROLLBACK TO SAVEPOINT f');
  }
  await byWhom(state);
  await byWhom((c) => one(`SELECT 1 AS v FROM public.booking_fee_charges WHERE event_id = $1`, [c.event]), async (c) => void (await charge(c, 'pending')), ['owner', 'manager']);
});

test('team-only and private lines reach the person given the chat as they reach the shop, and nobody else’s', async () => {
  const line = (by: string, side: 'team' | 'hosts' | null, to: string[]) =>
    one<string>(`INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, sender_role, sender_user_id, recipient_user_ids, whisper_side) VALUES ($1,$2,$3,'Hello',$4,$5,$6::uuid[],$7) RETURNING message_id AS v`, [thread, event, shop, by === 'host' ? 'couple' : 'vendor', U[by], to.map((w) => U[w]), side]);
  await db.exec('SAVEPOINT t');
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, U.stranger]);
  await db.query(`INSERT INTO public.chat_thread_members (thread_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [thread, U.stranger]);
  const lines: [string, string | null, boolean][] = [
    ['the shop’s own', await line('owner', 'team', ['handles', 'manager']), true],
    ['the hosts’ own', await line('host', 'hosts', ['stranger']), false],
    ['private, to others', await line('host', null, ['owner']), false],
    ['private, to them', await line('host', null, ['handles']), true],
  ];
  for (const [what, id, reads] of lines) {
    await run(`INSERT INTO public.chat_message_hearts (message_id, user_id, thread_id, event_id, vendor_profile_id, hearted) VALUES ($1,$2,$3,$4,$5,true)`, [id, U.owner, thread, event, shop]);
    assert.equal((await as('handles', () => one(`SELECT 1 AS v FROM public.chat_messages WHERE message_id = $1`, [id]))).value, reads ? 1 : null, what);
    assert.equal((await as('handles', () => one(`SELECT 1 AS v FROM public.chat_message_hearts WHERE message_id = $1`, [id]))).value, reads ? 1 : null, `heart: ${what}`);
  }
  // They write to the team themselves, and are the shop's side; not the hosts'.
  const whisper = (side: string, to: string) => () => one(`INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, recipient_user_ids, whisper_side, sent_as) VALUES ($1,$2,$3,'Psst',$4::uuid[],$5,'vendor') RETURNING message_id AS v`, [thread, event, shop, [U[to]], side]);
  assert.ok((await as('handles', whisper('team', 'owner'))).value);
  assert.ok((await as('handles', whisper('hosts', 'host'))).error);
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('nobody gives a client to themselves', async () => {
  await db.exec('SAVEPOINT t');
  const spare = await one<string>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active, starting_price_php) VALUES ($1, 'photography', false, 1) RETURNING vendor_service_id AS v`, [shop]);
  await run(`DELETE FROM public.vendor_service_agents WHERE vendor_service_id = $1`, [spare]);
  for (const col of ['handled_by_member_id', 'covering_member_id', 'hand_over_member_id'])
    for (const who of GIVEN) {
      assert.ok((await as(who, () => run(`UPDATE public.chat_threads SET ${col} = $2 WHERE thread_id = $1`, [thread, SEAT.otherAccountManager]))).error, `${who} ${col}`);
      assert.equal((await as(who, () => run(`UPDATE public.chat_threads SET ${col} = $2 WHERE thread_id = $1`, [other.thread, SEAT[who]]))).value ?? 0, 0, `${who} ${col} other`);
    }
  for (const who of GIVEN) {
    assert.ok((await as(who, () => run(`INSERT INTO public.vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id, granted_by) VALUES ($1,$2,$3,$3)`, [shop, other.event, U[who]]))).error, who);
    assert.ok((await as(who, () => run(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) VALUES ($1,$2)`, [spare, SEAT[who]]))).error, who);
  }
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('a group chat neither opens nor closes through a client given to somebody', async () => {
  await db.exec('SAVEPOINT t');
  const group = await one<string>(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, kind, group_kind, group_name) VALUES ($1,NULL,$2,'group','made','Us') RETURNING thread_id AS v`, [event, U.host]);
  await run(`INSERT INTO public.chat_thread_members (thread_id, user_id) VALUES ($1,$2),($1,$3) ON CONFLICT DO NOTHING`, [group, U.host, U.branchManager]);
  await run(`INSERT INTO public.chat_messages (thread_id, event_id, body, sender_role, sender_user_id) VALUES ($1,$2,'Hello','couple',$3)`, [group, event, U.host]);
  const reads = () => one(`SELECT 1 AS v FROM public.chat_messages WHERE thread_id = $1`, [group]);
  const held = (await one(`SELECT public.chat_seat_is_held($1,$2) AS v`, [group, U.branchManager])) === true;
  for (const who of ['owner', 'accountManager', 'handles']) assert.equal((await as(who, reads)).value, null, who);
  assert.equal((await as('branchManager', reads)).value, held ? 1 : null, 'somebody put in the group reads as their seat in it says');
  assert.equal((await as('host', reads)).value, 1);
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('a quote is answered through its own flow, and one under what was paid is refused without a number', async () => {
  for (const who of GIVEN)
    for (const to of ['accepted', 'declined', 'superseded'])
      assert.ok((await as(who, async () => run(`UPDATE public.vendor_proposals SET status = '${to}' WHERE proposal_id = $1`, [await draft(mine())]))).error, `${who} ${to}`);
  await db.exec('SAVEPOINT t');
  await run(`UPDATE public.vendor_proposals SET status = 'accepted', resolved_at = now() WHERE proposal_id = $1`, [quote]);
  await run(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php, paid_at, vendor_confirmed_at) VALUES ($1,$2,1000,now(),now())`, [event, booking]);
  for (const who of ['owner', ...GIVEN]) {
    const r = await as(who, async () => {
      const id = await draft(mine());
      return run(`UPDATE public.vendor_proposals SET status = 'sent', total_centavos = 5000000, payment_schedule = '{}'::jsonb WHERE proposal_id = $1`, [id]);
    });
    assert.match(r.error ?? '', /QUOTE_BELOW_PAID_FLOOR/, who);
    assert.doesNotMatch(r.error ?? '', /\d/, who);
  }
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('a client handed on, a grant taken back and a paused seat close everything at once', async () => {
  const reads: Record<string, (c: Client) => Promise<unknown>> = {
    chat: (c) => one(`SELECT 1 AS v FROM public.chat_threads WHERE thread_id = $1`, [c.thread]),
    lines: (c) => one(`SELECT 1 AS v FROM public.chat_messages WHERE thread_id = $1`, [c.thread]),
    quotes: (c) => one(`SELECT 1 AS v FROM public.vendor_proposals WHERE proposal_id = $1`, [c.quote]),
    notes: (c) => one(`SELECT 1 AS v FROM public.vendor_client_notes WHERE event_id = $1`, [c.event]),
    asks: (c) => one(`SELECT 1 AS v FROM public.vendor_payment_asks WHERE event_id = $1`, [c.event]),
  };
  await db.exec('SAVEPOINT t');
  for (const c of [mine(), other]) {
    await run(`INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, sender_role, sender_user_id) VALUES ($1,$2,$3,'Hello','couple',$4)`, [c.thread, c.event, shop, U.host]);
    await run(`INSERT INTO public.vendor_client_notes (vendor_profile_id, event_id, author_user_id, body) VALUES ($1,$2,$3,'Note')`, [shop, c.event, U.owner]);
    await run(`INSERT INTO public.vendor_payment_asks (event_vendor_id, event_id, vendor_profile_id, amount_php, asked_by_user_id) VALUES ($1,$2,$3,1000,$4)`, [c.booking, c.event, shop, U.owner]);
  }
  const sees = async (who: string, c: Client, yes: boolean, when: string) => {
    for (const [what, read] of Object.entries(reads)) assert.equal((await as(who, () => read(c))).value, yes ? 1 : null, `${who} ${what} ${when}`);
    assert.equal(!(await as(who, () => draft(c))).error, yes, `${who} writes ${when}`);
  };
  await sees('handles', mine(), true, 'while theirs');
  await sees('otherAccountManager', mine(), false, 'before it was theirs');
  await run(`UPDATE public.chat_threads SET handled_by_member_id = $2 WHERE thread_id = $1`, [thread, SEAT.otherAccountManager]);
  await sees('handles', mine(), false, 'after it went on');
  await sees('otherAccountManager', mine(), true, 'after it came');
  await run(`INSERT INTO public.vendor_event_access_grants (vendor_profile_id, event_id, grantee_user_id, granted_by) VALUES ($1,$2,$3,$4)`, [shop, other.event, U.handles, U.owner]);
  await sees('handles', other, true, 'while granted');
  await run(`UPDATE public.vendor_event_access_grants SET revoked_at = now() WHERE grantee_user_id = $1`, [U.handles]);
  await sees('handles', other, false, 'after the grant');
  await sees('accountManager', mine(), true, 'with the card');
  await run(`UPDATE public.vendor_team_members SET deactivated_at = now() WHERE vendor_team_member_id = ANY($1::uuid[])`, [[SEAT.accountManager, SEAT.otherAccountManager]]);
  await sees('accountManager', mine(), false, 'while paused');
  await sees('otherAccountManager', mine(), false, 'while paused');
  await db.exec('ROLLBACK TO SAVEPOINT t');
});

test('every line this file writes is for somebody signed in, none for the public', async () => {
  const file = readFileSync(join(process.cwd(), '../../supabase/migrations/20271416650400_their_own_clients.sql'), 'utf8');
  const made = [...file.matchAll(/CREATE POLICY (\w+) ON public\.(\w+)/g)].map((m) => `${m[2]}.${m[1]}`);
  assert.equal(made.length, file.split('CREATE POLICY').length - 1, 'a policy is written in a way this test cannot read');
  const rows = (await db.query<{ v: string; roles: string[] | string }>(
    `SELECT tablename || '.' || policyname AS v, roles::text AS roles FROM pg_policies WHERE schemaname = 'public' AND tablename || '.' || policyname = ANY($1::text[])`,
    [made],
  )).rows;
  assert.equal(rows.length, made.length);
  assert.deepEqual(rows.filter((r) => r.roles !== '{authenticated}').map((r) => r.v), []);
});

/**
 * WHAT REACHES A CLIENT COMES FROM WHO HAS IT (migration 20271417500472): a form, the shop's questions, a shared photo, a
 * first conversation. Which cards a form goes with, and "Do it tomorrow" on the shop's Today, follow the people who work on
 * the shop's lists. Every seat, real rows, rows counted, real sessions against the replayed database.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const U: Record<string, string> = {};
const SEAT: Record<string, string> = {};
let shop = '';
let card = '';
let form = '';
type Client = { event: string; thread: string; photo: string };
/** With a conversation: the card's holders have it. */
let client = {} as Client;
/** Without one yet: booked on the card, and the hosts' own where `hostWhoReads` is a host. */
let fresh = '';
let hosted = '';

const SEATS: Record<string, [role: string, duty: string, card: boolean, paused?: boolean]> = {
  owner: ['owner', 'shop_manager', false],
  manager: ['admin', 'shop_manager', false],
  branchManager: ['agent', 'branch_manager', true],
  accountManager: ['agent', 'account_manager', true],
  otherAccountManager: ['agent', 'account_manager', false],
  marketing: ['viewer', 'marketing', false],
  eventCrew: ['viewer', 'event_crew', true],
  helper: ['viewer', 'helper', false],
  helperWithTheCard: ['viewer', 'helper', true],
  hostWhoReads: ['viewer', 'helper', true],
  pausedManager: ['admin', 'shop_manager', false, true],
  pausedAccountManager: ['agent', 'account_manager', true, true],
};
const EVERYBODY = [...Object.keys(SEATS), 'stranger'];
const HAS_THE_CLIENT = ['owner', 'manager', 'branchManager', 'accountManager'];
/** A form is linked to a card by somebody who sees the card: an Account Manager, the cards they hold. */
const LINKS = [...HAS_THE_CLIENT, 'marketing'];
const WORKS_ON_THE_LISTS = [...HAS_THE_CLIENT, 'otherAccountManager', 'marketing'];

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]!.v;
type Step = (who: string) => [sql: string, args: unknown[]];

/** These steps as this person, in one go, thrown away afterwards: rows touched by the last, or the refusal's code. */
async function as(who: string, steps: Step[], first: Step[] = [], words = false): Promise<number | string> {
  await db.exec('BEGIN');
  try {
    for (const s of first) await db.query(...s(who));
    await setAuthUid(db, U[who]!);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', true)`);
    await db.exec('SET LOCAL ROLE authenticated');
    let n = 0;
    for (const s of steps) {
      const r = await db.query(...s(who));
      n = r.affectedRows || r.rows.length;
    }
    return n;
  } catch (e) {
    return words ? (e as Error).message : ((e as { code?: string }).code ?? (e as Error).message);
  } finally {
    await db.exec('ROLLBACK');
    await setAuthUid(db, null);
  }
}
async function onlyThese(may: readonly string[], refused: 0 | '42501', steps: Step[], first: Step[] = []) {
  for (const who of EVERYBODY) assert.equal(await as(who, steps, first), may.includes(who) ? 1 : refused, who);
}

before(async () => {
  db = (await createReplayedDb()).db;
  for (const who of [...EVERYBODY, 'host'])
    U[who] = await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.toLowerCase()}@clients.test`]);
  shop = await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,'Sample shop','Manila',ARRAY['photography'],'verified',now(),'verified') RETURNING vendor_profile_id AS v`,
    [U.owner],
  );
  card = await one<string>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active) VALUES ($1,'photography',false) RETURNING vendor_service_id AS v`, [shop]);
  for (const [who, [role, duty, holds, paused]] of Object.entries(SEATS)) {
    await db.query(
      `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty, deactivated_at) VALUES ($1,$2,$3,$4,CASE WHEN $5 THEN now() END) ON CONFLICT DO NOTHING`,
      [shop, U[who], role, duty, paused ?? false],
    );
    SEAT[who] = await one<string>(`SELECT vendor_team_member_id AS v FROM public.vendor_team_members WHERE vendor_profile_id = $1 AND user_id = $2`, [shop, U[who]]);
    if (holds) await db.query(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [card, SEAT[who]]);
  }
  // A new card is given to somebody by itself: here exactly the seats above hold it.
  await db.query(`DELETE FROM public.vendor_service_agents WHERE vendor_service_id = $1 AND NOT (vendor_team_member_id = ANY ($2))`, [card, Object.keys(SEATS).filter((w) => SEATS[w]![2]).map((w) => SEAT[w])]);
  form = await one<string>(`INSERT INTO public.vendor_forms (vendor_profile_id, title) VALUES ($1,'Sample form') RETURNING form_id AS v`, [shop]);
  const newEvent = async (name: string, host: string) => {
    const id = await one<string>(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ($1,'debut',CURRENT_DATE + 60,'day') RETURNING event_id AS v`, [name]);
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [id, U[host]]);
    await db.query(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id) VALUES ($1,'photographer','Sample shop','contracted',$2,$3)`, [id, shop, card]);
    return id;
  };
  const event = await newEvent('Sample', 'host');
  client = {
    event,
    thread: await one<string>(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status) VALUES ($1,$2,'accepted') RETURNING thread_id AS v`, [event, shop]),
    photo: await one<string>(`INSERT INTO public.event_supplier_files (event_id, vendor_profile_id, grp, kind, file_name, portfolio_ref) VALUES ($1,$2,'linked','photo','sample.jpg','r2://sample/sample.jpg') RETURNING file_id AS v`, [event, shop]),
  };
  fresh = await newEvent('Second', 'host');
  hosted = await newEvent('Third', 'hostWhoReads');
});
after(async () => { await db?.close(); });

// As the app writes them: an upsert of every field, so "again" is the same statement.
const sendForm: Step = () => [
  `INSERT INTO public.event_form_sends (event_id, form_id, vendor_profile_id, thread_id, sent_by, sent_at) VALUES ($1,$2,$3,$4,'supplier',now())
   ON CONFLICT (event_id, form_id) DO UPDATE SET event_id = EXCLUDED.event_id, form_id = EXCLUDED.form_id, vendor_profile_id = EXCLUDED.vendor_profile_id, thread_id = EXCLUDED.thread_id, sent_by = EXCLUDED.sent_by, sent_at = EXCLUDED.sent_at`,
  [client.event, form, shop, client.thread],
];
const askQuestions: Step = () => [
  `INSERT INTO public.event_question_requests (event_id, vendor_profile_id, thread_id, sent_at) VALUES ($1,$2,$3,now())
   ON CONFLICT (event_id, vendor_profile_id) DO UPDATE SET event_id = EXCLUDED.event_id, vendor_profile_id = EXCLUDED.vendor_profile_id, thread_id = EXCLUDED.thread_id, sent_at = EXCLUDED.sent_at`,
  [client.event, shop, client.thread],
];
test('a form goes to a client from whoever has that client, the first time and again', async () => {
  await onlyThese(HAS_THE_CLIENT, '42501', [sendForm]);
  await onlyThese(HAS_THE_CLIENT, '42501', [sendForm], [sendForm]);
  await onlyThese(HAS_THE_CLIENT, 0, [() => [`UPDATE public.event_form_sends SET sent_at = now() WHERE form_id = $1`, [form]]], [sendForm]);
});
test('so do the shop’s questions', async () => {
  await onlyThese(HAS_THE_CLIENT, '42501', [askQuestions]);
  await onlyThese(HAS_THE_CLIENT, '42501', [askQuestions], [askQuestions]);
  await onlyThese(HAS_THE_CLIENT, 0, [() => [`UPDATE public.event_question_requests SET sent_at = now() WHERE vendor_profile_id = $1`, [shop]]], [askQuestions]);
});
test('and a photo shared to the event’s story', async () => {
  // The event's files open for the owner and a Shop Manager, as before.
  await onlyThese(['owner', 'manager'], '42501', [(who) => [`INSERT INTO public.event_supplier_story_shares (file_id, event_id, vendor_profile_id, shared_by) VALUES ($1,$2,$3,$4) ON CONFLICT (file_id) DO NOTHING`, [client.photo, client.event, shop, U[who]]]]);
});

const start = (event: () => string): Step => () => [`INSERT INTO public.chat_threads (event_id, vendor_profile_id) VALUES ($1,$2)`, [event(), shop]];
const follows: Step = (who) => [`INSERT INTO public.vendor_follows (vendor_profile_id, follower_user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [shop, U[who]]];
test('a first conversation: a seat that reads starts none, and this rule never stops a host', async () => {
  // As before for everybody else: the side guard answers the owner, a Shop Manager and whoever has neither seat nor client.
  const startedBy = async (event: () => string) => {
    const out: string[] = [];
    for (const who of EVERYBODY) if ((await as(who, [start(event)], [follows])) === 1) out.push(who);
    return out;
  };
  assert.deepEqual(await startedBy(() => fresh), ['branchManager', 'accountManager']);
  const rule = /chat_threads_a_reading_seat_starts_none/;
  for (const who of ['eventCrew', 'helperWithTheCard', 'hostWhoReads']) assert.match(String(await as(who, [start(() => fresh)], [follows], true)), rule, who);
  // On their own event the rule lets a host with a reading seat through; the chat's own rule answers them after it.
  assert.doesNotMatch(String(await as('hostWhoReads', [start(() => hosted)], [follows], true)), rule);
  assert.equal(await as('host', [start(() => fresh)], [follows]), 1, 'a host without a seat in the shop');
});

test('which cards a form goes with: whoever changes the form', async () => {
  const link: Step = () => [`INSERT INTO public.vendor_form_service_links (form_id, vendor_service_id) VALUES ($1,$2)`, [form, card]];
  await onlyThese(LINKS, '42501', [link]);
  await onlyThese(WORKS_ON_THE_LISTS, 0, [() => [`DELETE FROM public.vendor_form_service_links WHERE form_id = $1`, [form]]], [link]);
  // A link is made and taken away: nobody signed in has the right to change one.
  await onlyThese([], '42501', [() => [`UPDATE public.vendor_form_service_links SET vendor_service_id = $2 WHERE form_id = $1`, [form, card]]], [link]);
});

test('“Do it tomorrow” moves the shop’s task for whoever works on the shop, and is taken back by them', async () => {
  const put: Step = (who) => [
    `INSERT INTO public.supplier_today_put_offs (vendor_profile_id, task_key, until_day, put_off_by, put_off_at) VALUES ($1,'fee_sample',CURRENT_DATE + 1,$2,now())
     ON CONFLICT (vendor_profile_id, task_key) DO UPDATE SET until_day = EXCLUDED.until_day, put_off_by = EXCLUDED.put_off_by, put_off_at = EXCLUDED.put_off_at`,
    [shop, U[who]],
  ];
  const byTheOwner: Step = () => put('owner');
  await onlyThese(WORKS_ON_THE_LISTS, '42501', [put]);
  await onlyThese(WORKS_ON_THE_LISTS, '42501', [put], [byTheOwner]);
  await onlyThese(WORKS_ON_THE_LISTS, 0, [(who) => [`UPDATE public.supplier_today_put_offs SET until_day = CURRENT_DATE + 2, put_off_by = $2 WHERE vendor_profile_id = $1`, [shop, U[who]]]], [byTheOwner]);
  await onlyThese(WORKS_ON_THE_LISTS, 0, [() => [`DELETE FROM public.supplier_today_put_offs WHERE vendor_profile_id = $1`, [shop]]], [byTheOwner]);
});

test('reading is not touched, and every rule here only closes', async () => {
  const rules = (await db.query<{ t: string; cmd: string; open: boolean }>(
    `SELECT polrelid::regclass::text AS t, polcmd::text AS cmd, polpermissive AS open FROM pg_policy
      WHERE polname LIKE '%from_who_has_the_client%' OR polname = 'chat_threads_a_reading_seat_starts_none'
         OR (polname LIKE 'shop_reader_%' AND polrelid IN ('public.vendor_form_service_links'::regclass, 'public.supplier_today_put_offs'::regclass))`,
  )).rows;
  assert.equal(rules.length, 11);
  for (const r of rules) assert.ok(!r.open && ['a', 'w', 'd'].includes(r.cmd), `${r.t} ${r.cmd}`);
  const byTheOwner: Step = () => [`INSERT INTO public.supplier_today_put_offs (vendor_profile_id, task_key, until_day, put_off_by) VALUES ($1,'fee_sample',CURRENT_DATE + 1,$2)`, [shop, U.owner]];
  for (const who of ['owner', 'marketing', 'eventCrew', 'helper']) {
    assert.equal(await as(who, [() => [`SELECT 1 FROM public.supplier_today_put_offs WHERE vendor_profile_id = $1`, [shop]]], [byTheOwner]), 1, `${who} reads what was put off`);
  }
});

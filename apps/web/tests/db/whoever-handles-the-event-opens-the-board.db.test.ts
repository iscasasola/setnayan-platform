/**
 * THE MOOD BOARD OPENS ONCE A SUPPLIER IS BOOKED, FOR WHOEVER HANDLES THE EVENT (migration 20271417500499): the shop's
 * owner, a Shop Manager, and the person who has the client. They read the same board and suggest the same photos; nobody
 * else of the shop does. The booking fee asked about is that shop's own. Real sessions.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const U: Record<string, string> = {};
const SEAT: Record<string, string> = {};
let shop = '';
let event = '';
let booking = '';

const YES = ['owner', 'manager', 'accountManager', 'handles'] as const;
const NO = ['otherAccountManager', 'helperWithTheCard', 'eventCrewWithTheCard', 'marketing', 'pausedManager', 'pausedAccountManager', 'anotherShop', 'stranger'] as const;
const KEYS = ['display_name', 'inspirations', 'mood_board_updated_at', 'reception_design', 'role_palette', 'style_family', 'theme_description', 'theme_name'];

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
async function aside<T>(fn: () => Promise<T>): Promise<T> {
  await db.exec('SAVEPOINT s');
  try {
    return await fn();
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT s; RELEASE SAVEPOINT s');
  }
}
/** As this person (null = signed out): the answer, or the refusal in words. Nothing they did stays. */
async function as(who: string | null, sql: string, args: unknown[]): Promise<{ value: Record<string, unknown> | null; refused: string | null }> {
  return aside(async () => {
    try {
      await setAuthUid(db, who ? U[who]! : null);
      await db.query(`SELECT set_config('request.jwt.claim.role', $1, true)`, [who ? 'authenticated' : 'anon']);
      await db.exec(`SET LOCAL ROLE ${who ? 'authenticated' : 'anon'}`);
      return { value: await one<Record<string, unknown>>(sql, args), refused: null };
    } catch (e) {
      return { value: null, refused: (e as Error).message };
    }
  });
}
const board = (who: string | null, at = event) => as(who, `SELECT public.get_vendor_mood_board($1) AS v`, [at]);
const suggest = (who: string | null, at = event) => as(who, `SELECT public.vendor_begin_inspiration_suggestion($1, 'bridal_bouquet') AS v`, [at]);

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of [...YES, ...NO, 'host', 'twoShops'])
    U[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.toLowerCase()}@board.test`]))!;
  shop = await newShop('owner', 'Sample florist');
  await newShop('anotherShop', 'Second florist');
  for (const [who, role, duty, paused] of [
    ['manager', 'admin', 'shop_manager', false],
    ['accountManager', 'agent', 'account_manager', false],
    ['handles', 'agent', 'account_manager', false],
    ['otherAccountManager', 'agent', 'account_manager', false],
    ['helperWithTheCard', 'viewer', 'helper', false],
    ['eventCrewWithTheCard', 'viewer', 'event_crew', false],
    ['marketing', 'viewer', 'marketing', false],
    ['pausedManager', 'admin', 'shop_manager', true],
    ['pausedAccountManager', 'agent', 'account_manager', true],
  ] as const)
    SEAT[who] = await seat(shop, who, role, duty, paused);
  const card = (await one<string>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active, starting_price_php) VALUES ($1, 'florist', false, 50000) RETURNING vendor_service_id AS v`, [shop]))!;
  for (const who of ['accountManager', 'pausedAccountManager', 'helperWithTheCard', 'eventCrewWithTheCard'])
    await db.query(`INSERT INTO public.vendor_service_agents (vendor_service_id, vendor_team_member_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [card, SEAT[who]]);
  event = await newEvent('Sample');
  booking = await book(event, shop, card);
  await db.query(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status, handled_by_member_id) VALUES ($1,$2,'accepted',$3)`, [event, shop, SEAT.handles]);
}, { timeout: 600_000 });
after(async () => {
  await db?.exec('ROLLBACK');
  await db?.close();
});

async function newShop(owner: string, name: string): Promise<string> {
  return (await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY['florist']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
    [U[owner], name],
  ))!;
}
async function seat(at: string, who: string, role: string, duty: string, paused = false): Promise<string> {
  return (await one<string>(
    `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty, deactivated_at) VALUES ($1,$2,$3,$4,CASE WHEN $5 THEN now() END) RETURNING vendor_team_member_id AS v`,
    [at, U[who], role, duty, paused],
  ))!;
}
async function newEvent(name: string): Promise<string> {
  const id = (await one<string>(`INSERT INTO public.events (display_name, event_type, event_date) VALUES ($1, 'wedding', '2028-05-05') RETURNING event_id AS v`, [name]))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [id, U.host]);
  return id;
}
async function book(at: string, by: string, card: string | null = null): Promise<string> {
  return (await one<string>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id) VALUES ($1,'florist','Sample florist','contracted',$2,$3) RETURNING vendor_id AS v`,
    [at, by, card],
  ))!;
}

test('whoever handles the event opens the board and suggests a photo, and reads the same eight things', async () => {
  for (const who of YES) {
    const b = await board(who);
    assert.equal(b.refused, null, who);
    assert.deepEqual(Object.keys(b.value!).sort(), KEYS, who);
    const s = await suggest(who);
    assert.equal(s.value?.status, 'ok', `${who}: ${s.refused}`);
    assert.equal(s.value?.vendor_profile_id, shop);
  }
});

test('nobody else of the shop does, nor another shop, nor somebody signed out', async () => {
  for (const who of [...NO, null]) {
    assert.match((await board(who)).refused ?? 'opened', /not_booked/, String(who));
    assert.notEqual((await suggest(who)).value?.status, 'ok', `${who} suggested`);
  }
});

test('it opens once the shop is booked, and stays open when the booking is delivered or complete', async () => {
  for (const [status, open] of [['considering', false], ['shortlisted', false], ['contracted', true], ['deposit_paid', true], ['delivered', true], ['complete', true]] as const)
    await aside(async () => {
      await db.query(`SELECT set_config('session_replication_role', 'replica', true)`);
      await db.query(`UPDATE public.event_vendors SET status = $2::public.vendor_status WHERE vendor_id = $1`, [booking, status]);
      await db.query(`SELECT set_config('session_replication_role', 'origin', true)`);
      for (const who of ['owner', 'accountManager']) {
        const b = await board(who);
        assert.equal(b.refused === null, open, `${who} · ${status}: ${b.refused}`);
        const s = await suggest(who);
        assert.equal(s.value?.status === 'ok', open, `${who} suggests · ${status}: ${s.refused}`);
      }
    });
  // The booking is gone from the hosts' list.
  await aside(async () => {
    await db.query(`UPDATE public.event_vendors SET marketplace_vendor_id = NULL WHERE vendor_id = $1`, [booking]);
    assert.match((await board('owner')).refused ?? 'opened', /not_booked/);
  });
});

test('the booking fee is that shop’s own, not the one the person owns elsewhere', async () => {
  const own = await newShop('twoShops', 'Own florist');
  const managed = await newShop('host', 'Managed florist');
  await seat(managed, 'twoShops', 'admin', 'shop_manager');
  const theirs = await newEvent('Managed');
  const line = await book(theirs, managed);
  const ownLine = await one<string>(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1,'florist','Own florist','considering',$2) RETURNING vendor_id AS v`, [theirs, own]);
  const fee = async (vp: string, ev: string, status: string) => {
    await db.query(`INSERT INTO public.booking_fee_ledger (vendor_profile_id, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [vp, theirs]);
    await db.query(
      `INSERT INTO public.booking_fee_charges (ledger_id, event_vendor_id, vendor_profile_id, event_id, proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos, schedule_version, status, source)
       SELECT l.ledger_id, $3, $1, $2, 1000000, 50000, 50000, 'test', $4, 'lock' FROM public.booking_fee_ledger l WHERE l.vendor_profile_id = $1 AND l.event_id = $2`,
      [vp, theirs, ev, status],
    );
  };
  await db.query(`UPDATE public.platform_settings SET booking_fee_minting_live = TRUE WHERE id = 1`);
  await db.query(`UPDATE public.platform_settings SET fee_unlocks_event_enforced = TRUE WHERE id = 1`);
  await aside(async () => {
    await fee(managed, line, 'pending');
    await fee(own, ownLine!, 'paid');
    assert.match((await board('twoShops', theirs)).refused ?? 'opened', /fee_unsettled/);
    assert.match((await suggest('twoShops', theirs)).refused ?? 'opened', /fee_unsettled/);
  });
  await aside(async () => {
    await fee(managed, line, 'paid');
    await fee(own, ownLine!, 'pending');
    assert.equal((await board('twoShops', theirs)).refused, null);
    assert.equal((await suggest('twoShops', theirs)).value?.status, 'ok');
  });
});

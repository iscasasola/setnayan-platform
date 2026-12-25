/**
 * THE PHOTO TERMS ARE THE GUEST'S OWN ANSWER (migration 20271398161023, 25 Dec 2026).
 *
 * The guest camera asks once; `/api/papic/accept-terms` checks the guest's own pass and writes as the server. Here: the
 * server's write lands on that guest alone and keeps the first date, no browser session can write one for anybody, and a
 * host's ordinary edits to a guest are untouched.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
let eventId: string;
let ana: string;
let ben: string;

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;
async function as(role: 'anon' | 'authenticated' | 'service_role' | null, who?: string): Promise<void> {
  await db.exec('RESET ROLE');
  await setAuthUid(db, who ? uid[who]! : null);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role ?? '']);
  if (role) await db.exec(`SET ROLE ${role}`);
}
/** Try it as this session; hand back what it answered (or its refusal). `keep` leaves the write in place. */
async function attempt(role: 'anon' | 'authenticated' | 'service_role', who: string | undefined, sql: string, args: unknown[], keep = false): Promise<unknown> {
  await db.exec('SAVEPOINT t');
  let failed = false;
  try {
    await as(role, who);
    return (await db.query<{ v: unknown }>(sql, args)).rows[0]?.v ?? null;
  } catch (e) {
    failed = true;
    return `refused: ${(e as Error).message}`;
  } finally {
    await db.exec(keep && !failed ? 'RESET ROLE; RELEASE SAVEPOINT t' : 'ROLLBACK TO SAVEPOINT t');
    await as(null);
  }
}
const acceptedAt = (guest: string) => one<Date>(`SELECT ugc_terms_accepted_at AS v FROM public.guests WHERE guest_id = $1`, [guest]);

const ACCEPT = `SELECT public.papic_accept_ugc_terms($1) ->> 'status' AS v`;

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'guest', 'stranger'])
    uid[who] = (await one<string>(`INSERT INTO auth.users (email) VALUES ($1) RETURNING id AS v`, [`${who}@photo-terms.test`]))!;
  eventId = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, region)
     VALUES ('Terms', 'birthday', '2027-03-03'::date, 'day', 'NCR') RETURNING event_id AS v`,
  ))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [eventId, uid.host]);
  const guest = async (name: string) =>
    (await one<string>(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, role, rsvp_status)
       VALUES ($1, $2, 'Guest', 'both', 'family', 'guest', 'attending') RETURNING guest_id AS v`,
      [eventId, name],
    ))!;
  ana = await guest('Ana');
  ben = await guest('Ben');
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type, guest_id) VALUES ($1, $2, 'guest', $3)`, [eventId, uid.guest, ana]);
});
after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
  await db.close();
});

test('no browser session accepts for anybody — signed out, a stranger, a guest or a host', async () => {
  for (const [role, who] of [['anon', undefined], ['authenticated', 'stranger'], ['authenticated', 'guest'], ['authenticated', 'host']] as const)
    assert.match(String(await attempt(role, who, ACCEPT, [ben])), /permission denied for function papic_accept_ugc_terms/, `${role} ${who ?? ''}`);
  assert.equal(await acceptedAt(ben), null);
});

test('a host cannot write the date on the guest row either, and still edits the guest', async () => {
  const stamp = `UPDATE public.guests SET ugc_terms_accepted_at = now() WHERE guest_id = $1 RETURNING first_name AS v`;
  assert.match(String(await attempt('authenticated', 'host', stamp, [ben])), /TERMS_ARE_THE_GUESTS_ANSWER/);
  const add = `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, ugc_terms_accepted_at)
               VALUES ($1, 'Cara', 'Guest', 'both', 'family', $2) RETURNING first_name AS v`;
  assert.match(String(await attempt('authenticated', 'host', add, [eventId, '2026-12-01'])), /TERMS_ARE_THE_GUESTS_ANSWER/);
  assert.equal(await attempt('authenticated', 'host', add, [eventId, null]), 'Cara', 'a host adds a guest');
  assert.equal(await attempt('authenticated', 'host', `UPDATE public.guests SET first_name = 'Benny' WHERE guest_id = $1 RETURNING first_name AS v`, [ben]), 'Benny');
});

test('the server accepts for the one guest it checked, and the first date is kept', async () => {
  assert.equal(await attempt('service_role', undefined, ACCEPT, [ana], true), 'ok');
  assert.notEqual(await acceptedAt(ana), null);
  assert.equal(await acceptedAt(ben), null, 'the other guest on the same event is untouched');
  await db.query(`UPDATE public.guests SET ugc_terms_accepted_at = '2026-12-01T00:00:00Z' WHERE guest_id = $1`, [ana]);
  assert.equal(await attempt('service_role', undefined, ACCEPT, [ana], true), 'ok');
  assert.equal((await acceptedAt(ana))!.toISOString(), '2026-12-01T00:00:00.000Z');
});

test('a whole-row save by a host that carries the date back unchanged is fine', async () => {
  const same = `UPDATE public.guests SET first_name = 'Anna', ugc_terms_accepted_at = ugc_terms_accepted_at WHERE guest_id = $1 RETURNING first_name AS v`;
  assert.equal(await attempt('authenticated', 'host', same, [ana]), 'Anna');
});

test('the route takes the guest from the pass it checked, never from the request', () => {
  const src = readFileSync(join(process.cwd(), 'app/api/papic/accept-terms/route.ts'), 'utf8');
  assert.match(src, /export async function POST\(\) \{\s*const session = await readGuestSession\(\);\s*if \(!session\)[\s\S]*?status: 401/);
  assert.match(src, /createAdminClient\(\)[\s\S]*?rpc\('papic_accept_ugc_terms', \{\s*p_guest_id: session\.guest_id,/);
});

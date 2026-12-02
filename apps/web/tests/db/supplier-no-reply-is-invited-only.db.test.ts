/**
 * 🔑 ONE "NO REPLY", EVERYWHERE — THE SUPPLIER'S VIEW TOO (migration supplier_no_reply_counts_invited_guests_only;
 * owner 2026-12-02: "yes, invited guests only everywhere", and "add it after the dashboard is live").
 *
 * A supplier reads the couple's "No reply" as `get_vendor_event_brief` › pax.pending. It counted every unanswered row —
 * a guest the couple had not invited yet, and the couple themselves. It now counts what the couple's dashboard counts
 * (`awaitsReply`): invited, not answered.
 *
 * 🛡 Sabotage: drop `AND g.invitation_sent_at IS NOT NULL` from the migration → the first assert is red (3, not 1).
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let eventId = '';
let supplier = '';

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  return (await db.query<{ v: T }>(sql, params)).rows[0]!.v;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  const couple = await one<string>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ('snr-c@t.test', '{"account_type":"customer"}') RETURNING id AS v`);
  supplier = await one<string>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ('snr-s@t.test', '{"account_type":"customer"}') RETURNING id AS v`);
  const vpid = await one<string>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'Quiet Co', 'Manila', ARRAY['catering']::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS v`,
    [supplier],
  );
  eventId = await one<string>(`INSERT INTO public.events (display_name, event_type, event_date) VALUES ('No Reply', 'birthday', '2099-06-06') RETURNING event_id AS v`);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [eventId, couple]);
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id)
     VALUES ($1, 'catering', 'Quiet Co', 'contracted', $2)`,
    [eventId, vpid],
  );
  // [first name, rsvp, invited?, role]
  const rows: [string, string, boolean, string][] = [
    ['Ana', 'pending', true, 'guest'], // invited, silent — the ONE "No reply"
    ['Ben', 'pending', false, 'guest'], // never invited — "to invite", NOT "No reply"
    ['Cy', 'pending', false, 'guest'], // never invited — "to invite", NOT "No reply"
    ['Bea', 'pending', true, 'celebrant'], // the one the day is for is never asked
    ['Di', 'attending', true, 'guest'],
    ['Ed', 'declined', false, 'guest'],
  ];
  for (const [first, rsvp, invited, role] of rows) {
    await db.query(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status, role, invitation_sent_at)
       VALUES ($1, $2, 'Cruz', 'both', 'friends', $3::public.rsvp_status, $4::public.guest_role, $5)`,
      [eventId, first, rsvp, role, invited ? '2026-11-01T00:00:00Z' : null],
    );
  }
});

after(async () => {
  await replay?.db.close();
});

type Pax = { invited: number; attending: number; maybe: number; pending: number; declined: number; to_invite: number };

async function briefPax(): Promise<Pax> {
  await setAuthUid(db, supplier);
  try {
    return (await db.query<{ r: { pax: Pax } }>(`SELECT public.get_vendor_event_brief($1) AS r`, [eventId])).rows[0]!.r.pax;
  } finally {
    await setAuthUid(db, null);
  }
}

test('an uninvited guest is not "No reply" to the supplier — only an invited one who has not answered', async () => {
  const pax = await briefPax();
  assert.equal(pax.pending, 1, 'the brief\'s "No reply" counts guests never invited, or the couple');
  assert.equal(pax.to_invite, 2, 'the guests still to invite are not handed as their own count');
  assert.deepEqual([pax.invited, pax.attending, pax.declined], [6, 1, 1], 'the other counts moved');
});

test('sending the invitation makes a silent guest "No reply"', async () => {
  await db.query(`UPDATE public.guests SET invitation_sent_at = NOW() WHERE event_id = $1 AND first_name = 'Ben'`, [eventId]);
  const sent = await briefPax();
  assert.deepEqual([sent.pending, sent.to_invite], [2, 1], 'a send moves a guest from "to invite" to "No reply"');
  await db.query(`UPDATE public.guests SET rsvp_status = 'attending' WHERE event_id = $1 AND first_name = 'Ben'`, [eventId]);
  assert.equal((await briefPax()).pending, 1, 'an answer leaves "No reply"');
});

/**
 * THE SUPPLIER LIST FOLLOWS THE PAGE'S STAGE (coordinator, 1 Jan 2027): until the booking fee is settled, a supplier booked as
 * the event's place keeps its row and its name comes with the exact place. The categories are the app's own `PLACE_CATEGORIES`.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { redactBriefForStage } from '../../lib/event-access-stage';
import { PLACE_CATEGORIES } from '../../lib/event-venues';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
type Row = { vendor_name: string | null; category: string };
type Brief = { vendor_roster?: Row[]; withheld?: string[] };
const ids = { event: '', bare: '', photo: '', photoUid: '', hall: '', hallUid: '' };

const one = async (sql: string, params: unknown[]) => Object.values((await db.query<Record<string, string>>(sql, params)).rows[0]!)[0]!;
const user = (email: string) => one(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}') RETURNING id`, [email]);
const shop = (uid: string, name: string, service: string) =>
  one(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY[$3]::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id`,
    [uid, name, service],
  );
const book = (event: string, name: string, category: string, shopId: string | null = null) =>
  one(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id)
     VALUES ($1, $2::public.vendor_category, $3, 'contracted', $4) RETURNING vendor_id`,
    [event, category, name, shopId],
  );
const event = (place: string | null) =>
  one(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, venue_name, region)
     VALUES ('Lab pair', 'birthday', '2027-09-09', 'day', $1, 'NCR') RETURNING event_id`,
    [place],
  );
async function fee(eventId: string, shopId: string, booking: string, status: string): Promise<void> {
  await db.query(`DELETE FROM public.booking_fee_charges WHERE event_id = $1 AND vendor_profile_id = $2`, [eventId, shopId]);
  await db.query(`INSERT INTO public.booking_fee_ledger (vendor_profile_id, event_id) VALUES ($1, $2) ON CONFLICT (vendor_profile_id, event_id) DO NOTHING`, [shopId, eventId]);
  await db.query(
    `INSERT INTO public.booking_fee_charges (ledger_id, event_vendor_id, vendor_profile_id, event_id, proposal_amount_centavos, computed_fee_centavos,
       amount_charged_centavos, schedule_version, status, source)
     SELECT ledger_id, $3, $1, $2, 1000000, 50000, 50000, 'test', $4, 'lock' FROM public.booking_fee_ledger WHERE vendor_profile_id = $1 AND event_id = $2`,
    [shopId, eventId, booking, status],
  );
}
const enforce = (on: boolean | null) => db.query(`UPDATE public.platform_settings SET booking_fee_minting_live = TRUE, fee_unlocks_event_enforced = $1 WHERE id = 1`, [on]);
async function briefAs(uid: string, eventId: string): Promise<Brief> {
  await setAuthUid(db, uid);
  const r = await db.query<{ b: Brief }>(`SELECT public.get_vendor_event_brief($1) AS b`, [eventId]);
  return r.rows[0]!.b;
}
const names = (b: Brief) => Object.fromEntries(b.vendor_roster!.map((r) => [r.category, r.vendor_name]));

const OTHERS = { venue: 'Lake House', religious_venue: 'Old Chapel', church_fees: 'Chapel Office', catering: 'Lab Kitchen' };
let photoBooking = '';
let hallBooking = '';
let bareBooking = '';

before(async () => {
  db = (await createReplayedDb()).db;
  ids.photoUid = await user('photo@list.test');
  ids.hallUid = await user('hall@list.test');
  ids.photo = await shop(ids.photoUid, 'Lab Photo', 'photography');
  ids.hall = await shop(ids.hallUid, 'Lake House', 'venue');
  ids.event = await event('Lake House');
  ids.bare = await event(null);
  photoBooking = await book(ids.event, 'Lab Photo', 'photographer', ids.photo);
  hallBooking = await book(ids.event, OTHERS.venue, 'venue', ids.hall);
  for (const c of ['religious_venue', 'church_fees', 'catering'] as const) await book(ids.event, OTHERS[c], c);
  bareBooking = await book(ids.bare, 'Lab Photo', 'photographer', ids.photo);
  await book(ids.bare, 'Lake House', 'venue');
});
after(async () => {
  await setAuthUid(db, null);
  await db?.close();
});

test('the switch off: every row has its name and nothing is withheld', async () => {
  await enforce(null);
  await fee(ids.event, ids.photo, photoBooking, 'pending');
  const b = await briefAs(ids.photoUid, ids.event);
  assert.deepEqual(names(b), OTHERS);
  assert.ok(!('withheld' in b));
});

test('a fee that is due: the place’s rows stay without a name, every other supplier keeps its own', async () => {
  await enforce(null);
  await fee(ids.event, ids.photo, photoBooking, 'pending');
  const full = await briefAs(ids.photoUid, ids.event);
  await enforce(true);
  const b = await briefAs(ids.photoUid, ids.event);
  assert.deepEqual(names(b), { venue: null, religious_venue: null, church_fees: null, catering: 'Lab Kitchen' });
  assert.equal(b.withheld![0], 'venue');
  // The page's rule on the whole brief gives the same list, in the same order: one rule on both sides.
  const page = redactBriefForStage(full as Parameters<typeof redactBriefForStage>[0], 'booked_fee_due');
  assert.deepEqual(b.vendor_roster, page.brief.vendor_roster);
  assert.deepEqual(b.withheld, page.withheld);
  // Exactly the app's categories, not one more.
  assert.deepEqual(Object.entries(names(b)).filter(([, n]) => n === null).map(([c]) => c).sort(), [...PLACE_CATEGORIES].sort());
});

test('a settled or waived fee: the names are there', async () => {
  await enforce(true);
  for (const status of ['paid', 'waived_launch', 'waived_import']) {
    await fee(ids.event, ids.photo, photoBooking, status);
    const b = await briefAs(ids.photoUid, ids.event);
    assert.deepEqual(names(b), OTHERS, status);
    assert.ok(!(b.withheld ?? []).includes('venue'), status);
  }
});

test('the hall itself is not in its own list, and reads the others by the same rule', async () => {
  await enforce(true);
  await fee(ids.event, ids.hall, hallBooking, 'pending');
  assert.deepEqual(names(await briefAs(ids.hallUid, ids.event)), { religious_venue: null, church_fees: null, catering: 'Lab Kitchen', photographer: 'Lab Photo' });
});

test('no typed place: the booked one alone is said as withheld', async () => {
  await enforce(true);
  await fee(ids.bare, ids.photo, bareBooking, 'pending');
  const b = await briefAs(ids.photoUid, ids.bare);
  assert.deepEqual(names(b), { venue: null });
  assert.ok(b.withheld!.includes('venue'));
});

/**
 * 🎉 A PER-HEAD SERVICE COUNTS ONLY THE GUESTS GOING TO THE PARTS IT SERVES — the SQL half (owner 30 Nov 2026,
 * "Yes, follow parts"; migration 20271370951016). Against the replayed migrations, on one test event:
 *   · BEFORE a rule names a part, a caterer counts every attending guest (the readers' number, the quote's number);
 *   · AFTER it serves only Reception: a guest not invited to Reception, or who answered no to it, drops out of the
 *     readers' count, the quote's count (`quote_guest_count`) and the supplier's tile — the SAME number everywhere;
 *   · a guest who has not replied to the part counts as invited (an attending guest with no row for it counts);
 *   · a part that left the invitation narrows nothing; a rule with no part is exactly today's;
 *   · the supplier is handed the part's NAME and numbers, never a guest; the couple's roster carries ids only;
 *   · a chapter answer changing re-follows the quote (the statement triggers exist);
 *   · no price field is anywhere in the migration.
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let eventId = '';
let couple = '';
const shop: Record<string, { uid: string; vpid: string; booking: string }> = {};
const g: Record<string, string> = {};
let kids = '';

type Json = Record<string, unknown>;

async function newUser(email: string): Promise<string> {
  return (
    await db.query<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
      [email],
    )
  ).rows[0]!.id;
}

/** A shop, one service card (per head or flat), and a booking of it on the event in `status`. */
async function supplier(key: string, category: string, basis: 'per_pax' | 'fixed', status: string): Promise<void> {
  const uid = await newUser(`${key}@whocounts.test`);
  const vpid = (
    await db.query<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY[$3]::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS v`,
      [uid, `${key} Co`, category],
    )
  ).rows[0]!.v;
  const card = (
    await db.query<{ s: string }>(
      `INSERT INTO public.vendor_services (vendor_profile_id, category, starting_price_php, pricing_basis, per_pax_price_php, min_pax, is_active)
       VALUES ($1, $2, 1000, $3, $4, $5, FALSE) RETURNING vendor_service_id AS s`,
      [vpid, category, basis, basis === 'per_pax' ? 1000 : null, basis === 'per_pax' ? 1 : null],
    )
  ).rows[0]!.s;
  const booking = (
    await db.query<{ b: string }>(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, service_id)
       VALUES ($1, $2::public.vendor_category, $3, $4::public.vendor_status, $5, $6) RETURNING vendor_id AS b`,
      [eventId, category, `${key} Co`, status, vpid, card],
    )
  ).rows[0]!.b;
  shop[key] = { uid, vpid, booking };
}

async function guest(first: string, role: string, rsvp = 'attending'): Promise<string> {
  const id = (
    await db.query<{ guest_id: string }>(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, rsvp_status, role)
       VALUES ($1, $2, 'Santos', 'both', 'friends', $3::public.rsvp_status, $4::public.guest_role) RETURNING guest_id`,
      [eventId, first, rsvp, role],
    )
  ).rows[0]!.guest_id;
  g[first] = id;
  return id;
}

async function asPostgres(): Promise<void> {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null);
}
async function asSignedIn(uid: string): Promise<void> {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec('SET ROLE authenticated');
}
async function asSupplier(uid: string): Promise<void> {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, uid);
}

async function call(fn: string): Promise<Json | null> {
  return (await db.query<{ r: Json | null }>(`SELECT public.${fn}($1) AS r`, [eventId])).rows[0]!.r;
}

/** What one supplier is told: the brief's attending number and the breakdown. */
async function told(key: string): Promise<{ brief: number; why: Json | null; briefRaw: Json }> {
  await asSupplier(shop[key]!.uid);
  const brief = (await call('get_vendor_event_brief'))!;
  const why = await call('get_vendor_headcount_rule');
  await asPostgres();
  return { brief: Number((brief.pax as Json).attending), why, briefRaw: brief };
}

/** The couple's own view of every per-head service. */
async function coupleSees(): Promise<{ services: Json[]; groups: Json[]; roster: Json[] }> {
  await asSignedIn(couple);
  const r = (await call('get_event_service_counts')) as { services: Json[]; groups: Json[]; roster: Json[] };
  await asPostgres();
  return r;
}

async function setRule(key: string, mode: string, roles: string[], groups: string[]): Promise<void> {
  await asSignedIn(couple);
  await db.query(
    `INSERT INTO public.event_vendor_count_rules (event_vendor_id, event_id, mode, roles, group_ids)
     VALUES ($1, $2, $3, $4::public.guest_role[], $5::uuid[])
     ON CONFLICT (event_vendor_id) DO UPDATE SET mode = EXCLUDED.mode, roles = EXCLUDED.roles, group_ids = EXCLUDED.group_ids`,
    [shop[key]!.booking, eventId, mode, `{${roles.join(',')}}`, `{${groups.join(',')}}`],
  );
  await asPostgres();
}

async function tick(guestId: string, key: string): Promise<void> {
  await asSignedIn(couple);
  await db.query(`INSERT INTO public.guest_not_counted_for (guest_id, event_vendor_id) VALUES ($1, $2)`, [guestId, shop[key]!.booking]);
  await asPostgres();
}


const part: Record<string, string> = {};

async function chapter(label: string, hour: number, onInvitation: boolean): Promise<void> {
  part[label] = (
    await db.query<{ block_id: string }>(
      `INSERT INTO public.event_schedule_blocks (event_id, label, start_at, on_invitation)
       VALUES ($1, $2, make_timestamptz(2099, 6, 6, $3, 0, 0, 'UTC'), $4) RETURNING block_id`,
      [eventId, label, hour, onInvitation],
    )
  ).rows[0]!.block_id;
}

async function chaptersRule(key: string, ids: string[]): Promise<void> {
  await asSignedIn(couple);
  await db.query(
    `INSERT INTO public.event_vendor_count_rules (event_vendor_id, event_id, mode, chapter_ids)
     VALUES ($1, $2, 'all', $3::uuid[])
     ON CONFLICT (event_vendor_id) DO UPDATE SET mode = 'all', chapter_ids = EXCLUDED.chapter_ids`,
    [shop[key]!.booking, eventId, `{${ids.join(',')}}`],
  );
  await asPostgres();
}

async function quoteCount(key: string): Promise<number> {
  return (await db.query<{ n: number }>(`SELECT public.quote_guest_count($1, $2) AS n`, [eventId, shop[key]!.booking])).rows[0]!.n;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  couple = await newUser('couple@thepartscount.test');
  eventId = (
    await db.query<{ event_id: string }>(
      `INSERT INTO public.events (display_name, event_type, event_date) VALUES ('Parts count', 'birthday', '2099-06-06') RETURNING event_id`,
    )
  ).rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [eventId, couple]);
  await supplier('juan', 'catering', 'per_pax', 'contracted');
  for (const n of ['Ana', 'Ben', 'Cris', 'Dina', 'Eli']) await guest(n, 'guest');
  await guest('Late', 'guest', 'pending'); // not attending — never counted
  await chapter('Ceremony', 14, true);
  await chapter('Reception', 18, true);
  await chapter('Brunch', 9, false); // not on the invitation
  // Ben answered NO to the Reception; Cris is not invited to it; Dina has no answer for it (counts as invited).
  // Answers, written the way a reply writes them (the guests replied before the chapters joined the invitation, so no rows yet).
  await db.query(`INSERT INTO public.guest_chapter_replies (guest_id, block_id, event_id, attending) VALUES ($1, $2, $3, FALSE), ($4, $2, $3, TRUE)`, [g.Ben, part.Reception, eventId, g.Ana]);
  await db.query(`INSERT INTO public.guest_chapter_not_invited (guest_id, block_id) VALUES ($1, $2)`, [g.Cris, part.Reception]);
});
after(async () => {
  await asPostgres();
  await db?.close();
});
beforeEach(asPostgres);

test('BEFORE: no part named — the caterer counts all 5 attending, the readers and the quote agree', async () => {
  const t = await told('juan');
  assert.equal(t.brief, 5);
  assert.equal(await quoteCount('juan'), 5);
  assert.deepEqual(t.why?.chapters, []);
});

test('AFTER: serves only the Reception — Ben (said no) and Cris (not invited) drop out; Dina (no answer) stays', async () => {
  await chaptersRule('juan', [part.Reception!]);
  const t = await told('juan');
  // Ana (yes), Dina (not replied: counts as invited), Eli (yes) → 3; Ben said no, Cris is not invited → 2 outside the rule.
  assert.equal(t.brief, 3, 'the readers');
  assert.equal(await quoteCount('juan'), 3, 'the quote follows the SAME number');
  assert.deepEqual(
    { attending: t.why?.attending, outside_rule: t.why?.outside_rule, counted: t.why?.counted },
    { attending: 5, outside_rule: 2, counted: 3 },
  );
  console.log('# before 5 · after 3 (Reception only) — quote count 5 → 3');
});

test('the supplier is told the part NAMES and numbers — never a guest', async () => {
  const t = await told('juan');
  assert.deepEqual(t.why?.chapters, ['Reception']);
  assert.doesNotMatch(JSON.stringify(t.why), /Ana|Ben|Cris|Dina|Eli|guest_id/);
});

test('the couple’s read: the part is on the rule, the roster says which parts each attending guest counts for (ids only)', async () => {
  const c = await coupleSees();
  const svc = c.services.find((s) => s.id === shop.juan!.booking)!;
  assert.deepEqual(svc.chapter_ids, [part.Reception]);
  const roster = c.roster as { c: string[] }[];
  assert.equal(roster.length, 5);
  assert.equal(roster.filter((r) => r.c.includes(part.Reception!)).length, 3, 'three attending guests count for the Reception');
  const chapters = (c as unknown as { chapters: { id: string }[] }).chapters.map((x) => x.id);
  assert.ok(chapters.includes(part.Ceremony!) && chapters.includes(part.Reception!) && !chapters.includes(part.Brunch!), 'only invitation chapters are offered');
});

test('Ceremony + Reception: a guest counts when invited to EITHER and not a no on every invited one', async () => {
  await chaptersRule('juan', [part.Ceremony!, part.Reception!]);
  // Ben said no to the Reception but yes to the Ceremony → counts; Cris is off the Reception but on the Ceremony → counts.
  assert.equal((await told('juan')).brief, 5);
  await db.query(`UPDATE public.guest_chapter_replies SET attending = FALSE WHERE guest_id = $1 AND block_id = $2`, [g.Ben, part.Ceremony]);
  assert.equal((await told('juan')).brief, 4, 'Ben said no to both parts');
  assert.equal(await quoteCount('juan'), 4);
});

test('a part that is not on the invitation is dropped from the rule; none left narrows nothing', async () => {
  await chaptersRule('juan', [part.Brunch!]);
  const rule = (await db.query<{ chapter_ids: string[] }>(`SELECT chapter_ids FROM public.event_vendor_count_rules WHERE event_vendor_id = $1`, [shop.juan!.booking])).rows[0]!;
  assert.deepEqual(rule.chapter_ids, [], 'the shape trigger keeps only invitation chapters');
  assert.equal((await told('juan')).brief, 5);
});

test('a chapter answer re-follows the quote, and the migration touches no price', async () => {
  const trg = (await db.query<{ tgname: string }>(`SELECT tgname FROM pg_trigger WHERE tgname LIKE 'guest_chapter_%move_the_quote%' AND NOT tgisinternal`)).rows.map((r) => r.tgname);
  assert.ok(trg.includes('guest_chapter_replies_move_the_quote_upd') && trg.includes('guest_chapter_not_invited_move_the_quote_ins'));
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const sql = readFileSync(join(__dirname, '..', '..', '..', '..', 'supabase', 'migrations', '20271370951016_a_supplier_counts_the_parts_it_serves.sql'), 'utf8').replace(/^\s*--.*$/gm, '');
  assert.doesNotMatch(sql, /centavos|price_php|total_cost|amount/i, 'a price field is in the migration');
});

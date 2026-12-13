/**
 * HOSTS, CLAIMS AND QUOTE STATUS ARE HELD IN SQL — migration 20271384396618 (security register 11 Dec 2026: H3, H7, H10).
 *
 * Every write here runs as a REAL `authenticated` session (SET ROLE + JWT sub), never the replay's superuser, and every
 * refusal is checked by the value afterwards as well as by the error. Each rule also has its shipped path proven open.
 *
 *   H3 · generate_event_connections — only the event's hosts; a signed-in caller is always the creator.
 *        vendor_completed_events — the public columns only; the event id is not readable by a browser role.
 *   H7 · people — a browser role never sets or changes claimed_by_user_id or email; the definer claim path still claims.
 *   H10 · vendor_proposals — the supplier's own update leaves a quote at draft or sent, never accepted.
 *
 * Run: pnpm --filter @setnayan/web exec tsx --test tests/db/hosts-claims-and-quote-status-are-held-in-sql.db.test.ts
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});
beforeEach(reset);

async function setClaimRole(role: string | null): Promise<void> {
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role ?? '']);
}
async function reset(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await setClaimRole(null).catch(() => {});
}
async function as<T>(uid: string, fn: () => Promise<T>, role = 'authenticated'): Promise<T> {
  await setAuthUid(db, uid);
  await setClaimRole(role);
  await db.exec(`SET ROLE ${role}`);
  try {
    return await fn();
  } finally {
    await reset();
  }
}
async function attempt(uid: string, fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await as(uid, fn);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}
const one = async <T>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0]!;

let seq = 0;
const uniq = () => `hc-${++seq}`;
async function newUser(email = `${uniq()}@test.local`): Promise<string> {
  return (
    await one<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
      [email],
    )
  ).id;
}
async function personOf(uid: string): Promise<string> {
  return (await one<{ p: string }>(`SELECT person_id AS p FROM public.people WHERE claimed_by_user_id = $1`, [uid])).p;
}
async function guest(eventId: string, role: string, personId: string | null, email: string | null = null): Promise<string> {
  const g = (
    await one<{ g: string }>(
      `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, role, email)
       VALUES ($1, $2, 'Test', 'both', 'family', $3::public.guest_role, $4) RETURNING guest_id AS g`,
      [eventId, uniq(), role, email],
    )
  ).g;
  if (personId) await db.query(`UPDATE public.guests SET person_id = $2 WHERE guest_id = $1`, [g, personId]);
  return g;
}

// ── H3 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function weddingWorld() {
  const host = await newUser();
  const stranger = await newUser();
  const eventId = (
    await one<{ e: string }>(
      `INSERT INTO public.events (display_name, event_type, ceremony_type) VALUES ('Wedding', 'wedding', 'civil') RETURNING event_id AS e`,
    )
  ).e;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [eventId, host]);
  const [bride, groom, ninong] = [await newUser(), await newUser(), await newUser()];
  await guest(eventId, 'bride', await personOf(bride));
  await guest(eventId, 'groom', await personOf(groom));
  const sponsor = await guest(eventId, 'principal_sponsor', await personOf(ninong));
  await db.query(`UPDATE public.guests SET rsvp_status = 'attending' WHERE guest_id = $1`, [sponsor]);
  return { host, stranger, eventId };
}
const edges = async (eventId: string) =>
  (
    await db.query<{ created_by_user_id: string | null }>(
      `SELECT created_by_user_id FROM public.person_connections WHERE created_by_event_id = $1`,
      [eventId],
    )
  ).rows;

test('H3 · a signed-in stranger cannot generate another wedding’s connections', async () => {
  const w = await weddingWorld();
  const err = await attempt(w.stranger, () => db.query(`SELECT public.generate_event_connections($1, $2)`, [w.eventId, w.stranger]));
  assert.ok(err, 'a stranger ran generate_event_connections on someone else’s wedding');
  assert.match(err!, /only the event's hosts/);
  assert.equal((await edges(w.eventId)).length, 0, 'the refused call still wrote edges');
});

test('H3 · the host still generates the edges, and is the creator whatever p_creator says', async () => {
  const w = await weddingWorld();
  const n = await as(w.host, () =>
    db.query<{ n: number }>(`SELECT public.generate_event_connections($1, $2) AS n`, [w.eventId, w.stranger]),
  );
  assert.ok(n.rows[0]!.n >= 1, 'the host’s call made no edge — the proof below would be vacuous');
  const rows = await edges(w.eventId);
  assert.ok(rows.length >= 1);
  assert.ok(rows.every((r) => r.created_by_user_id === w.host), `an edge was stamped with a passed-in creator: ${JSON.stringify(rows)}`);
});

test('H3 · the service role (no auth.uid) is unchanged', async () => {
  const w = await weddingWorld();
  await db.exec(`SET ROLE service_role`);
  try {
    const r = await db.query<{ n: number }>(`SELECT public.generate_event_connections($1, NULL) AS n`, [w.eventId]);
    assert.ok(r.rows[0]!.n >= 1);
  } finally {
    await reset();
  }
});

test('H3 · vendor_completed_events: a browser role reads the shown columns, never the event id', async () => {
  const u = await newUser();
  for (const role of ['anon', 'authenticated']) {
    const ok = await as(
      u,
      () => db.query(`SELECT vendor_profile_id, event_type, event_date, completed_at FROM public.vendor_completed_events LIMIT 1`),
      role,
    ).then(() => null, (e: Error) => e.message);
    assert.equal(ok, null, `${role} lost the public track-record columns: ${ok}`);
    for (const col of ['event_id', 'vendor_id']) {
      const err = await as(u, () => db.query(`SELECT ${col} FROM public.vendor_completed_events LIMIT 1`), role).then(
        () => null,
        (e: Error) => e.message,
      );
      assert.match(String(err), /permission denied/, `${role} can read vendor_completed_events.${col}`);
    }
  }
  await db.exec(`SET ROLE service_role`);
  try {
    await db.query(`SELECT event_id, vendor_id FROM public.vendor_completed_events LIMIT 1`);
  } finally {
    await reset();
  }
});

// ── H7 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function unclaimedPersonCreatedBy(creator: string, email: string): Promise<string> {
  return (
    await one<{ p: string }>(
      `INSERT INTO public.people (display_name, email, created_by_user_id) VALUES ('Someone', $1, $2) RETURNING person_id AS p`,
      [email, creator],
    )
  ).p;
}
const personRow = (p: string) =>
  one<{ claimed_by_user_id: string | null; email: string | null }>(
    `SELECT claimed_by_user_id, email FROM public.people WHERE person_id = $1`,
    [p],
  );

test('H7 · the row’s creator cannot claim a person carrying someone else’s email', async () => {
  const creator = await newUser();
  const p = await unclaimedPersonCreatedBy(creator, `${uniq()}@someone-else.test`);
  // Positive control: the creator can see and write the row (so a refusal below is the guard, not RLS).
  const seen = await as(creator, () => db.query(`SELECT 1 FROM public.people WHERE person_id = $1`, [p]));
  assert.equal(seen.rows.length, 1, 'the creator cannot see the row — the probe would prove nothing');

  const err = await attempt(creator, () =>
    db.query(`UPDATE public.people SET claimed_by_user_id = $2 WHERE person_id = $1`, [p, creator]),
  );
  assert.match(String(err), /set only by the server/);
  assert.equal((await personRow(p)).claimed_by_user_id, null);
});

test('H7 · the creator cannot rewrite the email, and a browser insert carries neither claim nor email', async () => {
  const creator = await newUser();
  const email = `${uniq()}@kept.test`;
  const p = await unclaimedPersonCreatedBy(creator, email);
  const e1 = await attempt(creator, () => db.query(`UPDATE public.people SET email = 'other@x.test' WHERE person_id = $1`, [p]));
  assert.match(String(e1), /set only by the server/);
  assert.equal((await personRow(p)).email, email);

  const e2 = await attempt(creator, () =>
    db.query(`INSERT INTO public.people (display_name, claimed_by_user_id, created_by_user_id) VALUES ('Me', $1, $1)`, [creator]),
  );
  assert.ok(e2, 'a browser insert claimed a person');
  const e3 = await attempt(creator, () =>
    db.query(`INSERT INTO public.people (display_name, email, created_by_user_id) VALUES ('Me', 'victim@x.test', $1)`, [creator]),
  );
  assert.ok(e3, 'a browser insert set a person’s email');
});

test('H7 · the creator’s ordinary edit still lands (life-flash in_memoriam)', async () => {
  const creator = await newUser();
  const p = await unclaimedPersonCreatedBy(creator, `${uniq()}@memory.test`);
  const r = await as(creator, () =>
    db.query(`UPDATE public.people SET in_memoriam = TRUE WHERE person_id = $1 AND created_by_user_id = $2`, [p, creator]),
  );
  assert.equal(r.affectedRows, 1);
});

test('H7 · signing up still claims the waiting person (the definer path)', async () => {
  const creator = await newUser();
  const email = `${uniq()}@waiting.test`;
  const p = await unclaimedPersonCreatedBy(creator, email);
  const newcomer = await newUser(email);
  assert.equal((await personRow(p)).claimed_by_user_id, newcomer, 'the sign-up claim no longer reaches the waiting person');
});

// ── H10 ────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function quoteWorld() {
  const supplier = await newUser();
  const shop = (
    await one<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at)
       VALUES ($1, $2, 'Manila', ARRAY['photography']::text[], 'verified', NOW()) RETURNING vendor_profile_id AS v`,
      [supplier, `Shop ${uniq()}`],
    )
  ).v;
  const eventId = (
    await one<{ e: string }>(`INSERT INTO public.events (display_name, event_type) VALUES ('Party', 'birthday') RETURNING event_id AS e`)
  ).e;
  const proposal = (
    await one<{ p: string }>(
      `INSERT INTO public.vendor_proposals (vendor_profile_id, event_id, title, total_centavos, status)
       VALUES ($1, $2, 'Coverage', 100, 'draft') RETURNING proposal_id AS p`,
      [shop, eventId],
    )
  ).p;
  return { supplier, shop, proposal };
}
const quoteStatus = async (p: string) =>
  (await one<{ s: string }>(`SELECT status AS s FROM public.vendor_proposals WHERE proposal_id = $1`, [p])).s;

test('H10 · a supplier cannot accept its own quote', async () => {
  const q = await quoteWorld();
  const err = await attempt(q.supplier, () =>
    db.query(`UPDATE public.vendor_proposals SET status = 'accepted', total_centavos = 1 WHERE proposal_id = $1`, [q.proposal]),
  );
  assert.match(String(err), /accepted, declined or closed only through its own flow/);
  assert.equal(await quoteStatus(q.proposal), 'draft');
});

test('H10 · the supplier still sends its draft (draft → sent)', async () => {
  const q = await quoteWorld();
  const r = await as(q.supplier, () =>
    db.query(`UPDATE public.vendor_proposals SET status = 'sent', sent_at = NOW(), valid_until = CURRENT_DATE + 30 WHERE proposal_id = $1`, [q.proposal]),
  );
  assert.equal(r.affectedRows, 1);
  assert.equal(await quoteStatus(q.proposal), 'sent');
});

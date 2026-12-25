/**
 * A BOOKED QR IS ISSUED WAITING, AND THE SCAN COMPLETES IT (migration 20271403082714).
 *
 * Three steps, one writer each: the shop's session issues a waiting code, the customer's scan claims it
 * (`vendor_claim_locked_qr`), the shop's session voids a waiting one (`vendor_void_locked_qr`). Who brought a booking,
 * the partner figures and the first-client rule all read the claim, so these tests hold the three steps apart and hold
 * the readers' answers still. Every refusal is paired with the legitimate write that must keep working.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';
import { stripComments } from '@/lib/strip-comments';

let db: PGlite;
let n = 0;
let shopUid = '';
let coupleUid = '';
let shop = '';

const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

const one = async <T>(sql: string, args: unknown[] = []): Promise<T> => (await db.query<T>(sql, args)).rows[0]!;

async function newUser(tag: string, at = ago(900)): Promise<string> {
  const { id } = await one<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`${tag}-${++n}@waiting.test`],
  );
  await db.query(`UPDATE auth.users SET created_at = $2 WHERE id = $1`, [id, at]);
  return id;
}

async function newEvent(couple: string, at: string): Promise<string> {
  const { event_id } = await one<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, created_at) VALUES ($1, 'birthday', $2) RETURNING event_id`,
    [`Waiting ${++n}`, at],
  );
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event_id, couple]);
  return event_id;
}

async function booking(eventId: string, source: string, at: string): Promise<string> {
  return (
    await one<{ vendor_id: string }>(
      `INSERT INTO public.event_vendors (event_id, marketplace_vendor_id, category, vendor_name, status, source, created_at)
       VALUES ($1, $2, 'catering', 'Kusina', 'considering', $3, $4) RETURNING vendor_id`,
      [eventId, shop, source, at],
    )
  ).vendor_id;
}

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  shopUid = await newUser('shop');
  coupleUid = await newUser('couple');
  shop = (
    await one<{ id: string }>(
      `INSERT INTO public.vendor_profiles
         (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility, created_at)
       VALUES ($1, 'Kusina', 'Manila', ARRAY['catering']::text[], 'verified', $2, 'verified', $2)
       RETURNING vendor_profile_id AS id`,
      [shopUid, ago(1000)],
    )
  ).id;
});
after(async () => {
  await db?.close();
});

async function as<T>(uid: string, run: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.exec('SET ROLE authenticated');
  try {
    return await run();
  } finally {
    await db.exec('RESET ROLE').catch(() => {});
    await setAuthUid(db, null);
  }
}

/** The columns the shop's form sends, read from the page's own insert. */
function formColumns(): string[] {
  const src = stripComments(readFileSync(new URL('../../app/vendor-dashboard/invite/actions.ts', import.meta.url), 'utf8'));
  const from = src.indexOf(".from('vendor_locked_qr_tokens')");
  const open = src.indexOf('.insert({', from);
  assert.ok(from > 0 && open > from, 'the issue is not where this test expects it');
  const body = src.slice(open + 9, src.indexOf('})', open));
  return [...body.matchAll(/^\s*([a-z0-9_]+)[:,]/gm)].map((m) => m[1]!);
}

const issue = () =>
  one<{ token: string; status: string; id: string }>(
    `INSERT INTO public.vendor_locked_qr_tokens
       (vendor_profile_id, created_by_user_id, client_name, event_type, category, vendor_service_id, vendor_service_ids,
        service_description, event_date, total_php, initial_paid_php, schedule_json, proof_r2_key, remembrance_r2_key,
        source_contract_id, block_id, quote_line_items)
     VALUES ($1, $2, 'Ana', 'birthday', 'catering', NULL, '[]', 'Buffet', $3, 1000, 100, '[]', 'r2://x/y', NULL, NULL, NULL, NULL)
     RETURNING token, status, id::text`,
    [shop, shopUid, new Date(Date.now() + 200 * DAY).toISOString().slice(0, 10)],
  );

test('1 · the shop issues a code with everything its form sends, and it starts waiting', async () => {
  const cols = formColumns();
  assert.ok(cols.length >= 17, `read only ${cols.length} columns from the form`);
  const held = (
    await db.query<{ c: string }>(
      `SELECT column_name AS c FROM information_schema.column_privileges
        WHERE table_name = 'vendor_locked_qr_tokens' AND grantee = 'authenticated' AND privilege_type = 'INSERT'`,
    )
  ).rows.map((r) => r.c);
  assert.deepEqual([...held].sort(), [...cols].sort(), 'the grant and the form name different columns');
  const t = await as(shopUid, issue);
  assert.equal(t.status, 'pending');
  assert.match(t.token, /^[0-9a-f]{32}$/);
});

test('2 · the code, its time and its claim are never part of an issue', async () => {
  for (const [col, value] of [
    ['status', 'claimed'],
    ['claimed_at', ago(1)],
    ['claimed_event_id', '11111111-1111-4111-8111-111111111111'],
    ['claimed_event_vendor_id', '11111111-1111-4111-8111-111111111111'],
    ['claimed_by_user_id', shopUid],
    ['created_at', ago(900)],
    ['voided_at', ago(1)],
    ['token', 'chosen-by-hand-00000000'],
  ] as const) {
    await assert.rejects(
      as(shopUid, () =>
        db.query(
          `INSERT INTO public.vendor_locked_qr_tokens (vendor_profile_id, created_by_user_id, category, ${col}) VALUES ($1, $2, 'catering', $3)`,
          [shop, shopUid, value],
        ),
      ),
      /permission denied/,
      col,
    );
  }
});

test('3 · a waiting code is voided and nothing else; the scan still claims one', async () => {
  const dead = await as(shopUid, issue);
  assert.equal((await as(shopUid, () => one<{ r: string }>(`SELECT public.vendor_void_locked_qr($1) AS r`, [dead.token]))).r, 'void');

  const live = await as(shopUid, issue);
  await assert.rejects(
    as(shopUid, () => db.query(`UPDATE public.vendor_locked_qr_tokens SET status = 'claimed' WHERE id = $1`, [live.id])),
    /row-level security/,
  );
  for (const set of [`created_at = now() - interval '9 years'`, `claimed_event_id = gen_random_uuid()`, `total_php = 1`]) {
    await assert.rejects(
      as(shopUid, () => db.query(`UPDATE public.vendor_locked_qr_tokens SET ${set} WHERE id = $1`, [live.id])),
      /permission denied/,
      set,
    );
  }
  await assert.rejects(
    as(shopUid, () => db.query(`DELETE FROM public.vendor_locked_qr_tokens WHERE id = $1`, [live.id])),
    /permission denied/,
  );

  const eventId = await newEvent(coupleUid, ago(5));
  const out = await as(coupleUid, () =>
    one<{ o: { status: string } }>(`SELECT public.vendor_claim_locked_qr($1, $2) AS o`, [live.token, eventId]),
  );
  assert.equal(out.o.status, 'ok', JSON.stringify(out.o));
  const row = await as(shopUid, () =>
    one<{ status: string; e: string; b: string | null; u: string; at: string | null }>(
      `SELECT status, claimed_event_id AS e, claimed_event_vendor_id AS b, claimed_by_user_id AS u, claimed_at::text AS at
         FROM public.vendor_locked_qr_tokens WHERE id = $1`,
      [live.id],
    ),
  );
  assert.deepEqual([row.status, row.e, row.u], ['claimed', eventId, coupleUid]);
  assert.ok(row.b && row.at, 'a claim names its booking and its time');
  assert.equal((await as(shopUid, () => one<{ r: string }>(`SELECT public.vendor_void_locked_qr($1) AS r`, [live.token]))).r, 'claimed');
});

test('4 · who brought a booking reads the scan: the answers for a client and a booking stand as they were made', async () => {
  // An account older than the code, brought to one event, and found on Setnayan for the next one.
  const couple = await newUser('older', ago(400));
  const first = await newEvent(couple, ago(59));
  await db.query(
    `INSERT INTO public.vendor_locked_qr_tokens (vendor_profile_id, created_by_user_id, category, status, claimed_event_id, created_at)
     VALUES ($1, $2, 'catering', 'claimed', $3, $4)`,
    [shop, shopUid, first, ago(60)],
  );
  await booking(first, 'vendor_locked_qr', ago(58));
  const later = await newEvent(couple, ago(20));
  const found = await booking(later, 'host_marketplace_search', ago(19));
  const answers = () =>
    one<{ fee: string; import: boolean }>(
      `SELECT public.booking_fee_attribution_for($1, $2) AS fee,
              public.shop_booking_is_import($1, $2, 'host_marketplace_search') AS import`,
      [shop, later],
    );
  const before = await answers();
  assert.equal(before.fee, 'sourced');

  await as(shopUid, () =>
    db.query(
      `INSERT INTO public.vendor_locked_qr_tokens (vendor_profile_id, created_by_user_id, category, status, claimed_event_id, claimed_event_vendor_id, created_at)
       VALUES ($1, $2, 'catering', 'claimed', $3, $4, $5)`,
      [shop, shopUid, first, found, ago(900)],
    ),
  ).catch(() => {});
  assert.deepEqual(await answers(), before);

  // The same row written by the server does move the answer, so the line above measures the door, not a dead reader.
  await db.query('BEGIN');
  try {
    await db.query(
      `INSERT INTO public.vendor_locked_qr_tokens (vendor_profile_id, created_by_user_id, category, status, claimed_event_id, created_at)
       VALUES ($1, $2, 'catering', 'claimed', $3, $4)`,
      [shop, shopUid, first, ago(900)],
    );
    assert.equal((await answers()).fee, 'import', 'the reader no longer reads the code’s time');
  } finally {
    await db.query('ROLLBACK');
  }
});

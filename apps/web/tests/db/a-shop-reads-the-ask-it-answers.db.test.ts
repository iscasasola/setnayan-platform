/**
 * A shop reads the ask it answers — and no other — against the replayed schema and its real rules.
 *
 * The checks around the supplier's yes read the couple's ask. The shop's own session reads no booking row, with no
 * error, so each of them found nothing to say. `readOwnAsk` is called here for real, the shop's session as
 * `authenticated` under RLS and the server's own access without it.
 *
 * Run from apps/web: pnpm exec tsx --test tests/db/a-shop-reads-the-ask-it-answers.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ASK_UNREAD, readOwnAsk } from '@/lib/own-ask';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
const F = { owner: '', other: '', agent: '', idle: '', shop: '', otherShop: '', card: '', otherCard: '', event: '', ask: '' };

async function as(uid: string | null): Promise<void> {
  await db.exec('RESET ROLE');
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [uid ? 'authenticated' : '']);
  if (uid) await db.exec('SET ROLE authenticated');
}

/** The part of the client this read uses, over the real database: `uid` is the signed-in person, null the server itself. */
function client(uid: string | null): SupabaseClient {
  const run = async <T>(sql: string, args: unknown[], shape: (rows: Record<string, unknown>[]) => T) => {
    await as(uid);
    try {
      return { data: shape((await db.query<Record<string, unknown>>(sql, args as never[])).rows), error: null };
    } catch (error) {
      return { data: null, error };
    } finally {
      await as(null);
    }
  };
  return {
    rpc: (fn: string) => run(`SELECT public.${fn}() AS id`, [], (rows) => rows.map((r) => r.id)),
    from: (table: string) => {
      let cols = '*';
      const where: string[] = [];
      const args: unknown[] = [];
      const q = {
        select: (c: string) => ((cols = c), q),
        eq: (c: string, v: unknown) => (args.push(v), where.push(`${c}::text = $${args.length}`), q),
        maybeSingle: () => run(`SELECT ${cols} FROM public.${table} WHERE ${where.join(' AND ')}`, args, (rows) => rows[0] ?? null),
      };
      return q;
    },
  } as unknown as SupabaseClient;
}

const id = async (sql: string, args: unknown[] = []) => Object.values((await db.query<Record<string, string>>(sql, args as never[])).rows[0]!)[0]!;
const ask = (uid: string) => readOwnAsk(client(uid), F.ask, client(null));

before(async () => {
  db = (await createReplayedDb()).db;
  await as(null);
  const user = (name: string) => id(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}'::jsonb) RETURNING id`, [`${name}@own-ask.test`]);
  F.owner = await user('owner');
  F.other = await user('other');
  F.agent = await user('agent');
  F.idle = await user('idle');
  const shop = (uid: string, name: string) => id(`INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, $2) RETURNING vendor_profile_id`, [uid, name]);
  F.shop = await shop(F.owner, 'Shop One');
  F.otherShop = await shop(F.other, 'Shop Two');
  await db.exec(`SET session_replication_role = replica`);
  const card = (of: string) => id(`INSERT INTO public.vendor_services (vendor_profile_id, title, category) VALUES ($1, 'Buffet', 'catering') RETURNING vendor_service_id`, [of]);
  F.card = await card(F.shop);
  F.otherCard = await card(F.otherShop);
  const member = (uid: string, of: string) =>
    id(
      `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1, $2, 'agent', 'account_manager')
       ON CONFLICT (vendor_profile_id, user_id) DO UPDATE SET role = 'agent', duty = 'account_manager' RETURNING vendor_team_member_id`,
      [of, uid],
    );
  const agent = await member(F.agent, F.shop);
  await member(F.idle, F.shop);
  const elsewhere = await member(F.other, F.otherShop);
  for (const [who, what] of [[agent, F.card], [elsewhere, F.otherCard]]) {
    await db.query(`INSERT INTO public.vendor_service_agents (vendor_team_member_id, vendor_service_id) VALUES ($1, $2)`, [who, what]);
  }
  F.event = await id(`INSERT INTO public.events (display_name, event_type) VALUES ('Lab event', 'birthday') RETURNING event_id`);
  F.ask = await id(
    `INSERT INTO public.event_vendors (event_id, vendor_name, category, status, marketplace_vendor_id, service_id) VALUES ($1, 'Shop One', 'catering', 'considering', $2, $3) RETURNING vendor_id`,
    [F.event, F.shop, F.card],
  );
  await db.exec(`SET session_replication_role = origin`);
});

after(async () => {
  await db?.close();
});

test('the shop’s own session reads no booking row — nothing, and no error to notice it by', async () => {
  const { data, error } = await client(F.owner).from('event_vendors').select('vendor_id').eq('vendor_id', F.ask).maybeSingle();
  assert.equal(error, null);
  assert.equal(data, null);
});

/** The ask as it was read: "it could not be read" is another answer, and fails here. */
async function askRead(uid: string) {
  const read = await ask(uid);
  assert.ok(read !== ASK_UNREAD, 'the ask could not be read');
  return read;
}

test('the shop that was asked reads its ask', async () => {
  const mine = await askRead(F.owner);
  assert.equal(mine?.marketplace_vendor_id, F.shop);
  assert.equal(mine?.service_id, F.card);
});

test('a team member assigned to the card reads it; one who is not, does not', async () => {
  assert.equal((await askRead(F.agent))?.service_id, F.card);
  assert.equal(await ask(F.idle), null);
});

test('another shop reads nothing — also when the row names its own card', async () => {
  assert.equal(await ask(F.other), null);
  // `service_id` is a column the couple can write: naming a card of another shop must not hand that shop the ask.
  await db.exec(`SET session_replication_role = replica`);
  await db.query(`UPDATE public.event_vendors SET service_id = $1 WHERE vendor_id = $2`, [F.otherCard, F.ask]);
  await db.exec(`SET session_replication_role = origin`);
  assert.equal(await ask(F.other), null);
});

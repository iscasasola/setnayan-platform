/**
 * A WRITING RULE BESIDE EVERY READING RULE (26 Dec 2026, migration 20271408419736).
 *
 * For Suppliers and Budget: where the hosts turned the part Off for a person, a table that person does not read is a table
 * that person does not write. The rules are asked themselves, from `pg_policies`, for one row of the event: the reading
 * ones, then each writing one the browser role has the right to use. A new restrictive reading rule with no writing rule
 * fails here, whatever it is called and however it is written.
 *
 * An exception is a table and a command with the reason the write is safe. One that is no longer needed fails too.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { COORDINATOR_AREAS } from '../../lib/delegate-areas';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

const PARTS = ['vendors', 'budget'] as const;
const EXCEPTIONS: Record<string, string> = {
  'proposal_amendment_items INSERT':
    'A line goes in once, with the change its own writer has just raised, and the shop answers it (each-side-writes-its-own-part). Reading an amount follows Budget; raising a change does not.',
};

type Rule = { t: string; mode: string; cmd: string; using: string | null; check: string | null };
let db: ReplayResult['db'];
let event = '';
let rules: Rule[] = [];
const people = new Map<string, string[]>();
const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

/** Do this person's rules let one row of the event through? `on` is the table the row is shaped as. */
async function passes(t: string, cmd: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE', row: string, extra: Rule[] = []): Promise<boolean> {
  const mine = [...rules, ...extra].filter((r) => r.t === t && (r.cmd === cmd || r.cmd === 'ALL'));
  // An update is asked twice: of the row as it is, and of the row as it will be.
  for (const side of cmd === 'INSERT' ? (['check'] as const) : cmd === 'UPDATE' ? (['using', 'check'] as const) : (['using'] as const)) {
    const said = (r: Rule) => (side === 'check' ? (r.check ?? r.using) : r.using);
    const doors = mine.filter((r) => r.mode === 'PERMISSIVE' && said(r)).map((r) => `(${said(r)})`);
    const narrow = mine.filter((r) => r.mode === 'RESTRICTIVE' && said(r)).map((r) => ` AND (${said(r)})`);
    if (!doors.length) return false;
    const open = await one<boolean>(
      `SELECT count(*) = 1 AS v FROM jsonb_populate_record(NULL::public.${t}, $1::jsonb) AS ${t}
        WHERE (${doors.join(' OR ')})${narrow.join('')}`,
      [row],
    );
    if (!open) return false;
  }
  return true;
}

async function unwritten(extra: Rule[] = []): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const tables = [...new Set([...rules, ...extra].filter((r) => r.mode === 'RESTRICTIVE' && (r.cmd === 'SELECT' || r.cmd === 'ALL')).map((r) => r.t))].sort();
  for (const part of PARTS)
    for (const role of ['family_helper', 'wedding_planner_external']) {
      const who = `${role}, ${part} Off`;
      await setAuthUid(db, (await one<string>(`SELECT id AS v FROM auth.users WHERE email = $1`, [mail(role, part)]))!);
      const me = await one<string>(`SELECT auth.uid()::text AS v`);
      // One row nobody signed, and one signed by this person in every column that names one.
      for (const t of tables) for (const row of [{}, Object.fromEntries((people.get(t) ?? []).map((c) => [c, me]))].map((x) => JSON.stringify({ event_id: event, ...x }))) {
        if (await passes(t, 'SELECT', row, extra)) continue;
        for (const cmd of ['INSERT', 'UPDATE', 'DELETE'] as const) {
          const may = cmd === 'DELETE' ? `has_table_privilege('authenticated', 'public.${t}', 'DELETE')` : `has_any_column_privilege('authenticated', 'public.${t}', '${cmd}')`;
          if ((await one<boolean>(`SELECT ${may} AS v`)) && (await passes(t, cmd, row, extra))) out.set(`${t} ${cmd}`, [...new Set([...(out.get(`${t} ${cmd}`) ?? []), who])]);
        }
      }
    }
  await setAuthUid(db, null);
  return out;
}
const mail = (role: string, part: string) => `${role}-${part}@rules.test`.replace(/_/g, '-');

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  event = (await one<string>(
    `INSERT INTO public.events (display_name, event_type, ceremony_type, event_date, event_date_precision)
     VALUES ('Rules', 'wedding', 'civil', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  ))!;
  for (const part of PARTS)
    for (const role of ['family_helper', 'wedding_planner_external']) {
      const u = await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [mail(role, part)]);
      await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), $4::jsonb)`, [
        event, u, role, JSON.stringify({ areas: { ...COORDINATOR_AREAS, [part]: null }, hosts_off: [part] }),
      ]);
    }
  // Only tables with an event of their own can be asked about one.
  rules = (await db.query<Rule>(
    `SELECT p.tablename AS t, p.permissive AS mode, p.cmd, p.qual AS "using", p.with_check AS "check"
       FROM pg_policies p
      WHERE p.schemaname = 'public' AND p.roles && ARRAY['authenticated', 'public']::name[]
        AND EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = p.tablename AND c.column_name = 'event_id')`,
  )).rows;
  for (const c of (await db.query<{ t: string; c: string }>(
    `SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = 'public' AND udt_name = 'uuid' AND column_name LIKE '%user_id'`,
  )).rows) people.set(c.t, [...(people.get(c.t) ?? []), c.c]);
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('Suppliers and Budget: a table a person does not read is a table that person does not write', async () => {
  const found = await unwritten();
  const left = [...found].filter(([k]) => !(k in EXCEPTIONS)).map(([k, who]) => `${k} · ${who.join(' · ')}`);
  assert.deepEqual(left, [], 'a reading rule with no writing rule beside it');
  assert.deepEqual(Object.keys(EXCEPTIONS).filter((k) => !found.has(k)), [], 'an exception nobody needs');
});

test('the check sees a reading rule that has no writing rule beside it', async () => {
  // A table with a door for the event's people, and one more reading rule that shuts it for everybody.
  const t = 'event_wish_items';
  const found = await unwritten([{ t, mode: 'RESTRICTIVE', cmd: 'SELECT', using: 'false', check: null }]);
  assert.ok((found.get(`${t} UPDATE`)?.length ?? 0) > 0, 'nothing was noticed');
});

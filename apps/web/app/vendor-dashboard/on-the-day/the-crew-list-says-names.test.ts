import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { stripComments } from '../../../lib/strip-comments';

/** Hub › Crew › "Your team on this event": who each row is, what they do in the shop, and whether they are on. */
const src = (f: string) => stripComments(readFileSync(join(process.cwd(), 'app/vendor-dashboard/on-the-day', f), 'utf8'));
const PAGE = src('page.tsx');
const BODY = PAGE.slice(PAGE.indexOf('async function crewBody('), PAGE.indexOf('async function readCrew('));
const LIST = src('_components/access-grants.tsx');

test('1 · a row is the person’s name, else their email, else none: never one word for two people', () => {
  assert.match(BODY, /name: m\.display_name\?\.trim\(\) \|\| m\.email\?\.trim\(\) \|\| null,/);
  assert.doesNotMatch(BODY, /Teammate/);
  assert.match(LIST, /name=\{m\.name \?\? m\.roleLabel\}/);
  // Said once above the rows, not on each of them.
  assert.equal(LIST.split('load every name just now').length - 1, 1);
});

test('2 · the names are read past RLS only after the role is known to manage the shop', () => {
  assert.match(BODY, /if \(role && !canManageVendor\(role\)\) \{\s*return/);
  assert.ok(BODY.indexOf('!canManageVendor(role)') < BODY.indexOf('enrichTeamWithUsers(createAdminClient(), onTheTeam)'));
  assert.match(BODY, /if \(teamRows == null \|\| roleNames == null \|\| grantRows == null \|\| grantRows\.error\)/);
});

test('3 · somebody taken off the team is not listed; a seat waiting for the plan says so', () => {
  assert.match(BODY, /teamRows\.filter\(\(m\) => !m\.deactivated_at \|\| m\.paused_by_plan_at\)/);
  assert.match(LIST, /'waiting for plan'/);
});

test('4 · on and off are both said in words, with the shop’s own role name', () => {
  assert.match(LIST, /if \(on\) return 'can open this event';/);
  assert.match(LIST, /'not switched on'/);
  assert.match(BODY, /roleLabel: chatRoleOf\(roleNames, m\.duty,/);
});

test('5 · who has this client works the day without the switch, and the row says that instead', async () => {
  assert.match(LIST, /if \(m\.hasClient\) return 'has this client';/);
  // Not read is said as not read, never as "not switched on".
  assert.match(LIST, /m\.hasClient === null \? 'couldn’t check just now'/);
  assert.match(LIST, /\(m\.hasClient === true && !on\)\) && !m\.paused \?/);
  assert.match(BODY, /hasClient: !worksGivenClients\(m\) \? false : withClient \? withClient\.has\(m\.vendor_team_member_id\) : null,/);

  const M = createRequire(import.meta.url)('node:module') as { _load: (r: string, ...a: unknown[]) => unknown };
  const load = M._load;
  M._load = function (r: string, ...a: unknown[]) { return r === 'server-only' ? {} : load.call(this, r, ...a); };
  const { seatsWithThisClient, worksGivenClients } = createRequire(import.meta.url)('../../../lib/seats-with-this-client.server') as typeof import('../../../lib/seats-with-this-client.server');
  M._load = load;
  assert.deepEqual([{ role: 'agent', duty: 'account_manager' }, { role: 'viewer', duty: 'event_crew' }, { role: 'viewer', duty: 'helper' }].map(worksGivenClients), [true, true, false]);

  const db = (rows: Record<string, unknown[]>, fails?: string) => ({
    from: (table: string) => {
      const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(table === fails ? { data: null, error: { message: 'x' } } : { data: rows[table] ?? [], error: null }).then(ok) };
      for (const k of ['select', 'eq', 'not', 'in']) q[k] = () => q;
      return q;
    },
  }) as never;
  const rows = { event_vendors: [{ service_id: 'card' }], vendor_service_agents: [{ vendor_team_member_id: 'holds-the-card' }], chat_threads: [{ handled_by_member_id: 'away', covering_member_id: 'covers' }] };
  // Whoever covers the chat has it, not the one they cover for.
  assert.deepEqual([...(await seatsWithThisClient(db(rows), 'shop', 'event'))!].sort(), ['covers', 'holds-the-card']);
  for (const t of Object.keys(rows)) assert.equal(await seatsWithThisClient(db(rows, t), 'shop', 'event'), null, t);
});

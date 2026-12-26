/**
 * WHAT A PERSON IS TO AN EVENT'S OWN PAGES (`standingOnEvent`, lib/events.ts): one answer, seat by seat, and who asks it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { opensTheHostsPages, standingOnEvent, type EventStanding } from './events';

const PLANNER = 'wedding_planner_external';
type World = { member?: string; seat?: { role: string }; supplier?: boolean; off?: boolean; silent?: boolean; fails?: Partial<Record<string, number>> };
let world: World = {};
let asked = 0;

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://lab.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'lab';
globalThis.fetch = (async (input: string | URL | Request) => {
  asked += 1;
  if (world.silent) throw new TypeError('fetch failed');
  const url = input instanceof Request ? input.url : String(input);
  const yes = /seat_is_a_suppliers$/.test(url) ? world.supplier : world.off;
  return new Response(JSON.stringify(yes ?? false), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

function clientFor(w: World) {
  const left = { ...w.fails };
  return {
    from(table: string) {
      const q: Record<string, unknown> = {};
      for (const op of ['select', 'eq', 'in', 'not', 'is']) q[op] = () => q;
      q.maybeSingle = async () => {
        if ((left[table] ?? 0) > 0) return (left[table]! -= 1), { data: null, error: { message: 'no answer' } };
        if (table === 'event_members') return { data: w.member ? { member_type: w.member } : null, error: null };
        return { data: w.seat ? { role_subtype: w.seat.role } : null, error: null };
      };
      return q;
    },
  } as never;
}
const standing = (w: World) => ((world = w), standingOnEvent(clientFor(w), 'me', 'event'));

const CASES: Array<[string, World, EventStanding | null]> = [
  ['the creator', { member: 'couple' }, 'host'],
  ['a co-host', { member: 'couple', seat: { role: 'co_host' } }, 'host'],
  ['a parent', { member: 'coordinator', seat: { role: 'parent_of_groom' } }, 'host'],
  ['the hosts’ coordinator', { member: 'coordinator', seat: { role: PLANNER } }, 'host'],
  ['a switched-off coordinator', { member: 'coordinator', seat: { role: PLANNER }, off: true }, 'seat'],
  ['a supplier with a part', { member: 'coordinator', seat: { role: PLANNER }, supplier: true }, 'seat'],
  ['a helper', { member: 'coordinator', seat: { role: 'viewer' } }, 'seat'],
  ['a guest or a stranger', {}, null],
];

test('each seat, one answer', async () => {
  for (const [who, w, answer] of CASES) assert.equal(await standing(w), answer, who);
});

test('a host opens the hosts’ pages; any other seat by the database’s own answer for the Event Hub part', async () => {
  let calls: unknown[] = [];
  const opens = (standing: EventStanding | null, data: string | null, error: unknown = null) => {
    calls = [];
    return opensTheHostsPages(async () => ({ rpc: async (...a: unknown[]) => (calls.push(a), { data, error }) }) as never, 'event', standing);
  };
  assert.equal(await opens('host', null), true);
  assert.equal(await opens(null, 'edit'), false);
  assert.deepEqual(calls, [], 'a host, or nobody, was asked about at the database');
  for (const [level, answer] of [['view', true], ['edit', true], [null, false]] as const) assert.equal(await opens('seat', level), answer, String(level));
  assert.deepEqual(calls, [['moderator_area_level', { p_event_id: 'event', p_area: 'invitations' }]]);
  assert.equal(await opens('seat', null, { message: 'no answer' }), false);
});

test('a read that failed is asked once more, and one read alone still answers for a host', async () => {
  for (const [who, w, answer] of CASES) {
    assert.equal(await standing({ ...w, fails: { event_members: 1, event_moderators: 1 } }), answer, who);
  }
  assert.equal(await standing({ member: 'couple', seat: { role: 'co_host' }, fails: { event_members: 2 } }), 'host');
  assert.equal(await standing({ member: 'couple', fails: { event_moderators: 2 } }), 'host');
});

test('only a planner’s seat waits on the database’s own answer; silence is a no for that seat alone', async () => {
  for (const [who, w, answer] of CASES) {
    asked = 0;
    const planner = w.seat?.role === PLANNER;
    assert.equal(await standing({ ...w, silent: true }), planner ? 'seat' : answer, who);
    assert.equal(asked > 0, planner, who);
  }
});

test('who asks it', () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
  assert.match(read('app/[slug]/_lib/loaders.ts'), /opensTheHostsPages\(createClient, eventId, await loadStanding\(admin, eventId, userId\)\)/);
  assert.match(read('lib/slug-access.ts'), /return opensTheHostsPages\(createClient, eventId, await standingOnEvent\(createAdminClient\(\), user\.id, eventId\)\);/);
  assert.match(read('lib/pabuya-recognition.ts'), /\(await standingOnEvent\(createAdminClient\(\), user\.id, eventId\)\) === 'host'/);
  assert.match(read('app/dashboard/(account)/library/_data/editorials.ts'), /await opensTheHostsPages\(createClient, r\.event_id, await standingOfSeat\(userId, r\.event_id, r\)\)/);
  assert.match(read('lib/print-set.server.ts'), /\(await standingOfSeat\(m\.user_id, eventId, m\)\) === 'host'/);
  // Being on the team at all is another question: their looks are not visitors, and they are not offered a guest's place.
  assert.match(read('app/api/hub/seen/route.ts'), /await loadTeamMembership\(/);
  assert.match(read('app/[slug]/invite/enter/page.tsx'), /const managesEvent = user \? await loadTeamMembership\(/);
});

/**
 * A CLIENT'S PAGE ASKS FOR THE SHOP IT IS OPENED IN. A person may have a seat in two shops of one event. The brief
 * answers for the person; what the page reads is one shop's. So every page, download and desk of a client asks that
 * shop by name (`clientOfThisShop`) before it reads anything of it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from '@/lib/strip-comments';

const Mod = require('node:module');
const load = Mod._load;
Mod._load = function (request: string, ...rest: unknown[]) {
  return request === 'server-only' ? {} : load.call(this, request, ...rest);
};
const { clientOfThisShop } = require('@/lib/vendor-role') as typeof import('@/lib/vendor-role');
const { readCrewDaysOf } = require('@/lib/crew-days.server') as typeof import('@/lib/crew-days.server');

type Seat = { shop: string; role: string; duty: string };
/** One person: their seats, the shop they own, and the events each shop gave them (`clients_given_to_me`). */
function person(p: { seats?: Seat[]; owns?: string; given?: Record<string, string[]>; seatsFail?: boolean; askFails?: boolean }) {
  const asked: string[] = [];
  const no = { message: 'no answer' };
  const client = {
    from(table: string) {
      const eq: Record<string, string> = {};
      const rows = () =>
        table === 'vendor_team_members'
          ? (p.seats ?? []).filter((s) => s.shop === eq.vendor_profile_id).map((s) => ({ role: s.role, duty: s.duty, branch_id: null }))
          : p.owns === eq.vendor_profile_id ? [{ vendor_profile_id: p.owns }] : [];
      const answer = () => (p.seatsFail ? { data: null, error: no } : { data: rows(), error: null });
      const q = {
        select: () => q,
        eq: (k: string, v: string) => ((eq[k] = v), q),
        is: () => Promise.resolve(answer()),
        maybeSingle: () => Promise.resolve(p.seatsFail ? { data: null, error: no } : { data: rows()[0] ?? null, error: null }),
      };
      return q;
    },
    rpc: async (fn: string, a: { p_vendor_profile_id?: string; p_event_id?: string; p_duty?: string }) => {
      asked.push(fn);
      if (p.askFails) return { data: null, error: no };
      if (fn === 'current_vendor_duty_ids') return { data: (p.seats ?? []).filter((s) => s.duty === a.p_duty).map((s) => s.shop), error: null };
      const given = p.given?.[a.p_vendor_profile_id ?? ''] ?? [];
      return { data: fn === 'clients_given_to_me' ? given : given.includes(a.p_event_id ?? ''), error: null };
    },
  };
  return { client: client as unknown as SupabaseClient, asked };
}
const open = (who: ReturnType<typeof person>, shop: string, event: string) => clientOfThisShop(who.client, 'me', shop, event);
const MANAGER: Seat = { shop: 'A', role: 'admin', duty: 'shop_manager' };
const ACCOUNT: Seat = { shop: 'A', role: 'agent', duty: 'account_manager' };

test('it opens as before for everybody whose client it is', async () => {
  const owner = person({ owns: 'A' });
  assert.equal(await open(owner, 'A', 'e1'), 'open');
  assert.equal(await open(person({ seats: [{ shop: 'A', role: 'owner', duty: 'shop_manager' }] }), 'A', 'e1'), 'open');
  const manager = person({ seats: [MANAGER] });
  assert.equal(await open(manager, 'A', 'e1'), 'open');
  assert.deepEqual(manager.asked, [], 'a seat that opens every client costs no question');
  assert.equal(await open(person({ seats: [{ shop: 'A', role: 'viewer', duty: 'helper' }] }), 'A', 'e1'), 'open');
  assert.equal(await open(person({ seats: [ACCOUNT], given: { A: ['e1'] } }), 'A', 'e1'), 'open');
  assert.equal(await open(person({ seats: [{ shop: 'A', role: 'agent', duty: 'branch_manager' }], given: { A: ['e1'] } }), 'A', 'e1'), 'open');
  assert.equal(await open(person({ seats: [{ shop: 'A', role: 'viewer', duty: 'event_crew' }], given: { A: ['e1'] } }), 'A', 'e1'), 'open');
});

test('a teammate’s client, a day that wasn’t given and a shop without a seat are not theirs', async () => {
  assert.equal(await open(person({ seats: [ACCOUNT], given: { A: ['e2'] } }), 'A', 'e1'), 'not_theirs');
  assert.equal(await open(person({ seats: [{ shop: 'A', role: 'viewer', duty: 'event_crew' }] }), 'A', 'e1'), 'not_theirs');
  assert.equal(await open(person({}), 'A', 'e1'), 'not_theirs');
});

test('one person, two shops of one event: each shop answers for itself, whichever they stand in', async () => {
  const both = person({ seats: [ACCOUNT], owns: 'B' });
  assert.equal(await open(both, 'A', 'e1'), 'not_theirs');
  assert.equal(await open(both, 'B', 'e1'), 'open');
  assert.equal(await open(both, 'A', 'e1'), 'not_theirs', 'and the same after switching back');
  const otherWay = person({ seats: [ACCOUNT, { ...MANAGER, shop: 'B' }], given: { A: ['e1'] } });
  assert.equal(await open(otherWay, 'A', 'e1'), 'open');
  const twoAccounts = person({ seats: [ACCOUNT, { ...ACCOUNT, shop: 'B' }], given: { B: ['e1'] } });
  assert.equal(await open(twoAccounts, 'A', 'e1'), 'not_theirs');
  assert.equal(await open(twoAccounts, 'B', 'e1'), 'open');
});

test('not read is never "not your client"', async () => {
  assert.equal(await open(person({ seats: [ACCOUNT], seatsFail: true }), 'A', 'e1'), 'unread');
  assert.equal(await open(person({ seats: [ACCOUNT], askFails: true }), 'A', 'e1'), 'unread');
  const shut = stripComments(readFileSync('app/vendor-dashboard/clients/[eventId]/_components/not-your-client.tsx', 'utf8'));
  assert.match(shut, /door === 'unread' \? <RoleNotRead \/> : <NotYourClient /);
});

test('the one list of a shop’s days holds the ones given by THIS shop', async () => {
  const both = person({ seats: [ACCOUNT, { ...MANAGER, shop: 'B' }], given: { A: ['e2'] } });
  assert.deepEqual(await readCrewDaysOf(both.client, 'A'), new Set(['e2']));
  assert.equal(await readCrewDaysOf(both.client, 'B'), 'all');
});

test('the Clients page names nobody else’s client, its filter included, and a role that wasn’t read shows no list', () => {
  const page = stripComments(readFileSync('app/vendor-dashboard/customers/page.tsx', 'utf8'));
  const from = page.indexOf('const shopListed =');
  assert.match(page.slice(from), /viewerRole === null \|\| givenToMe === null\) return <ReadFailedBody mark="clients">[\s\S]*?const listed = givenToMe === 'before' \? shopListed : shopListed\.filter/);
  assert.equal(page.split('shopListed').length - 1, 4, 'the whole shop’s list is only for the count of a date');
});

/* ── Every page of the tree ─────────────────────────────────────────────────────────────────────────────────────── */
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /(?<!\.test)\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

/** The shop is asked for this client, in one of the ways that name the shop. */
const ASKS = /\b(clientOfThisShop|clientChangeRefusal|dayReach)\(/;
/** What a page reads of one shop's client. */
const READS = /\bresolveEventFeeGate\(|createAdminClient\(\)|\.rpc\(\s*'get_vendor_/;
/** Drawn inside a page that has asked, or held to its own question; why is said here. */
const ASKED_ELSEWHERE: Record<string, string> = {
  'app/vendor-dashboard/_components/set-two/their-event-line.tsx': 'the event’s name over a part of the client’s page, which has asked',
  // The Hub camera's list of days is narrowed by this shop (`fetchVendorRoomEventsDetailed`), then `dayReach`.
  'app/vendor-dashboard/on-the-day/live/[eventId]/papic/page.tsx': 'the shop’s own list of days, before anything else',
  // A change only the owner or a Shop Manager may make: both open every client.
  'app/vendor-dashboard/clients/[eventId]/booth-event-actions.ts': 'canManageVendor',
  // Re-exports of the client's page.
  'app/vendor-dashboard/customers/@client/(..)clients/[eventId]/page.tsx': 'the same page',
  'app/vendor-dashboard/messages/@client/(..)clients/[eventId]/page.tsx': 'the same page',
};

test('no page, download or desk opens a client by the event alone', () => {
  const held: string[] = [];
  for (const file of [...files('app/vendor-dashboard'), ...files('app/api/vendor')]) {
    const name = relative('.', file);
    const code = stripComments(readFileSync(file, 'utf8'));
    const ofOneEvent = name.includes('[eventId]') && /\/(page|route)\.tsx?$/.test(name);
    const asksTheBrief = /\.rpc\(\s*'get_vendor_event_brief'/.test(code);
    if (!ofOneEvent && !asksTheBrief) continue;
    held.push(name);
    if (ASKED_ELSEWHERE[name]) continue;
    assert.match(code, ASKS, `${name} opens a client without asking for the shop (clientOfThisShop)`);
    const body = code.slice(code.search(/export (default )?async function/));
    // The Hub's own page lets in somebody another shop switched on for the day, and proves that first.
    const from = name.endsWith('on-the-day/live/[eventId]/page.tsx') ? body.indexOf('if (profile === ownProfile) {') : 0;
    assert.ok(from >= 0, name);
    const rest = body.slice(from);
    assert.ok(rest.search(ASKS) >= 0 && rest.search(ASKS) < rest.search(READS), `${name} reads the shop’s records before it asks`);
  }
  assert.ok(held.length >= 15, `found ${held.length}`);
  for (const name of Object.keys(ASKED_ELSEWHERE)) assert.ok(held.includes(name), `${name} is gone: take it off the list`);
  assert.match(stripComments(readFileSync('app/vendor-dashboard/on-the-day/live/[eventId]/papic/page.tsx', 'utf8')), /fetchVendorRoomEventsDetailed\([\s\S]*if \(!booking\) redirect\(back\)[\s\S]*createAdminClient\(\)/);
});

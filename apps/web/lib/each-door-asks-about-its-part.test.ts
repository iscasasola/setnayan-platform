/**
 * EVERY FILE AND PAGE DOOR ASKS ABOUT ITS OWN PART (lib/host-gate.ts). Three questions — who hosts, who may look at a part,
 * who may change it — answered for every kind of seat; and no door leans on the acting seat alone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const E = 'e0e0e0e0-0000-4000-8000-000000000001';
type Level = 'view' | 'edit' | null;
type Seat = { role: string | null; couple?: boolean; helper?: boolean; supplier?: boolean; limited?: boolean; parts?: Record<string, Level>; fails?: string };
let seat: Seat;

const chain = (table: string) => {
  const c: Record<string, unknown> = {};
  let noViewer = false;
  for (const k of ['select', 'eq', 'not', 'is']) c[k] = () => c;
  c.neq = () => ((noViewer = true), c);
  const rows = () => (table === 'event_moderators' && seat.role && !(noViewer && seat.role === 'viewer') ? [{ moderator_id: 'm', permissions_json: { edit_all: !seat.limited, areas: seat.parts ?? {} } }] : []);
  c.maybeSingle = async () => ({ data: table === 'event_members' ? { member_type: seat.couple ? 'couple' : 'coordinator' } : (rows()[0] ?? null), error: null });
  c.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows(), error: null }).then(ok);
  return c;
};
const client = {
  auth: { getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }) },
  from: chain,
  rpc: async (fn: string, args: { p_area?: string }) => {
    if (seat.fails === fn) return { data: null, error: { message: 'no answer' } };
    if (fn === 'is_limited_helper') return { data: Boolean(seat.helper), error: null };
    if (fn === 'supplier_proposes_only') return { data: Boolean(seat.supplier), error: null };
    return { data: seat.parts?.[args.p_area ?? ''] ?? null, error: null };
  },
};

type Ctor = { _resolveFilename: (r: string, ...x: unknown[]) => string; _cache: Record<string, unknown>; new (id: string): { loaded: boolean; exports: unknown } };
const nodeRequire = createRequire(__filename);
const Mod = (nodeRequire('node:module') as { Module: Ctor }).Module;
{
  const id = join(process.cwd(), '__each_door_server__.js');
  const m = new Mod(id);
  m.loaded = true;
  m.exports = { createClient: async () => client };
  Mod._cache[id] = m;
  const own = Mod._resolveFilename;
  Mod._resolveFilename = function (r: string, ...x: unknown[]) {
    return r === '@/lib/supabase/server' ? id : own.call(this, r, ...x);
  };
}
const gate = nodeRequire('./host-gate') as typeof import('./host-gate');

const WC = 'wedding_planner_external';
const SEATS: Record<string, { seat: Seat; host: boolean; look: string[]; change: string[]; send: boolean }> = {
  'the couple': { seat: { role: null, couple: true }, host: true, look: ['invitations', 'guest_list'], change: ['invitations'], send: true },
  'a co-host': { seat: { role: 'co_host' }, host: true, look: ['invitations', 'guest_list'], change: ['invitations'], send: true },
  'a working coordinator': { seat: { role: WC, parts: { invitations: 'edit', guest_list: 'edit' } }, host: true, look: ['invitations', 'guest_list'], change: ['invitations'], send: true },
  'a switched-off coordinator': { seat: { role: WC, helper: true, limited: true, parts: { invitations: 'view' } }, host: false, look: ['invitations'], change: [], send: false },
  'a helper with the Event Hub on View': { seat: { role: 'viewer', helper: true, parts: { invitations: 'view', guest_list: 'view' } }, host: false, look: ['invitations', 'guest_list'], change: [], send: false },
  'a helper with the Event Hub on Edit': { seat: { role: 'viewer', helper: true, parts: { invitations: 'edit', guest_list: 'view' } }, host: false, look: ['invitations', 'guest_list'], change: ['invitations'], send: true },
  'a helper with the Event Hub on Edit and no Guests': { seat: { role: 'viewer', helper: true, parts: { invitations: 'edit' } }, host: false, look: ['invitations'], change: ['invitations'], send: false },
  'a helper without the Event Hub': { seat: { role: 'viewer', helper: true, parts: { guest_list: 'view' } }, host: false, look: ['guest_list'], change: [], send: false },
  'a supplier with one part': { seat: { role: WC, helper: true, supplier: true, parts: { schedule: 'view' } }, host: false, look: [], change: [], send: false },
  'a supplier with the Event Hub on View': { seat: { role: WC, helper: true, supplier: true, parts: { invitations: 'view' } }, host: false, look: ['invitations'], change: [], send: false },
  'a guest': { seat: { role: null }, host: false, look: [], change: [], send: false },
};

for (const [who, want] of Object.entries(SEATS)) {
  test(`${who}: host, look, change, send`, async () => {
    seat = want.seat;
    assert.equal((await gate.getHostUserId(E)) !== null, want.host, 'hosts');
    for (const part of ['invitations', 'guest_list'] as const) assert.equal(await gate.mayLookAtPart(E, part), want.look.includes(part), `look at ${part}`);
    assert.equal(await gate.mayChangePart(E, 'invitations'), want.change.includes('invitations'), 'change');
    assert.equal(await gate.maySendInvitations(E), want.send, 'send');
  });
}

test('a check that did not answer keeps the door shut', async () => {
  for (const fails of ['is_limited_helper', 'supplier_proposes_only']) {
    seat = { role: WC, supplier: true, fails };
    assert.equal(await gate.getHostUserId(E), null, fails);
  }
  seat = { role: 'viewer', helper: true, parts: { invitations: 'edit' }, fails: 'moderator_area_level' };
  assert.equal(await gate.mayLookAtPart(E, 'invitations'), false);
});

const files = (dir: string): string[] =>
  readdirSync(join(process.cwd(), dir), { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? files(`${dir}/${d.name}`) : /\.tsx?$/.test(d.name) && !/\.test\./.test(d.name) ? [`${dir}/${d.name}`] : [],
  );

test('the acting seat is only ever asked after the part, in the same file', () => {
  const alone: string[] = [];
  for (const f of [...files('app'), ...files('lib')]) {
    if (f === 'lib/host-gate.ts') continue;
    const src = stripComments(readFileSync(join(process.cwd(), f), 'utf8'));
    const at = src.search(/(?:getActingSeatUserId|requireActingSeat(?:OrThrow)?)\(/);
    if (at < 0) continue;
    const part = /(?:refuseLimitedHelper|limitedHelperRefusal)\(/;
    if (!part.test(src)) alone.push(f);
    if (/\/(?:page|layout|route)\.tsx?$/.test(f)) alone.push(`${f} (a page or a file)`);
  }
  assert.deepEqual(alone, []);
});

test('each file asks about the part it belongs to', () => {
  const code = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
  const print = code('app/api/hub-print/[piece]/route.ts');
  assert.match(print, /partOfPiece = \(piece: string\): DelegateArea => \(piece === 'guest-registry' \? 'guest_list' : 'invitations'\)/);
  assert.match(print, /gate\(url\.searchParams\.get\('event'\), partOfPiece\(rawPiece\), mayLookAtPart\)/);
  assert.match(print, /gate\(String\(form\.get\('event_id'\) \?\? ''\), piece === 'seating-fold' \? 'seat_plan' : 'invitations', mayChangePart\)/);
  assert.equal((print.match(/await loadPrintSet\(/g) ?? []).length, 0, 'a set is loaded past the reader');
  assert.match(print, /set && host === null \? \{ \.\.\.set, data: \{ \.\.\.set\.data, details: \{ \.\.\.set\.data\.details, giftLines: \[\] \} \} \} : set/);
  assert.match(code('app/api/guest/pass-card/route.ts'), /return maySendInvitations\(eventId\);[\s\S]*callerIsHost\(target\.event_id\)/);
  for (const door of ['claim', 'token', 'broadcast-ended']) assert.match(code(`app/api/live-studio/encoder/${door}/route.ts`), /if \(!\(await mayRunLiveStudio\(eventId, user\.id\)\)\)/, door);
  assert.match(code('app/dashboard/[eventId]/event-qr/page.tsx'), /if \(!\(await mayChangePart\(eventId, 'invitations'\)\)\) redirect\('\/dashboard'\);[\s\S]*createAdminClient\(\)/);
});

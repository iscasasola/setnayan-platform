/**
 * WHO ONLY LOOKS AT A CLIENT IS OFFERED NO CHANGE. A Helper reads the client's page: no meeting to propose, no times to lock,
 * no access to ask for, no form or question to send, no photo challenge to write. The action behind each says no as well, and
 * a role that was not read gets "try again", never "not your role".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';

{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    return load.call(this, request, ...rest);
  };
}
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
type Answer = { data: unknown; error: { message: string } | null };
const refused: Answer = { data: null, error: { message: 'refused' } };

function session(seat: Answer, rpc: Record<string, Answer> = {}, owner: Answer = { data: null, error: null }): SupabaseClient {
  return {
    from: (table: string) => {
      const a = table === 'vendor_team_members' ? seat : owner;
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'is', 'in', 'not', 'order', 'limit']) q[m] = () => q;
      q.maybeSingle = q.single = async () => (Array.isArray(a.data) ? { ...a, data: a.data[0] ?? null } : a);
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve(a).then(ok);
      return q;
    },
    rpc: async (fn: string) => rpc[fn] ?? { data: null, error: null },
  } as unknown as SupabaseClient;
}
const seat = (role: string, duty: string): Answer => ({ data: [{ role, duty, branch_id: null }], error: null });
const OPEN = { client_is_open_to_me: { data: true, error: null } };
const SHUT = { client_is_open_to_me: { data: false, error: null } };
const CREW_ON = { clients_given_to_me: { data: ['e'], error: null }, ...OPEN };

test('who may change a client, ask for access and write the shop’s forms, role by role', async () => {
  const { clientChangeRefusal, accessAskRefusal, shopFormsRefusal, CLIENT_ONLY_READ, ROLE_NOT_READ_NOTHING_SAVED } = await import('./vendor-role');
  const rows: [string, () => SupabaseClient, 'may' | 'no' | 'again', 'may' | 'no' | 'again', 'may' | 'no' | 'again'][] = [
    ['owner', () => session(seat('owner', 'shop_manager')), 'may', 'may', 'may'],
    ['Shop Manager', () => session(seat('admin', 'shop_manager')), 'may', 'may', 'may'],
    ['Account Manager who has the client', () => session(seat('agent', 'account_manager'), OPEN), 'may', 'may', 'may'],
    ['Account Manager, somebody else’s client', () => session(seat('agent', 'account_manager'), SHUT), 'no', 'no', 'may'],
    ['Helper', () => session(seat('viewer', 'helper'), OPEN), 'no', 'no', 'no'],
    ['Event Crew on this event', () => session(seat('viewer', 'event_crew'), CREW_ON), 'no', 'may', 'no'],
    ['Event Crew on another event', () => session(seat('viewer', 'event_crew'), OPEN), 'no', 'no', 'no'],
    ['Marketing', () => session(seat('viewer', 'marketing'), OPEN), 'no', 'no', 'may'],
    ['the role was not read', () => session(refused), 'again', 'again', 'again'],
    ['the client was not read', () => session(seat('agent', 'account_manager'), { client_is_open_to_me: refused }), 'again', 'again', 'may'],
  ];
  const said = (r: string | null) => (r === null ? 'may' : r === ROLE_NOT_READ_NOTHING_SAVED ? 'again' : 'no');
  for (const [who, s, change, access, forms] of rows) {
    const answer = await clientChangeRefusal(s(), 'u', 'shop', 'e');
    assert.equal(said(answer), change, `${who}: change`);
    if (change === 'no') assert.equal(answer, CLIENT_ONLY_READ);
    assert.equal(said(await accessAskRefusal(s(), 'u', 'shop', 'e')), access, `${who}: ask for access`);
    assert.equal(said(await shopFormsRefusal(s(), 'u', 'shop')), forms, `${who}: forms`);
  }
});

test('every action behind a door asks before it writes', () => {
  const C = 'app/vendor-dashboard/clients/[eventId]';
  const body = (p: string, from: string) => {
    const s = read(p);
    const i = s.indexOf(from);
    assert.ok(i >= 0, `${p}: ${from}`);
    const end = s.indexOf('\nexport async function ', i + 10);
    return s.slice(i, end < 0 ? undefined : end);
  };
  for (const [p, from, asks, writes] of [
    [`${C}/actions.ts`, 'export async function suggestScheduleChange', 'clientChangeRefusal(', "rpc('withdraw_schedule_request'"],
    [`${C}/actions.ts`, 'export async function createVendorChallengeAction', 'clientChangeRefusal(', 'createVendorChallenge(supabase'],
    ['app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-command/access-actions.ts', 'export async function askHostForAccess', 'accessAskRefusal(', ".from('event_access_requests')"],
    ['app/vendor-dashboard/messages/[threadId]/questions-actions.ts', 'export async function sendQuestionsToEvent', 'clientChangeRefusal(', '.upsert('],
    ['app/vendor-dashboard/forms/actions.ts', "if (op === 'send') {", 'clientChangeRefusal(', 'sendFormIntoEvent('],
    ['app/vendor-dashboard/forms/actions.ts', 'export async function formsAction', 'shopFormsRefusal(', 'saveDraft(supabase'],
    [`${C}/script-actions.ts`, 'export async function saveBlockScript', 'dayChangeRefusal(', ".from('vendor_block_scripts')"],
    [`${C}/finalization-actions.ts`, 'async function callVendorRpc', 'callerClientRefusal(', 'supabase.rpc(fn, args)'],
    [`${C}/mood-board/suggestion-actions.ts`, 'export async function suggestInspirationPhoto', 'callerClientRefusal(', "rpc('vendor_begin_inspiration_suggestion'"],
    [`${C}/mood-board/suggestion-actions.ts`, 'export async function withdrawInspirationSuggestion', 'callerClientRefusal(', "rpc('vendor_withdraw_inspiration_suggestion'"],
    ['app/dashboard/[eventId]/colour-access-actions.ts', 'export async function applyColourChange', 'callerClientRefusal(', "rpc('apply_colour_change'"],
    ['app/vendor-dashboard/activities/question-actions.ts', 'async function ensureProfile', 'shopFormsRefusal(', 'return { supabase, profile }'],
  ] as const) {
    const b = body(p, from);
    assert.ok(b.indexOf(asks) > 0 && b.indexOf(asks) < b.indexOf(writes), `${p} · ${from}`);
  }
  // The booth and the cocktail area: every write in the file, the poster and the booth's words among them.
  const booth = read(`${C}/cocktail/actions.ts`);
  const writes = booth.split('\nexport async function ').slice(1);
  assert.ok(writes.length >= 8);
  for (const w of writes) {
    // The poster and the words belong to whoever works the day; the rest to whoever may change the client.
    const asks = /^setBooth(Poster|Studio)/.test(w) ? 'callerDayRefusal(' : 'callerClientRefusal(';
    assert.ok(w.indexOf(asks) > 0 && w.indexOf(asks) < w.indexOf('supabase.rpc('), w.slice(0, 40));
  }
  // A meeting: the side is decided before each of the three writes, and it is where the role is asked.
  const m = read('app/_components/appointments-actions.ts');
  assert.equal((m.match(/await resolveRole\(supabase, user\.id, vendorProfileId, eventId\)/g) ?? []).length, 3);
  assert.match(m, /if \(!refusal\) return 'vendor';[\s\S]{0,700}\['couple', 'coordinator'\][\s\S]{0,300}return 'couple';\s*return refused\(refusal\);/);
});

test('and the page draws none of them for a reader', () => {
  const C = 'app/vendor-dashboard/clients/[eventId]';
  const page = read(`${C}/page.tsx`);
  assert.match(page, /\{mayAnswer \? \(\s*<AskAccess/);
  assert.match(page, /<ChatReadOnly value=\{!mayAnswer\}>\s*<AppointmentsSection/);
  assert.match(page, /!callTimeAlreadyRequested && !supplierPart\.timesBy && callTimeStillAhead\(callTime\.call_time\) \?/);
  assert.match(page, /mayAsk=\{mayChange\}/);
  assert.match(page, /mayChange: mayAnswer,/);
  assert.match(page, /isBooked && worksTheDay \? \(\s*<BoothPosterCard/);
  assert.match(page, /isBooked && worksTheDay && boothStudioEnabled\(\)/);
  assert.match(page, /<ScriptTab[\s\S]{0,160}mayWrite=\{worksTheDay\}/);
  assert.match(read(`${C}/_components/script-tab.tsx`), /\{mayWrite \? \(\s*<ScriptComposer/);
  // The mood board opens for whoever handles the event: the page asks first and names who can, before it reads the board.
  const board = read(`${C}/mood-board/page.tsx`);
  const asked = board.indexOf('const refusal = await clientChangeRefusal(');
  assert.ok(board.indexOf('redirect(CLIENTS_CLOSED_HREF)') > 0 && board.indexOf('redirect(CLIENTS_CLOSED_HREF)') < asked);
  assert.ok(asked < board.indexOf("rpc('get_vendor_mood_board'"));
  assert.ok(asked < board.indexOf('await resolveEventFeeGate('), 'whoever only reads the client never meets the fee page');
  assert.match(board, /\{holder\} can open their mood board\./);
  assert.match(board, /refusal === CLIENT_ONLY_READ \? await whoHasTheClient\(/, 'a role that could not be read names nobody');
  assert.match(page, /\{isBooked && mayChange \? \(\s*<Link\s*href=\{`\/vendor-dashboard\/clients\/\$\{eventId\}\/mood-board`\}/);
  assert.match(page, /board: mayAnswer,/);
  assert.match(read('lib/their-event.server.ts'), /i\.board \? rows : rows\.filter\(\(r\) => r\.part !== 'mood_board'\)/);
  const times = read(`${C}/_components/supplier-schedule.tsx`);
  assert.match(times, /\{timesBy \? null : lockedAt \? \(/);
  assert.match(times, /\{timesBy \? null : <ScheduleThumbRow/);
  assert.match(times, /\{by \? null : declining \? \(/);
  assert.match(times, /onTakeBack \? <ActionButton/);
  const forms = read(`${C}/_pages/forms.tsx`);
  assert.match(forms, /\{ctx\.mayChange \? \(\s*<QuestionsSection/);
  assert.match(forms, /mayWrite=\{ctx\.mayChange\}/);
  assert.match(read(`${C}/_components/vendor-challenge-section.tsx`), /\{!mayAsk \? null : ready\.ok \? \(/);
});

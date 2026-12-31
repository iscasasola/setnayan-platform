/** The doors a teammate needs stand where they look for them, and somebody without the door reads who has it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INVITE_SENT_WORDS, cleanPersonName, inviteSentWords, yesWaitsForAName } from './team-invites';

const read = (p: string) => readFileSync(p, 'utf8');
const C = 'app/vendor-dashboard/clients/[eventId]';

test('after inviting an Account Manager the shop reads how to give them clients; other roles read the one line', () => {
  assert.match(inviteSentWords('account_manager'), /They see only the clients you give them: add them to a service card, or open a client and pick who handles it\./);
  for (const role of ['helper', 'event_crew', 'marketing', 'shop_manager', '1', undefined]) assert.equal(inviteSentWords(role), INVITE_SENT_WORDS);
  const actions = read('app/vendor-dashboard/team/actions.ts');
  assert.match(actions, /return back\(`invited=\$\{duty\}`\);/);
});

test('somebody without a name is asked for it beside the yes, and a name they have is never replaced', () => {
  assert.equal(cleanPersonName('  Ana   Cruz '), 'Ana Cruz');
  for (const nothing of ['', '   ', null, undefined, 5]) assert.equal(cleanPersonName(nothing), null);
  const page = read('app/claim/team/[inviteId]/page.tsx');
  assert.match(page, /const nameless = mine && user \? await hasNoName\(await createClient\(\), user\.id\) : false;/);
  assert.match(page, /step === 'yes' && nameless \?/);
  const actions = read('app/vendor-dashboard/team/actions.ts');
  // The rule that asks for the name is the rule that saves it: one made of spaces was asked for, and then not saved.
  assert.match(actions, /if \(typedName && \(await hasNoName\(supabase, user\.id\)\)\) \{/);
});

test('who handles a client can be seen and changed on the client’s own page, by whoever the write lets through', () => {
  const page = read(`${C}/page.tsx`);
  assert.match(page, /tab === 'overview' \? await readClientHandling\(createAdminClient\(\), \{ shopId: profile\.vendor_profile_id, eventId, userId: user\.id \}\) : null/);
  const lib = read('lib/client-handling.server.ts');
  assert.match(lib, /if \(!mayMove && !\(waits && mayAnswer\)\) return null;/);
  assert.match(lib, /callerIn\(admin, of\.shopId, of\.userId\)/);
  assert.match(read('app/vendor-dashboard/team/actions.ts'), /const ROLES_RETURN = \['\/vendor-dashboard\/customers', '\/vendor-dashboard\/clients', '\/vendor-dashboard\/team'\];/);
});

test('somebody who can’t turn a scanner on reads who can', () => {
  const hub = read('app/vendor-dashboard/on-the-day/live/[eventId]/_components/event-hub-views.tsx');
  assert.match(hub, /maySetUp \? \([\s\S]*Turn on your scanner[\s\S]*The shop&rsquo;s owner or a Shop Manager can turn one on\./);
});

test('a waiting Account Manager says how he gets clients, on his own row', () => {
  const view = readFileSync('app/vendor-dashboard/team/_components/helpers-view.tsx', 'utf8');
  assert.match(view, /i\.state === 'waiting' && i\.duty === 'account_manager' \? \(\s*<p [^>]*>\{GIVE_THEM_CLIENTS\}<\/p>/);
});

test('a teammate who only reads a client reads its meetings, and the times are the shop’s', () => {
  const page = readFileSync('app/vendor-dashboard/clients/[eventId]/page.tsx', 'utf8');
  assert.match(page, /const meetingsDb = mayAnswer \? supabase : admin;/);
  assert.equal(page.match(/meetingsDb\s*\.from\('event_appointments'\)/g)?.length, 2);
  assert.doesNotMatch(page, /supabase\s*\.from\('event_appointments'\)/);
  assert.match(readFileSync('app/vendor-dashboard/clients/[eventId]/_components/supplier-schedule.tsx', 'utf8'), /\$\{timesBy \? 'The shop’s' : 'Your'\} times are /);
});

test('a press with a required row still empty is held in a form that saves in place too', () => {
  assert.match(readFileSync('app/_components/required-rows-hold.tsx', 'utf8'), /e\.preventDefault\(\);[\s\S]*e\.stopPropagation\(\);/);
});

test('the server refuses a yes without a name from an account that has none, before anybody is seated', async () => {
  const account = (data: unknown, error: unknown = null) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error }) }) }) }) });
  const press = { yes: true, mine: true, userId: 'u', typedName: null };
  for (const none of [null, '', '   ']) assert.equal(await yesWaitsForAName(account({ display_name: none }), press), true, String(none));
  assert.equal(await yesWaitsForAName(account({ display_name: 'Ana' }), press), false, 'a name they have is enough');
  assert.equal(await yesWaitsForAName(account({ display_name: null }), { ...press, typedName: 'Ana' }), false, 'typed');
  assert.equal(await yesWaitsForAName(account({ display_name: null }), { ...press, yes: false }), false, 'a no needs no name');
  assert.equal(await yesWaitsForAName(account({ display_name: null }), { ...press, mine: false }), false, 'somebody else is refused by the database, and reads nothing here');
  assert.equal(await yesWaitsForAName(account(null, { message: 'down' }), press), false, 'a failed read stops nobody');
  const actions = read('app/vendor-dashboard/team/actions.ts');
  const answer = actions.slice(actions.indexOf('async function answerTeamInvite('));
  const held = answer.indexOf("return said('name')");
  assert.ok(held > 0 && held < answer.indexOf("rpc('vendor_team_invite_answer'"), 'the name is asked after the seat');
  assert.match(read('app/claim/team/[inviteId]/page.tsx'), /said === 'name'\s*\? 'Type your name first, then press Yes again\.'/);
});

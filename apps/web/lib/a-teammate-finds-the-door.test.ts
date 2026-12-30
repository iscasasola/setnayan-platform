/** The doors a teammate needs stand where they look for them, and somebody without the door reads who has it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INVITE_SENT_WORDS, cleanPersonName, inviteSentWords } from './team-invites';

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
  assert.match(page, /const nameless = mine && user \? await hasNoName\(user\.id\) : false;/);
  assert.match(page, /step === 'yes' && nameless \?/);
  const actions = read('app/vendor-dashboard/team/actions.ts');
  assert.match(actions, /\.eq\('user_id', user\.id\)\s*\.or\('display_name\.is\.null,display_name\.eq\.'\)/);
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

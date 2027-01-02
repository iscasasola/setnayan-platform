/** A client of the shop that somebody else on the team works: the page says who can open it, and shows nothing of the client. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const page = readFileSync(join(HERE, 'page.tsx'), 'utf8');
const closed = readFileSync(join(HERE, '_components', 'not-your-client.tsx'), 'utf8');

test('the answer is asked before anything of the client is read: the phone number, the chat, the money', () => {
  const asked = page.indexOf("supabase.rpc('get_vendor_event_brief'");
  const said = page.indexOf('if (error?.message === NOT_YOUR_CLIENT) return <NotYourClient');
  assert.ok(asked > 0 && said > asked);
  assert.ok(said < page.indexOf('redirect(routes.vendorDashboard.customersList())', asked), 'it bounces before it says so');
  for (const read of ['bookedCounterpartyPhone({', "from('chat_threads')", "from('events')"]) {
    const at = page.indexOf(read);
    if (at > 0) assert.ok(at > said, `${read} is read first`);
  }
  assert.ok(page.indexOf('bookedCounterpartyPhone({') > said, 'the phone number moved out of the page');
});

test('the closed page names who can open it, and reads nothing of the event', () => {
  assert.match(closed, /It opens for the owner, a \{manager\}, and whoever was given this client or the service they chose\./);
  assert.match(closed, /roleNameOf\(roleNames, 'shop_manager'\)/, 'the shop’s own name for the role');
  assert.deepEqual([...closed.matchAll(/\.from\('([a-z_]+)'\)/g)].map((m) => m[1]), ['chat_threads']);
  assert.doesNotMatch(closed, /display_name|event_date|venue|phone/);
});

test('the Hub: somebody who also has a shop of their own reads that this client isn’t theirs; a failed read still says it failed', () => {
  const hub = readFileSync(join(HERE, '..', '..', 'on-the-day', 'live', '[eventId]', 'page.tsx'), 'utf8');
  const own = hub.indexOf('const door = await clientOfThisShop(supabase, user.id, profile.vendor_profile_id, eventId)');
  assert.ok(own > hub.indexOf('if (profile === ownProfile) {') && own < hub.indexOf('resolveEventFeeGate('), 'asked before anything of the shop is read');
  assert.match(hub.slice(own, own + 400), /door === 'unread'\) return <DayReadFailed[\s\S]*door === 'not_theirs'[\s\S]*return <NotYourClient/);
});

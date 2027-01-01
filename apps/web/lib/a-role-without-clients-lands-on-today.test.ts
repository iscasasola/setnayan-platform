/**
 * Marketing and Event Crew have no `clients` in the role matrix (lib/vendor-duties.ts): a client's address, the chats and
 * the Clients list bring them to Today, which says who opens clients. The Hub stays, with no door to the client's page.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { clientsAreClosed } from './vendor-role';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

function session(seat: { role: string; duty: string | null } | 'refused' | null): SupabaseClient {
  const answer = seat === 'refused' ? { data: null, error: { message: 'refused' } } : { data: seat ? [{ ...seat, branch_id: null }] : [], error: null };
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'is']) q[m] = () => q;
  q.maybeSingle = async () => ({ data: null, error: null });
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve(answer).then(ok);
  return { from: () => q } as unknown as SupabaseClient;
}

test('closed for Marketing and Event Crew, open for every other role and for a seat with no role chosen', async () => {
  for (const [role, duty, closed] of [
    ['viewer', 'marketing', true],
    ['viewer', 'event_crew', true],
    ['viewer', 'helper', false],
    ['agent', 'account_manager', false],
    ['agent', 'branch_manager', false],
    ['admin', 'shop_manager', false],
    ['owner', null, false],
    ['viewer', null, false],
  ] as const) {
    assert.equal(await clientsAreClosed(session({ role, duty }), 'u', 'shop'), closed, `${role} · ${duty}`);
  }
});

test('a seat that was not read, or is not there, is not told what its role opens', async () => {
  assert.equal(await clientsAreClosed(session('refused'), 'u', 'shop'), false);
  assert.equal(await clientsAreClosed(session(null), 'u', 'shop'), false);
});

test('the client page, the chats and the list ask before they read a client', () => {
  for (const [p, first] of [
    ['app/vendor-dashboard/clients/[eventId]/page.tsx', 'const moneyAnswer = await clientMoneyAnswer('],
    ['app/vendor-dashboard/customers/page.tsx', 'const vendorProfileId = profile.vendor_profile_id;'],
    ['app/vendor-dashboard/messages/page.tsx', '[readSupplierChats('],
    ['app/vendor-dashboard/messages/[threadId]/page.tsx', 'await fetchThreadById('],
  ] as const) {
    const src = read(p);
    const gate = src.indexOf('if (await clientsAreClosed(supabase, user.id, profile.vendor_profile_id))');
    assert.ok(src.indexOf('redirect(CLIENTS_CLOSED_HREF)') > gate, `${p}: lands on Today`);
    assert.ok(gate > 0, `${p}: not asked`);
    assert.ok(src.indexOf(first) > gate, `${p}: asked after the client is read`);
  }
  assert.match(read('app/api/chat/attachment/[messageId]/route.ts'), /await clientsAreClosed\(supabase, user\.id, row\.vendor_profile_id\)/);
});

test('Today says whom to ask, by name, only to a role without clients', () => {
  const today = read('app/vendor-dashboard/page.tsx');
  assert.match(today, /search\.clients === 'closed' && standing !== null && !dutyMay\(standing\.duty, 'clients'\)/);
  assert.match(today, /askWho=\{profile \? \(await shopFeePayer\(profile\.vendor_profile_id\)\)\.name : SHOP_FEE_PAYER\} clientsClosed=\{clientsClosed\}/);
  assert.match(today, /\{clientsClosed \? \(\s*<p role="status"/);
  assert.match(today, /Clients aren&rsquo;t part of your role\. Ask \{askWho\}\./);
  assert.match(today, /Ask \{askWho\} — they can change your role on Team\./);
});

test('the Hub keeps the whole day for them, and leaves out the doors to the client’s page', () => {
  const hub = read('app/vendor-dashboard/on-the-day/page.tsx');
  assert.match(hub, /moreHref=\{input\.opensClient \|\| run \? scheduleHref : null\} all=\{!input\.opensClient && !run\}/);
  assert.match(hub, /\{opensClient \? \(\s*<CaptureCard\s+icon=\{reviewTile\.open/);
  assert.match(hub, /\) : opensClient \|\| kind === 'caterer' \? \(\s*<NonPhotoConsole/);
  // Nor does the live Hub's chat button.
  const live = read('app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx');
  assert.match(live, /const clientsClosed = await clientsAreClosed\(supabase, user\.id, profile\.vendor_profile_id\);/);
  // Nor do its tools' rows.
  assert.match(live, /const clientPages = !clientsClosed && ownShop;[\s\S]*liveToolHref\(m\.id, eventId, clientPages\)/);
  assert.match(live, /chatHref: booking\.threadId && !clientsClosed \? supplierChatHref/);
  // Their photo page closes back to the Hub, where they came from.
  const camera = read('app/vendor-dashboard/clients/[eventId]/editorial-media/page.tsx');
  assert.match(camera, /const backTo = \(await clientsAreClosed\([^)]*\)\) \? \{ href: hubHref\(eventId\)/);
  assert.equal((camera.match(/backTo=\{backTo\}/g) ?? []).length, 2);
  assert.match(read('app/vendor-dashboard/_components/set-two/their-event-line.tsx'), /const close = backTo \?\? pageBackLink/);
});

test('a teammate without clients keeps the groups a host put them in, and the envelope stands only for those', () => {
  const layout = read('app/vendor-dashboard/layout.tsx');
  assert.match(layout, /const showsChats = !vendorStanding \|\| dutyMay\(vendorStanding\.duty, 'clients'\) \|\| \(await readMyShopGroups\(\)\.catch\(\(\) => null\)\)\?\.length !== 0;/);
  assert.match(layout, /\{showsChats \? \(\s*<UnreadMessagesBadge/);
  const page = read('app/vendor-dashboard/messages/page.tsx');
  const closed = page.slice(page.indexOf('if (await clientsAreClosed('), page.indexOf('[readSupplierChats('));
  assert.match(closed, /if \(groups\?\.length === 0\) redirect\(CLIENTS_CLOSED_HREF\);\s*return <ShopGroups groups=\{groups\} \/>;/, 'no client’s chat is read for them');
  const groups = read('lib/my-shop-groups.server.ts');
  assert.match(groups, /h\.my_kind === 'supplier' && h\.is_member/, 'a group of an event they host or attend is not the shop’s');
  assert.match(groups, /if \(heads\.includes\('unread'\)\) return null;/);
});

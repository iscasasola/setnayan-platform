/**
 * A ROLE THAT COULD NOT BE READ IS SAID AS THAT. The door stays shut on "no" and on "not read"; the words differ. An owner
 * must never read "your role doesn't", or a client without any payment, because a read failed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SupabaseClient } from '@supabase/supabase-js';

(globalThis as unknown as { React: unknown }).React = React;
let shopTeam: { ownerUserId: string | null; userIds: string[]; measured: boolean } = { ownerUserId: 'owner', userIds: ['owner', 'u'], measured: true };
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only' || request.endsWith('.css')) return {};
    if (request.endsWith('/chat-shop-people.server')) return { ...load.call(this, request, ...rest), readShopChatPeople: async () => shopTeam };
    if (request === 'next/navigation') return { ...load.call(this, request, ...rest), useRouter: () => ({ refresh() {} }) };
    return load.call(this, request, ...rest);
  };
}
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'http://127.0.0.1:1';
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'x';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
type Answer = { data: unknown; error: { message: string } | null };
const refused: Answer = { data: null, error: { message: 'refused' } };
const rows = (data: unknown): Answer => ({ data, error: null });

/** A session whose tables answer as given; what is written is kept. */
function session(tables: Record<string, Answer | ((filters: Record<string, unknown>) => Answer)>, rpc: Record<string, Answer> = {}) {
  const written: Record<string, unknown>[] = [];
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: 'u' } }, error: null }) },
    from: (table: string) => {
      const filters: Record<string, unknown> = {};
      const answer = () => {
        const a = tables[table] ?? rows(null);
        return typeof a === 'function' ? a(filters) : a;
      };
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'is', 'in', 'not', 'order', 'limit', 'neq', 'gt', 'gte', 'or', 'update']) q[m] = () => q;
      q.eq = (k: string, v: unknown) => ((filters[k] = v), q);
      q.insert = (row: Record<string, unknown>) => (written.push({ table, ...row }), q);
      q.maybeSingle = q.single = async () => {
        const a = answer();
        return Array.isArray(a.data) ? { ...a, data: a.data[0] ?? null } : a;
      };
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve(answer()).then(ok);
      return q;
    },
    rpc: async (fn: string) => rpc[fn] ?? rows(null),
  };
  return { client: client as unknown as SupabaseClient, written };
}
const seat = (role: string, duty: string) => rows([{ role, duty, branch_id: null }]);
const THREAD = rows([{ thread_id: 't', event_id: 'e', vendor_profile_id: 'shop', inquiry_status: 'accepted', kind: 'supplier', archived_at: null }]);

test('yes, no and not read are three answers; only yes opens the door', async () => {
  const { clientMoneyAnswer, seesClientMoney, clientsAreClosed } = await import('./vendor-role');
  for (const [what, tables, answer] of [
    ['owner', { vendor_team_members: seat('owner', 'shop_manager') }, 'yes'],
    ['Helper', { vendor_team_members: seat('viewer', 'helper') }, 'no'],
    ['the seat was not read', { vendor_team_members: refused }, 'unread'],
    ['no seat row, and who owns the shop was not read', { vendor_team_members: rows([]), vendor_profiles: refused }, 'unread'],
    ['the founding owner, with no seat row', { vendor_team_members: rows([]), vendor_profiles: rows([{ vendor_profile_id: 'shop' }]) }, 'yes'],
    ['nobody of this shop', { vendor_team_members: rows([]), vendor_profiles: rows([]) }, 'no'],
  ] as const) {
    assert.equal(await clientMoneyAnswer(session(tables).client, 'u', 'shop'), answer, what);
    assert.equal(await seesClientMoney(session(tables).client, 'u', 'shop'), answer === 'yes', what);
  }
  assert.equal(await clientsAreClosed(session({ vendor_team_members: refused }).client, 'u', 'shop'), false, 'and nobody is sent to Today for it');
});

test('the words: what happened, what to do, and that nothing is lost', async () => {
  const { RoleNotRead } = await import('../app/vendor-dashboard/_components/role-not-read');
  for (const inside of [true, false]) {
    const text = renderToStaticMarkup(React.createElement(RoleNotRead, { inside })).replace(/&#x27;|&rsquo;/g, '’').replace(/<[^>]+>/g, ' ');
    assert.match(text, /We couldn’t load this just now\. Reload in a moment\. Nothing was lost\./);
    assert.doesNotMatch(text, /role|₱/i);
  }
});

test('the client page, the chat, the lists, Money and the contracts say it before they read a client', () => {
  for (const [p, first] of [
    ['app/vendor-dashboard/clients/[eventId]/page.tsx', "rpc('get_vendor_event_brief'"],
    ['app/vendor-dashboard/customers/page.tsx', 'startMonthReads(supabase'],
    ['app/vendor-dashboard/messages/[threadId]/page.tsx', '<ChatForAReader'],
    ['app/vendor-dashboard/contracts/[contractId]/page.tsx', 'await readContract('],
    ['app/vendor-dashboard/contracts/new/page.tsx', 'fetchVendorThreadsDetailed(supabase'],
  ] as const) {
    const src = read(p);
    const said = src.search(/moneyAnswer === 'unread'\) (?:return|\{)/);
    assert.ok(said > 0, `${p}: not said`);
    assert.ok(src.indexOf(first) > said, `${p}: said after the client is read`);
    assert.match(src.slice(said, said + 260), /<RoleNotRead/, p);
  }
  assert.equal((read('app/vendor-dashboard/customers/page.tsx').match(/moneyAnswer === 'unread'\) return <RoleNotRead/g) ?? []).length, 2, 'the list and Money');
  const chats = read('app/vendor-dashboard/messages/page.tsx');
  assert.ok(chats.indexOf("moneyAnswer === 'unread') return { kind: 'refused' }") < chats.indexOf('await fetchVendorThreadsDetailed('));
});

test('a send: a Helper is told their role, somebody whose role was not read to try again; nothing is written', async () => {
  const { sendChatMessageCore } = await import('./chat-send');
  const send = async (tables: Parameters<typeof session>[0], rpc: Parameters<typeof session>[1] = { chat_may_write: rows(true) }, side: 'vendor' | null = 'vendor') => {
    const s = session({ chat_threads: THREAD, ...tables }, rpc);
    const r = await sendChatMessageCore(s.client, { threadId: 't', body: 'See you at 2pm', asSide: side });
    return { code: r.ok ? 'sent' : r.code, message: r.ok ? '' : r.message, written: s.written.filter((w) => w.table === 'chat_messages') };
  };
  const helper = { vendor_team_members: seat('viewer', 'helper') };
  for (const rpc of [{ chat_may_write: rows(true) }, { chat_may_write: rows(false) }]) {
    const said = await send(helper, rpc);
    assert.equal(said.code, 'read_only');
    assert.equal(said.message, 'You can read this chat. Your role doesn’t write in it.', 'never "the hosts can let you"');
    assert.equal(said.written.length, 0);
  }
  shopTeam = { ownerUserId: 'owner', userIds: [], measured: false };
  const lost = [await send({ vendor_profiles: refused, vendor_team_members: refused }), await send({ vendor_team_members: refused })];
  shopTeam = { ownerUserId: 'owner', userIds: ['owner', 'u'], measured: true };
  lost.push(await send({ vendor_profiles: refused, vendor_team_members: refused }), await send({ vendor_team_members: refused }));
  for (const r of lost) {
    assert.equal(r.code, 'role_unread');
    assert.match(r.message, /nothing was sent\. Please try again\./);
    assert.equal(r.written.length, 0);
  }
  // The composer keeps the words and says the reason; the offline list keeps the action.
  assert.match(read('lib/chat-actions.ts'), /result\.code === 'role_unread'\) \{/);
  assert.match(read('lib/supplier-offline/engine.server.ts'), /res\.code === 'role_unread'\) return \{ status: 'retry'/);
});

test('somebody who helps in the shop and coordinates the event writes on the hosts’ side as before', async () => {
  const { sendChatMessageCore } = await import('./chat-send');
  const s = session({
    chat_threads: THREAD,
    vendor_team_members: seat('viewer', 'helper'),
    event_members: (f) => rows(f.member_type === 'coordinator' ? [{ event_id: 'e' }] : []),
  }, { chat_may_write: rows(true) });
  const r = await sendChatMessageCore(s.client, { threadId: 't', body: 'See you at 2pm', asSide: null }).catch((e: Error) => ({ ok: false as const, code: `threw: ${e.message}`, message: '' }));
  assert.notEqual(r.ok ? 'sent' : r.code, 'read_only');
  assert.equal(s.written.filter((w) => w.table === 'chat_messages').length, 1, r.ok ? '' : r.code);
});

test('a quote and a service card answer "try again" too', () => {
  for (const p of ['lib/proposal-send.ts', 'lib/offer-service-core.ts']) assert.match(read(p), /=== 'unread'\) return \{[^}]*ROLE_NOT_READ_TRY_AGAIN/, p);
});

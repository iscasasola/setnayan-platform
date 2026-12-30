/**
 * WHO ANSWERS A NEW INQUIRY (walk of 29 Dec 2026): the shop's owner, a Shop Manager, or the Account Manager who has this
 * client. They press Accept, Ask a question and Decline; everybody else in the chat reads who does. The database side:
 * tests/db/their-own-clients.db.test.ts, "an inquiry is answered by whoever has the card or was given the chat".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from './strip-comments';
import { mayChangeClient } from './vendor-role';

const code = (rel: string) => stripComments(readFileSync(join(__dirname, '..', rel), 'utf8'));
const src = code('lib/chat-actions.ts');
const between = (a: string, b: string) => {
  const at = src.indexOf(a);
  assert.ok(at >= 0 && src.indexOf(b, at) > at, `${a} … ${b}`);
  return src.slice(at, src.indexOf(b, at));
};
const accept = between('export async function acceptInquiry', 'export async function declineInquiry');
const decline = between('export async function declineInquiry', 'async function notifyCoupleOfInquiryOutcome');

/** One seat's answers: its own row while it is not paused, no shop of its own, and whether this client was given to it. */
function seat(row: { role: string; duty: string; paused?: boolean } | null, given: boolean): SupabaseClient {
  const answer = (table: string) => ({ data: table === 'vendor_team_members' && row && !row.paused ? [{ ...row, branch_id: null }] : [], error: null });
  const from = (table: string) => {
    const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(answer(table)).then(ok) };
    for (const k of ['select', 'eq', 'is', 'in', 'order', 'limit']) q[k] = () => q;
    for (const k of ['maybeSingle', 'single']) q[k] = async () => ({ data: null, error: null });
    return q;
  };
  return { from, rpc: async () => ({ data: given, error: null }) } as unknown as SupabaseClient;
}

test('the owner, a Shop Manager and the client’s own Account Manager may; a Helper, another Account Manager and a paused seat may not', async () => {
  const may = (row: Parameters<typeof seat>[0], given: boolean) => mayChangeClient(seat(row, given), 'u', 'shop', 'event');
  assert.equal(await may({ role: 'owner', duty: 'shop_manager' }, false), true);
  assert.equal(await may({ role: 'admin', duty: 'shop_manager' }, false), true);
  assert.equal(await may({ role: 'agent', duty: 'account_manager' }, true), true);
  assert.equal(await may({ role: 'agent', duty: 'account_manager' }, false), false);
  assert.equal(await may({ role: 'viewer', duty: 'helper' }, true), false, 'a Helper, also with the chat given');
  assert.equal(await may({ role: 'admin', duty: 'shop_manager', paused: true }, true), false);
});

test('that one question stands before both answers, and a no is said in words where it was pressed', () => {
  const gate = between('async function loadVendorThreadForActor', 'export async function acceptInquiry');
  assert.match(gate, /if \(!\(await mayChangeClient\(supabase, user\.id, thread\.vendor_profile_id, thread\.event_id\)\)\) sayAtTheInquiry\(returnTo, threadId, CLIENT_IS_NOT_YOURS\);/);
  for (const answer of [accept, decline]) assert.match(answer, /await loadVendorThreadForActor\(threadId, returnTo\);/);
});

test('the couple is told only when a row changed', () => {
  for (const [name, answer] of Object.entries({ accept, decline })) {
    const stop = answer.search(/if \(!answered\?\.length\) (?:fail|sayAtTheInquiry)\(/);
    assert.match(answer, /\.eq\('thread_id', thread\.thread_id\)\s*\.is\('archived_at', null\)\s*\.select\('thread_id'\);/, name);
    assert.ok(stop > 0 && stop < answer.indexOf('await notifyCoupleOfInquiryOutcome('), `${name}: told before it is known`);
  }
});

test('the buttons are drawn for whoever may press them; the others read who answers', () => {
  const chat = code('app/vendor-dashboard/messages/[threadId]/page.tsx');
  assert.match(chat, /\{mayAnswer \? \(\s*<InquiryAnswers[\s\S]*?\/>\s*\) : \(\s*<p [^>]*data-inquiry-who="">\s*\{CLIENT_IS_NOT_YOURS\}/);
  assert.match(chat, /\{askLines \|\| !mayAnswer \? null : \(\s*<div [^>]*>\s*<NotThroughForm action=\{acceptInquiry\}>/);
  assert.equal((chat.match(/=\{acceptInquiry\}/g) ?? []).length, 2, 'a third Accept in the chat');
  // Today is the owner's and the managers' own page: everybody else gets their own home before its list is read.
  assert.match(code('app/vendor-dashboard/page.tsx'), /if \(vendorRole && !canManageVendor\(vendorRole\)\) \{[\s\S]{0,1000}return <AgentHome/);
});

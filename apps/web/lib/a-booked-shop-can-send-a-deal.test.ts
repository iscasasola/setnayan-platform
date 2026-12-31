/**
 * A BOOKED SHOP CAN SEND A DEAL — `app/_components/negotiation-actions.ts`.
 *
 * A supplier's session reads no `event_vendors` row (its policies name the hosts and their helpers only), so the booking
 * a deal hangs on is read on the server for the supplier, once the conversation is proved to be the shop's own.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pickChatBooking, type ChatBookingRow } from '@/lib/chat-booking';
import { supplierPlusRows } from '@/lib/chat-plus';
import { guardFormAction } from '@/lib/safe-form';
import { stripComments } from '@/lib/strip-comments';

const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const src = read('app/_components/negotiation-actions.ts');
const fn = src.slice(src.indexOf('async function resolveEventVendorId('), src.indexOf('async function notifyChangeCounterparty('));

test('the supplier’s booking is read on the server, for this conversation’s event and shop, once it is booked', () => {
  assert.ok(fn.length > 200, 'anti-vacuity: the read was not found');
  assert.match(fn, /role === 'vendor' \? createAdminClient\(\) : supabase/);
  assert.match(fn, /\.select\('vendor_id, service_id, package_role, status, created_at'\)\s*\.eq\('event_id', thread\.event_id\)\s*\.eq\('marketplace_vendor_id', thread\.vendor_profile_id\)/);
  assert.match(fn, /\.is\('archived_at', null\)/);
  assert.match(fn, /role === 'vendor'\s*\? booking\.in\('status', \[\.\.\.BOOKED_EVENT_VENDOR_STATUSES\]\)/);
});

test('it is asked only with the conversation’s own checked side, never with ids from the form', () => {
  const calls = [...src.matchAll(/await resolveEventVendorId\(([^)]*)\)/g)].map((m) => m[1]);
  assert.deepEqual(calls, ['supabase, ctx, base?.proposalId ?? null', 'supabase, ctx, base?.proposalId ?? null', 'supabase, ctx, am.base_proposal_id ?? null']);
  const load = src.slice(src.indexOf('async function loadThreadRole('), src.indexOf('async function resolveEventVendorId('));
  assert.match(load, /sideOfThread\(supabase, thread, user\.id\);\s*if \(!role\) return null;/);
});

test('the shop is whoever has this client, asked for the shop and the event on this conversation', () => {
  const side = src.slice(src.indexOf('async function sideOfThread('), src.indexOf('async function loadThreadRole('));
  assert.match(side, /mayChangeClient\(supabase, userId, thread\.vendor_profile_id, thread\.event_id\)/);
  assert.match(side, /forTheShop \? 'vendor' : null/);
  assert.equal((src.match(/await sideOfThread\(/g) ?? []).length, 2, 'meetings and deals ask the same question');
});

test('a refusal is an answer the form keeps, with words', async () => {
  for (const name of ['createScheduleRequestFromChat', 'createAmendmentFromChat', 'counterAmendmentFromChat', 'respondAmendmentFromChat']) {
    const at = src.indexOf(`export async function ${name}(`);
    const body = src.slice(at, src.indexOf('\n}\n', at));
    assert.match(body, /Promise<void \| Refused>/, name);
    assert.doesNotMatch(body, /error=1/, `${name} says its reason in the address, where it is gone in seconds`);
    assert.match(body, /return refused\(/, name);
  }
  const said: string[] = [];
  await guardFormAction(async () => ({ status: 'error', message: 'Why' }), () => said.push('lost'), (w) => said.push(w))(new FormData());
  assert.deepEqual(said, ['Why']);
  const form = read('app/vendor-dashboard/_components/not-through-form.tsx');
  assert.match(form, /setRefused\(words\)/);
  assert.match(form, /role="alert" data-form-refused=""/);
});

test('staff who do not answer for the shop see no button', () => {
  assert.ok(supplierPlusRows({ paid: false }).some((r) => r.key === 'meeting'));
  assert.ok(!supplierPlusRows({ paid: false, canAnswer: false }).some((r) => r.key === 'meeting'));
  const page = read('app/vendor-dashboard/messages/[threadId]/page.tsx');
  assert.match(page, /mayAnswer = thread\.event_id \? await mayChangeClient\(supabase, user\.id, profile\.vendor_profile_id, thread\.event_id\) : false/);
  assert.match(page, /'deal-or-meeting': !mayAnswer \? null/);
  const stream = read('app/_components/chat-message-stream.tsx');
  assert.equal((stream.match(/negotiationOn &&\s*canAnswer &&/g) ?? []).length, 2, 'the two chips under a message');
  assert.equal((stream.match(/canAnswer=\{canAnswer\}/g) ?? []).length, 2, 'the two cards');
});

test('the card says who sent it, the way the chat lines do', () => {
  const stream = read('app/_components/chat-message-stream.tsx');
  assert.equal((stream.match(/\{cardSender\(m\)\}/g) ?? []).length, 2, 'the deal and the meeting request');
  assert.match(stream, /'You' : m\.sender_user_id \? personName\(m\.sender_user_id\) : counterpartyLabel\} · \{formatChatTimestamp/);
});

const row = (vendor_id: string, over: Partial<ChatBookingRow> = {}): ChatBookingRow => ({
  vendor_id,
  service_id: null,
  package_role: null,
  status: 'contracted',
  created_at: '2026-01-01T00:00:00Z',
  ...over,
});

test('two bookings with one shop: the quoted service’s, else the booked, the shop’s own row, the oldest', () => {
  const photo = row('photo', { service_id: 'p', created_at: '2026-01-01T00:00:00Z' });
  const video = row('video', { service_id: 'v', created_at: '2026-02-01T00:00:00Z' });
  for (const rows of [[photo, video], [video, photo]]) {
    assert.equal(pickChatBooking(rows, ['v']), 'video', 'the quotation is for the video');
    assert.equal(pickChatBooking(rows, []), 'photo', 'no quotation: the oldest');
    assert.equal(pickChatBooking(rows, ['x']), 'photo', 'a quotation for neither: the oldest');
    assert.equal(pickChatBooking(rows, ['v', 'p']), 'photo', 'a quotation for both: the oldest');
  }
  const listed = row('listed', { status: 'considering', created_at: '2025-01-01T00:00:00Z' });
  assert.equal(pickChatBooking([listed, video], []), 'video', 'booked before listed');
  const covered = row('covered', { package_role: 'covered', created_at: '2025-01-01T00:00:00Z' });
  const anchor = row('anchor', { package_role: 'anchor' });
  assert.equal(pickChatBooking([covered, anchor], []), 'anchor');
  assert.equal(pickChatBooking([covered], []), 'covered');
  assert.equal(pickChatBooking([], ['v']), null);
});

const action = (name: string) => src.slice(src.indexOf(`function ${name}(`), src.indexOf('\n}\n', src.indexOf(`function ${name}(`)));

test('a read that failed never says "not booked"', () => {
  assert.match(fn, /if \(rows\.error \|\| quote\.error\) \{[^}]*return 'unread';/);
  for (const name of ['createAmendmentFromChat', 'counterAmendmentFromChat']) {
    assert.match(action(name), /if \(base === 'unread'\) return refused\(NOT_SENT\)[\s\S]*if \(booking === 'unread'\) return refused\(NOT_SENT\);\s*if \(!booking\.id\) return refused\(notBookedWords/, name);
  }
  assert.match(action('lockDeal'), /if \(booking === 'unread'\) return failBack\(/);
});

test('a counter is written before the deal it answers is closed, and taken back if that deal was answered', () => {
  const body = action('counterAmendmentFromChat');
  const at = ['await writeAmendment(', "status: 'declined'", 'await takeBackAmendment(amendmentId)', 'await postAmendment('].map((w) => body.indexOf(w));
  assert.ok(at.every((n) => n > 0), String(at));
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  assert.match(body, /\.eq\('status', 'proposed'\)\s*\.neq\('raised_by', ctx\.role\)/);
  assert.match(action('takeBackAmendment'), /status: 'withdrawn'[\s\S]*\.eq\('amendment_id', amendmentId\)\s*\.eq\('status', 'proposed'\)/);
});

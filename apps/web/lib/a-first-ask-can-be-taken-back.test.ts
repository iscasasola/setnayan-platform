/** ↩ An ask can be taken back from its first message on, and nothing calls a supplier booked before a booking. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listStateOf } from './my-list';
import { stripComments } from './strip-comments';
import { NOT_A_WITHDRAWN_ASK } from './withdrawn-ask';

const read = (f: string) => stripComments(readFileSync(join(import.meta.dirname, '..', f), 'utf8'));

test('while an ask waits, "Withdraw inquiry" stands beside the follow-up line and beside "Follow-up sent"', () => {
  const chat = read('app/dashboard/[eventId]/messages/[threadId]/page.tsx');
  assert.match(chat, /const withdrawControl = \(\s*<SafeForm action=\{withdrawInquiry\}[\s\S]{0,500}Withdraw inquiry<\/SubmitButton>/);
  const pending = chat.slice(chat.indexOf('You can send one follow-up while you wait'), chat.indexOf('<ChatSendForm'));
  assert.match(pending, /\{withdrawControl\}/, 'offered before a follow-up is sent');
  const sent = chat.slice(chat.indexOf('Follow-up sent.'), chat.indexOf('{closing.sentence}'));
  assert.match(sent, /\{withdrawControl\}/);
});

test('the colour card says "booked for this event" only of a booking', () => {
  const page = read('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx');
  assert.match(page, /tradeLine=\{stage === null \? categoryLabel : `\$\{categoryLabel\} · booked for this event`\}/);
});

test('an ask that was taken back no longer reads "Asked · waiting": the lists leave it out', () => {
  assert.equal(NOT_A_WITHDRAWN_ASK, 'archived_at.is.null,inquiry_status.neq.pending');
  for (const f of ['app/dashboard/[eventId]/vendors/page.tsx', 'lib/home-control.server.ts', 'lib/card-in-list.server.ts']) {
    assert.match(read(f), /\.select\('thread_id, (?:vendor_profile_id, )?inquiry_status(?:, created_at)?'\)\s*\.eq\('event_id', eventId\)[\s\S]{0,80}?\.or\(NOT_A_WITHDRAWN_ASK\)/, f);
  }
  const v = { status: 'considering', inquiryStatus: null };
  assert.equal(listStateOf({ v: { ...v, threadId: null } as never, standing: null, payDue: false }), 'not_asked');
  assert.equal(listStateOf({ v: { ...v, threadId: 't', inquiryStatus: 'pending' } as never, standing: null, payDue: false }), 'asked');
});

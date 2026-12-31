/** ↩ An ask can be taken back from its first message on, and nothing calls a supplier booked before a booking. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { closingCopy } from './thread-closing-copy';
import { askAwareLineOf, LIST_WORDS, listStateOf } from './my-list';
import { stripComments } from './strip-comments';
import { askWasTakenBack, threadAsItStands, NOT_A_WITHDRAWN_ASK } from './withdrawn-ask';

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

test('an ask that was taken back reads "Taken back · ask again", never "Asked · waiting"', () => {
  const at = '2026-12-30T00:00:00Z';
  assert.equal(askWasTakenBack({ inquiry_status: 'pending', archived_at: at }), true);
  assert.equal(askWasTakenBack({ inquiry_status: 'pending', archived_at: null }), false, 'it still waits');
  assert.equal(askWasTakenBack({ inquiry_status: 'declined', archived_at: at }), false, 'a refusal stays a refusal');
  assert.equal(askWasTakenBack({ inquiry_status: 'accepted', archived_at: at }), false, 'an open talk put away is no withdrawn ask');
  assert.equal(askWasTakenBack(null), false);
  const state = listStateOf({ v: { status: 'considering', threadId: null, inquiryStatus: 'withdrawn' } as never, standing: null, payDue: false });
  assert.equal(state, 'not_asked', 'the row opens the ask, as before');
  assert.equal(askAwareLineOf(state, null, null, 'withdrawn'), LIST_WORDS.takenBack);
  assert.equal(askAwareLineOf('not_asked', null, null, null), LIST_WORDS.notAsked);
  assert.equal(askAwareLineOf('booked', null, null, 'withdrawn'), LIST_WORDS.booked, 'a booking outranks it');
  assert.match(read('lib/my-list.ts'), /r\.state === 'not_asked' && r\.line !== LIST_WORDS\.takenBack/, 'one press for all does not ask them again');
});

test('both lists read it from the thread they already read, and Home counts no withdrawn ask', () => {
  const page = read('app/dashboard/[eventId]/vendors/page.tsx');
  assert.match(page, /if \(askWasTakenBack\(t\)\) \{\s*inquiryByProfile\.set\(t\.vendor_profile_id, 'withdrawn'\);\s*continue;/, 'no thread and no "waiting since"');
  const card = read('lib/card-in-list.server.ts');
  assert.match(card, /const takenBack = askWasTakenBack\(read\);\s*const thread = takenBack \? null : read;/);
  assert.match(card, /inquiryStatus: takenBack \? 'withdrawn' :/);
  assert.equal(NOT_A_WITHDRAWN_ASK, 'archived_at.is.null,inquiry_status.neq.pending');
  assert.match(read('lib/home-control.server.ts'), /\.eq\('event_id', eventId\)\.or\(NOT_A_WITHDRAWN_ASK\)/);
});

test('a conversation whose ask was taken back is closed on both sides, and the shop can no longer answer it', () => {
  const back = threadAsItStands({ inquiry_status: 'pending' as const, archived_at: '2026-12-30T00:00:00Z' });
  assert.equal(back.inquiry_status, 'withdrawn');
  assert.equal(threadAsItStands({ inquiry_status: 'pending' as const, archived_at: null }).inquiry_status, 'pending');
  assert.equal(threadAsItStands({ inquiry_status: 'accepted' as const, archived_at: '2026-12-30T00:00:00Z' }).inquiry_status, 'accepted');
  for (const side of ['couple', 'vendor'] as const) {
    assert.match(closingCopy(back, side, { counterpartyLabel: 'Tita Baby Catering' }).sentence, /withdrew this inquiry/);
  }
  // Nothing tells the shop at that moment, so the couple is not told that it did.
  assert.doesNotMatch(closingCopy(back, 'couple', { counterpartyLabel: 'X' }).sentence, /was told/);
  const couple = read('app/dashboard/[eventId]/messages/[threadId]/page.tsx');
  assert.match(couple, /const thread = threadAsItStands\(found\);/);
  assert.match(couple, /closing\.kind === 'withdrawn' && thread\.vendor_profile_id \? \(\s*<ContactShortlistVendorButton[\s\S]{0,160}label="Ask again"/);
  assert.match(read('app/vendor-dashboard/messages/[threadId]/page.tsx'), /const thread = found \? threadAsItStands\(found\) : null;/);
  const actions = read('lib/chat-actions.ts');
  assert.match(actions, /if \(askWasTakenBack\(thread\)\) sayAtTheInquiry\(returnTo, threadId, NOT_WAITING\);/);
  assert.equal(actions.match(/\.is\('archived_at', null\)\s*\.select\('thread_id'\)/g)?.length, 2, 'taken back between the read and the write');
});

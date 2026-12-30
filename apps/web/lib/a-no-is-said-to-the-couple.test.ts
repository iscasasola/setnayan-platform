/**
 * WALK OF 29 DEC 2026: a florist declined, and the couple's list, their card and their chat list still read as if the ask
 * was open. A no is said wherever that supplier stands, with a way to another one, and no reason nobody gave.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { askAwareLineOf, LIST_STATE_TONE, LIST_WORDS, listStateOf } from './my-list';
import { cardInListOf } from './card-in-list';
import { closingCopy } from './thread-closing-copy';

const src = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');
const row = (inquiryStatus: string | null, status: 'considering' | 'locked' = 'considering') =>
  listStateOf({ v: { status, threadId: 't', inquiryStatus }, standing: null, payDue: false });

test('My list: a declined inquiry is a no, a pending one waits, and a booking stands', () => {
  assert.equal(row('declined'), 'said_no');
  assert.equal(row('pending'), 'asked');
  assert.equal(row('accepted'), 'asked');
  assert.equal(row('declined', 'locked'), 'booked');
  assert.equal(askAwareLineOf('said_no', null, null, 'declined'), LIST_WORDS.saidNo);
  assert.doesNotMatch(LIST_WORDS.saidNo, /wait/i);
  assert.equal(LIST_STATE_TONE.said_no, 'quiet');
});

test('the card in their list says the same, and leads to the chat with the similar suppliers', () => {
  const card = cardInListOf({
    eventId: 'e',
    row: { vendorId: 'v', status: 'considering', planGroupId: 'florist', threadId: 't', inquiryStatus: 'declined', lockRequestState: null },
    standing: null, depositStep: null, category: null, starOn: false,
  } as unknown as Parameters<typeof cardInListOf>[0]);
  assert.ok(card.inList && card.state === 'said_no' && card.line === LIST_WORDS.saidNo);
  assert.ok(card.inList && card.main.kind === 'chat');
});

test('the chat and the notice name who said no, and give no reason nobody gave', () => {
  const said = closingCopy({ inquiry_status: 'declined', archived_at: null } as Parameters<typeof closingCopy>[0], 'couple', { counterpartyLabel: 'Liwanag Photo' });
  assert.match(said.sentence, /^Liwanag Photo declined this inquiry\./);
  assert.equal(said.showSimilarVendors, true);
  assert.match(src('lib/conversation-list.ts'), /preview: t\.inquiry_status === 'declined' \? 'Declined your inquiry' : previewFor\(last, 'couple'\)/);
  const notice = src('lib/chat-actions.ts');
  assert.match(notice, /`\$\{vendorName\} declined your inquiry`/);
  assert.doesNotMatch(notice, /They are not available/);
});

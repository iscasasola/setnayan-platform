/**
 * ✅ THE RSVP ASKS WHICH PARTS, AND A REQUIRED PART STAYS TICKED (owner 30 Nov 2026, approved drawing v4 frame 1).
 *   1. a yes with the list posted keeps exactly the ticked parts; a required part is always kept, ticked or not;
 *   2. nothing ticked and nothing required is a no, never a yes to no part;
 *   3. a yes with no list (an old card, a crafted post) is the old yes to every part;
 *   4. "I can't make it" cannot name a required part as one they can't make;
 *   5. a part the guest is not invited to is never answered (the resolver only ever sees THEIR chapters).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveChapterReply } from '@/lib/invitation-chapters';
import { stripComments } from '@/lib/strip-comments';

const chapters = [{ block_id: 'cer', required: true }, { block_id: 'cock' }, { block_id: 'rec' }];
const yes = (r: { replies: { block_id: string; attending: boolean }[] }) => r.replies.filter((x) => x.attending).map((x) => x.block_id);

test('1 · a yes keeps the ticked parts and always the required one', () => {
  const r = resolveChapterReply('attending', [], chapters, ['rec']);
  assert.equal(r.status, 'attending');
  assert.deepEqual(yes(r), ['cer', 'rec']);
  assert.deepEqual(yes(resolveChapterReply('attending', [], chapters, ['cer', 'cock', 'rec'])), ['cer', 'cock', 'rec']);
  assert.deepEqual(yes(resolveChapterReply('attending', [], chapters, ['not-theirs'])), ['cer'], 'a posted id outside their invitation is ignored');
});

test('2 · nothing ticked and nothing required is a no', () => {
  const none = [{ block_id: 'a' }, { block_id: 'b' }];
  const r = resolveChapterReply('attending', [], none, []);
  assert.equal(r.status, 'declined');
  assert.deepEqual(yes(r), []);
});

test('3 · a yes with no list is the old yes to every part', () => {
  assert.deepEqual(yes(resolveChapterReply('attending', [], chapters)), ['cer', 'cock', 'rec']);
});

test('4 · "can’t make it" cannot decline a required part, and declining outright still declines', () => {
  const partial = resolveChapterReply('declined', ['cer', 'cock'], chapters);
  assert.equal(partial.status, 'attending');
  assert.deepEqual(yes(partial), ['cer', 'rec'], 'the required part stays yes; cocktails is the one they cannot make');
  assert.equal(resolveChapterReply('declined', [], chapters).status, 'declined');
});

test('5 · the card draws the list with the required part locked, and posts that the list was there', () => {
  const src = stripComments(readFileSync(join(__dirname, 'rsvp-chapters.tsx'), 'utf8'));
  assert.match(src, /disabled=\{locked\}/, 'a required part can be unticked');
  assert.match(src, /defaultChecked=\{locked \|\| answers\.get\(c\.block_id\) !== 'no'\}/);
  assert.match(src, /name=\{GOING_POSTED_FIELD\} value="1"/);
  assert.match(src, /chapters\.filter\(\(c\) => c\.required !== true\)/, 'the decline list offers a required part');
  const actions = stripComments(readFileSync(join(__dirname, '..', 'actions.ts'), 'utf8'));
  assert.match(actions, /formData\.has\(GOING_POSTED_FIELD\) \? formData\.getAll\(GOING_CHAPTER_FIELD\)/);
});

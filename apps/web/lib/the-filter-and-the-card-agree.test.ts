/**
 * 🎉 THE "INVITED TO" FILTER AND THE GUEST CARD CANNOT DISAGREE (owner 30 Nov 2026; controller: "a per-event reader that
 * mirrors CardInvitedTo, with a guard that the guest card and the Show & sort filter cannot disagree on either model").
 *
 *   1. the chapter model: options are the event's chapters; a guest is invited unless taken off (the card's `notInvited`);
 *      going = their chapter reply says yes; a guest who has not replied counts as invited and "not replied";
 *   2. the five-word model: the card's `invited_to_blocks`; going = said yes overall;
 *   3. the reader picks the model the way the card does (any chapter on the invitation → chapters, else five words);
 *   4. the card and the filter read the same sources (the same two chapter readers), and a stale pick is ignored.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIVE_WORD_MODEL, invitedKeyMatches, invitedOptions, invitedTally, invitedTallyLine, resolveInvitedKey, type InvitedModel } from './guest-invited-model';
import { guestInvitedTo } from './invitation-chapters';
import { stripComments } from './strip-comments';

const read = (rel: string) => stripComments(readFileSync(join(__dirname, '..', rel), 'utf8'));
const g = (id: string, status: string, blocks: string[] = ['ceremony', 'reception']) => ({ guest_id: id, role: 'guest', rsvp_status: status, invited_to_blocks: blocks });

const CHAPTERS: InvitedModel = {
  kind: 'chapters',
  chapters: [
    { block_id: 'cer', label: 'Ceremony' },
    { block_id: 'rec', label: 'Reception' },
  ],
  notInvited: { b: ['rec'] },
  replies: { a: { cer: true, rec: true }, b: { cer: true }, d: { cer: false, rec: false } },
};

test('1 · chapter model: invited unless taken off (the card’s own rule), going from the chapter reply', () => {
  const guests = [g('a', 'attending'), g('b', 'attending'), g('c', 'pending'), g('d', 'declined')];
  assert.deepEqual(invitedOptions(CHAPTERS).map((o) => o.label), ['Ceremony', 'Reception']);
  // The card's rule, the same function: b is off Reception.
  for (const guest of guests) {
    const card = guestInvitedTo({ block_id: 'rec', on_invitation: true, parent_block_id: null }, new Set(CHAPTERS.kind === 'chapters' ? (CHAPTERS.notInvited[guest.guest_id] ?? []) : []));
    assert.equal(invitedKeyMatches(guest, 'rec', CHAPTERS), card, `the filter and the card disagree for ${guest.guest_id}`);
  }
  assert.deepEqual(invitedTally(guests, 'rec', CHAPTERS), { invited: 3, going: 1, notReplied: 1 }, 'a (going) · c (not replied) · d (declined: neither)');
  assert.deepEqual(invitedTally(guests, 'cer', CHAPTERS), { invited: 4, going: 2, notReplied: 1 });
  assert.equal(invitedTally(guests, null, CHAPTERS).invited, 4, 'All parts holds everyone');
});

test('2 · five-word model: the card’s invited_to_blocks; going is the overall yes', () => {
  const guests = [g('a', 'attending', ['reception']), g('b', 'pending', ['reception']), g('c', 'declined', ['reception']), g('d', 'attending', ['ceremony'])];
  assert.equal(invitedOptions(FIVE_WORD_MODEL).length, 5);
  assert.deepEqual(invitedTally(guests, 'reception', FIVE_WORD_MODEL), { invited: 3, going: 1, notReplied: 1 });
  assert.equal(invitedKeyMatches(guests[3]!, 'reception', FIVE_WORD_MODEL), false);
});

test('3 · a stale pick is ignored; the line reads “N going · M not replied”', () => {
  assert.equal(resolveInvitedKey(CHAPTERS, 'reception'), null, 'a five-word pick on a chapter event');
  assert.equal(resolveInvitedKey(CHAPTERS, 'rec'), 'rec');
  assert.equal(resolveInvitedKey(FIVE_WORD_MODEL, 'rec'), null);
  assert.equal(invitedTallyLine({ invited: 1234, going: 1000, notReplied: 5 }, 'rec'), '1,000 going · 5 not replied');
  assert.equal(invitedTallyLine({ invited: 1234, going: 0, notReplied: 0 }, null), '1,234 invited');
});

test('4 · the reader chooses the model as the card does, from the card’s own two reads', () => {
  const reader = read('lib/guest-chapter-invites.ts');
  assert.match(reader, /if \(chapters\.length === 0\) return FIVE_WORD_MODEL;/, 'no chapter on the invitation must be the five words');
  assert.match(reader, /readEventNotInvited\(client, eventId\), readEventChapterReplies\(client, eventId\)/);
  const card = read('app/dashboard/[eventId]/guests/_components/guest-card-data.ts');
  assert.match(card, /readInvitationChapterList\(supabase, eventId\)/, 'the card reads the invitation’s chapters through the same reader');
  assert.match(card, /guest_chapter_not_invited/, 'the card reads who was taken off');
  assert.match(reader, /\.from\('guest_chapter_not_invited'\)/, 'the filter reads who was taken off');
  const screen = read('app/dashboard/[eventId]/guests/_components/guests-screen.tsx');
  assert.match(screen, /resolveInvitedKey\(invitedModel, filter\.invited\)/);
  const page = read('app/dashboard/[eventId]/guests/page.tsx');
  assert.match(page, /readInvitedModel\(supabase, eventId\)/);
  assert.match(page, /invitedModel=\{invitedModel\}/);
});

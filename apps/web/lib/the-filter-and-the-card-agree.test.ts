/**
 * 🎉 THE "INVITED TO" FILTER AND THE GUEST CARD CANNOT DISAGREE (owner 30 Nov 2026; controller: "a per-event reader that
 * mirrors CardInvitedTo, with a guard that the guest card and the Show & sort filter cannot disagree on either model").
 *
 *   1. the chapter model: options are the event's chapters; a guest is invited unless taken off (the card's `notInvited`);
 *      a guest who has not replied counts as invited;
 *   2. the five-word model: the card's `invited_to_blocks`;
 *   3. the reader picks the model the way the card does (any chapter on the invitation → chapters, else five words);
 *   4. the card and the filter read the same sources (the same two chapter readers), and a stale pick is ignored.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIVE_WORD_MODEL, invitedKeyMatches, invitedOptions, resolveInvitedKey, type InvitedModel } from './guest-invited-model';
import { guestInvitedTo } from './invitation-chapters';
import { stripComments } from './strip-comments';

const read = (rel: string) => stripComments(readFileSync(join(__dirname, '..', rel), 'utf8'));
const g = (id: string, status: string, blocks: string[] = ['ceremony', 'reception']) => ({ guest_id: id, role: 'guest', rsvp_status: status, invited_to_blocks: blocks });

/** Who a part holds — the headline's "Reception · N" counts these (`invitedKeyMatches`, the card's own rule). */
const holds = (guests: ReturnType<typeof g>[], key: string | null, model: InvitedModel) => guests.filter((x) => invitedKeyMatches(x, key, model)).map((x) => x.guest_id);

const CHAPTERS: InvitedModel = {
  kind: 'chapters',
  chapters: [
    { block_id: 'cer', label: 'Ceremony' },
    { block_id: 'rec', label: 'Reception' },
  ],
  notInvited: { b: ['rec'] },
  replies: { a: { cer: true, rec: true }, b: { cer: true }, d: { cer: false, rec: false } },
};

test('1 · chapter model: invited unless taken off (the card’s own rule)', () => {
  const guests = [g('a', 'attending'), g('b', 'attending'), g('c', 'pending'), g('d', 'declined')];
  assert.deepEqual(invitedOptions(CHAPTERS).map((o) => o.label), ['Ceremony', 'Reception']);
  // The card's rule, the same function: b is off Reception.
  for (const guest of guests) {
    const card = guestInvitedTo({ block_id: 'rec', on_invitation: true, parent_block_id: null }, new Set(CHAPTERS.kind === 'chapters' ? (CHAPTERS.notInvited[guest.guest_id] ?? []) : []));
    assert.equal(invitedKeyMatches(guest, 'rec', CHAPTERS), card, `the filter and the card disagree for ${guest.guest_id}`);
  }
  assert.deepEqual(holds(guests, 'rec', CHAPTERS), ['a', 'c', 'd'], 'b is off Reception');
  assert.deepEqual(holds(guests, 'cer', CHAPTERS), ['a', 'b', 'c', 'd']);
  assert.equal(holds(guests, null, CHAPTERS).length, 4, 'All parts holds everyone');
});

test('2 · five-word model: the card’s invited_to_blocks', () => {
  const guests = [g('a', 'attending', ['reception']), g('b', 'pending', ['reception']), g('c', 'declined', ['reception']), g('d', 'attending', ['ceremony'])];
  assert.equal(invitedOptions(FIVE_WORD_MODEL).length, 5);
  assert.deepEqual(holds(guests, 'reception', FIVE_WORD_MODEL), ['a', 'b', 'c']);
  assert.equal(invitedKeyMatches(guests[3]!, 'reception', FIVE_WORD_MODEL), false);
});

test('3 · a stale pick is ignored', () => {
  assert.equal(resolveInvitedKey(CHAPTERS, 'reception'), null, 'a five-word pick on a chapter event');
  assert.equal(resolveInvitedKey(CHAPTERS, 'rec'), 'rec');
  assert.equal(resolveInvitedKey(FIVE_WORD_MODEL, 'rec'), null);
});

test('4 · the reader chooses the model as the card does, from the card’s own two reads', () => {
  const reader = read('lib/guest-chapter-invites.ts');
  assert.match(reader, /if \(chapters\.length === 0\) return fiveWords \? FIVE_WORD_MODEL : null;/, 'no chapter on the invitation: a wedding’s five words, nothing elsewhere');
  assert.match(reader, /readEventNotInvited\(client, eventId\), readEventChapterReplies\(client, eventId\)/);
  const card = read('app/dashboard/[eventId]/guests/_components/guest-card-data.ts');
  assert.match(card, /readInvitationChapterList\(supabase, eventId\)/, 'the card reads the invitation’s chapters through the same reader');
  assert.match(card, /guest_chapter_not_invited/, 'the card reads who was taken off');
  assert.match(reader, /\.from\('guest_chapter_not_invited'\)/, 'the filter reads who was taken off');
  const body = read('app/dashboard/[eventId]/guests/_components/guest-card-body.tsx');
  assert.match(body, /\(inviteChapters === undefined \|\| inviteChapters\?\.chapters\.length === 0\) && !hasSides \? \(\s*initialInvited\.map\(\(b\) => <input key=\{b\} type="hidden" name=\{`invited_\$\{b\}`\} value="on" \/>\)/, 'off a wedding the five words are carried, not asked');
  const added = read('app/dashboard/[eventId]/guests/new/page.tsx');
  assert.match(added, /\{hasSides \? \([\s\S]{0,900}<InvitedToChips[\s\S]{0,600}\) : \(\s*defaultInvitedToForRole\('guest'\)\.map/, 'the new-guest form asks them on a wedding alone');
  const screen = read('app/dashboard/[eventId]/guests/_components/guests-screen.tsx');
  assert.match(screen, /resolveInvitedKey\(invitedModel, filter\.invited\)/);
  const page = read('app/dashboard/[eventId]/guests/page.tsx');
  assert.match(page, /readInvitedModel\(supabase, eventId, eventHasSides\(resolveRoleSet\(key\)\)\)/);
  assert.match(page, /invitedModel=\{invitedModel\}/);
});

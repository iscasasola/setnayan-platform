/**
 * 👥 A CHAPTER THE COUPLE ADDED COUNTS A GUEST PART, AND A HOST CAN REQUIRE A CHAPTER (owner 30 Nov 2026: "GO on the
 * columns" · "Couple's chapters only"; migration 20271370448938).
 *
 * Held as properties, not phrasings:
 *   1. a custom chapter counts the part the host picked; none picked → null (the list draws "—", never 0);
 *   2. Prep, a default chapter and a moment never take a picked part (the code ignores it AND the database refuses it);
 *   3. the count is the same reader as the Guests filter (`invitedHeadcount`), so the two cannot disagree;
 *   4. the migration adds only the two columns (no table, no policy, no grant: it is the same table's own RLS) with
 *      checks that keep a part to a couple-added top-level chapter and Required to a chapter on the invitation;
 *   5. the save refuses an unknown part, lets only the people who may invite put "Required" on, and drops Required
 *      when a chapter leaves the invitation;
 *   6. the chapter sheet draws the part row only for a chapter the couple added and the Required switch only while the
 *      chapter is on the invitation.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { guestPartsOfChapter, chaptersWithGuestCounts } from './guest-chapter-parts';
import { stripComments } from './strip-comments';

const root = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(root, rel), 'utf8'));
const readRaw = (rel: string) => readFileSync(join(root, rel), 'utf8');

test('1 · a chapter the couple added counts the part picked on it; none picked is none', () => {
  assert.deepEqual(guestPartsOfChapter({ name: 'Welcome brunch', kind: 'custom', guestPart: 'reception' }), ['reception']);
  assert.deepEqual(guestPartsOfChapter({ name: 'Welcome brunch', kind: 'custom', guestPart: 'after_party' }), ['after_party']);
  assert.equal(guestPartsOfChapter({ name: 'Welcome brunch', kind: 'custom', guestPart: null }), null);
  assert.equal(guestPartsOfChapter({ name: 'Welcome brunch', kind: 'custom' }), null);
  assert.equal(guestPartsOfChapter({ name: 'Welcome brunch', kind: 'custom', guestPart: 'not_a_part' }), null);
  assert.deepEqual(guestPartsOfChapter({ name: 'Welcome brunch', kind: 'custom', guestPart: 'rehearsal_dinner' }), ['rehearsal_dinner'], 'a couple chapter may count the rehearsal dinner');
});

test('2 · Prep and the default chapters keep their own mapping whatever is stored on them', () => {
  assert.equal(guestPartsOfChapter({ name: 'Prep', kind: 'pre_ceremony', guestPart: 'reception' }), null);
  assert.deepEqual(guestPartsOfChapter({ name: 'Ceremony', kind: 'ceremony', guestPart: 'after_party' }), ['ceremony']);
  assert.deepEqual(guestPartsOfChapter({ name: 'After Party', kind: 'after_party', guestPart: 'ceremony' }), ['after_party']);
});

test('3 · the supplier’s count is the Guests filter’s own reader, each person once', () => {
  const g = (id: string, parts: string[], rsvp = 'attending') => ({ role: 'guest', invited_to_blocks: parts, rsvp_status: rsvp, id });
  const rows = [g('a', ['reception']), g('b', ['reception', 'cocktails']), g('c', ['ceremony']), g('d', ['reception'], 'declined')];
  const out = chaptersWithGuestCounts(
    { chapters: [{ name: 'Welcome brunch', kind: 'custom', guestPart: 'reception' }, { name: 'Day after', kind: 'custom', guestPart: null }] },
    { measured: true, rows },
  ) as { name: string; guestCount?: number | null }[];
  assert.equal(out[0]!.guestCount, 2, 'coming and invited to Reception');
  assert.equal(out[1]!.guestCount, null, 'no part picked shows —, never 0');
});

test('4 · the migration adds two columns and nothing else', () => {
  const dir = join(root, '..', '..', 'supabase', 'migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_guest_part_and_required_on_a_chapter.sql'));
  assert.ok(file, 'the migration is missing');
  const sql = readFileSync(join(dir, file!), 'utf8').replace(/^\s*--.*$/gm, '');
  assert.match(sql, /ADD COLUMN IF NOT EXISTS guest_part TEXT/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS required BOOLEAN NOT NULL DEFAULT FALSE/);
  assert.match(sql, /guest_part IN \('ceremony', 'reception', 'cocktails', 'after_party'\)/, 'the first migration: four words');
  const widen = readdirSync(dir).find((f) => f.endsWith('_chapter_guest_part_allows_rehearsal_dinner.sql'));
  assert.ok(widen, 'the widening migration is missing');
  const w = readFileSync(join(dir, widen!), 'utf8').replace(/^\s*--.*$/gm, '');
  assert.match(w, /guest_part IN \('ceremony', 'reception', 'cocktails', 'after_party', 'rehearsal_dinner'\)/, 'the five words of the invitation');
  assert.match(w, /parent_block_id IS NULL\s+AND block_type = 'custom'/, 'still only a top-level chapter the couple added');
  assert.match(sql, /parent_block_id IS NULL\s+AND block_type = 'custom'/, 'a part only on a top-level chapter the couple added');
  assert.match(sql, /NOT required OR \(on_invitation AND parent_block_id IS NULL\)/, 'Required only on a chapter on the invitation');
  assert.doesNotMatch(sql, /CREATE TABLE|CREATE POLICY|GRANT |price|centavos/i, 'a second table, a policy or a money field arrived');
});

test('5 · the save: unknown part refused, Required only by those who may invite, Required drops with the invitation', () => {
  const a = read('app/dashboard/[eventId]/schedule/actions.ts');
  assert.match(a, /!isInvitedToBlock\(part\)/, 'only one of the five invitation words is saved as a guest part');
  assert.match(a, /patch\.required === true && !\(await mayShowToGuests\(supabase, user\.id, eventId\)\)/, 'anyone can require a chapter');
  assert.match(a, /if \(patch\.on_invitation === false\) patch\.required = false;/, 'a chapter off the invitation stays required');
});

test('6 · the sheet: the part row only on a chapter the couple added, Required only on the invitation', () => {
  const s = read('app/dashboard/[eventId]/schedule/_components/chapter-sheets.tsx');
  assert.match(s, /\{c\.block_type === 'custom' && \(\s*<ChosenRow\s+name="Counts guests invited to"/, 'the part row is drawn for Prep or a default chapter');
  assert.match(s, /\{c\.on_invitation && \(\s*<SwitchRow\s+name="Required"/, 'Required is drawn for a chapter off the invitation');
  assert.ok(s.indexOf('name="Counts guests invited to"') < s.indexOf('name="On the invitation"'), 'the part row sits before “On the invitation”');
  assert.ok(s.indexOf('name="On the invitation"') < s.indexOf('name="Required"'), 'Required sits under “On the invitation”');
  assert.match(readRaw('lib/schedule-chapters.ts'), /hours_vendor_id, block_type, guest_part, required'/, 'the chapter read does not carry the two columns');
});

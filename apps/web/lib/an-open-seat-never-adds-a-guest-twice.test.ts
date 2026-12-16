/**
 * 👥 AN OPEN SEAT NEVER ADDS A PERSON WHO IS ALREADY ON THE LIST (full seating QA before the first wedding, 16 Dec 2026).
 * The room grid's open-seat picker lists only guests with no seat. A seated guest's name typed there read "No name
 * matches." with "Add “…” as a new guest" under it, and a tap made a second copy of that person on the guest list.
 * Now the typed name is looked up on the whole list (first and last name, a courtesy title aside): when someone has
 * it, the add is not offered and the picker says where they are.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { gridGuestNamed, gridNewGuestName, gridOnListWords } from '@/lib/seat-plan-engine/seat-grid';

const LIST = [
  { guest_id: 'a', name: 'Ana Cruz', seated_table_id: 't3', rsvp_status: 'attending' },
  { guest_id: 'b', name: 'Atty. Ramon Dela Cruz', seated_table_id: null, rsvp_status: 'attending' },
  { guest_id: 'c', name: 'Liza Ocampo', seated_table_id: null, rsvp_status: 'declined' },
];

test('a name someone on the list already has is not offered as a new guest', () => {
  assert.equal(gridNewGuestName('Ana Cruz', LIST), null, 'a seated guest was offered as a new guest');
  assert.equal(gridNewGuestName('  ana   CRUZ ', LIST), null);
  assert.equal(gridNewGuestName('Ms. Ana Cruz', LIST), null, 'a courtesy title made a second Ana Cruz');
  assert.equal(gridNewGuestName('Ramon Dela Cruz', LIST), null, 'the list’s own title made a second Ramon');
  assert.equal(gridNewGuestName('Liza Ocampo', LIST), null, 'a guest who is not coming was added again');
  assert.equal(gridGuestNamed(LIST, 'Ms. Ana Cruz')?.guest_id, 'a');
});

test('a name nobody has can still be added, and a few typed letters are not a person', () => {
  assert.equal(gridNewGuestName('Ana Cruzado', LIST), 'Ana Cruzado');
  assert.equal(gridNewGuestName('  Rosa   Ocampo ', LIST), 'Rosa Ocampo');
  assert.equal(gridNewGuestName('Ana', LIST), 'Ana', 'a first name alone is not yet anyone on the list');
  assert.equal(gridGuestNamed(LIST, 'a'), null);
  assert.equal(gridNewGuestName(' r ', LIST), null);
});

test('the picker says where they are', () => {
  assert.equal(gridOnListWords(LIST[0]!, 'Table 3'), 'Ana Cruz is already on your list, at Table 3. Tap their name on the grid to move them here.');
  assert.equal(gridOnListWords(LIST[1]!, null), 'Atty. Ramon Dela Cruz is already on your list. Tap their name above to seat them here.');
  assert.equal(gridOnListWords(LIST[2]!, null), 'Liza Ocampo is already on your list, as not coming.');
});

test('the room grid reads the whole list before it offers the add', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/seating/_components/seat-room-grid.tsx'), 'utf8'));
  assert.match(src, /gridNewGuestName\(pickQuery, guests\)/, 'the add is offered without looking at the list');
  assert.match(src, /gridOnListWords\(onList, seatOfGuest\(onList\)\?\.table \?\? null\)/);
});

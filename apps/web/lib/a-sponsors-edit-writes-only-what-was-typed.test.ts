/** ✍️ "Edit details" on a sponsor writes the boxes that were changed, on a row the guest's own card writes too. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { sponsorErrorWords } from '../app/dashboard/[eventId]/sponsors/sponsor-error-copy';
import { SPONSOR_BOXES, sponsorEdit, sponsorOverNote } from './sponsor-guests';

const HELD = { first_name: 'Maria Clara', last_name: 'Santos', display_name: null, notes: 'Aunt', email: 'a@four.test', mobile: '0918 222 2222' };
const READ = { full_name: 'Maria Clara Santos', relationship_note: 'Aunt', email: 'a@four.test', phone: '0918 222 2222' };

const edit = (typed: Partial<typeof READ>, held = HELD, read = READ) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(read)) f.set(`${k}_was`, v);
  for (const [k, v] of Object.entries({ ...read, ...typed })) f.set(k, v);
  return sponsorEdit(f, held);
};
const patch = (...a: Parameters<typeof edit>) => {
  const e = edit(...a);
  assert.ok(typeof e === 'object' && 'write' in e);
  return e.write;
};

test('only the changed box is written: the name, the e-mail and the phone stay the row’s own', () => {
  assert.deepEqual(patch({ relationship_note: 'Mom’s sister' }), { notes: 'Mom’s sister' });
  assert.deepEqual(patch({ phone: '' }), { mobile: null });
  assert.deepEqual(patch({}), {});
});

test('a changed name keeps the first name it still begins with', () => {
  assert.deepEqual(patch({ full_name: 'Maria Clara Santos-Cruz' }), { first_name: 'Maria Clara', last_name: 'Santos-Cruz' });
  assert.deepEqual(patch({ full_name: 'Marilou Santos' }), { first_name: 'Marilou', last_name: 'Santos' });
  assert.deepEqual(patch({ full_name: 'Maria Clara' }), { first_name: 'Maria Clara', last_name: '—' });
  assert.deepEqual(patch({ full_name: 'Marian' }, { ...HELD, first_name: 'Maria', last_name: '—' }), { first_name: 'Marian', last_name: '—' });
});

test('a note longer than the box is not cut by an edit of something else', () => {
  const read = { ...READ, relationship_note: 'x'.repeat(400) };
  assert.deepEqual(patch({ email: 'b@four.test' }, HELD, read), { email: 'b@four.test' });
});

test('a sheet from before the boxes said what they read writes nothing and says to reload', () => {
  const f = new FormData();
  for (const [k, v] of Object.entries(READ)) f.set(k, v);
  assert.equal(sponsorEdit(f, HELD), 'reload');
});

test('a changed box that holds too much is refused, never cut', () => {
  assert.deepEqual(edit({ relationship_note: 'x'.repeat(201) }), { tooLong: 'relationship_note' });
  assert.deepEqual(patch({ relationship_note: 'x'.repeat(200) }), { notes: 'x'.repeat(200) });
});

test('too long is said by its box, and no box on either sheet cuts what is typed', () => {
  assert.equal(sponsorErrorWords('relationship_note_too_long'), 'Relationship holds up to 200 letters. Nothing was saved. Make it shorter, then save again.');
  for (const box of Object.keys(SPONSOR_BOXES)) assert.match(sponsorErrorWords(`${box}_too_long`)!, /holds up to/, box);
  for (const f of ['edit', 'add']) assert.doesNotMatch(readFileSync(join(__dirname, '..', 'app/dashboard/[eventId]/sponsors/_components', `${f}-sponsor-modal.tsx`), 'utf8'), /maxLength/);
});

test('the same box on two screens: the later save stands, and one line says so', () => {
  const moved = { ...HELD, mobile: '0917 111 1111' };
  assert.deepEqual(edit({ phone: '0999 999 9999' }, moved), { write: { mobile: '0999 999 9999' }, over: ['phone'] });
  // A box this sheet did not touch keeps the other screen's value, and there is nothing to say.
  assert.deepEqual(edit({ email: 'b@four.test' }, moved), { write: { email: 'b@four.test' }, over: [] });
  assert.deepEqual(edit({ phone: '0917 111 1111' }, moved), { write: { mobile: '0917 111 1111' }, over: [] });
  assert.equal(sponsorOverNote('phone'), 'Phone was changed on another screen a moment ago. It now has yours.');
  assert.equal(sponsorOverNote('anything.toString'), null);
});

test('the sheet sends what each box read, and the save writes that patch alone', () => {
  const dir = join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'sponsors');
  const sheet = stripComments(readFileSync(join(dir, '_components', 'edit-sponsor-modal.tsx'), 'utf8'));
  for (const name of Object.keys(READ)) assert.match(sheet, new RegExp(`type="hidden" name="${name}_was"`), name);
  const actions = stripComments(readFileSync(join(dir, 'actions.ts'), 'utf8'));
  const body = actions.slice(actions.indexOf('function updateSponsor('), actions.indexOf('function removeSponsor('));
  assert.match(body, /const edit = sponsorEdit\(formData, \{ \.\.\.held, notes: /);
  // The note is the hosts': somebody else's post of it is dropped before anything is compared.
  assert.match(body, /if \(noteRead\?\.state === 'not_yours'\) formData\.delete\('relationship_note'\);/);
  assert.match(body, /\.update\(write\)/);
  assert.doesNotMatch(body, /first_name:|mobile:/);
});

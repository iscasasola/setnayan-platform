/** ✍️ "Edit details" on a sponsor writes the boxes that were changed, on a row the guest's own card writes too. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { sponsorEditPatch } from './sponsor-guests';

const HELD = { first_name: 'Maria Clara', last_name: 'Santos' };
const READ = { full_name: 'Maria Clara Santos', relationship_note: 'Aunt', email: 'a@four.test', phone: '0918 222 2222' };

const patch = (typed: Partial<typeof READ>, held = HELD, read = READ) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(read)) f.set(`${k}_was`, v);
  for (const [k, v] of Object.entries({ ...read, ...typed })) f.set(k, v);
  return sponsorEditPatch(f, held);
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
  assert.deepEqual(patch({ full_name: 'Marian' }, { first_name: 'Maria', last_name: '—' }), { first_name: 'Marian', last_name: '—' });
});

test('a note longer than the box is not cut by an edit of something else', () => {
  const read = { ...READ, relationship_note: 'x'.repeat(400) };
  assert.deepEqual(patch({ email: 'b@four.test' }, HELD, read), { email: 'b@four.test' });
});

test('a sheet from before the boxes said what they read writes nothing and says to reload', () => {
  const f = new FormData();
  for (const [k, v] of Object.entries(READ)) f.set(k, v);
  assert.equal(sponsorEditPatch(f, HELD), 'reload');
});

test('the sheet sends what each box read, and the save writes that patch alone', () => {
  const dir = join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'sponsors');
  const sheet = stripComments(readFileSync(join(dir, '_components', 'edit-sponsor-modal.tsx'), 'utf8'));
  for (const name of Object.keys(READ)) assert.match(sheet, new RegExp(`type="hidden" name="${name}_was"`), name);
  const actions = stripComments(readFileSync(join(dir, 'actions.ts'), 'utf8'));
  const body = actions.slice(actions.indexOf('function updateSponsor('), actions.indexOf('function removeSponsor('));
  assert.match(body, /const patch = sponsorEditPatch\(formData, held\);/);
  assert.match(body, /\.update\(patch\)/);
  assert.doesNotMatch(body, /first_name:|mobile:/);
});

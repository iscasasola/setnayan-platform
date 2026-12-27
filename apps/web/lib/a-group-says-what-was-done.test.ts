/**
 * The guest group walk, 24 Dec 2026: "Making a guest group, putting guests in it, renaming, removing." Four guests were
 * put in a group and nothing said so; the Group order then listed most of the list as "No group"; and a rename with no
 * signal left the guest card saying "Couldn't save" after the name had been saved.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
const G = 'app/dashboard/[eventId]/guests/_components';

test('a group, a side or a table set on several guests is said, and so is a new group', () => {
  const screen = read(`${G}/guests-screen.tsx`);
  const bulk = screen.slice(screen.indexOf('const applyBulk'), screen.indexOf('const setOptions'));
  assert.match(bulk, /if \(!r\.ok\) guestToast\.error\(r\.error\);[\s\S]*else \{[\s\S]*savedForWords\([\s\S]*toast\.success\)\(words\)/);
  assert.match(screen, /<NewGroupInlineForm[\s\S]{0,400}onMade=\{\(name, leftOut\) => \{[\s\S]{0,400}toast\.success\)\(savedForWords\(/);
  assert.match(read(`${G}/new-group-inline-form.tsx`), /resetOnSaved=\{false\}\s*onSaved=\{\(saved\) => onMade\(name\.current\?\.value/, 'the name is read before the form is cleared');
});

test('by Group, a standard group is a section and only "Other" is No group', () => {
  const view = read('lib/guest-roster-view.ts');
  assert.match(view, /if \(key === 'other'\) continue;\s*push\(`standard:\$\{key\}`, label/);
  assert.match(view, /push\('none', 'No group'/);
});

test('the group editor is not heard by the card’s autosave', () => {
  assert.match(read(`${G}/guest-group-picker.tsx`), /<div onChange=\{\(e\) => e\.stopPropagation\(\)\} onInput=\{\(e\) => e\.stopPropagation\(\)\}/);
});

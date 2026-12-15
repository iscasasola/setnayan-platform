/**
 * 🔁 A STEPPER IS NOT A RAGE TAP, AND A PHOTO PICKER IS AN ANSWER (live, Admin › Problems, 10 Dec 2026).
 *
 * "Next month" on create-an-event was the top rage tap (11 times): a person paging a calendar a year ahead taps it a
 * dozen times, and every tap answered. "Upload a photo" was called a dead tap because it opens the phone's picker
 * through a hidden `<input type="file">`, which the page cannot see. Both were noise on the owner's fault list.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isRepeatableLabel } from './fault-observer';

test('a stepper that names what it steps may be tapped fast', () => {
  for (const label of ['Next month', 'Previous month', 'Next year', 'More guests', 'Fewer guests', 'Zoom in', 'Zoom out', 'Next', '+']) {
    assert.equal(isRepeatableLabel(label), true, label);
  }
});

test('a slow step button is still a rage tap', () => {
  for (const label of ['Next step', 'More options', 'Hub', 'Suppliers', 'Finish', 'Save', 'Budget: Classic']) {
    assert.equal(isRepeatableLabel(label), false, label);
  }
});

test('a hidden file input opening counts as the tap being answered', () => {
  const src = readFileSync(join(__dirname, 'fault-observer.ts'), 'utf8');
  assert.match(src, /target instanceof HTMLInputElement && target\.type === 'file'\) \{\s*lastPickerAt = Date\.now\(\);/);
  assert.match(src, /if \(lastPickerAt >= tapAt(?: \|\| lastSheetAt >= tapAt)?\) s\.leftPage = true;/);
});

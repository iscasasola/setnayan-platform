/**
 * The mood board's room part said "Reception" on every event type — a debut, a birthday and a wake have no
 * reception. It now follows the same rule as Event Details' Reception rows (`RECEPTION_IN_PROGRAM`): "Reception" on
 * a wedding or a christening, "Venue" everywhere else.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { moodBoardRoomWord, RECEPTION_IN_PROGRAM } from './ceremony-time-label';

const ROOT = join(__dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

test('Reception where the program has one; Venue on every other type', () => {
  for (const t of RECEPTION_IN_PROGRAM) assert.equal(moodBoardRoomWord(t), 'Reception');
  assert.equal(moodBoardRoomWord(null), 'Reception', 'an unknown type reads as a wedding, as elsewhere');
  for (const t of ['debut', 'birthday', 'gender_reveal', 'corporate', 'wake', 'graduation', 'reunion', 'anniversary', 'generic']) {
    assert.equal(moodBoardRoomWord(t), 'Venue', t);
  }
});

test('the board, its palette and the Maker\'s part list all take the word', () => {
  const dir = 'app/dashboard/[eventId]/studio/mood-board/_components';
  const editor = read(`${dir}/mood-board-editor.tsx`);
  assert.match(editor, /event_type, display_name/, 'the event read carries its type');
  assert.match(editor, /moodBoardRoomWord\(/);
  assert.match(editor, /href: '#reception', label: roomWord/);
  assert.match(editor, /'Your venue design'/);
  assert.match(editor, /roomWord=\{roomWord\}/);
  assert.match(read(`${dir}/palette-section.tsx`), /<ReceptionMirror word=\{roomWord\} \/>/);
  assert.match(read(`${dir}/mood-board-parts.tsx`), /p\.key === 'reception' \? roomWord : p\.label/);
  assert.match(read('app/dashboard/[eventId]/launch/_components/maker-details.tsx'), /<MoodBoardPieces roomWord=\{moodBoardRoomWord\(eventContext\.profile\.eventType\)\} \/>/);
});

test('the inspiration board names its two venue slots by the same word — same slots, same photos', () => {
  const dir = 'app/dashboard/[eventId]/studio/mood-board/_components';
  const board = read(`${dir}/inspiration-board.tsx`);
  assert.match(board, /venue: 'Main venue', reception_venue: 'Other venue'/);
  assert.match(board, /if \(roomWord === 'Reception'\) return BASE_GROUPS;/, 'a wedding and a christening keep Ceremony / Reception venue');
  assert.match(board, /const GROUPS = groupsFor\(roomWord\);/, 'the rows, the preview and "Move to another part" all read the renamed list');
  assert.match(board, /\{ k: 'venue', label: 'Ceremony venue' \}/, 'the slot keys stay');
  assert.match(board, /\{ k: 'reception_venue', label: 'Reception venue' \}/);
  const editor = read(`${dir}/mood-board-editor.tsx`);
  assert.equal((editor.match(/roomWord=\{(roomWord|board\.roomWord)\}\n\s*\/>/g) ?? []).length, 2, 'both callers pass the word');
});

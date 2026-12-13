/**
 * 🪑 TABLE KINDS AND SPEAKERS REACH THE SEAT SCREENS (seat plan § 4.7 · E; owner "Seat plan ok to all 4", 28 Nov 2026;
 * drawing corpus `prototypes/seating_later_2026-11-27/` frames "＋ Add › New table: the box gains Kind ▾", "Kind ▾ opens
 * the four kinds", "2D: Elders by the entrance, 2 Spare at the back", "List: Spare tables say why they are empty").
 *
 * The engine (#8530) already holds the rules (`autoSeatTakesTable`, `elderTableOrder`) and the columns; this guards the
 * screens' ends: the kind is picked in the Add box and the table's ⋯ / This table ▾, written by the routes that exist,
 * shown on the card and the plan, and the Speakers element is added, drawn and saved.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TABLE_KIND_CHOICES, kindFromRowKey, tableKindButtonWords, tableKindCardLine, KIND_ROW_PREFIX } from '@/lib/seat-table-kinds';
import { parseSeatPlanPiece, seatPlanPlaceRows } from '@/lib/seat-plan-details';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
const SEATING = 'app/dashboard/[eventId]/seating';

test('the four kinds, in the drawing order, each with one line', () => {
  assert.deepEqual(
    TABLE_KIND_CHOICES.map((k) => k.key),
    ['regular', 'vip', 'elders', 'spare'],
  );
  for (const k of TABLE_KIND_CHOICES) {
    assert.ok(k.hint.length > 0 && k.hint.split(/\s+/).length <= 12, `${k.label}: one short line`);
    assert.doesNotMatch(k.hint, /coming soon|e\.g\./i);
  }
  assert.equal(tableKindButtonWords('elders'), 'Kind · Elders');
});

test('a Spare card says why it is empty; Regular and VIP say nothing extra', () => {
  assert.equal(tableKindCardLine({ table_kind: 'spare' }), 'Kept free for surprise guests');
  assert.ok(tableKindCardLine({ table_kind: 'elders' }));
  assert.equal(tableKindCardLine({ table_kind: 'regular' }), null);
  assert.equal(tableKindCardLine({ table_kind: 'vip' }), null);
  assert.equal(tableKindCardLine({ table_kind: null, is_vip: true }), null, 'an old VIP row reads as VIP');
});

test('a ⋯ row key names its kind, and nothing else does', () => {
  for (const k of TABLE_KIND_CHOICES) assert.equal(kindFromRowKey(`${KIND_ROW_PREFIX}${k.key}`), k.key);
  assert.equal(kindFromRowKey('kind-banquet'), null);
  assert.equal(kindFromRowKey('delete'), null);
});

test('the Add box picks a kind and createTable writes it, is_vip in step', () => {
  const add = read(`${SEATING}/_components/seat-floor-add.tsx`);
  assert.match(add, /options=\{TABLE_KIND_CHOICES\.map\(\(k\) => \(\{ key: k\.key, label: k\.label, hint: k\.hint \}\)\)\}/);
  assert.match(add, /onAdd\(\{ label: name, type, capacity, kind \}\)/);
  const ed = read(`${SEATING}/_components/seating-editor.tsx`);
  assert.match(ed, /if \(!isVenue\) fd\.set\('table_kind', d\.kind\);/, 'the Add box’s kind never reaches createTable');
  const act = read(`${SEATING}/actions.ts`);
  const fn = act.slice(act.indexOf('export async function createTable('), act.indexOf('export async function deleteTable('));
  assert.match(fn, /kindRaw !== null && kind === null\)\) \{\s*throw new Error\('Invalid input'\)/, 'a garbled kind is refused');
  assert.match(fn, /\.\.\.\(kind \? \{ table_kind: kind, is_vip: kind === 'vip' \} : \{\}\)/);
});

test('an existing table changes kind from its ⋯ and This table ▾, through the one kind route', () => {
  const ed = read(`${SEATING}/_components/seating-editor.tsx`);
  assert.doesNotMatch(ed, /Make it a VIP table/, 'the VIP switch folds into Kind');
  const setter = ed.slice(ed.indexOf('const setTableKind = '), ed.indexOf('const kindPick = '));
  assert.match(setter, /fd\.set\('table_kind', kind\);/);
  assert.match(setter, /runGated\(\(\) => updateTableLabel\(fd\)\)/, 'the kind rides updateTableLabel’s route (no new action)');
  // 9 Dec 2026 (drawing #8920): the 2D table's More holds the same one kind pick the List's table tools use.
  assert.match(ed, /\{kindPick\(st, 'data-seat-table-kind'\)\}/);
  assert.match(ed, /\{kindPick\(m, 'data-seat-list-kind'\)\}/);
});

test('the list card and the 2D plan show the kind', () => {
  const ed = read(`${SEATING}/_components/seating-editor.tsx`);
  assert.match(ed, /kindLine: tableKindCardLine\(u\.lead\)/);
  assert.match(read(`${SEATING}/_components/seat-list.tsx`), /\{u\.kindLine \? \(/);
  assert.equal((ed.match(/<KindMark kind=\{kindOf\(t\)\} \/>/g) ?? []).length, 2);
  assert.match(ed, /kindOf\(t\) === 'spare' \? 'border-dashed' : ''/, 'a Spare table is not drawn apart');
});

test('Speakers: in ＋ Add, drawn on 2D, removable, and saved only when changed here', () => {
  const ed = read(`${SEATING}/_components/seating-editor.tsx`);
  assert.match(ed, /\{ key: 'speakers', label: 'Speakers'/, 'the Guests ＋ Add has no Speakers');
  assert.match(ed, /if \(k === 'speakers'\) return addSpeakers\(\);/);
  assert.match(ed, /label="Speakers"[^\n]*onClick=\{addSpeakers\}/, 'the desktop ＋ Add has no Speakers');
  assert.match(ed, /onMarkerPointerDown\('speakers'\)/);
  assert.match(ed, /else if \(m\.kind === 'speakers'\) removeSpeakers\(\);/);
  const save = ed.slice(ed.indexOf('const speakersMoved ='), ed.indexOf("fd.set('cocktail_enabled'"));
  assert.match(save, /fd\.set\('speakers_enabled', speakers\.enabled \? 'true' : 'false'\);/);
  assert.match(save, /fd\.set\('speakers_x', String\(speakers\.x\)\);/);
  assert.match(save, /if \(speakersMoved\) \{/, 'an editor that never moved the speakers would write them anyway');
  // Details' place list and its piece key carry the speakers too.
  const rows = seatPlanPlaceRows({ tables: [], dance: false, entrance: { enabled: false, walkThrough: false }, service: false, speakers: true, cocktail: { enabled: false, label: '' }, booths: [], signs: [] });
  assert.ok(rows.some((r) => r.key === 'place:speakers' && r.label === 'Speakers'));
  assert.deepEqual(parseSeatPlanPiece('place:speakers'), { table: null, marker: { kind: 'speakers', id: null } });
});

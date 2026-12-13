/**
 * the-floor-fits-the-room.test.ts — THE 2D FLOOR (owner 2026-11-20; drawing § 5 · § 10 · "On every view"; DECISION_LOG
 * "THE COUPLE'S SEAT PLAN USES THE SAME FLOOR PLAN AS A SUPPLIER'S SPACES" · "ONE SEAT-PLAN ENGINE" · round two).
 *
 * THE FAULTS, live at 375 (`now/13 · 16 · 17`): Fit and the draft framed the TABLES, not the room · the draft's
 * three-line notice sat on Zoom in / Zoom out · the draft's names were microscopic · rows were never either side of
 * the stage line.
 *
 *   1 · FIT IS THE ROOM, by the shared core, clear of the pinned row and the thumb row; again after every add / draft.
 *   2 · THE DRAFT SAYS ONE LINE WITH UNDO, in the thumb row's toast — no strip across the floor's foot in Guests.
 *   3 · THE DRAFT USES THE GRID (the server's layout is the core's), and its Undo takes back exactly its tables.
 *   4 · NAMES COME ON A TAP until they can be read: a ring that fills, a number, and a bubble that keeps its press.
 *   5 · THE SPACES LOOK: an ink outline, square corners, the hall's name and size.
 *   6 · A moved table lines up through the core, and says with what.
 *
 * Sabotage (each goes red): frame the tables again · drop the insets · put the long notice back · let the notice dock
 * show in Guests · lay the draft out with `computeAutoLayout` alone · print names from 0.72 · round the wall.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const SEATING = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'seating');
const ed = stripComments(readFileSync(join(SEATING, '_components', 'seating-editor.tsx'), 'utf8'));
const actions = stripComments(readFileSync(join(SEATING, 'actions.ts'), 'utf8'));

test('1 · Fit is the room — the core’s answer, clear of the pinned row and the thumb row', () => {
  // 🔍 The room Fit reads is `roomFrame` (the opening view reads the same one, seat plan BUILD-PLAN § 4 row 7).
  const fit = ed.slice(ed.indexOf('const roomFrame = () => {'), ed.indexOf('const overviewView = () => {'));
  assert.match(fit, /const fitView = \(\) => \{\s*const frame = roomFrame\(\);\s*if \(!frame\) return;\s*const v = fitRoom\(frame\.fit\);/, 'Fit is not the shared core’s');
  assert.match(fit, /room: \{ left: cell \? rect\.left - cell\.left : 0, top: cell \? rect\.top - cell\.top : 0, width: rect\.width, height: rect\.height \},/, 'the ROOM is not what is framed');
  assert.match(fit, /inset: cell \? \{ top: px\('--gs-stick-h'\), bottom: Math\.max\(0, px\('--sn-thumb-room'\) - px\('--sn-bottomdock-h'\)\) \} : undefined,/, 'the room is fitted under the chrome');
  assert.doesNotMatch(fit, /if \(!Number\.isFinite\(minX\)\)|fitW \/ bw/, 'Fit frames the tables again');
  // A sized room opens through the one opener; in Guests its fitted answer is Fit's own (never the old overview).
  assert.match(ed, /const frame = requestAnimationFrame\(\(\) => openViewRef\.current\(\)\);/, 'a sized room does not open through the one opener');
  assert.match(ed, /else if \(venueScaled && !inGuests\) overviewView\(\);/, 'a sized room opens on the old overview in Guests');
  assert.match(ed, /fitViewRef\.current\(\);\s*studioFitRef\.current = \{ z: zoomRef\.current, x: panRef\.current\.x, y: panRef\.current\.y \};\s*\}, 80\);[\s\S]{0,200}\}, \[tables\.length, addingTable\]\);/, 'the plan does not refit after an add or a draft');
});

test('2 · the draft says one line, in the thumb row’s toast — nothing across the floor’s foot; its seats wait for Done', () => {
  const draft = ed.slice(ed.indexOf('const buildDraft = () => {'), ed.indexOf('// Tap the P-chip to cycle'));
  assert.doesNotMatch(ed, /Built a starting floor/, 'the three-line notice is back');
  assert.match(draft, /seated at \$\{formatCount\(res\.tables\)\}/);
  assert.match(draft, /setFloorNote\(\{ text, undo: null \}\);/);
  // 🪑 10 Dec 2026 (controller review of #8967): the tables are made now, the seats wait in the list for Done.
  assert.match(draft, /fd\.set\('seat_later', '1'\);/, 'the draft writes its seats at once again');
  assert.match(draft, /queueSeat\(\{\s*label: 'Seat everyone for me',[\s\S]*?calls: \[\{ call: 'acceptArrange', fd: pf \}\],\s*ops: planOps\(plan\),/, 'the draft’s seats do not wait in the list');
  assert.doesNotMatch(ed, /const undoDraft = |draftUndoRef/, 'the draft has an Undo again');
  assert.match(ed, /: floorNote\s*\? \{[\s\S]{0,400}: floorNote\.text;[\s\S]{0,40}onUndo: floorNote\.undo,\s*lasting: floorNote\.lasting,\s*onDismiss: \(\) => setFloorNote\(null\),?\s*\}/, 'the floor’s line is not the toast');
  // ↩ A line may ask for the bulk Undo's life ("Put the venue's layout back": lib/seat-plan-engine/the-venue-layout-comes-back.test.ts).
  assert.match(ed, /const \[floorNote, setFloorNote\] = useState<\{ text: string; undo: \(\(\) => void\) \| null; named\?: \{ tableId: string; beside: string \| null \}; lasting\?: boolean \} \| null>\(null\);/);
  assert.match(ed, /if \(floorNote\) setMoveNote\(null\);/, 'an older seat-move line hides the floor’s newer one');
  assert.match(ed, /: !inGuests && \(notice \|\| \(autoRun && !isPhone\)\) \? 'notice'/, 'a notice strip can cover the zoom in Guests again');
  assert.match(ed, /: inGuests && notice\s*\? \{ text: notice, onUndo: null, bad: notice === refusedNotice, onDismiss: \(\) => setNotice\(null\) \}/, 'a plain notice is lost in Guests, or a refusal is drawn as a ✓');
});

test('3 · the draft uses the grid; its seats come back as a plan (seat_later); the server’s Undo takes back exactly its own tables', () => {
  const draft = actions.slice(actions.indexOf('export async function buildSeatingDraft('), actions.indexOf('export async function saveReceptionDesign('));
  assert.match(draft, /const grid = seatingGridLayout\(\s*seatingFloorOf\(floorPlan\),/, 'the draft is not laid out by the shared core');
  assert.match(draft, /const layout: Record<string, \{ x: number; y: number \}> = \{ \.\.\.spill, \.\.\.grid \};/, 'the grid does not win over the old layout');
  const undo = draft.slice(draft.indexOf("formData.get('undo_table_ids')"), draft.indexOf('if (existing.length > 0)'));
  assert.ok(undo.length > 0, 'the Undo intent is gone');
  assert.ok(draft.indexOf('await assertSeatingLockHeld(supabase, eventId, lockId);') < draft.indexOf("formData.get('undo_table_ids')"), 'Undo runs before the lock is checked');
  assert.ok(draft.indexOf('guestsOrStop(supabase, eventId)') < draft.indexOf("formData.get('undo_table_ids')"), 'Undo writes before the stop-readers');
  assert.match(undo, /\.delete\(\)\.eq\('event_id', eventId\)\.in\('table_id', ids\)/, 'Undo is not scoped to this event and these tables');
  // 🛡 The browser's ids are only a claim (ship review 21 Nov): the server checks they are ONE draft batch and that
  // every seat on them is still the solver's, BEFORE it deletes; otherwise the draft stays and the screen says so.
  const check = undo.indexOf('const stillTheDrafts =');
  assert.ok(check > 0 && check < undo.indexOf('.delete()'), 'Undo deletes without checking the tables are still the draft’s');
  assert.match(undo, /batch\.size === 1/, 'Undo no longer asks for one draft batch');
  assert.match(undo, /r\.placed_by === 'auto'/, 'a seat placed by hand no longer stops Undo');
  assert.match(undo, /if \(!stillTheDrafts\) \{[\s\S]{0,120}return \{ tables: 0, seated: 0, kept: true \};/, 'a refused Undo is not reported as kept');
  // 🪑 Seat later: nothing is seated before the plan goes back; the seats are the solver's rows, as a plan for the list.
  const later = draft.slice(draft.indexOf("if (formData.get('seat_later') === '1') {"), draft.indexOf('if (rows.length > 0) {'));
  assert.ok(later.length > 0, 'the draft cannot hand its seats back for the list');
  assert.doesNotMatch(later, /event_seat_assignments/, 'seat_later still writes a seat');
  assert.match(later, /rows: rows\.map\(\(r\) => \(\{ guest_id: r\.guest_id, table: r\.table_id, seat_number: r\.seat_number \}\)\),/);
  assert.match(later, /return \{ tables: tables\.length, seated: 0, planId, toSeat: rows\.length \};/);
});

test('4 · names come on a tap until they can be read', async () => {
  assert.match(ed, /const NAME_READABLE_PX = 7;/);
  assert.match(ed, /details\?\.host === 'guests'\s*\? Math\.max\(0\.72, Math\.min\(zoomMaxRef\.current \* 0\.85, NAME_READABLE_PX \/ \(SEAT_NAME_PX \* roundScale\)\)\)\s*: 0\.72;/, 'names print from a fixed zoom again');
  assert.match(ed, /const farLook = inGuests && !detail;/);
  // 🪑 The ring is the puck's; while chairs show, the table is drawn with them (owner 3 Dec).
  assert.match(ed, /\{farLook && !chairsOn \? <TableFillRing /);
  const ring = ed.slice(ed.indexOf('function TableFillRing('), ed.indexOf('function dominantColor('));
  assert.match(ring, /const tone = full \? 'text-success-600' : 'text-gold';/, 'green is not full / gold is not "has room"');
  assert.match(ring, /strokeDasharray=\{`\$\{c \* share\} \$\{c\}`\}/, 'the ring does not fill with the chairs');
  // The dark names card on a tapped table is retired (drawing PR #8920): the tap menu names the table, People lists who.
  assert.doesNotMatch(ed, /data-plan-table-names=/, 'the dark names card is back over the tap menu');
});

test('5 · the Spaces look: an ink outline, square corners, the hall’s name and size', () => {
  const wall = ed.slice(ed.indexOf('data-seat-room-wall="spaces"') - 200, ed.indexOf('data-seat-room-wall="spaces"') + 700);
  assert.match(wall, /className="pointer-events-none absolute inset-0 border-2 border-ink" data-seat-room-wall="spaces"/);
  assert.doesNotMatch(wall.slice(0, 330), /rounded/, 'the wall has round corners');
  assert.match(wall, /planRoomWords\(\{ widthM: roomM\.w, depthM: roomM\.d \}, venueHall\?\.name\)\.name/);
  assert.match(wall, /planRoomWords\(\{ widthM: roomM\.w, depthM: roomM\.d \}\)\.size/);
  // the hall's picture in Spaces (PlanPoster, out of the retired PlanMaker) draws the same wall: square, in the ink it sits in
  const poster = stripComments(readFileSync(join(process.cwd(), 'app', '_components', 'plan-poster.tsx'), 'utf8'));
  assert.match(poster, /<rect x=\{4\} y=\{4\} width=\{W - 8\} height=\{H - 8\} fill="none" className="stroke-current" strokeWidth=\{8\} \/>/, 'the Spaces wall changed — re-read this test');
  assert.doesNotMatch(poster, /<rect x=\{4\}[^>]*\brx=/, 'the Spaces wall has round corners');
});

test('6 · a moved table lines up through the core — on both plans — and says with what', () => {
  const drag = ed.slice(ed.indexOf('const snap = snapToLines({'), ed.indexOf('linedWithRef.current = lined;'));
  assert.ok(drag.length > 0, 'the couple’s drag no longer snaps through the core');
  assert.match(drag, /stage: \{ x: stage\.x, y: stage\.y \},/, 'the stage line is not a line');
  // 🪑 …naming the table as it SHOWS (lib/table-auto-name.ts, 27 Nov), not its stored label.
  assert.match(ed, /Lined up with \{shownNames\.get\(linedWithRef\.current!\) \?\? ''\}/);
  // a shop's hall IS this editor in venue mode (PlanMaker retired): the one snap is not skipped for a venue
  const guard = ed.slice(ed.lastIndexOf('if (', ed.indexOf('const snap = snapToLines({')), ed.indexOf('const snap = snapToLines({'));
  assert.doesNotMatch(guard, /isVenue|venueMode|source\.kind/, 'a shop’s Spaces does not line up through the same rule');
});

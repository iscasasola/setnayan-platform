/**
 * 🔒 THE PLAN OPENS TO LOOK, AND EVERY OLD LINK STILL LANDS (owner 12 Dec 2026, "Approve F"; drawing PR #9007,
 * `build-sessions/guests-headline-one-card-2026-12-12/`, frames F 4–7 and its Notes tab "F · old links").
 *
 *   · The Plan has two modes. VIEW: nothing moves by accident — a touch takes no lock, no ＋, a table tap opens its
 *     people; row 2 is a status line and Edit; on the plan a 2D | 3D toggle and "N not seated ›". EDIT: Room | Tables,
 *     the changes chip and Done (the shipped Done, no Undo), which saves and returns to view.
 *   · Old links map exactly as the Notes list them (the table below is the Notes tab, row for row).
 *
 * Sabotage (each seen red, then restored): `planLanding` sends `seat=map` to Edit → 1 · `seat=list` reaches the Plan →
 * 2 · the mount effect takes the lock in view → 4 · `touchTakes` drops its view check → 4 · the door counts the plan's
 * wider "not seated" → 5.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';
import { editOpensOn, notSeatedWords, planLanding, SEAT_EDIT_STOPS } from './seat-plan-steps';
import { guestsLandingView, guestsViewHref, makerItemMovedToViewHref, parseGuestsView, parseSeatView } from './guests-views';
import { legacyRedirectTarget } from './legacy-redirects';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, '..', 'app', 'dashboard', '[eventId]');
const read = (rel: string) => stripComments(readFileSync(join(APP, rel), 'utf8'));
const EDITOR = read('seating/_components/seating-editor.tsx');
const SEATING = read('seating/page.tsx');
const GUESTS = read('guests/page.tsx');
const BLUEPRINT = read('studio/indoor-blueprint/page.tsx');
const STEPS = read('seating/_components/seat-plan-steps.tsx');

const DONE = { roomSet: true, tables: 4 };
const NO_ROOM = { roomSet: false, tables: 0 };
const NO_TABLES = { roomSet: true, tables: 0 };

test('1 · the Notes’ link map: where each Plan address lands', () => {
  const rows: Array<[string | null, typeof DONE, ReturnType<typeof planLanding>]> = [
    // plain gview=seats → view, or Edit on the first step not done
    [null, DONE, { mode: 'view', look: '2d' }],
    [null, NO_ROOM, { mode: 'edit', step: 'room' }],
    [null, NO_TABLES, { mode: 'edit', step: 'tables' }],
    // seat=room · seat=tables → Edit on that step, whatever is done
    ['room', DONE, { mode: 'edit', step: 'room' }],
    ['tables', DONE, { mode: 'edit', step: 'tables' }],
    ['tables', NO_ROOM, { mode: 'edit', step: 'tables' }],
    // seat=3d → 3D · seat=map → 2D — both looks, even on an unfinished plan
    ['3d', DONE, { mode: 'view', look: '3d' }],
    ['3d', NO_ROOM, { mode: 'view', look: '3d' }],
    ['map', DONE, { mode: 'view', look: '2d' }],
    ['map', NO_TABLES, { mode: 'view', look: '2d' }],
    // an unknown seat is the plain address
    ['bogus', DONE, { mode: 'view', look: '2d' }],
  ];
  for (const [seat, facts, want] of rows) assert.deepEqual(planLanding(seat, facts), want, `seat=${seat} with ${JSON.stringify(facts)}`);
  assert.equal(editOpensOn(DONE), 'tables');
  assert.equal(editOpensOn(NO_ROOM), 'room');
  assert.deepEqual(SEAT_EDIT_STOPS.map((s) => s.label), ['Room', 'Tables'], 'Edit is not Room | Tables');
  for (const s of ['room', 'tables', '3d', 'map', 'list'] as const) assert.equal(parseSeatView(s), s, `seat=${s} is dropped before it reaches the plan`);
});

test('2 · seat=list opens Guests; march and walk open Guests shown as March; the rest stay on the Plan', () => {
  assert.equal(guestsLandingView('seats', 'list'), 'list', 'seat=list reaches the Plan');
  for (const s of [null, '3d', 'map', 'room', 'tables']) assert.equal(guestsLandingView('seats', s), 'seats', `seat=${s} left the Plan`);
  assert.equal(guestsLandingView('map', 'list'), 'map', 'seat=list moved a view that is not the Plan');
  assert.equal(parseGuestsView('march'), 'march');
  assert.equal(parseGuestsView('walk'), 'march', 'the old walk link does not open the March');
  assert.match(GUESTS, /const askedView = guestsLandingView\(parseGuestsView\(search\.gview\), typeof search\.seat === 'string' \? search\.seat : null\);/, 'the Guests page does not land seat=list on Guests');
  // The Plan carries its seat into the seat plan, and the seat plan into the editor’s landing.
  assert.match(GUESTS, /<SeatingPage params=\{Promise\.resolve\(\{ eventId \}\)\} searchParams=\{Promise\.resolve\(\{ host: 'guests', seat: gview === 'seats' \? search\.seat : undefined \}\)\} \/>/);
  assert.match(SEATING, /seat: seatParam \?\? null,/, 'the seat plan drops the seat it was asked for');
  assert.match(EDITOR, /const landing = planLanding\(details\?\.seat \?\? \(details\?\.open3d \? '3d' : null\), \{/, 'the editor does not land by planLanding');
});

test('3 · the old addresses forward the same way, through guestsViewHref', () => {
  const E = 'e1';
  assert.equal(legacyRedirectTarget(`/dashboard/${E}/plan3d`), guestsViewHref(E, 'seats', { seat: '3d' }), '/plan3d does not open 3D');
  assert.match(BLUEPRINT, /redirect\(guestsViewHref\(eventId, 'seats', \{ seat: 'map' \}\)\);/, '/studio/indoor-blueprint does not open 2D');
  assert.equal(makerItemMovedToViewHref(E, 'seating'), guestsViewHref(E, 'seats'), '/launch?tool=details&item=seating does not open the Plan');
  assert.equal(makerItemMovedToViewHref(E, 'seating', 'list'), guestsViewHref(E, 'seats', { seat: 'list' }));
  assert.equal(makerItemMovedToViewHref(E, 'march'), guestsViewHref(E, 'march'));
  assert.match(SEATING, /if \(!inMaker\) redirect\(guestsViewHref\(eventId, 'seats', \{ seat: viewParam === 'list' \? 'list' : null \}\)\);/, '/seating does not forward to the Plan');
});

test('4 · VIEW moves nothing: no lock on open or on a touch, no ＋, a table tap opens its people; Edit asks for the lock', () => {
  assert.match(EDITOR, /const \[planLook, setPlanLook\] = useState<boolean>\(\(\) => stepsOn && landing\.mode === 'view'\);/);
  assert.match(EDITOR, /if \(!isVenue && !planLook\) lock\.acquire\(\);/, 'opening the Plan in view takes the lock (and keeps others out)');
  assert.match(EDITOR, /const touchTakes = \(\): boolean => \{\s*if \(planLook\) return false;/, 'a touch in view starts editing');
  assert.match(EDITOR, /if \(planLook\) \{\s*if \(tap\.kind === 'table'\) return openLookTable\(tap\.id\);/, 'a table tap in view does not open its people');
  assert.match(EDITOR, /\.\.\.\(planLook \? \[\] : \[\{/, 'the ＋ add menu shows in view');
  assert.match(EDITOR, /const overThumb = in3d \? null : peopleOn \? seatBar : planLook \? null :/, 'the add tray floats over the plan in view');
  // The view's table: the shipped open table, in the house Sheet.
  const sheet = EDITOR.slice(EDITOR.indexOf('const lookTableSheet ='), EDITOR.indexOf('const onSelectViewRef'));
  // It opens only from view; a "＋ Seat a guest" from it starts Edit and keeps it up (test 6).
  // Re-aimed 14 Dec (lib/the-plan-chairs-take-a-tap.test.ts): `editThen` keeps the open table up while a Take off / Move
  // / Clear asked from it waits for the lock (the same as `pendingSeat` does for an empty chair).
  assert.match(sheet, /lookTableUnit && stepsOn && \(planLook \|\| canEdit \|\| pendingSeat \|\| editThen\) \? \(\s*<Sheet open onClose=\{\(\) => setLookTableKey\(null\)\}/);
  assert.match(sheet, /\{openTableBody\(lookTableUnit\.key, \{\s*showHub: false,\s*seatChair:/, 'the view’s table is not the shipped open table');
  // Its title is the name the table SHOWS on the plan and in the list (`nameOf`), never the raw row label — a live walk on
  // 13 Dec 2026 found the sheet saying "Table 1" for the table the plan and the list both call "Barkada".
  assert.match(sheet, /<span className="min-w-0 truncate">\{lookTableUnit\.members\.length > 1 \? lookTableUnit\.label : nameOf\(lookTableUnit\.lead\)\}<\/span>/, 'the open table is not titled with the name it shows');
  // Edit asks for the lock and opens on the first step not done; Done saves, releases and returns to view.
  const start = EDITOR.slice(EDITOR.indexOf('const startEdit = () => {'), EDITOR.indexOf('const doneAndLook'));
  assert.match(start, /setPlanLook\(false\);\s*goStep\(editOpensOn\(\{ roomSet: venueScaled, tables: tables\.length \}\)\);/);
  // Re-aimed 16 Dec (the-edit-button-always-asks.test.ts): a press on Edit also asks while a named editor holds the plan.
  assert.match(start, /if \(lockTakeable\(\) \|\| editPressAsks\(lock\.status, lock\.why, Boolean\(roomHolder\)\)\) \{\s*lock\.acquire\(\);/, 'Edit does not ask for the lock');
  assert.match(EDITOR, /const doneAndLook = \(\) => \{\s*if \(!canEdit\) return lookPlan\(\);\s*clearSelection\(\);\s*setAddingTable\(false\);\s*saveAll\(\{ release: true, then: lookPlan \}\);/, 'Done does not save, release and return to view');
  assert.match(EDITOR, /onClick=\{startEdit\}\s*data-seat-plan-edit=""/, 'row 2 in view has no Edit');
  assert.match(EDITOR, /trailing=\{doneSeat \?\? <ActionButton tone="brand" main icon=\{Check\} label="Done" onClick=\{lookPlan\} data-seat-plan-done="" \/>\}/, 'Edit has no way back to view');
  const strip = EDITOR.slice(EDITOR.indexOf('const doneSeat ='), EDITOR.indexOf('const planCorners ='));
  assert.doesNotMatch(strip, /Undo/, 'an Undo came back beside Done (the shipped Done has none)');
  // Edit is Room | Tables only (People is Guests; 3D is the view’s toggle).
  assert.match(STEPS, /const options: PillOption<SeatStop>\[\] = SEAT_EDIT_STOPS\.map\(/, 'Edit is not the Room | Tables choice');
  assert.match(STEPS, /<PillSelector label="Edit the plan" grow=\{false\} value=\{grid\?\.on \? 'grid' : stop\} options=\{choices\} onPick=\{pick\}/);
  assert.doesNotMatch(STEPS, /SEAT_STOPS\b/, 'Edit offers People or 3D again');
});

test('5 · on the plan in view: the 2D | 3D toggle and "N not seated ›", which counts exactly what it opens', () => {
  assert.equal(notSeatedWords(0), null, 'a "0 not seated" door is drawn');
  assert.equal(notSeatedWords(4), '4 coming, no seat', 'the door names its set (coming), never the line\'s wider "not seated"');
  assert.equal(notSeatedWords(1200), '1,200 coming, no seat', 'the count carries its comma');
  const corners = EDITOR.slice(EDITOR.indexOf('const planCorners ='), EDITOR.indexOf('const lookTableUnit'));
  assert.match(corners, /inGuests && stepsOn && !peopleOn && lookRow \?/, 'the corners show in Edit');
  assert.match(corners, /label="Look at the plan"[\s\S]*\{ key: '2d', label: '2D' \},\s*\{ key: '3d', label: '3D' \},/, 'there is no 2D | 3D toggle');
  assert.match(corners, /<ActionButton tone="neutral" icon=\{ChevronRight\} label=\{notSeated\} onClick=\{lens\.showUnseated\}[^>]*data-plan-not-seated-door="" \/>/);
  // The door counts Guests' own "No seat yet" (coming, no table) — the list it opens — never the plan's wider count.
  assert.match(EDITOR, /const noSeatYet = guests\.filter\(\(g\) => replyFilterMatches\(\{ guest_id: g\.guest_id, role: g\.role as GuestRow\['role'\], rsvp_status: g\.rsvp_status as GuestRow\['rsvp_status'\] \}, 'noseat', \{ tableOf: \(\) => g\.seated_table_id \?\? null \}\)\)\.length;\s*const notSeated = notSeatedWords\(noSeatYet\);/);
  const SCREEN = stripComments(readFileSync(join(APP, 'guests', '_components', 'guests-screen.tsx'), 'utf8'));
  assert.match(SCREEN, /const showUnseated = \(\) => \{\s*pickView\('list'\);\s*setReplyFilter\('noseat'\);/, 'the door does not open Guests narrowed to no seat');
  assert.match(SCREEN, /showUnseated: \(\) => showUnseatedRef\.current\(\),/);
});

test('6 · the gaps closed before hand-over: "N not seated ›" reads words then ›, nothing in view says "drag to move", an empty chair seats', () => {
  // › after the words, as drawn (F frame 4) — the shipped button, its icon put after the label.
  assert.match(EDITOR, /<ActionButton tone="neutral" icon=\{ChevronRight\} label=\{notSeated\} onClick=\{lens\.showUnseated\} className="flex-row-reverse" data-plan-not-seated-door="" \/>/);
  // 🔈 In view nothing moves: a table says what a tap does, and every part's spoken name drops "drag to move".
  assert.match(EDITOR, /const planEditWords = \(words: string\) => \(planLook \? '' : ` — \$\{words\}`\);/);
  assert.match(EDITOR, /aria-label=\{planLook \? `Open \$\{nameOf\(t\)\}, \$\{formatCount\(shownFilled\)\} of \$\{formatCount\(shownCap\)\} seated` : `\$\{nameOf\(t\)\} — drag to move`\}/);
  assert.doesNotMatch(EDITOR, /aria-label="[^"]*drag to move"|— tap to (?:edit|select), drag to move`/, 'a part tells a viewer to drag it');
  // ＋ Seat a guest (frame 7): the open table draws the picker on an empty chair; the pick is the plan's own seat, a waiting
  // change; from view it starts Edit with the same lock, and lands once the plan is this person's.
  const OPEN = stripComments(readFileSync(join(APP, 'seating', '_components', 'seat-open-table.tsx'), 'utf8'));
  assert.match(OPEN, /\{seatChair \? seatChair\(c\.n\) : <span className="text-ink\/60">Empty<\/span>\}/);
  // Re-aimed 17 Dec 2026 (seating/_components/a-chair-can-add-a-new-guest.test.ts): the chair keeps its picker when
  // everyone coming is seated but the Guests add door is open — a new name can still be added there, asking first.
  assert.match(EDITOR, /seatChair:\s*comingUnseated\.length > 0 \|\| canAddFromChair\s*\? \(n\) => \(\s*<SeatGuestPick[\s\S]{0,400}?onPick=\{\(k\) => seatFromOpenTable\(lookTableUnit\.key, n, k\)\}/);
  const seat = EDITOR.slice(EDITOR.indexOf('const seatFromOpenTable = '), EDITOR.indexOf('const seatGuestHereRef = '));
  // Re-aimed 14 Dec (lib/the-plan-chairs-take-a-tap.test.ts): the seat-here now says its one line once it lands
  // ("Ben → Table 3 · seat 10") — still seatGuestHere, still the lock asked first when there is none.
  assert.match(seat, /if \(canEdit\) \{[^{}]*?return seatGuestHere\(at\.table, guestId, at\.seat, \[\], \(landed\) => void \(landed && noteSeated\(guestId, at\.table, at\.seat\)\)\);\s*\}\s*if \(!lockTakeable\(\)\) return sayEditFirst\(\);/);
  assert.match(seat, /setPendingSeat\([^)]*\);\s*setPlanLook\(false\);[\s\S]*?lock\.acquire\(\);/);
  // Re-aimed 14 Dec (lib/the-plan-chairs-take-a-tap.test.ts): the waiting seat-here says its one line once it lands.
  assert.match(EDITOR, /if \(canEdit\) \{\s*const t = tables\.find\(\(x\) => x\.table_id === pendingSeat\.tableId\);\s*setPendingSeat\(null\);\s*if \(t\) \{\s*const \{ guestId: gid, seat \} = pendingSeat;\s*seatGuestHereRef\.current\(t, gid, seat, \[\], \(landed\) => void \(landed && noteSeated\(gid, t, seat\)\)\);/);
});

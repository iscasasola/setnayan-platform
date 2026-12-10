/**
 * a-seat-change-writes-nothing-before-done.test.ts — A SEAT CHANGE WRITES NOTHING BEFORE DONE (owner 10 Dec 2026,
 * DECISION_LOG 2026-12-10: seat changes wait for Done, Undo is removed from the seat plan, "Clear this table" added;
 * amendments: an X beside Done asks Save · Discard · Keep editing, and Done saves and STAYS; the question is ONE shared
 * piece, `components/leave-ask.tsx`, which the Event Hub maker takes unchanged. Drawing PR #8958,
 * `build-sessions/seat-plan-done-2026-12-10/`).
 *
 *   1 · NO SEAT WRITE AT THE PRESS — the editor calls no seat write by name: every seat change goes into the waiting
 *       list (`queueSeat`), and the ONE place that sends it is `sendWaiting` (through the `seatWrites` map and the one
 *       `acceptArrange` path), run by `saveAll`. The engine is asked only for a preview (`intent=preview`).
 *   2 · EVERY SEAT VERB QUEUES — trade, place, remove, lock, seat a group, seat here, swap two tables, a chair, Clear all
 *       seats, Seat all here, an accepted plan, Fill the rest, a role tier, the move sheet, Clear this table.
 *   3 · DONE SAVES THEN GIVES BACK — in order, stopping at the first refusal, then the layout, then the lock.
 *   4 · NO UNDO ON THE SEAT PLAN — no bulk Undo, no chair Undo, no drop Undo, no seat-step Undo.
 *   5 · THE X AND THE LEAVE QUESTION — the X sits beside Done; it, the Guests switch and a link ask first through the
 *       shared piece; the words are Save · Discard · Keep editing, never "Cancel". Done causes no navigation.
 *   6 · THE SEARCH ONLY FINDS — the seat plan's search keeps the plain magnifier and never adds a guest.
 *
 * Sabotage (each goes red): put `runGated(() => assignGuest(fd))` back in `place` · send the list from anywhere but
 * `sendWaiting` · drop the `break` on a refusal · release the lock before the layout is written · bring back
 * `undoAutoRun` or "Undo chair" · write "Cancel" in the leave question · make Done leave the screen · give the
 * seat-list search an Add.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { tapMenuFor } from '@/lib/seat-plan-tap-menu';

const WEB = process.cwd();
const HERE = join(WEB, 'app', 'dashboard', '[eventId]', 'seating', '_components');
const code = (f: string) => stripComments(readFileSync(f, 'utf8'));
const ED = code(join(HERE, 'seating-editor.tsx'));
const PHONE = code(join(HERE, 'seat-plan-phone.tsx'));
const LIST = code(join(HERE, 'seat-list.tsx'));
const SCREEN = code(join(WEB, 'app', 'dashboard', '[eventId]', 'guests', '_components', 'guests-screen.tsx'));

/** The body of `const name = (...) => { ... };` — from its start to the next top-level `const` of the component. */
function body(name: string): string {
  const at = ED.indexOf(`const ${name} = `);
  assert.ok(at >= 0, `${name} is gone from the editor`);
  const next = ED.indexOf('\n  const ', at + 10);
  return ED.slice(at, next < 0 ? undefined : next);
}

const SEAT_WRITES = ['assignGuest', 'unassignGuest', 'swapSeats', 'toggleSeatLock', 'assignGroup', 'swapTableOccupants', 'setTableSeat', 'autoArrange'];

test('1 · the editor calls no seat write at the press — only the list sends them', () => {
  for (const w of SEAT_WRITES) {
    assert.doesNotMatch(ED, new RegExp(`\\b${w}\\(`), `${w}( is called outside the waiting list`);
  }
  // The engine is only ASKED (a preview writes nothing) for Fill the rest and a role tier.
  assert.deepEqual(ED.match(/\b(lockAndFill|seatRoleAtTable)\([^)]*\)/g), ['lockAndFill(ask)', 'seatRoleAtTable(ask)']);
  assert.equal((ED.match(/ask\.set\('intent', 'preview'\);/g) ?? []).length, 2, 'Fill the rest or a role tier writes at the press');
  // The ONE sender: the map of the shipped writes, under the lock held now, in order.
  const send = body('sendWaiting');
  assert.match(send, /for \(const c of list\)/);
  assert.match(send, /const fd = pendingForm\(call, lock\.lockId\);/);
  assert.match(send, /: await seatWrites\[call\.call\]\(fd\);/);
  assert.match(send, /\(arrangeCalls\?\.accept \?\? acceptArrange\)\(eventId, String\(fd\.get\('plan_id'\) \?\? ''\), \{ lockId: lock\.lockId, rebase: true \}\)/);
  assert.match(send, /if \(refused\) \{\s*reason = refused;\s*break;\s*\}/, 'a refused change does not stop the run');
  assert.equal((ED.match(/seatWrites\[/g) ?? []).length, 1, 'the list is sent from a second place');
  assert.match(ED.slice(ED.indexOf('const seatWrites: Record<'), ED.indexOf('const sendWaiting')), /assignGuest,\s*unassignGuest,\s*swapSeats,\s*swapTableOccupants,\s*assignGroup,\s*seatRoleAtTable,\s*toggleSeatLock,\s*lockAndFill,\s*autoArrange,\s*setTableSeat,/);
});

test('2 · every seat verb goes into the waiting list', () => {
  for (const name of ['tradeSeats', 'place', 'unseat', 'toggleLock', 'seatGroupMembers', 'seatGuestHere', 'doSwapTables', 'toggleSeat', 'runClearAll', 'seatAllHere', 'acceptPlan', 'runFillAroundLocked', 'seatTierHere', 'clearTable']) {
    const b = body(name);
    assert.match(b, /queueSeat\(\{/, `${name} no longer waits for Done`);
    assert.doesNotMatch(b, /applyGuestOpt\(/, `${name} draws its own optimistic seat instead of the list`);
  }
  // The move sheet (`moveTo`) waits too.
  assert.match(ED, /const calls = \[\.\.\.legs\]\.map\(/);
  // The overlay: what the plan draws is the saved seats with the list laid over them.
  assert.match(ED, /const guestsBase = useMemo\(\(\) => overlaySeatChanges\(guestsSaved, waiting\), \[guestsSaved, waiting\]\);/);
  assert.match(ED, /const tablesBase = useMemo\(\(\) => overlayChairs\(tablesSaved, waiting\), \[tablesSaved, waiting\]\);/);
  // Previews and the seat check plan on the plan AS DRAWN while changes wait.
  assert.match(ED, /seats: waitingRef\.current\.length > 0 \? overlaySeats\(guests\) : null,/);
  assert.match(ED, /askDryRun\(eventId, waitingRef\.current\.length > 0 \? overlaySeats\(guestsNowRef\.current\) : null\)/);
});

test('3 · Done saves the list, then the layout, then gives the plan back; a part is never said as saved', () => {
  const save = body('saveAll');
  const sent = save.indexOf('await sendWaiting()');
  const layout = save.indexOf('await writeLayoutNow()');
  const release = save.indexOf('lock.release()');
  assert.ok(sent > 0 && layout > sent && release > layout, 'Done does not send the list, then the layout, then release');
  assert.match(save, /if \(r\.failed > 0\) \{[\s\S]*?doneWords\(r\.total, r\.failed, r\.reason\), onUndo: again, actionLabel: 'Try again', bad: true, lasting: true/);
  assert.match(save, /localStorage\.removeItem\(seatDraftKey\(eventId\)\)/, 'a saved list stays kept on the device');
  assert.match(body('doneEditing'), /saveAll\(\{ release: true \}\);/);
  assert.match(ED, /label="Done" waiting=\{saving\} onClick=\{doneEditing\} data-seat-plan-done=""/);
  // ⌘S saves everything and keeps editing.
  assert.match(ED, /if \(canEdit && \(waiting\.length > 0 \|\| layoutDirty\)\) saveAll\(\{ release: false \}\);/);
  assert.doesNotMatch(ED, /releaseAfterSave/, 'the old layout-only Done is back');
});

test('4 · no Undo is left on the seat plan', () => {
  for (const gone of ['undoAutoRun', 'undoSeatRemoval', 'undoMove', 'putBack', 'seatMoveUndo', 'Undo chair', 'data-seat-plan-undo', 'pushUndo({\n        label: backAlong']) {
    assert.ok(!ED.includes(gone), `${gone} is back in the editor`);
  }
  assert.match(ED, /const autoRunToast: SeatToastSay \| null = autoRun \? \{ text: autoRun\.text, onUndo: null, lasting: true, onDismiss: \(\) => setAutoRun\(null\) \} : null;/);
  assert.doesNotMatch(ED, /data="seat-step" action=/, 'the seat step’s status line has an Undo again');
  assert.doesNotMatch(PHONE, /data="seat-step" action=/, 'the phone dock’s seat step has an Undo again');
  // Every move line is said without an Undo.
  assert.equal((ED.match(/setMoveNote\(\{[^}]*undo: (?!null)/g) ?? []).length, 0, 'a move line carries an Undo again');
});

test('5 · the X sits beside Done, leaving with changes asks Save · Discard · Keep editing, and Done stays', () => {
  const LEAVE = code(join(WEB, 'components', 'leave-ask.tsx'));
  // The X (owner 10 Dec 2026: "an X button instead of back button"), from the shared piece, beside Done.
  assert.match(ED, /import \{ LeaveAskSheet, LeaveClose, useLeaveAsk \} from '@\/components\/leave-ask';/, 'the seat plan has its own leave piece again');
  assert.match(ED, /\{lens\?\.leaveSeats \? <LeaveClose onClick=\{lens\.leaveSeats\} \/> : null\}/);
  const x = ED.indexOf('<LeaveClose ');
  const done = ED.indexOf('data-seat-plan-done');
  assert.ok(x > 0 && done > x && done - x < 400, 'the X is not beside Done');
  assert.doesNotMatch(ED, /label="Back"|icon=\{ArrowLeft\}/, 'the ← Back is back (the owner asked for an X)');
  assert.match(LEAVE, /icon=\{X\} label=\{label\}/);
  // The shared question: those words, never "Cancel"; nothing unsaved → it goes at once.
  assert.match(LEAVE, /label="Discard"/);
  assert.match(LEAVE, /label="Save"/);
  assert.match(LEAVE, /label="Keep editing"/);
  assert.doesNotMatch(LEAVE, /Cancel/, 'the owner ruled out "Cancel"');
  assert.match(LEAVE, /if \(!latest\.current\.dirty\) return false;/, 'X with nothing waiting asks anyway');
  assert.match(ED, /dirty: !isVenue && canEdit && changeCount > 0,/);
  assert.match(ED, /onSave: \(go\) => saveAll\(\{ release: false, then: go \}\),/, 'Save does not save before leaving');
  assert.match(ED, /<LeaveAskSheet leave=\{leave\} title=\{`Save your \$\{changesWords\(changeCount, formatCount\)\}\?`\}/);
  // The Guests | Seats switch asks the plan first; the plan registers the question.
  assert.match(SCREEN, /if \(gview === 'seats' && v !== 'seats' && seatsApi\.current\?\.confirmLeave\?\.\(\(\) => pickViewNow\(v, seat\)\)\) return;/);
  assert.match(ED, /confirmLeave: \(go\) => askLeaveRef\.current\(go, \{ view: true \}\)/);
  assert.match(SCREEN, /leaveSeats: \(\) => openGuestsRef\.current\(\),/);
  // A link to another page asks too (the shared piece's `links`).
  assert.match(ED, /links: !isVenue,/);
  assert.match(LEAVE, /if \(ask\(\(\) => router\.push\(to\)\)\) \{/);
  // Done saves and STAYS (owner 10 Dec 2026: "Done will not leave the screen"): no navigation, no `then`, no way out.
  const doneBody = body('doneEditing');
  assert.match(doneBody, /saveAll\(\{ release: true \}\);/);
  const save = ED.slice(ED.indexOf('const saveAll = '), ED.indexOf('const doneEditing = '));
  for (const nav of [doneBody, save]) {
    assert.doesNotMatch(nav, /router\.(push|replace|back)|leaveSeats|openGuests|window\.location|pickView/, 'Done leaves the screen');
  }
  assert.match(ED, /label="Done" waiting=\{saving\} onClick=\{doneEditing\}/);
});

test('6 · Clear this table lives under More in People, and in both table sheets', () => {
  assert.deepEqual(tapMenuFor('people', 'table'), { actions: ['people'], main: 'people', more: true });
  assert.match(ED, /more && tapStep === 'people'\s*\? \(close\) => clearTablePart\(st\.table_id, close\)/);
  assert.match(ED, /\{canEdit \? clearTablePart\(peopleTable\.table_id\) : null\}/);
  assert.match(LIST, /\{canEdit && clearTable \? clearTable\(unit\.key\) : null\}/);
  // Locked seats stay.
  assert.match(body('clearTableFacts'), /const off = at\.filter\(\(g\) => !g\.seat_locked\);/);
});

test('7 · the seat plan’s search only finds who is on the list: the plain magnifier, no Add', () => {
  const at = LIST.indexOf('placeholder="Search anyone, seated or not"');
  assert.ok(at > 0, 'the seat-list search is gone');
  const near = LIST.slice(at - 600, at + 600);
  assert.match(near, /<Search aria-hidden/);
  assert.doesNotMatch(near, /UserPlus|search-add|SearchAdd|label="Add/, 'the seat plan’s search adds a guest');
});

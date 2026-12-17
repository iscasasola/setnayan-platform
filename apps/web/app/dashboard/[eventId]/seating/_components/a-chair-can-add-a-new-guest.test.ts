/**
 * ➕ A CHAIR'S "SEAT A GUEST" CAN ADD A NEW GUEST — ASKING FIRST (owner 17 Dec 2026: *"if the name is gone, it can also
 * add a guest but must have a question, add this, and the details we need for its quick add similar to guests"*, then
 * *"the same search bar"*).
 *
 * Held here:
 *   · what a typed line offers (`seatPickTyped`): names that match are found; a name already on the list (seated, or not
 *     coming) is said, never added twice; only a name nobody has is offered to add;
 *   · the offer only ASKS — the one write (`door.add`) sits behind the question's Add, never behind the offer row or a
 *     first Enter;
 *   · the details are the Guests search bar's own (`AddWordChips`) and the write is its own queued add (`queueTypedGuest`
 *     → `addSingleGuest`), handed down by the Guests screen — no second form, no second write path;
 *   · only a SAVED add is handed to the plan, which seats them through the shipped single-guest seat (`seatGuestHere`,
 *     via `seatFromOpenTable` on the open table) — a failed add says so in the picker and is never drawn as seated.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { seatPickAddQuestion, seatPickTyped, type SeatPickListed } from './seat-guest-pick';

/** Invented names — no real event's guests. */
const EVERYONE: SeatPickListed[] = [
  { name: 'Ana Halimbawa', rsvp_status: 'yes', table: 'Table 3' },
  { name: 'Ben Sample', rsvp_status: 'declined', table: null },
  { name: 'Cora Placeholder', rsvp_status: 'pending', table: null },
];

const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const read = (rel: string) => readFileSync(path.join(__dirname, rel), 'utf8');

test('names that match are found, and too little typed offers nothing', () => {
  assert.deepEqual(seatPickTyped('ana', 1, EVERYONE), { kind: 'find' });
  assert.deepEqual(seatPickTyped('x', 0, EVERYONE), { kind: 'find' });
  assert.deepEqual(seatPickTyped('   ', 0, EVERYONE), { kind: 'find' });
});

test('a new name is offered to add, spaces tidied', () => {
  assert.deepEqual(seatPickTyped('  Dina   Newname ', 0, EVERYONE), { kind: 'add', name: 'Dina Newname' });
});

test('a name already on the list is said, never offered as a second copy', () => {
  const seated = seatPickTyped('ana halimbawa', 0, EVERYONE);
  assert.equal(seated.kind, 'on-list');
  assert.match(seated.kind === 'on-list' ? seated.words : '', /already on your list, at Table 3/);
  const declined = seatPickTyped('Ben Sample', 0, EVERYONE);
  assert.equal(declined.kind, 'on-list');
  assert.match(declined.kind === 'on-list' ? declined.words : '', /not coming/);
});

test('the question names the person and the chair, and is a question', () => {
  const q = seatPickAddQuestion('Dina Newname', 'chair 4');
  assert.match(q, /Dina Newname/);
  assert.match(q, /chair 4/);
  assert.ok(q.endsWith('?'));
});

test('the picker asks first: the one write is behind the question’s Add, never the offer row or a first Enter', () => {
  const src = strip(read('seat-guest-pick.tsx'));
  assert.equal(src.match(/door\.add\(/g)?.length, 1, 'one write call');
  assert.match(src, /const confirm = \(line: string\) => \{\s*if \(!door\) return;\s*const res = door\.add\(line\);/);
  // The offer row only asks.
  assert.match(src, /data-seat-pick-add-ask="">\s*<ActionButton tone="brand" icon=\{Plus\} label=\{`Add “\$\{typed\.name\}” as a guest\?`\} onClick=\{ask\}/);
  // Enter asks first; only once asked is it the confirm.
  assert.match(src, /if \(confirming\) confirm\(query\);\s*else ask\(\);/);
  // The confirm step is the Guests bar's own word bar, its Add the yes.
  assert.match(src, /door\.WordBar\(\{ line: query, setLine: typeLine, needs, onAdd: confirm \}\)/);
});

test('only a saved add reaches the plan; a failed one is said in the picker with Try again', () => {
  const src = strip(read('seat-guest-pick.tsx'));
  assert.match(src, /pending\.status !== 'saved' \|\| !pending\.guestId/);
  assert.equal(src.match(/onAdded\?\.\(/g)?.length, 1);
  assert.match(src, /pending\.status === 'failed'[\s\S]*role="alert"[\s\S]*guestAdds\.retry\(pending\.key\)/);
});

test('the plan seats a new guest through the shipped single-guest seat, in that chair', () => {
  const ed = strip(read('seating-editor.tsx'));
  assert.match(ed, /onAdded=\{\(id\) => setNewSeat\(\{ guestId: id, unitKey: lookTableUnit\.key, n \}\)\}/);
  assert.match(ed, /onAdded=\{\(id\) => setNewSeat\(\{ guestId: id, tableId: blankTable\.table_id, seat: blankAt\.seat \}\)\}/);
  assert.match(ed, /if \('unitKey' in s\) return seatFromOpenTable\(s\.unitKey, s\.n, s\.guestId\);/);
  assert.match(ed, /seatGuestHere\(at\.table, s\.guestId, at\.seat, \[\],/);
  // Seated only once the page has read them back; a chair somebody else took is said, nobody moves.
  assert.match(ed, /if \(!newSeat \|\| !guestsById\.has\(newSeat\.guestId\)\) return;/);
  assert.match(ed, /if \(sits\) return setNotice\(/);
});

test('the Guests screen hands down its own word bar and its own queued add — and nothing to a viewer', () => {
  const gs = strip(read('../../guests/_components/guests-screen.tsx'));
  assert.match(gs, /<GuestAddDoorContext\.Provider value=\{addDoor\}>/);
  const door = gs.slice(gs.indexOf('const addDoor = useMemo'), gs.indexOf('const addDoor = useMemo') + 2500);
  assert.match(door, /writesOff\s*\?\s*null/);
  assert.match(door, /<AddWordChips/);
  assert.match(door, /queueTypedGuest\(eventId, line, addPicks\.side, addSingleGuest, guestAdds, picksForAdd\(/);
});

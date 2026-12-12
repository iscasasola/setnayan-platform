/**
 * the-guest-card-seat-is-live.test.ts — the guest card's Seat (seat plan part 2a, spec #8979 · drawing `guest-card-light`).
 *
 * The card says "Table 1 · Seat 2 · At their table: …" with a "Seating ›" door, keeps its Table dropdown and gains a
 * Priority (1–4, `seating_priority`). From Guests the two picks post with the card as they always have; while the seat
 * plan is on screen they are changes in the plan's waiting list (op 'priority', the shipped `setGuestSeatingPriority`)
 * and wait for Done. The P-chip on the plan waits for Done too — no priority is written at a press any more.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applySeatOp, changedGuestIds, foldSeatChange, PENDING_CALLS, type PendingSeatChange } from './seat-plan-pending';

const ROOT = join(__dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const G_DIR = 'app/dashboard/[eventId]/guests/';
const EDITOR = read('app/dashboard/[eventId]/seating/_components/seating-editor.tsx');

const guest = (id: string, p: number | null = null) => ({ guest_id: id, seated_table_id: null, seat_number: null, seat_locked: false, seating_priority: p });
const change = (id: string, guestId: string, value: number | null): PendingSeatChange => ({
  id,
  at: 0,
  label: guestId,
  detail: '',
  calls: [{ call: 'setGuestSeatingPriority', fields: [['guest_id', guestId], ['priority', value === null ? '' : String(value)]] }],
  ops: [{ type: 'priority', guestId, value }],
});

test('1 · a priority is a waiting change: drawn at once, counted once, folded, sent by the shipped call', () => {
  assert.ok((PENDING_CALLS as readonly string[]).includes('setGuestSeatingPriority'));
  const saved = [guest('a'), guest('b', 2)];
  const now = applySeatOp(saved, { type: 'priority', guestId: 'a', value: 1 });
  assert.equal(now.find((g) => g.guest_id === 'a')?.seating_priority, 1);
  assert.deepEqual(changedGuestIds(saved, now), ['a'], 'a changed priority is not one change');
  // Two presses on one guest fold into the last; back to the saved value, nothing waits.
  const one = foldSeatChange([], change('w1', 'a', 1), saved, []);
  const two = foldSeatChange(one, change('w2', 'a', 3), saved, []);
  assert.deepEqual(two.map((c) => c.id), ['w2'], 'a second priority press keeps the first write');
  assert.deepEqual(foldSeatChange(two, change('w3', 'a', null), saved, []), [], 'back to their role’s priority, something still waits');
});

test('2 · the plan writes no priority at a press — the P-chip and the card queue it', () => {
  assert.doesNotMatch(EDITOR, /runGated\(\(\) => setGuestSeatingPriority\(/, 'a priority is written before Done');
  const set = EDITOR.slice(EDITOR.indexOf('const setPriority = '), EDITOR.indexOf('const cyclePriority = '));
  assert.match(set, /calls: \[\{ call: 'setGuestSeatingPriority', fd \}\],\s*ops: \[\{ type: 'priority', guestId, value \}\],/);
  assert.match(EDITOR, /const cyclePriority = \(g: SeatingGuest\) => \{\s*setPriority\(/);
});

test('3 · the card reads the plan only while Seats is on screen; elsewhere it posts as it always has', () => {
  assert.match(EDITOR, /const cardPlanOn = inGuests && lens\?\.view === 'seats';/, 'the card waits for Done off the seat plan');
  assert.match(EDITOR, /useEffect\(\(\) => \(cardPlanOn \? \(\) => setSeatCardPlan\(null\) : undefined\), \[cardPlanOn\]\);/, 'the plan stays in charge of the card after it leaves');
  const seat = read(G_DIR + '_components/guest-card-seat.tsx');
  const posted = seat.slice(seat.indexOf(') : ('));
  assert.match(posted, /<Pick name="table_id"[^>]*\/>\s*<input type="hidden" name="table_posted" value="1" \/>/, 'the Table dropdown left the card');
  assert.match(posted, /<Pick name="seating_priority"[^>]*\/>\s*<input type="hidden" name="priority_posted" value="1" \/>/);
  const live = seat.slice(seat.indexOf('{plan ? ('), seat.indexOf(') : ('));
  assert.doesNotMatch(live, /name="table_posted"|name="priority_posted"/, 'inside seating the card still saves at once');
  assert.match(live, /plan\.moveTo\(guestId, k \|\| null\)/);
  assert.match(live, /plan\.setPriority\(guestId, priorityOfKey\(k\)\)/);
  // The server writes the posted priority under the card's own merge rule.
  const action = read(G_DIR + '[guestId]/actions.ts');
  assert.match(action, /if \(priorityPosted && \(!merge\.based \|\| merge\.changed\.has\('seating_priority'\)\)\) \{/);
  // The card body draws the one Seat piece.
  assert.match(read(G_DIR + '_components/guest-card-body.tsx'), /<GuestCardSeat\s+guestId=\{guest\.guest_id\}/);
});

test('4 · "At their table" and "Seating ›" come from the Guests screen’s own list — no read of their own', () => {
  const screen = read(G_DIR + '_components/guests-screen.tsx');
  assert.match(screen, /setSeatCardRoster\(\{\s*matesOf:/);
  assert.match(screen, /seatAt: \(id\) => openSeatAtRef\.current\(id\),/);
  const seat = read(G_DIR + '_components/guest-card-seat.tsx');
  assert.doesNotMatch(seat, /supabase|from\('/, 'the card seat reads the database itself');
  assert.match(seat, /roster\.seatAt\(guestId\);\s*inspector\?\.close\(\);/, 'Seating › does not open the plan');
  // A table nobody else sits at says nothing — never "At their table:" with no names.
  assert.match(seat, /\{mates && mates\.length > 0 \? \(/);
});

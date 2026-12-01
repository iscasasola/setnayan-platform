/**
 * suppliers-face.test.ts — THE SUPPLIERS FACE: booked + still needed, ONE list by date (owner 1 Dec 2026, "Approve it",
 * DECISION_LOG "SIMPLER EVENT DASHBOARD DRAWING APPROVED"; drawing `prototypes/event_dashboard_simpler_2026-12-01/`
 * S1 · S2 · S3; brief § 3.3).
 *
 * Held, each as a property run against the shipped code:
 *   1 · A STILL-NEEDED ROW'S BOOK-BY DATE IS THE PLAN'S, NEVER INVENTED — the Planning Stage task that books that kind of
 *       supplier (its moved date when the host moved it); no task / no date → "No date yet"; the task read refused →
 *       "Couldn't read the date" (never "No date yet", never blank).
 *   2 · STILL NEEDED IS BUILD'S OWN LINES WITH NOBODY BOOKED — the same ring Find lists, never a second count.
 *   3 · BOOKED, BY DATE — the next date each supplier is owed something, soonest (overdue) first; then the asks with no
 *       date; then the settled. Amount owed: unknown is last, never read as 0.
 *   4 · WIRED — the page reads the tasks through the ONE list (`fetchPreparationAgenda`), maps a Find row to its plan
 *       group (`planGroupForTile`), hands the face to the Booked body; no `?tab=` opens the face; Build is in ⚙.
 *
 * Sabotage (1 Dec 2026, each reverted, each red): `stillNeededOf` returning `{ kind: 'none' }` for a refused read (1) ·
 * `.filter((l) => l.booked == null)` dropped (2) · the date band compared descending (3) · the page's `groupOfTile`
 * swapped for `() => null` (4).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { bookingTaskKeyForGroup } from './planning-twins';
import {
  BOOK_BY_NONE,
  BOOK_BY_UNREAD,
  bookByWords,
  faceView,
  sortBooked,
  stillNeededOf,
  type StillNeededLine,
} from './suppliers-face';
import type { BookedRow } from './booked-rows';

const WEB = join(process.cwd());
const read = (...p: string[]) => stripComments(readFileSync(join(WEB, ...p), 'utf8'));

const GROUP: Record<string, string> = { catering: 'catering', photo_video: 'photography', shoes: 'nothing_books_it' };
const groupOfTile = (tile: string) => GROUP[tile] ?? null;

const LINES: StillNeededLine[] = [
  { tile: 'reception', label: 'Reception', booked: { vendorId: 'v1' } },
  { tile: 'photo_video', label: 'Photo & Video', booked: null },
  { tile: 'catering', label: 'Catering', booked: null },
  { tile: 'shoes', label: 'Shoes', booked: null },
];

test('1 · the book-by date is the Planning Stage task’s — never invented; none → "No date yet"; refused → said', () => {
  assert.equal(bookingTaskKeyForGroup('catering'), 'book_caterer');
  assert.equal(bookingTaskKeyForGroup('photography'), 'book_photo');
  assert.equal(bookingTaskKeyForGroup('nothing_books_it'), null);
  const tasks = [
    { templateKey: 'book_caterer', dateIso: '2026-03-14' },
    // The host moved this one in Planning Stage — the one list already hands the moved date (`taskItemsFrom`).
    { templateKey: 'book_photo', dateIso: '2026-02-01' },
  ];
  const rows = stillNeededOf({ lines: LINES, tasks, groupOfTile });
  assert.deepEqual(
    rows.map((r) => [r.tile, r.bookBy]),
    [
      ['photo_video', { kind: 'date', iso: '2026-02-01' }],
      ['catering', { kind: 'date', iso: '2026-03-14' }],
      ['shoes', { kind: 'none' }],
    ],
  );
  // A task with no date (an event with no date yet) is "No date yet" — never a date made up from anything else.
  const undated = stillNeededOf({ lines: LINES, tasks: [{ templateKey: 'book_caterer', dateIso: null }], groupOfTile });
  assert.deepEqual(undated.find((r) => r.tile === 'catering')?.bookBy, { kind: 'none' });
  assert.deepEqual(undated.find((r) => r.tile === 'photo_video')?.bookBy, { kind: 'none' }, 'a missing task is invented');
  // Refused: every row with a task to read says so; a category no task books still has no date to find.
  const refused = stillNeededOf({ lines: LINES, tasks: null, groupOfTile });
  assert.deepEqual(refused.find((r) => r.tile === 'catering')?.bookBy, { kind: 'unread' });
  assert.deepEqual(refused.find((r) => r.tile === 'shoes')?.bookBy, { kind: 'none' });
  const now = new Date('2026-01-10T12:00:00');
  assert.equal(bookByWords({ kind: 'date', iso: '2026-03-14' }, now), 'Book by Mar 14');
  assert.equal(bookByWords({ kind: 'date', iso: '2027-03-14' }, now), 'Book by Mar 14, 2027');
  assert.equal(bookByWords({ kind: 'none' }), BOOK_BY_NONE);
  assert.equal(bookByWords({ kind: 'unread' }), BOOK_BY_UNREAD);
  assert.notEqual(BOOK_BY_UNREAD, BOOK_BY_NONE);
});

test('2 · still needed is Build’s own lines with nobody booked — every booked line leaves, nothing is added', () => {
  const rows = stillNeededOf({ lines: LINES, tasks: [], groupOfTile });
  assert.deepEqual(rows.map((r) => r.tile).sort(), ['catering', 'photo_video', 'shoes']);
  assert.equal(stillNeededOf({ lines: [LINES[0]!], tasks: [], groupOfTile }).length, 0, 'a booked category is still needed');
});

const row = (name: string, next: BookedRow['next'], extra: Partial<BookedRow> = {}): BookedRow =>
  ({ vendorId: name, name, service: null, money: null, pill: { text: 'Booked ✓', tone: 'ok' }, where: null, next, ...extra }) as BookedRow;

test('3 · booked is sorted by the next date each is owed something — overdue first; undated asks; then settled', () => {
  const rows = [
    row('settled', { kind: 'paid_in_full', paidPhp: 1 }),
    row('chapter', { kind: 'said', text: 'needs a chapter', needsYou: true }),
    row('dec12', { kind: 'due', label: 'Balance', amountPhp: 1, dueDate: '2026-12-12', late: false }),
    row('late', { kind: 'due', label: 'Deposit', amountPhp: 1, dueDate: '2026-09-01', late: true }),
    row('price', { kind: 'set_price' }),
  ];
  assert.deepEqual(sortBooked(rows, 'date').map((r) => r.name), ['late', 'dec12', 'chapter', 'price', 'settled']);
  const owed = [
    row('unknown', { kind: 'set_price' }),
    row('small', { kind: 'set_price' }, { money: { agreedPhp: 10, paidPhp: 0, owedPhp: 10 } }),
    row('big', { kind: 'set_price' }, { money: { agreedPhp: 90, paidPhp: 0, owedPhp: 90 } }),
  ];
  assert.deepEqual(sortBooked(owed, 'owed').map((r) => r.name), ['big', 'small', 'unknown'], 'an unknown amount is read as 0');
  // Show & sort (S3): "Still needed" hides the booked group; "Waiting for payment" keeps only rows that owe a payment.
  const v = faceView({ booked: rows, stillNeeded: [], show: 'still', sort: 'date', search: '' });
  assert.equal(v.booked, null);
  const pay = faceView({ booked: rows, stillNeeded: [], show: 'payment', sort: 'date', search: '' });
  assert.deepEqual(pay.booked?.map((r) => r.name), ['late', 'dec12']);
  assert.equal(pay.stillNeeded, null);
  const found = faceView({ booked: rows, stillNeeded: [{ tile: 't', label: 'Catering', bookBy: { kind: 'none' } }], show: 'all', sort: 'date', search: 'cater' });
  assert.deepEqual(found.booked, []);
  assert.equal(found.stillNeeded?.length, 1);
});

test('4 · wired: the one list’s tasks, the plan group of a Find row, the face handed down; no ?tab= opens it; Build in ⚙', () => {
  const page = read('app', 'dashboard', '[eventId]', 'vendors', 'page.tsx');
  // The read lives in its own reader (batch 1 Dec 2026): a READ of the event's date fields, so the page that also
  // writes is not mistaken for an event-date writer (lib/event-date-floor.test.ts). The page hands it the event row.
  const reader = read('lib', 'suppliers-face.server.ts');
  assert.match(page, /const planTasksRead = startRead\(\s*readStillNeededTaskDates\(supabase, eventId, \{\s*event: ev,\s*profile,/, 'the page no longer reads the book-by dates through the one reader');
  assert.match(reader, /fetchPreparationAgenda\(\{[\s\S]{0,600}?only: 'todo',/, 'the book-by dates no longer come from the one list');
  assert.match(reader, /if \(agenda\.unread\.includes\('task'\)\) return null;/, 'a refused task read is no longer said');
  assert.match(reader, /catch \{\s*return null;\s*\}/, 'a thrown task read is no longer said as refused');
  assert.match(page, /stillNeededOf\(\{ lines: buildLines, tasks: await planTasksRead, groupOfTile: planGroupForTile \}\)/);
  assert.doesNotMatch(page, /readChecklistItems|event_checklist_items/, 'the page reads the plan’s tasks around the one list');
  assert.match(page, /bookedSlot=\{teamSlotWith\(faceFacts\)\}/);
  assert.match(page, /: findOnly\s*\? 'shortlist'\s*: SUPPLIERS_MODE_TAB\.booked;/, 'no ?tab= no longer opens the face');
  const body = read('app', 'dashboard', '[eventId]', 'vendors', '_components', 'booked-body.tsx');
  assert.match(body, /<SuppliersFace\b/, 'the Booked body no longer draws the face');
  // The chapters sheet stays as it is (brief: it already remembers "Not now").
  assert.match(body, /<WhereAsk eventId=\{eventId\} rows=\{booked\} \/>/);
  const face = read('app', 'dashboard', '[eventId]', 'vendors', '_components', 'suppliers-face.tsx');
  assert.match(face, /routes\.dashboard\.vendors\.findCategory\(eventId, tile\)/, 'a still-needed Find no longer opens its category');
  assert.match(face, /<BookedRowList eventId=\{eventId\} rows=\{view\.booked\}/, 'the face re-draws a booked row of its own');
});

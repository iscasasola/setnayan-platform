/**
 * ✍ THE BLANK SEATING SHEET (owner 14 Dec 2026, *"is there a way to print the seatplan with blanks so i can list it?"*; drawing
 * build-sessions/2026-12-15-blank-seating-sheet) — the layout, pure:
 *
 *   1 · a box per unit (linked tables one box, the sweetheart its own), in the plan's own unit order;
 *   2 · a box's lines = its chairs minus the removed ones — the roster of `seatPlanPrintModel`, the ONE source of lines;
 *   3 · a serpentine spans both columns of a full row (1–10 down the left, 11–20 down the right);
 *   4 · "With names so far" fills only the seated chairs; an empty chair keeps its blank line; a helper not given the guest list
 *       gets blank lines and the line saying why;
 *   5 · the pages fit on every paper (A4 · Letter · Long bond): every box inside the margins, lines never more than 8 mm apart,
 *       six 12-seat tables a page;
 *   6 · every page carries the Setnayan line once and "Page n of N"; page 1 is the room and says which page lists each table.
 *
 * SABOTAGE (each seen RED, then restored): the removed chair kept in `blankSeatingUnits` · a serpentine laid as a half box · names
 * printed with `namesWithheld` · `brandUtilityPage` dropped from the pages · `MAX_PITCH` raised to 12 mm.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutBlankSeatingSheet, blankSeatingBoxes, blankSeatingRoom, blankSeatingUnits, blankSeatingCounts, LINES_PER_COLUMN, type BlankSeatingInput } from './print-blank-seating';
import { seatPlanPrintModel } from './seat-plan-print';
import { SHARE_PDF_DOCUMENT_PAPERS, sheetPoints } from './share-pdf-papers';
import { PT_PER_MM } from './print-pieces';
import { GUEST_NAMES_NOT_GIVEN } from './guest-names-not-given';
import { PRINT_BRAND_WORDS, type PrintDoc } from './print-layout';
import { SAMPLE_ASSIGNMENTS, SAMPLE_FLOOR, SAMPLE_GUESTS, SAMPLE_TABLES } from './print-blank-seating.test-helper';

const COUPLE = new Set(['bride', 'groom']);
const model = seatPlanPrintModel({ tables: SAMPLE_TABLES, assignments: SAMPLE_ASSIGNMENTS, guests: SAMPLE_GUESTS, coupleRoles: COUPLE });
const input = (over: Partial<BlankSeatingInput> = {}): BlankSeatingInput => ({
  title: 'Isabel & Marco',
  dateLabel: 'Saturday, 20 February 2027',
  paper: sheetPoints('a4'),
  units: blankSeatingUnits(model, SAMPLE_TABLES, over.names ?? false),
  names: false,
  room: blankSeatingRoom({ tables: SAMPLE_TABLES, floorPlan: SAMPLE_FLOOR, model }),
  ...over,
});

/** Every word a set of pages draws (each text op keeps its string beside its outline). */
function words(docs: readonly PrintDoc[]): string[] {
  return [...JSON.stringify(docs).matchAll(/"text":\{"s":"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`) as string);
}
const pageWords = (d: PrintDoc) => words([d]);

test('1 · a box per unit, in the plan’s own order — linked tables one box, the sweetheart its own', () => {
  const units = blankSeatingUnits(model, SAMPLE_TABLES, false);
  assert.deepEqual(units.map((u) => u.label), model.units.map((u) => u.label), 'the boxes are not the plan’s units, in its order');
  assert.equal(units.filter((u) => u.label === 'Table 1A').length, 1, 'a linked serpentine printed as more than one box');
  assert.equal(units.length, 28, '2 serpentines + the sweetheart + 25 rounds');
  const boxes = blankSeatingBoxes(units, sheetPoints('a4'));
  assert.deepEqual([...new Set(boxes.map((b) => b.unit))], units.map((_, i) => i), 'a unit has no box, or the boxes left the plan’s order');
  const sw = units.find((u) => u.sweetheart)!;
  assert.equal(sw.roster.length, 2, 'the sweetheart is not a 2-line box');
  const c = blankSeatingCounts(units);
  assert.equal(c.tables, 27);
  assert.equal(c.sweetheart, 1);
});

test('2 · a box’s lines are its chairs minus the removed ones — the roster, never a second count', () => {
  const units = blankSeatingUnits(model, SAMPLE_TABLES, false);
  model.units.forEach((m, i) => assert.equal(units[i]!.roster.length, m.seats, `${m.label}: lines ≠ chairs a person can sit on`));
  assert.equal(units.find((u) => u.label === 'Table 23')!.roster.length, 11, 'a removed chair printed a line');
  assert.equal(units.find((u) => u.label === 'Table 1A')!.roster.length, 20);
  assert.equal(blankSeatingCounts(units).lines, 2 * 20 + 2 + 24 * 12 + 11);
  // Drawn: one numbered line per chair (the 0.75 pt write-on rules of width > 40 pt under the box heads).
  const docs = layoutBlankSeatingSheet(input());
  const numbers = words(docs.slice(1)).filter((w) => /^\d+$/.test(w)).length;
  assert.equal(numbers, blankSeatingCounts(units).lines, 'a chair has no numbered line, or a line has no chair');
});

test('3 · a serpentine spans both columns of a full row: 1–10 down the left, 11–20 down the right', () => {
  const units = blankSeatingUnits(model, SAMPLE_TABLES, false);
  const paper = sheetPoints('a4');
  const boxes = blankSeatingBoxes(units, paper);
  const i = units.findIndex((u) => u.label === 'Table 1A');
  const b = boxes.find((x) => x.unit === i)!;
  assert.ok(b.wide, 'the serpentine is not a full-row box');
  assert.equal(b.w, paper.w - 2 * 14 * PT_PER_MM, 'the serpentine does not span the page');
  assert.equal(b.perColumn, 10, 'not 10 lines a column');
  // A long table that is not a serpentine but holds 13–24 also takes a full row; 25 or more continues.
  const big = blankSeatingBoxes([{ label: 'Big', short: 'B', roster: Array(30).fill(null), sweetheart: false, serpentine: false }], paper);
  assert.equal(big.length, 2);
  assert.ok(big.every((x) => x.wide) && big[0]!.count === 24 && big[1]!.count === 6 && big[1]!.continued);
  const twelve = blankSeatingBoxes([{ label: 'R', short: 'R', roster: Array(LINES_PER_COLUMN).fill(null), sweetheart: false, serpentine: false }], paper);
  assert.ok(!twelve[0]!.wide, 'a 12-seat table took a full row');
});

test('4 · With names so far fills only the seated chairs; a helper not given the guest list gets blank lines and the reason', () => {
  const named = layoutBlankSeatingSheet(input({ names: true }));
  const w = words(named);
  for (const g of ['Isabel Fernandez', 'Marco Villareal']) assert.ok(w.includes(g), `${g} is not on the named sheet`);
  const seated = SAMPLE_ASSIGNMENTS.length;
  const names = new Set(SAMPLE_GUESTS.map((g) => g.name));
  const printed = words(named.slice(1)).filter((x) => names.has(x)).length;
  assert.equal(printed, seated, 'a name printed on a chair nobody sits on, or a seated guest is missing');
  assert.ok(w.some((x) => x.includes(`${seated} names so far`)), 'page 1 does not count the names printed');
  assert.ok(w.some((x) => /FULL/.test(x)) && w.some((x) => /\d+ OPEN/.test(x)), 'the corner does not say open / full');
  // Blank lines: no name at all, no open count.
  const blank = words(layoutBlankSeatingSheet(input()));
  assert.ok(!blank.some((x) => names.has(x)), 'a name printed on the blank sheet');
  assert.ok(!blank.some((x) => /OPEN|FULL/.test(x)), 'the blank sheet counts open chairs');
  // 🙈 Withheld: whatever the units carry, no name prints, and page 1 says why.
  const helper = layoutBlankSeatingSheet(input({ names: true, units: blankSeatingUnits(model, SAMPLE_TABLES, true), namesWithheld: true }));
  const hw = words(helper);
  assert.ok(!hw.some((x) => names.has(x)), 'a name printed for a helper not given the guest list');
  assert.ok(hw.some((x) => x.includes(GUEST_NAMES_NOT_GIVEN)), 'the helper’s sheet does not say why it has no names');
  // Nothing else moves: the same boxes on the same pages.
  assert.equal(named.length, layoutBlankSeatingSheet(input()).length);
});

test('5 · the pages fit on every paper — boxes inside the margins, lines ≤ 8 mm apart, six 12-seat tables a page', () => {
  for (const key of SHARE_PDF_DOCUMENT_PAPERS) {
    const paper = sheetPoints(key);
    const units = blankSeatingUnits(model, SAMPLE_TABLES, false);
    const boxes = blankSeatingBoxes(units, paper);
    const m = 14 * PT_PER_MM;
    for (const b of boxes) {
      assert.ok(b.x >= m - 0.01 && b.x + b.w <= paper.w - m + 0.01, `${key}: a box leaves the side margins`);
      assert.ok(b.y >= m && b.y + b.h <= paper.h - m - 18 + 0.01, `${key}: a box runs into the foot`);
      assert.ok(b.pitch <= 8 * PT_PER_MM + 1e-6, `${key}: lines more than 8 mm apart`);
      assert.ok(b.pitch >= 5 * PT_PER_MM, `${key}: lines too close to write on (${(b.pitch / PT_PER_MM).toFixed(1)} mm)`);
    }
    // Boxes on one page never overlap.
    for (const a of boxes) for (const b of boxes) if (a !== b && a.page === b.page) assert.ok(a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01, `${key}: two boxes overlap`);
    const rounds = blankSeatingBoxes(Array.from({ length: 12 }, (_, i) => ({ label: `T${i}`, short: `${i}`, roster: Array(12).fill(null), sweetheart: false, serpentine: false })), paper);
    assert.equal(rounds.filter((b) => b.page === 2).length, 6, `${key}: not six 12-seat tables a page`);
    const docs = layoutBlankSeatingSheet(input({ paper }));
    for (const d of docs) assert.deepEqual([d.w, d.h], [paper.w, paper.h], `${key}: a page is not the paper picked`);
    assert.equal(docs.length, 6, `${key}: the sample plan is 6 pages (the room + 5)`);
  }
});

test('6 · every page carries the Setnayan line once and “Page n of N”; page 1 is the room and its index', () => {
  const docs = layoutBlankSeatingSheet(input());
  docs.forEach((d, i) => {
    const brand = d.ops.filter((o) => o.t === 'path' && o.brand === 'line');
    assert.ok(brand.length >= 1, `page ${i + 1} has no Setnayan line`);
    assert.equal(pageWords(d).filter((w) => w === PRINT_BRAND_WORDS || w === PRINT_BRAND_WORDS.toUpperCase()).length, 1, `page ${i + 1}: the Setnayan line is not there once`);
    assert.ok(pageWords(d).includes(`Page ${i + 1} of ${docs.length}`), `page ${i + 1} has no “Page n of N”`);
  });
  const p1 = pageWords(docs[0]!);
  assert.ok(p1.includes('Isabel & Marco'));
  assert.ok(p1.some((w) => w.includes('27 tables and the sweetheart table · 341 seats · a numbered line for every chair')), p1.join(' | '));
  assert.ok(p1.includes('WHERE EACH TABLE IS LISTED'), 'page 1 has no index');
  assert.ok(p1.includes('Page 2') && p1.some((w) => w.startsWith('1A · 1B')), 'the index does not say which page lists 1A and 1B');
  assert.ok(p1.includes('STAGE') && p1.includes('DANCE FLOOR'), 'the room lost its stage or dance floor');
  assert.ok(p1.includes('23') && p1.includes('S'), 'a table’s name is missing from the room');
  // Pages 2 on carry the running head.
  for (const d of docs.slice(1)) assert.ok(pageWords(d).includes('Isabel & Marco · Blank seating sheet'), 'a page lost its running head');
  // No tables: page 1 says so, never a blank-looking success.
  const none = layoutBlankSeatingSheet(input({ units: [], room: null }));
  assert.equal(none.length, 1);
  assert.ok(pageWords(none[0]!).some((w) => w.startsWith('No tables yet')), 'an empty plan prints a blank-looking sheet');
});

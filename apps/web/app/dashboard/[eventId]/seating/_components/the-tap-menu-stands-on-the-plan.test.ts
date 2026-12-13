/**
 * the-tap-menu-stands-on-the-plan.test.ts — the seat plan's small menu on what you tap (owner 8 Dec 2026; drawing
 * PR #8920, approved 9 Dec 2026, DECISION_LOG 2026-12-09 "SEAT PLAN TAP MENU — DRAWING APPROVED (#8920)").
 *
 *   1 · The card stands beside the piece on the floor, placed from the piece's box every frame, never dimming the plan.
 *   2 · Its row comes from ONE table (`tapMenuFor`, by step and kind): no per-kind `if` in the editor decides a button.
 *   3 · Every action has its word and icon; a number action turns the card into one line with a back arrow; More is the
 *       house Sheet.
 *   4 · The tools row is the one `ThumbRow`, drawn in the top block on 2D; the mini map draws only what is in memory.
 *   5 · The wrong step's piece is picked, not refused: its menu's one button is "Edit in Room" / "Edit in Tables" (a
 *       computer's press on a part in the wrong step is still a tap), and a supplier spot carries its pick key.
 *
 * SABOTAGE (each turns this file red): drop the rAF placement · give the card a backdrop · decide a button with
 * `kind === 'booth'` in the editor's menu code · delete a word from `TAP_LOOK` · let the mini map `fetch` · let the
 * wrong step's tap fall back to the "moves in step N" line · drop `data-pick` from `SpotChip`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { tapActionLook } from './seat-tap-menu';
import type { TapAction } from '@/lib/seat-plan-tap-menu';

const MENU = stripComments(readFileSync(join(__dirname, 'seat-tap-menu.tsx'), 'utf8'));
const MAP = stripComments(readFileSync(join(__dirname, 'seat-mini-map.tsx'), 'utf8'));
const ED = stripComments(readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8'));
const SPOTS = stripComments(readFileSync(join(__dirname, 'seat-floor-spots.tsx'), 'utf8'));

test('1 · the card stands beside the piece, rides with it, and dims nothing', () => {
  assert.match(MENU, /const anchor = floor\.querySelector\(`\[data-pick="\$\{CSS\.escape\(pickKey\)\}"\]`\);/, 'the card is not anchored to the picked piece');
  assert.match(MENU, /frame = requestAnimationFrame\(place\);/, 'the card does not follow a pan or a pinch');
  assert.match(MENU, /const at = tapMenuPlace\(\{ piece, menu: /, 'the card is not placed by the one placement rule');
  assert.match(MENU, /el\.style\.transform = `translate\(/, 'the card moves by layout, not by transform');
  // No dim behind the small menu (decision 1): it is not a Sheet, and it draws no backdrop or scrim.
  const card = MENU.slice(MENU.indexOf('<div\n        ref={card}'), MENU.indexOf('{more && moreOpen ?'));
  assert.ok(card.length > 100, 're-read this test: the card markup moved');
  assert.doesNotMatch(card, /<Sheet|scrim|backdrop|bg-ink\/\d/, 'the small menu dims the plan');
  // Motion: opacity only, the house tokens; never a typed ms or a cubic-bezier.
  assert.match(MENU, /transition: `opacity \$\{hidden \? 'var\(--sn-m-quick\)' : 'var\(--sn-m-release\)'\} var\(--sn-m-settle\)`/);
  assert.doesNotMatch(MENU, /duration-\[|rounded-\[|cubic-bezier|#[0-9a-fA-F]{3,6}\b/, 'a typed value in the menu');
  // Off screen, a chip on that edge names the piece and brings it back.
  assert.match(MENU, /label=\{`\$\{name\} · Show`\} onClick=\{onBringBack\}/);
});

test('2 · the row is the ONE step-by-kind table, and every press is the shipped handler', () => {
  assert.match(ED, /const menu = tapMenuFor\(tapStep, kind, facts\);/, 'the menu does not read the step table');
  const build = ED.slice(ED.indexOf('const tapButtons = '), ED.indexOf('const tableMenu = barTable'));
  assert.doesNotMatch(build, /kind === '|step === '/, 'a per-kind if decides a button');
  // The table's verbs are the table bar's own; the booth's Pick a supplier opens the one picker.
  assert.match(ED, /turn: \{ onClick: \(\) => rotateTable\(st, 45\) \}/);
  assert.match(ED, /seats: \{ strip: dockSeatsStepper\(st\) \}/);
  assert.match(ED, /'pick-supplier': \{ onClick: \(\) => setBoothPickId\(b\.booth_id\) \}/);
  // People never edits a table; a part's slice of the venue parts dock is the same component.
  assert.match(ED, /show=\{\(g\) => only\.includes\(g\)\}/, 'a venue part\'s menu draws its own controls');
});

test('3 · every action has its word and icon; numbers are one line; More is the house Sheet', () => {
  const all: TapAction[] = ['turn', 'seats', 'style', 'flip', 'people', 'pick-supplier', 'change-supplier', 'size', 'height', 'slide', 'width', 'tunnel', 'open-close', 'leads-to', 'one-more', 'room-size', 'edit-in-room', 'edit-in-tables', 'take-over'];
  for (const a of all) {
    const look = tapActionLook(a);
    assert.ok(look.label.trim().length > 0 && look.icon, `${a} has no word or icon`);
  }
  assert.equal(tapActionLook('pick-supplier').label, 'Pick a supplier', 'the button is not "Pick a supplier" (word rules: supplier)');
  assert.match(MENU, /data-seat-tap-menu-strip=\{stripBtn\.key\}/);
  assert.match(MENU, /icon=\{ArrowLeft\} label="Back" onClick=\{\(\) => setStrip\(null\)\}/, 'a number line has no way back');
  assert.match(MENU, /<Sheet open onClose=\{\(\) => setMoreOpen\(false\)\} labelledById=\{titleId\}>/, 'More is not the house Sheet');
});

test('4 · the tools row is the one ThumbRow, at the top on 2D; the mini map reads nothing new', () => {
  assert.equal((ED.match(/<lens\.ThumbRow/g) ?? []).length, 1, 'a second tools row');
  assert.match(ED, /\{roomOnly \? <div ref=\{setTopTools\} data-seat-tools-top="" /, 'the top block has no seat for the tools');
  assert.doesNotMatch(MAP, /fetch\(|supabase|createClient/, 'the mini map reads on its own');
  assert.match(MAP, /const at = miniMapFrame\(/, 'the mini map does not show only while part of the room is off screen');
  assert.match(MAP, /if \(!show \|\| hidden\) return null;/);
});

test("5 · the wrong step's piece wears one quiet button; a supplier spot can be picked", () => {
  const run = ED.slice(ED.indexOf('const runTap = '), ED.indexOf('const onHubPointerDown = '));
  const wrong = run.indexOf('if (roomOnly && stepsOn && wrongStepWords(seatStep, pressKind)');
  assert.ok(wrong > 0, 'a wrong-step tap in 2D no longer picks its piece');
  assert.ok(wrong < run.indexOf('if (!stepLets(pressKind)) return;'), 'the "moves in step N" line answers before the pick');
  // 📐 F (owner 12 Dec 2026): in VIEW (`planLook`) nothing is picked — a booth a supplier runs opens its card, as live —
  // and that branch returns before any step rule; in Edit the wrong step's booth still wears its menu first.
  const look = run.indexOf('if (planLook) {');
  assert.ok(look > 0 && look < wrong, 'the view’s tap reaches the edit rules');
  assert.match(run.slice(look, wrong), /setBoothCardId\(tap\.id\);\s*\}\s*return;\s*\}/, 'the view’s tap does not stop at its own branch');
  assert.ok(wrong < run.lastIndexOf('setBoothCardId(tap.id)'), "a booth in the wrong step opens its card, not its menu");
  for (const k of ["return onTapDown(kind, kind)(e);", "return onTapDown('booth', boothId)(e);", "return onTapDown('sign', signId)(e);", "return onTapDown('vpart', key)(e);"])
    assert.ok(ED.includes(k), `a computer's press on a part in the wrong step is lost: ${k}`);
  assert.match(SPOTS, /data-pick=\{pick\}/, 'the supplier spot drops its pick key: the menu has nothing to stand on');
  assert.match(MENU, /querySelectorAll\('\[data-seat-turn-handle\], \[data-seat-turn-line\]'\)/, 'the card lies on the table\'s turn dot again');
});

test('a joined set or a serpentine: the menu counts the whole table, as the plan does', () => {
  const ed = readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8');
  assert.match(ed, /const whole = countsAsUnit\(u\) \? u\.members : \[st\];/, 'the menu counts only the piece tapped');
  assert.match(ed, /const cap = unitSeats\(whole\);/, 'the menu counts seats apart from the plan');
});

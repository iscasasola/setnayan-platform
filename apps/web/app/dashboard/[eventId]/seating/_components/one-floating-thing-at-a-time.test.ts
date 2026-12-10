/**
 * one-floating-thing-at-a-time.test.ts — the seat plan has ONE floating thing open at a time, and its grips resize on a
 * phone (owner, 10 Dec 2026).
 *
 *   · *"this menu did not disappear when i had other menus opened. if we have a different element working on, that menu
 *     should be gone."* — the "Drop here?" bubble stayed up while another menu opened. Now it joins `lib/one-open.ts`,
 *     the app's one mechanism, and closing it that way is a CANCEL: the piece goes back to where the drag started.
 *   · *"dance floor and stage can be resized"* → *"look at the browser. try to resize it"* — on a phone the ↘ grip was
 *     drawn but dead (`press === 'drag' ? onRectGripDown(…) : undefined`, and `planPress` says 'tap' on a phone), so the
 *     press fell through to the body and MOVED the dance floor, then asked "Drop here?". The room's wall grips did the
 *     same.
 *
 * ── WHAT IS PROVEN HERE, AND WHAT IS NOT ────────────────────────────────────
 * No DOM in this runner (see lib/one-open.test.ts). The DECISIONS run for real: the bubble closed by a peer reverts the
 * piece (`joinOneOpen` / `announceOpen`, driven the way the hook drives them), the take-over announces only when
 * something new opens (`keysAppeared`), and the grip's resize keeps the corner (`resizeFromCorner`). The WIRING — the
 * bubble joins with Cancel, the editor's sheets, picks and search take over, the grips bind on a phone with a 44 px
 * press — is pinned against the source. The live proof is the 375 px headless walk in the PR (shots before and after).
 *
 * Seen red on the old code (origin/main 9df3979dc6, the source files put back, this file kept): 3, 4 and 6 red, 2 red by
 * its missing export, and the-seat-plan-on-the-phone 1 red. 1 and 5 hold the mechanism and the corner rule, which were
 * right before; they keep them right.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { announceOpen, joinOneOpen, keysAppeared } from '@/lib/one-open';
import { resizeFromCorner } from '@/lib/seat-plan-details';

const HERE = join(process.cwd(), 'app/dashboard/[eventId]/seating/_components');
const ED = stripComments(readFileSync(join(HERE, 'seating-editor.tsx'), 'utf8'));
const BUBBLE = stripComments(readFileSync(join(HERE, 'drop-confirm-bubble.tsx'), 'utf8'));
const ONE_OPEN = stripComments(readFileSync(join(process.cwd(), 'lib/one-open.ts'), 'utf8'));

/** One opener, driven the way `useOneOpen`'s effect drives `joinOneOpen` (as in lib/one-open.test.ts). */
function opener(id: string, onClose: () => void = () => {}) {
  let leave: (() => void) | null = null;
  const o = {
    open: false,
    show() {
      if (o.open) return;
      o.open = true;
      leave = joinOneOpen(id, [], () => o.hide(), true);
    },
    hide() {
      if (!o.open) return;
      o.open = false;
      leave?.();
      leave = null;
      onClose();
    },
  };
  return o;
}

/** A dropped piece and its bubble, the way the editor holds them: the drag moved it, the bubble asks, Cancel reverts. */
function droppedPiece() {
  const start = { x: 40, y: 30 };
  const piece = { ...start };
  const pending = { revert: () => Object.assign(piece, start) };
  piece.x = 62; // the drag
  piece.y = 48;
  const bubble = opener('drop-bubble', () => pending.revert()); // `useOneOpen(state !== null, () => onCancel())`
  bubble.show();
  return { piece, start, bubble };
}

test('1 · another menu opening closes "Drop here?" — as a Cancel: the piece is back where the drag started', () => {
  const { piece, start, bubble } = droppedPiece();
  assert.equal(bubble.open, true);
  const plus = opener('plus-menu');
  plus.show(); // the ＋ menu, Show, a ⋯ — every PickMenu joins
  assert.equal(bubble.open, false, 'the bubble stayed up while another menu opened');
  assert.deepEqual({ x: piece.x, y: piece.y }, start, 'the bubble closed without snapping the piece back (a silent drop)');
  assert.equal(plus.open, true);
  plus.hide();

  // …and a TAKE-OVER (a sheet, a question, another table or chair, the search) does the same without joining.
  const again = droppedPiece();
  announceOpen('takeover:move-sheet', []);
  assert.equal(again.bubble.open, false, 'a sheet opened and the bubble stayed up');
  assert.deepEqual({ x: again.piece.x, y: again.piece.y }, again.start);
  // The bubble's own opening closes what was open before it.
  const menu = opener('dots-menu');
  menu.show();
  const third = droppedPiece();
  assert.equal(menu.open, false, 'the bubble opened over an open menu');
  third.bubble.hide();
});

test('2 · the take-over announces only when something NEW opens — never on a close', () => {
  assert.equal(keysAppeared(new Set(), ['move']), true, 'a sheet opening did not announce');
  assert.equal(keysAppeared(new Set(['table:a']), ['table:b']), true, 'turning to another table did not announce');
  assert.equal(keysAppeared(new Set(['move', 'swap']), ['move']), false, 'a question closing announced (it would shut the menus inside the sheet under it)');
  assert.equal(keysAppeared(new Set(['table:a']), []), false, 'letting go of a pick announced');
  assert.equal(keysAppeared(new Set(['table:a']), ['table:a']), false, 'a re-render announced');
});

test('3 · the wiring: the bubble joins with Cancel; the editor’s sheets, picks and search take over', () => {
  assert.match(BUBBLE, /import \{ useOneOpen \} from '@\/lib\/one-open';/, 'the bubble is not in the one mechanism');
  assert.match(BUBBLE, /useOneOpen\(state !== null, \(\) => onCancel\(\)\);\s*useEffect\(/, 'the bubble does not close as a Cancel when another thing opens');
  assert.ok(BUBBLE.indexOf('useOneOpen(') < BUBBLE.indexOf('if (!state) return null;'), 'the hook sits after an early return');
  assert.match(ONE_OPEN, /export function useOneOpenTakeover\(/);
  assert.match(ONE_OPEN, /if \(appeared\) announceOpen\(id, chain\);/, 'the take-over no longer announces');

  const take = ED.slice(ED.indexOf('useOneOpenTakeover(['), ED.indexOf(']);', ED.indexOf('useOneOpenTakeover([')));
  assert.ok(take.length > 0, 'the seat plan no longer takes over through lib/one-open.ts');
  const must: [string, RegExp][] = [
    ['the picked table', /highlightId && `table:\$\{highlightId\}`/],
    ['the picked room part', /selMarker && `part:/],
    ['the guest being seated', /pickedId && `guest:/],
    ['the chair being filled', /blankAt && `chair:/],
    ['the Move question', /askMove && 'move'/],
    ['the People sheet', /peopleOpen && 'people'/],
    ['a table’s people', /peopleSheetFor && `people:/],
    ['the Style sheet', /styleSheetFor && `style:/],
    ['the Name sheet', /nameSheetFor && `name:/],
    ['the booth picker', /boothPickId && `booth:/],
    ['the seat picker', /pickerOpen && 'seat-people'/],
    ['the shape picker', /shapePickerOpen && 'shape'/],
    ['the seat check', /checkOpen && 'check'/],
    ['the changes sheet', /changesOpen && 'changes'/],
    ['Discard', /askDiscard && 'discard'/],
    ['Arrange', /askArrange && 'arrange'/],
    ['Clear this table', /askClear && 'clear'/],
    ['the layout’s Back', /askLayoutBack && 'layout-back'/],
    ['Auto arrange', /confirmAuto && 'auto'/],
    ['Fill', /confirmFill && 'fill'/],
    ['Swap', /confirmSwap && 'swap'/],
    ['Delete', /confirmDelete && 'delete'/],
    ['the leave question', /leave\.open && 'leave'/],
  ];
  for (const [what, re] of must) assert.match(take, re, `${what} opens without closing the bubble and the menus`);
  assert.match(ED, /const searchTakesOver = useOneOpenAnnounce\(\);/);
  assert.match(ED, /enterKeyHint: 'search',\s*onFocus: searchTakesOver,/, 'the search takes the row and the bubble stays up');
  assert.match(ED, /\{dropConfirm \? null : tableMenu\}\s*\{dropConfirm \? null : partMenu\}/, 'the piece’s own menu stands beside "Drop here?"');
  assert.match(ED, /<DropConfirmBubble state=\{dropConfirm\} onConfirm=\{onDropConfirm\} onCancel=\{onDropCancel\} \/>/);
  const cancel = ED.slice(ED.indexOf('const onDropCancel = '), ED.indexOf('const movedZoneFootprint = '));
  assert.match(cancel, /p\?\.revert\(\);/, 'Cancel no longer snaps the piece back');
});

test('4 · the grips resize on a phone: bound with no planPress, a 44 px press, no page scroll under the finger', () => {
  assert.doesNotMatch(ED, /press === 'drag' \? on(Rect|Wall)GripDown\(/, 'a grip is dead on a phone again');
  for (const kind of ['stage', 'dance', 'cocktail'] as const) {
    const at = ED.indexOf(`onPointerDown={onRectGripDown('${kind}')}`);
    assert.ok(at > 0, `the ${kind} grip does not resize on a phone`);
    const tag = ED.slice(ED.lastIndexOf('<button', at), ED.indexOf('</button>', at));
    assert.match(tag, /onPointerMove=\{onRectGripMove\}\s*onPointerUp=\{onRectGripUp\}\s*onPointerCancel=\{onRectGripUp\}/);
    assert.match(tag, /className="[^"]*\bh-11 w-11\b[^"]*"/, `the ${kind} grip's press is under 44 px`);
    assert.match(tag, /className="[^"]*\btouch-none\b[^"]*"/, `the ${kind} grip lets the page pan under the finger`);
    assert.match(tag, /scale\(calc\(1 \/ var\(--seat-zoom, 1\)\)\)/, `the ${kind} grip shrinks with the zoom`);
    assert.match(tag, /<span aria-hidden className="flex h-5 w-5 [^"]*rounded-md border-2/, `the ${kind} grip is no longer drawn at its old size`);
  }
  for (const edge of ['e', 's', 'se'] as const) {
    const at = ED.indexOf(`onPointerDown={onWallGripDown('${edge}')}`);
    assert.ok(at > 0, `the ${edge} wall grip does not resize on a phone`);
    const tag = ED.slice(ED.lastIndexOf('<button', at), ED.indexOf('</button>', at));
    assert.match(tag, /className="[^"]*\bh-11 w-11\b[^"]*\btouch-none\b[^"]*"/, `the ${edge} wall grip is not a 44 px, no-scroll press`);
  }
  // A grip press never reaches the body (which would MOVE it and ask "Drop here?") nor the floor's pan.
  const down = ED.slice(ED.indexOf('const onRectGripDown = '), ED.indexOf('const onRectGripMove = '));
  assert.match(down, /e\.stopPropagation\(\);\s*e\.preventDefault\(\);/);
  const up = ED.slice(ED.indexOf('const onRectGripUp = '), ED.indexOf('const onWallGripDown = '));
  assert.doesNotMatch(up, /askConfirmDrop|setDropConfirm/, 'a resize asks "Drop here?"');
  const move = ED.slice(ED.indexOf('const onRectGripMove = '), ED.indexOf('const onRectGripUp = '));
  assert.match(move, /resizeFromCorner\(\{ x: r\.startX, y: r\.startY, w: r\.startW, h: r\.startH \}, dW, dH\)/, 'the grip no longer resizes through the one rule');
});

test('5 · a drag on the grip changes the size and keeps the corner where it was', () => {
  const start = { x: 50, y: 40, w: 20, h: 16 };
  const corner = (r: typeof start) => ({ left: r.x - r.w / 2, top: r.y - r.h / 2 });
  const big = resizeFromCorner(start, 10, 6);
  assert.equal(big.w, 30);
  assert.equal(big.h, 22);
  assert.deepEqual(corner(big), corner(start), 'the floor moved while it was resized');
  const small = resizeFromCorner(start, -30, -30);
  assert.equal(small.w, 4, 'a part shrank past the floor of 4 %');
  assert.equal(small.h, 3);
  assert.deepEqual(corner(small), corner(start));
  const huge = resizeFromCorner(start, 500, 500);
  assert.equal(huge.w, 96);
  assert.equal(huge.h, 96);
});

test('6 · no floating thing in the seat plan opens outside the one mechanism', () => {
  // Every `useState` that opens a sheet, a question or a picker is in the take-over list; a dropdown joins itself.
  const take = ED.slice(ED.indexOf('useOneOpenTakeover(['), ED.indexOf(']);', ED.indexOf('useOneOpenTakeover([')));
  const editor = ED.slice(ED.indexOf('export function SeatingEditor('), ED.indexOf('\nfunction Section('));
  assert.ok(editor.length > 0, 'the editor moved — re-aim');
  const opens = [...editor.matchAll(/const \[((?:ask|confirm)[A-Z]\w*|\w+SheetFor|\w+Pick(?:Id)?|(?:changes|check|people|picker|shapePicker)Open), set\w+\] = useState/g)].map((m) => m[1]);
  assert.ok(opens.length >= 15, 'the scan found too few floating things — re-aim');
  for (const name of opens) assert.match(take, new RegExp(`\\b${name}\\b`), `${name} opens without closing the bubble and the menus`);
  for (const joined of ['dockOverflow, setDockOverflow', 'autoMenuOpen, setAutoMenuOpen']) {
    assert.match(ED, new RegExp(`useOneOpen\\(${joined}\\)`), `${joined.split(',')[0]} left the one mechanism`);
  }
});

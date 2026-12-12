/**
 * one-floating-thing-at-a-time.test.ts — the seat plan's floating things, its drops, its grips, its zoom and its pick
 * (owner, 10 Dec 2026).
 *
 *   · *"this menu did not disappear when i had other menus opened. if we have a different element working on, that menu
 *     should be gone."* — then *"maybe we can remove the Drop here toolbar?"* (the controller's ruling: every change
 *     already waits for Done, so "Drop here? ✓ / ✕" was a second confirmation). The bubble is GONE: a valid drop lands at
 *     once and counts on the chip; an invalid one snaps back and says why in one line. Every other floating thing is
 *     one-at-a-time through `lib/one-open.ts`, the app's one mechanism.
 *   · *"dance floor and stage can be resized"* → *"room elements cannot resize when on tables. they should be when on
 *     rooms. check it on browser"* — on a phone the ↘ grip was drawn but dead (`press === 'drag' ? … : undefined`), so the
 *     press MOVED the piece; on Tables a picked part still wore its grip. Now: grips on the Room step only, live on a
 *     phone and a computer, a 44 px press, and they change the size, never the place.
 *   · *"what is happening now? why is it blurred?"* — `will-change: transform` sat on the world layer for good, so a
 *     zoomed plan was a stretched bitmap. Now the hint rides only while the view moves.
 *   · *"i picked miguel cruz and then tapped table 1, it did not move"* — a press anywhere on a table's card seats the
 *     picked guest at its next free chair; a full one says so; every hint says "tap a table or a chair".
 *
 * ── WHAT IS PROVEN HERE, AND WHAT IS NOT ────────────────────────────────────
 * No DOM in this runner (see lib/one-open.test.ts). The DECISIONS run for real: a take-over closes the open dropdowns
 * and joins nothing (`announceOpen`), it announces only when something new opens (`keysAppeared`), and a grip's resize
 * keeps the corner (`resizeFromCorner`). The WIRING is pinned against the source. The live proof is the headless
 * Chromium walk in the PR (375 and 1280, shots before and after).
 *
 * Seen red on the old code (origin/main 9df3979dc6, the source files put back, this file kept, the two new lib exports
 * stubbed so it loads): 2, 3, 4, 6, 7 and 8 red. 1 and 5 hold the mechanism and the corner rule, which were right
 * before; they keep them right.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { announceOpen, joinOneOpen, keysAppeared } from '@/lib/one-open';
import { resizeFromCorner } from '@/lib/seat-plan-details';

const HERE = join(process.cwd(), 'app/dashboard/[eventId]/seating/_components');
const ED = stripComments(readFileSync(join(HERE, 'seating-editor.tsx'), 'utf8'));
const LIST = stripComments(readFileSync(join(HERE, 'seat-list.tsx'), 'utf8'));
const ONE_OPEN = stripComments(readFileSync(join(process.cwd(), 'lib/one-open.ts'), 'utf8'));
const EDITOR = ED.slice(ED.indexOf('export function SeatingEditor('), ED.indexOf('\nfunction Section('));

/** One opener, driven the way `useOneOpen`'s effect drives `joinOneOpen` (as in lib/one-open.test.ts). */
function opener(id: string, chain: readonly string[] = []) {
  let leave: (() => void) | null = null;
  const o = {
    open: false,
    show() {
      if (o.open) return;
      o.open = true;
      leave = joinOneOpen(id, chain, () => o.hide(), true);
    },
    hide() {
      if (!o.open) return;
      o.open = false;
      leave?.();
      leave = null;
    },
  };
  return o;
}

test('1 · a sheet, a question, a pick or the search opening closes the open menu — and joins nothing', () => {
  const plus = opener('plus-menu');
  plus.show();
  announceOpen('takeover:move-sheet', []); // what `useOneOpenTakeover` does when a key appears
  assert.equal(plus.open, false, 'a sheet opened over an open menu');
  // A picker opened INSIDE the sheet afterwards stays open, and the sheet (never in the live set) is never closed by it.
  const inside = opener('picker-in-sheet');
  inside.show();
  assert.equal(inside.open, true);
  inside.hide();
});

test('2 · the take-over announces only when something NEW opens — never on a close', () => {
  assert.equal(keysAppeared(new Set(), ['move']), true, 'a sheet opening did not announce');
  assert.equal(keysAppeared(new Set(['table:a']), ['table:b']), true, 'turning to another table did not announce');
  assert.equal(keysAppeared(new Set(['move', 'swap']), ['move']), false, 'a question closing announced (it would shut the menus inside the sheet under it)');
  assert.equal(keysAppeared(new Set(['table:a']), []), false, 'letting go of a pick announced');
  assert.equal(keysAppeared(new Set(['table:a']), ['table:a']), false, 'a re-render announced');
});

test('3 · no "Drop here?": a valid drop lands and counts on the chip; an invalid one snaps back and says why in one line', () => {
  assert.equal(existsSync(join(HERE, 'drop-confirm-bubble.tsx')), false, 'the Drop here bubble is back');
  assert.doesNotMatch(ED, /DropConfirmBubble|askConfirmDrop|pendingDropRef|dropConfirm\b|onDropCancel|onDropConfirm/, 'a confirm step is back on the drop');
  assert.match(ED, /const landDrop = \(commit: \(\) => void\) => commit\(\);/);
  assert.equal((ED.match(/\blandDrop\(/g) ?? []).length, 3, 'a drop path no longer lands (tables, room parts, venue parts)');
  const refuse = ED.slice(ED.indexOf('const sayDropRefused = '), ED.indexOf('const movedZoneFootprint = '));
  assert.match(refuse, /sayRefused\(message\);/, 'a refused drop no longer says why in one line');
  assert.doesNotMatch(refuse, /setDropConfirm|<button|ActionButton/, 'a refusal wears buttons again');
  // What a landed drop marks is what the chip counts.
  assert.match(ED, /const unsavedCount =\s*dirty\.size \+ \(floorDirty \? 1 : 0\) \+ \(boothsDirty \? 1 : 0\) \+ \(signsDirty \? 1 : 0\);/);
  assert.match(ED, /const changeCount = seatChangeCount\(guestsSaved, tablesSaved, waiting\) \+ unsavedCount;/);
  const tableLand = ED.slice(ED.indexOf('const startPositions = dragStartRef.current;'), ED.indexOf('const rectM = canvasRef.current?.getBoundingClientRect();'));
  assert.match(tableLand, /landDrop\(\s*\(\) => \{\s*setDirty\(\(s\) => \{/, 'a landed table is not one change on the chip');
  const partLand = ED.slice(ED.indexOf('const kind = d.kind;'), ED.indexOf("} else if (d && !d.moved && roomOnly && !roomPartsEditing && d.kind === 'booth'"));
  assert.match(partLand, /setBoothsDirty\(true\);[\s\S]*setSignsDirty\(true\);[\s\S]*setFloorDirty\(true\);/, 'a landed room part is not one change on the chip');
});

test('4 · the wiring: the seat plan’s sheets, picks and search take over through the one mechanism', () => {
  assert.match(ONE_OPEN, /export function useOneOpenTakeover\(/);
  assert.match(ONE_OPEN, /if \(appeared\) announceOpen\(id, chain\);/, 'the take-over no longer announces');
  const take = EDITOR.slice(EDITOR.indexOf('useOneOpenTakeover(['), EDITOR.indexOf(']);', EDITOR.indexOf('useOneOpenTakeover([')));
  assert.ok(take.length > 0, 'the seat plan no longer takes over through lib/one-open.ts');
  for (const [what, re] of [
    ['the picked table', /highlightId && `table:\$\{highlightId\}`/],
    ['the picked room part', /selMarker && `part:/],
    ['the guest being seated', /pickedId && `guest:/],
    ['the chair being filled', /blankAt && `chair:/],
    ['the leave question', /leave\.open && 'leave'/],
  ] as const) {
    assert.match(take, re, `${what} opens without closing the menus`);
  }
  // Every `useState` that opens a sheet, a question or a picker is in the list; a dropdown joins itself.
  const opens = [...EDITOR.matchAll(/const \[((?:ask|confirm)[A-Z]\w*|\w+SheetFor|\w+Pick(?:Id)?|(?:changes|check|people|picker|shapePicker)Open), set\w+\] = useState/g)].map((m) => m[1]);
  assert.ok(opens.length >= 15, 'the scan found too few floating things — re-aim');
  for (const name of opens) assert.match(take, new RegExp(`\\b${name}\\b`), `${name} opens without closing the menus`);
  for (const joined of ['dockOverflow, setDockOverflow', 'autoMenuOpen, setAutoMenuOpen']) {
    assert.match(EDITOR, new RegExp(`useOneOpen\\(${joined}\\)`), `${joined.split(',')[0]} left the one mechanism`);
  }
  assert.match(EDITOR, /const searchTakesOver = useOneOpenAnnounce\(\);/);
  assert.match(EDITOR, /enterKeyHint: 'search',\s*onFocus: searchTakesOver,/, 'the search takes the row and the menus stay up');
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

test('6 · the grips: Room step only; live on a phone and a computer; a 44 px press; never a move, never a question', () => {
  assert.match(ED, /const partGrips = !stepsOn \|\| seatStep === 'room';/, 'the grips are not the Room step’s');
  for (const [kind, gate] of [
    ['dance', /\{selMarker\?\.kind === 'dance' && partGrips \? \(/],
    ['cocktail', /\{selMarker\?\.kind === 'cocktail' && !roomsLocked && partGrips \? \(/],
    ['stage', /\{selMarker\?\.kind === 'stage' && partGrips \? \(/],
  ] as const) {
    assert.match(ED, gate, `the ${kind} grip shows outside the Room step`);
    const at = ED.indexOf(`onPointerDown={onRectGripDown('${kind}')}`);
    assert.ok(at > 0, `the ${kind} grip does not resize on a phone`);
    const tag = ED.slice(ED.lastIndexOf('<button', at), ED.indexOf('</button>', at));
    assert.match(tag, /onPointerMove=\{onRectGripMove\}\s*onPointerUp=\{onRectGripUp\}\s*onPointerCancel=\{onRectGripUp\}/);
    assert.match(tag, /className="[^"]*\bh-11 w-11\b[^"]*"/, `the ${kind} grip's press is under 44 px`);
    assert.match(tag, /className="[^"]*\btouch-none\b[^"]*"/, `the ${kind} grip lets the page pan under the finger`);
    assert.match(tag, /scale\(calc\(1 \/ var\(--seat-zoom, 1\)\)\)/, `the ${kind} grip shrinks with the zoom`);
    assert.match(tag, /<span aria-hidden className="flex h-5 w-5 [^"]*rounded-md border-2/, `the ${kind} grip is no longer drawn at its old size`);
  }
  assert.match(ED, /\{venueScaled && !roomsLocked && partGrips \? \(\s*<>/, 'the wall grips show outside the Room step');
  for (const edge of ['e', 's', 'se'] as const) {
    const at = ED.indexOf(`onPointerDown={onWallGripDown('${edge}')}`);
    assert.ok(at > 0, `the ${edge} wall grip does not resize on a phone`);
    const tag = ED.slice(ED.lastIndexOf('<button', at), ED.indexOf('</button>', at));
    assert.match(tag, /className="[^"]*\bh-11 w-11\b[^"]*\btouch-none\b[^"]*"/, `the ${edge} wall grip is not a 44 px, no-scroll press`);
  }
  assert.doesNotMatch(ED, /press === 'drag' \? on(Rect|Wall)GripDown\(/, 'a grip is dead on a phone again');
  const down = ED.slice(ED.indexOf('const onRectGripDown = '), ED.indexOf('const onRectGripMove = '));
  assert.match(down, /e\.stopPropagation\(\);\s*e\.preventDefault\(\);/, 'a grip press reaches the body (a move) or the floor (a pan)');
  const move = ED.slice(ED.indexOf('const onRectGripMove = '), ED.indexOf('const onRectGripUp = '));
  assert.match(move, /resizeFromCorner\(\{ x: r\.startX, y: r\.startY, w: r\.startW, h: r\.startH \}, dW, dH\)/, 'the grip no longer resizes through the one rule');
  const up = ED.slice(ED.indexOf('const onRectGripUp = '), ED.indexOf('const onWallGripDown = '));
  assert.doesNotMatch(up, /landDrop|sayDropRefused/, 'a resize is treated as a drop');
});

test('7 · sharp at rest: will-change rides only while the view moves', () => {
  assert.doesNotMatch(ED, /<div ref=\{worldRef\} className=\{`[^`]*will-change/, 'the world layer keeps will-change at rest (a stretched, blurred plan)');
  const apply = ED.slice(ED.indexOf('const applyView = '), ED.indexOf('const nd = z >= DETAIL_AT;'));
  assert.match(apply, /world\.style\.willChange = 'transform';/, 'a pan or a pinch is no longer smooth');
  assert.match(apply, /sharpTimerRef\.current = setTimeout\(\(\) => \{\s*world\.style\.willChange = 'auto';\s*\}, QUICK_MS\);/, 'the hint never comes off: the plan stays blurred');
  assert.match(apply, /if \(sharpTimerRef\.current\) clearTimeout\(sharpTimerRef\.current\);/);
});

test('8 · a picked guest: a press anywhere on a table’s card seats them; a full one says so; one hint everywhere', () => {
  const press = LIST.slice(LIST.indexOf('const tableCard = '), LIST.indexOf('/* ── the risen table'));
  assert.match(press, /if \(pickedId\) \{\s*if \(free\) onSeatHere\(free\.tableId, free\.seat\);\s*else onFull\?\.\(u\.label\);\s*return;\s*\}/, 'a full card stays silent, or a card no longer seats the picked guest');
  assert.match(LIST, /const card = \(key: string,[^\n]*\) => \(\s*<button[^>]*onClick=\{tap\(onPress\)\}/, 'the card is no longer one press');
  // Seat plan 2a: the plan no longer draws these cards (People is the Guests list); if they come back, a full one says so.
  assert.ok(!/<SeatList\b/.test(ED) || /onFull=\{\(table\) => sayRefused\(`\$\{table\} is full`\)\}/.test(ED), 'a full card stays silent');
  const hints = [...(ED + LIST).matchAll(/tap a (?:seat\b|chair or a table)[^'"`<]*/g)].map((m) => m[0]);
  assert.deepEqual(hints, [], `a pick hint is typed out instead of SEAT_PICK_HINT: ${hints.join(' · ')}`);
  assert.equal((ED.match(/\{SEAT_PICK_HINT\}/g) ?? []).length, 2, 'the dock and the pill do not say the one hint');
  assert.match(LIST, /`Moving — \$\{SEAT_PICK_HINT\}`/);
});

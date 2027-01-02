/**
 * 💍 "Bridal bouquet", "Bridal gown" and "Groomsmen" stood on a child's birthday mood board. A wedding's own boards are drawn
 * on a wedding, and elsewhere only when they already hold something: what the hosts put there is never hidden.
 * And a price the hosts typed for their own supplier is not "a quote that is in".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STUDIO_INSPIRATION_SLOTS, boardIsDrawn } from './inspiration-slots';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');
const MOOD = 'app/dashboard/[eventId]/studio/mood-board/_components/';

test('which boards a birthday is drawn', () => {
  const on = (wedding: boolean, holds: boolean) => STUDIO_INSPIRATION_SLOTS.filter((s) => boardIsDrawn(s.slotKey, wedding, holds)).map((s) => s.label);
  const all = STUDIO_INSPIRATION_SLOTS.map((s) => s.label);
  assert.deepEqual(on(true, false), all, 'a wedding keeps every one');
  assert.deepEqual(on(false, true), all, 'a board that holds something stays');
  assert.deepEqual(
    all.filter((l) => !on(false, false).includes(l)),
    ['Bridal gown', 'Groom’s attire', 'Bridesmaids', 'Groomsmen', 'Flower girl', 'Ring bearer', 'Bridal bouquet', 'Entourage bouquets'],
  );
});

test('every list of boards asks it, with what the board holds: photos, a colour, a supplier’s photo or agreement', () => {
  const studio = read(`${MOOD}mood-board-studio.tsx`);
  assert.match(studio, /const boardHolds = \(slotKey: string\) => \(tiles\[slotKey\] \?\? \[\]\)\.some\(Boolean\) \|\| waitingIn\(slotKey\)\.length > 0;/);
  assert.match(studio, /palette\.room_dressing\?\.\[p\.field\] \|\| props\.frozenDressing\.includes\(p\.field\)/);
  assert.match(studio, /FLORIST_LANE_PARTS\.filter\(partIsDrawn\)\.map\(partBlock\)/);
  assert.match(studio, /attireBoardsAfter\([^\n]*\.filter\(\(s\) => boardIsDrawn\(s\.slotKey, wedding, boardHolds\(s\.slotKey\)\)\)/);
  assert.match(studio, /palettePhotoParts\(props\.inspirationParts\)\.filter\(\(p\) => boardIsDrawn\(/);
  const board = read(`${MOOD}inspiration-board.tsx`);
  assert.equal(board.match(/drawnGroups\.(map|flatMap)\(/g)?.length, 2, 'the rows and "Move to another part"');
  const editor = read(`${MOOD}mood-board-editor.tsx`);
  assert.equal(editor.match(/wedding=\{eventHasSides\(/g)?.length, 3, 'every door says which event it is');
});

test('a typed price is said as typed, and is not counted as a quote', () => {
  const src = read('app/dashboard/[eventId]/vendors/_components/quote-fill.tsx');
  assert.match(src, /const quotesIn = single \? single\.options\.filter\(\(o\) => !o\.typed\)\.length : 0;/);
  assert.match(src, /single && bestQuote\?\.typed \?/);
  assert.match(src, /· you typed this price/);
  const page = read('app/dashboard/[eventId]/vendors/page.tsx');
  assert.match(page, /typed: !listShopOf\.has\(p\.vendor_id\)/, 'only a shop here sends a quote');
});

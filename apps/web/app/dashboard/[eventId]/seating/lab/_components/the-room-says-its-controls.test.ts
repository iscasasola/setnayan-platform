/**
 * the-room-says-its-controls.test.ts — THE 3D ROOM'S CONTROLS HAVE WORDS (owner 2026-11-20, "Yes, your picks"; drawing
 * § 6), and 3D IS FOR LOOKING (owner 10 Dec 2026, DECISION_LOG 13cee0bf: *"No need to travel around the 3d just rotatable
 * so they see what their surrounding looks like."*).
 *
 *   1 · ONE ROW, THE SAME SIZE: Accents · View only — each an icon and its word. "Walk in" is gone (no walking); while a
 *       guest is guided to their seat the line above says Stop.
 *   2 · NO LOCK IN THE ROOM: the room never says who is editing nor offers Take over — editing (and its lock) lives on
 *       the 2D plan and the List. The plan hands down only the search (`SeatRoomLinkContext`), and the room takes no lock
 *       (`room-is-view-only.test.ts`).
 *   3 · SEARCH WALKS TO A SEAT: in Guests the thumb row's search, Entered on 3D, walks the first seated guest found to
 *       their seat — the room's own Guide me — so Guide me leaves the row there; a room drawn on its own keeps it.
 *
 * Sabotage (each goes red): an icon without its word · a third control in Guests' row · "Walk in" back · a lock line or
 * "Take over" in the room · the search ignored on 3D · Guide me dropped from a room drawn on its own.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { RoomViewTools, type RoomViewToolsProps } from './room-view-tools';

(globalThis as unknown as { React: unknown }).React = React;

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (f: string) => stripComments(readFileSync(join(HERE, f), 'utf8'));
const ROOM = read('seating-lab-3d.tsx');
const EDITOR = stripComments(readFileSync(join(HERE, '..', '..', '_components', 'seating-editor.tsx'), 'utf8'));
const noop = () => {};

const base: RoomViewToolsProps = {
  playing: false,
  onStop: noop,
  guide: { options: [], onPick: noop, active: null },
  dancingCount: 0,
  onClearFloor: noop,
  sayHi: null,
  showCloth: true,
  showAccents: true,
  onShowCloth: noop,
  onShowAccents: noop,
  paletteKey: 'a',
  palettes: [{ key: 'a', label: 'Warm' }],
  onPalette: noop,
  onAccents: noop,
  onShow2d: noop,
  about: null,
};
/** The main row's controls, in order, as [word, class]. */
const mainRow = (p: Partial<RoomViewToolsProps>) => {
  const html = renderToStaticMarkup(createElement(RoomViewTools, { ...base, ...p }));
  const row = html.slice(html.indexOf('data-room-tools-row=""'));
  return [...row.matchAll(/<button[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => [m[2]!.replace(/<[^>]+>/g, '').trim(), m[1]!] as const);
};

test('1 · one row, the same size, each with its word: Accents · View only — no Walk in', () => {
  const row = mainRow({ guideInSearch: true });
  assert.deepEqual(row.map(([w]) => w), ['Accents', 'View only'], 'the row is not Accents · View only');
  const sizes = new Set(row.map(([, c]) => c));
  assert.equal(sizes.size, 1, 'the controls are not the same size');
  assert.match([...sizes][0]!, /\bh-11\b/, 'a control is under 44 px');
  assert.match([...sizes][0]!, /\bflex-1 basis-0\b/, 'the controls do not share the row equally');
  // While a guest is guided, the line above says Stop, with its word; no walk is offered.
  const playing = renderToStaticMarkup(createElement(RoomViewTools, { ...base, guideInSearch: true, playing: true }));
  assert.match(playing, /data-room-stop=""[^>]*>[\s\S]*?Stop<\/button>/);
  assert.doesNotMatch(playing, /Walk in|Walk around|Walk everyone in/, 'the room offers a walk again');
  assert.doesNotMatch(playing, /aria-label="(?:Play|Accents)"/, 'a control is an icon with no word again');
});

test('2 · no lock in the room: no "is editing", no Take over, no Editing button', () => {
  const open = renderToStaticMarkup(createElement(RoomViewTools, { ...base, guideInSearch: true }));
  assert.doesNotMatch(open, /is editing|Take over|Edit here|>Editing</, 'the room speaks for the lock again');
  assert.doesNotMatch(read('room-view-tools.tsx'), /RoomLockLine|SeatRoomLock|lock\?\.|p\.lock/, 'the room reads a lock again');
  // The plan hands down only the search; the room takes no lock of its own.
  // (2b: the link also carries the view from a table and its switch — still no lock.)
  const link = EDITOR.slice(EDITOR.indexOf('const roomLink = useMemo<SeatRoomLink>('), EDITOR.indexOf('[roomGuide, roomView, seeFrom]'));
  assert.match(link, /guide: roomGuide,/);
  assert.doesNotMatch(link, /\block\b/, 'the plan hands the room a lock again');
  assert.match(EDITOR, /<SeatRoomLinkContext\.Provider value=\{inGuests \? roomLinkHere : null\}>\{details\.lab\}<\/SeatRoomLinkContext\.Provider>/);
  assert.doesNotMatch(ROOM, /roomLink\?\.lock/);
  assert.doesNotMatch(ROOM + read('room-view-tools.tsx'), /useSeatingLock|lock\.acquire/, 'the room takes a lock of its own');
});

test('3 · in Guests the search walks a guest to their seat, and Guide me leaves the row; on its own the room keeps it', () => {
  const find = EDITOR.slice(EDITOR.indexOf('const goToFound = (words: string) => {'), EDITOR.indexOf("if (view === 'list') {", EDITOR.indexOf('const goToFound')));
  assert.match(find, /if \(in3d\) \{\s*const seated = guests\.find\(\(x\) => hits\.has\(x\.guest_id\) && x\.seated_table_id\);\s*if \(seated\) setRoomGuide\(\(c\) => \(\{ guestId: seated\.guest_id, at: \(c\?\.at \?\? 0\) \+ 1 \}\)\);/, 'the search does nothing on 3D');
  const walk = ROOM.slice(ROOM.indexOf('const guideAsk = roomLink?.guide ?? null;'), ROOM.indexOf('const guideOptions = useMemo('));
  assert.match(walk, /if \(guideTo\(guideAsk\.guestId\)\) guidedAt\.current = guideAsk\.at;/, 'the room does not walk the searched guest with its own Guide me');
  assert.match(ROOM, /guideInSearch=\{roomLink !== null\}/);
  assert.equal(mainRow({ guideInSearch: true }).length, 2, 'Guests’ row is not two');
  const alone = renderToStaticMarkup(createElement(RoomViewTools, { ...base }));
  assert.match(alone, /aria-label="Guide me to a seat: [^"]*"/, 'a room on its own lost Guide me');
  assert.match(alone, /data-room-guide=""[^>]*>[\s\S]*?Guide me<\/button>/, 'Guide me has no word');
});

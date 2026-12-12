/**
 * seat-plan-tap-menu.test.ts — the seat plan's tap menu (drawing PR #8920, approved 9 Dec 2026; DECISION_LOG 2026-12-09
 * "SEAT PLAN TAP MENU — DRAWING APPROVED (#8920)").
 *
 *   1 · Every step × kind has a row of at most three actions; only People touches people; a piece in the wrong step gets
 *       one quiet "Edit in …"; view-only is one Take over.
 *   2 · The card stands above the piece, below when there is no room, never on it, 8 px inside the floor.
 *   3 · Find follows the step: room parts first in Room, tables in Tables, guests in People.
 *   4 · The mini map shows only while part of the room is off screen.
 *   5 · Pick a supplier lists the booked suppliers only, each saying where it stands now.
 *
 * SABOTAGE (each seen RED, then restored): `TAP_MENU_MAX` checked against a four-action table row (test 1) · `tapMenuPlace`
 * returning the piece's own top (test 2 sees the card on the piece) · `findOrderOf('room')` starting with 'guest'
 * (test 3) · `miniMapFrame` dropping its `whole` check (test 4 draws a map over a fitted room).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findMatches,
  findOrderOf,
  findPlaceholderOf,
  isRoomPart,
  miniMapFrame,
  rankFound,
  supplierPickRows,
  TAP_MENU_GAP_PX,
  TAP_MENU_MAX,
  tapActionIsStrip,
  tapMenuFor,
  tapMenuPlace,
  type TapAction,
  type TapKind,
} from './seat-plan-tap-menu';
import type { SeatStep } from './seat-plan-steps';

const STEPS: SeatStep[] = ['room', 'tables', 'people'];
const KINDS: TapKind[] = ['table', 'serpentine', 'booth', 'stage', 'dance', 'door', 'divider', 'tunnel', 'truss', 'standing', 'foyer', 'mark'];
const PEOPLE_ACTIONS: ReadonlySet<TapAction> = new Set(['people']);
const SETTING_ACTIONS: ReadonlySet<TapAction> = new Set(['turn', 'seats', 'style', 'flip', 'pick-supplier', 'change-supplier', 'size', 'height', 'slide', 'width', 'tunnel', 'open-close', 'leads-to', 'one-more', 'room-size']);

test('1 · every step × kind: at most three actions, the step owns its controls', () => {
  for (const step of STEPS) {
    for (const kind of KINDS) {
      for (const hasSupplier of [false, true]) {
        const m = tapMenuFor(step, kind, { hasSupplier });
        assert.ok(m.actions.length >= 1 && m.actions.length <= TAP_MENU_MAX, `${step} × ${kind}: ${m.actions.join(', ')}`);
        assert.ok(m.main === null || m.actions.includes(m.main), 'the main button is one of the row');
        assert.equal(new Set(m.actions).size, m.actions.length, 'no action twice');
        if (step === 'people') {
          assert.ok(m.actions.every((a) => !SETTING_ACTIONS.has(a)), `People sets nothing (${kind})`);
          // 10 Dec 2026 (drawing PR #8958): a table's More (a serpentine is a table) holds Clear this table; a room part has none.
          const seats = kind === 'table' || kind === 'serpentine';
          assert.equal(m.more, seats, seats ? `People × ${kind} has no More (Clear this table)` : `People × ${kind} has a More`);
        } else {
          assert.ok(m.actions.every((a) => !PEOPLE_ACTIONS.has(a)), `${step} never edits people (${kind})`);
        }
      }
    }
  }
  // The wrong step's piece: one quiet button that goes there.
  assert.deepEqual(tapMenuFor('room', 'table').actions, ['edit-in-tables']);
  assert.deepEqual(tapMenuFor('tables', 'booth').actions, ['edit-in-room']);
  assert.deepEqual(tapMenuFor('people', 'door').actions, ['edit-in-room']);
  assert.deepEqual(tapMenuFor('people', 'table'), { actions: ['people'], main: 'people', more: true });
  // The drawing's rows.
  assert.deepEqual(tapMenuFor('tables', 'table').actions, ['turn', 'seats', 'style']);
  assert.deepEqual(tapMenuFor('tables', 'serpentine').actions, ['turn', 'seats', 'flip']);
  assert.deepEqual(tapMenuFor('room', 'booth'), { actions: ['pick-supplier', 'size'], main: 'pick-supplier', more: true });
  assert.deepEqual(tapMenuFor('room', 'booth', { hasSupplier: true }).actions, ['change-supplier', 'size']);
  assert.deepEqual(tapMenuFor('room', 'stage'), { actions: ['size'], main: null, more: false }, 'the stage cannot be removed: no More');
  assert.deepEqual(tapMenuFor('room', 'door').actions, ['slide', 'width', 'tunnel']);
  assert.deepEqual(tapMenuFor('room', 'tunnel').actions, ['size', 'leads-to']);
  // Someone else is editing.
  for (const kind of KINDS) assert.deepEqual(tapMenuFor('tables', kind, { viewOnly: true }).actions, ['take-over']);
  assert.ok(isRoomPart('booth') && !isRoomPart('table') && !isRoomPart('serpentine'));
  assert.ok(tapActionIsStrip('seats') && tapActionIsStrip('size') && !tapActionIsStrip('pick-supplier'));
});

test('2 · the card stands above the piece, else below, never on it, 8 px inside', () => {
  const floor = { width: 375, height: 505 };
  const menu = { width: 220, height: 96 };
  const overlaps = (a: { left: number; top: number; width: number; height: number }, b: typeof a) =>
    a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
  for (const piece of [
    { left: 150, top: 300, width: 40, height: 40 }, // room above
    { left: 150, top: 20, width: 40, height: 40 }, // near the top: below
    { left: 2, top: 250, width: 20, height: 20 }, // at the left edge
    { left: 360, top: 250, width: 20, height: 20 }, // at the right edge
  ]) {
    const at = tapMenuPlace({ piece, menu, floor });
    const card = { left: at.left, top: at.top, ...menu };
    assert.ok(!overlaps(card, piece), `the card never sits on the piece (${JSON.stringify(piece)} → ${at.side})`);
    assert.ok(at.left >= TAP_MENU_GAP_PX && at.left + menu.width <= floor.width - TAP_MENU_GAP_PX, 'held 8 px inside');
    assert.ok(at.top >= TAP_MENU_GAP_PX && at.top + menu.height <= floor.height - TAP_MENU_GAP_PX);
  }
  assert.equal(tapMenuPlace({ piece: { left: 150, top: 300, width: 40, height: 40 }, menu, floor }).side, 'above');
  assert.equal(tapMenuPlace({ piece: { left: 150, top: 20, width: 40, height: 40 }, menu, floor }).side, 'below');
  // The pinned row covers the top 120 px: "above" never tucks under it.
  assert.equal(tapMenuPlace({ piece: { left: 150, top: 200, width: 40, height: 40 }, menu, floor, insetTop: 120 }).side, 'below');
});

test('3 · Find follows the step', () => {
  assert.deepEqual(findOrderOf('room'), ['part', 'table', 'guest']);
  assert.deepEqual(findOrderOf('tables'), ['table', 'part', 'guest']);
  assert.deepEqual(findOrderOf('people'), ['guest', 'table', 'part']);
  const hits = [
    { kind: 'guest' as const, id: 'g1' },
    { kind: 'table' as const, id: 't1' },
    { kind: 'part' as const, id: 'p1' },
    { kind: 'table' as const, id: 't2' },
  ];
  assert.deepEqual(rankFound('room', hits).map((h) => h.id), ['p1', 't1', 't2', 'g1']);
  assert.deepEqual(rankFound('tables', hits).map((h) => h.id), ['t1', 't2', 'p1', 'g1']);
  assert.deepEqual(rankFound('people', hits).map((h) => h.id), ['g1', 't1', 't2', 'p1']);
  for (const s of STEPS) assert.ok(findPlaceholderOf(s).split(' ').length <= 3, 'the field names the place in three words at most');
  assert.ok(findMatches('tab 1', 'Table 12'));
  assert.ok(findMatches('jose', 'José Rizal'), 'accents ignored');
  assert.ok(!findMatches('', 'Table 1'), 'no words find nothing');
  assert.ok(!findMatches('stage', 'Dance floor'));
});

test('4 · the mini map shows only while part of the room is off screen', () => {
  const floor = { width: 375, height: 505 };
  assert.equal(miniMapFrame({ left: 10, top: 40, width: 355, height: 200 }, floor), null, 'the whole room on screen: no map');
  assert.equal(miniMapFrame({ left: -0.5, top: 0, width: 375.5, height: 505 }, floor), null, 'a pixel of slack is not off screen');
  const half = miniMapFrame({ left: -375, top: 0, width: 750, height: 400 }, floor);
  assert.ok(half, 'zoomed in on the right half: a map');
  assert.ok(Math.abs(half!.x - 0.5) < 1e-9 && Math.abs(half!.w - 0.5) < 1e-9 && half!.y === 0 && half!.h === 1);
});

test('5 · Pick a supplier: booked only, each saying where it stands', () => {
  const booked = [
    { vendor_id: 'v1', vendor_name: 'Lights Co' },
    { vendor_id: 'v2', vendor_name: 'Cake House' },
    { vendor_id: 'v3', vendor_name: 'Photo Booth PH' },
  ];
  const booths = [
    { booth_id: 'b1', label: 'Lights Co', event_vendor_id: 'v1' },
    { booth_id: 'b2', label: 'Booth', event_vendor_id: null },
    { booth_id: 'b3', label: 'Cake House', event_vendor_id: 'v2' },
  ];
  const rows = supplierPickRows(booked, booths, 'b1');
  assert.deepEqual(rows.map((r) => r.vendorId), ['v1', 'v2', 'v3'], 'every booked supplier, nobody else');
  assert.equal(rows[0]!.here, true);
  assert.deepEqual(rows[1]!.atBooth, { id: 'b3', label: 'Cake House' }, 'one at another booth says so (it moves here)');
  assert.equal(rows[2]!.atBooth, null);
});

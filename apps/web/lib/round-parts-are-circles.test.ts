/**
 * 🔒 ROUND PARTS ARE CIRCLES TO THE NO-OVERLAP CHECK (drawing `seat_plan_venue_parts_2026-12-05`, part 4: "The no-overlap
 * check and the 3D use a circle"). A Round dance floor, a Round booth and a standing table are `OracleZone`s with
 * `round: true`: a table may stand by the empty corner of the part's box, never on the circle itself. A box zone keeps
 * its corners (the shipped rule, unchanged).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPlacement, tableGeometry, TABLE_FOOTPRINT_M, type OracleZone, type WorldPose } from './seating';

const PPM = 40; // px per metre
const C = 1000; // the dance floor's centre, px
const ACROSS_M = 10;
const danceBox: OracleZone = { id: 'dance', x: C, y: C, w: ACROSS_M * PPM, h: ACROSS_M * PPM };
const danceRound: OracleZone = { ...danceBox, round: true };

function round10(xPx: number, yPx: number): WorldPose {
  return {
    tableId: 't',
    shape: 'round',
    capacity: 10,
    x: xPx,
    y: yPx,
    rot: 0,
    scale: (TABLE_FOOTPRINT_M.round_10 * PPM) / tableGeometry('round', 10).box.w,
    linkGroupId: null,
  };
}

// 190 px out on both axes: inside the 10 m box's corner, but 6.7 m from the centre — clear of a 5 m circle plus the
// round_10's 1.4 m.
const byTheCorner = round10(C + 190, C + 190);

test('a table by the empty corner of a Round dance floor is allowed; the same spot by a Rectangle is not', () => {
  assert.equal(checkPlacement(byTheCorner, { others: [], zones: [danceRound] }, { gapPx: 0 }).valid, true);
  assert.equal(checkPlacement(byTheCorner, { others: [], zones: [danceBox] }, { gapPx: 0 }).valid, false);
});

test('a table on the round floor itself is still refused', () => {
  const onIt = round10(C + 150, C);
  const res = checkPlacement(onIt, { others: [], zones: [danceRound] }, { gapPx: 0 });
  assert.equal(res.valid, false);
  assert.equal(res.violations[0]?.zoneId, 'dance');
});

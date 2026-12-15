/**
 * GUARD — 👻 A SUPPLIER'S ASK ON THE RAIL NEVER COVERS THE MOMENT IT ASKS ABOUT. (QA walk for the 18 Dec wedding.)
 *
 * On the day rail an ask that overlaps moments ("Lumière asks · start 3:15 PM") is a dashed ghost drawn on ONE HALF,
 * ABOVE the moments (`z-[6]`). It was always the right half — so when the moment it adjusts runs in the RIGHT lane
 * (beside another moment), the ghost covered it whole until the ask was answered, and it could not be tapped.
 *
 * WHAT IT CLAIMS
 *   1. `requestGhostSide` (executed, on lanes from the real `layoutLanes`): the target in the right lane → left half;
 *      in the left lane, full width, or no target (a proposed new moment) → right half, as before.
 *   2. The rail draws an overlapping ask on the half `requestGhostSide` names for its own moment (`r.block_id`).
 * NOT CLAIMED: a ghost never covers ANY moment — on a two-lane stretch it covers the other lane's half, as it did.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { layoutLanes, requestGhostSide } from './schedule-rail';
import { stripComments } from './strip-comments';

test('the ask takes the half its own moment is not in', () => {
  // Hair & makeup 13:00–15:00 (lane 0) beside the florist 13:30–14:30 (lane 1); the march at 16:00 alone.
  const lanes = layoutLanes([
    { id: 'hmua', startMin: 780, endMin: 900 },
    { id: 'florist', startMin: 810, endMin: 870 },
    { id: 'march', startMin: 960, endMin: 1020 },
  ]);
  assert.deepEqual(lanes.get('florist'), { lane: 1, lanes: 2 });
  assert.equal(requestGhostSide(lanes.get('florist')), 'left', 'an ask about the right-lane moment drawn on the right covers it whole');
  assert.equal(requestGhostSide(lanes.get('hmua')), 'right');
  assert.equal(requestGhostSide(lanes.get('march')), 'right', 'a full-width moment keeps its label (left) — the ask stays right');
  assert.equal(requestGhostSide(undefined), 'right', 'a proposed new moment has no moment of its own');
  assert.equal(requestGhostSide({ lane: 1, lanes: 3 }), 'right', 'the middle of three keeps its left part (its label) visible');
  assert.equal(requestGhostSide({ lane: 2, lanes: 3 }), 'left');
});

test('the rail places an overlapping ask by its own moment’s lane', () => {
  const src = stripComments(
    fs.readFileSync(path.join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'schedule', '_components', 'day-rail.tsx'), 'utf8'),
  );
  const at = src.indexOf('dayRequests.map((r) => {');
  assert.ok(at > -1, 'the rail’s ask ghosts moved — re-anchor');
  const ghost = src.slice(at, at + 1600);
  assert.match(ghost, /requestGhostSide\(r\.block_id \? lanes\.get\(r\.block_id\) : undefined\)/);
  assert.match(ghost, /side === 'left' \? 'left-2\.5 right-1\/2/, 'the left half is drawn for side "left"');
  assert.ok(!/overlaps \? 'left-1\/2 right-0'/.test(ghost), 'an overlapping ask is no longer always the right half');
});

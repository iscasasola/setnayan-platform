/**
 * a-table-slides-or-is-refused.test.ts — 🧭 TABLES NEVER OVERLAP AND KEEP THE WALKWAY (the 2 Dec 2026 drawing,
 * `prototypes/seat_plan_simple_2026-12-02`, Tables: "a drag, turn or bigger table slides to the nearest free spot, or is
 * refused with the reason").
 *
 * Holds, in the one editor (`seating-editor.tsx`):
 *   1. A single table dropped too close SLIDES to the shipped `nearestFree` spot — only when that spot is within
 *      `SLIDE_MAX_M` (1.5 m, the drawing's own) AND the same drop oracle (`firstDropViolation`) passes it. Otherwise the
 *      named refusal (`sayDropRefused`, one line) and the snap-back stand. A joined set keeps the refusal (it moves as one).
 *   2. A Square's + (a bigger table) runs the same rule before it saves: slide close by, or "No room for a bigger table
 *      here", and nothing is written.
 *   3. A turn with no room stays refused with its reason (`rotationBlocked`, one write in `commitRotation`).
 *
 * 🛡 Sabotaged (2026-12-02): the slide without the oracle's second look → red; the + saving without the room check → red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const ED = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8'));

test('1 · a single table dropped too close slides to the nearest free spot near by — re-checked — or is refused', () => {
  assert.match(ED, /const SLIDE_MAX_M = 1\.5;/, 'the slide has no limit');
  const at = ED.indexOf('dropHit = firstDropViolation(movedPoses');
  assert.ok(at > -1, 'the drop oracle moved — this guard is blind');
  const slide = ED.slice(at, ED.indexOf('if (dropHit) {', at));
  assert.match(slide, /if \(dropHit && moved\.length === 1 && pxPerMeter\)/, 'a joined set slides, or a free board slides');
  assert.match(slide, /nearestFree\(at\.x, at\.y, t, rectWH, posFor\)/, 'the slide is not the shipped nearestFree');
  assert.match(slide, /farM <= SLIDE_MAX_M && !firstDropViolation\(\[poseAt\(t, slid\.x, slid\.y, rectWH\)\]/, 'the slid spot is not re-checked by the drop oracle, or slides any distance');
  assert.match(slide, /dropHit = null;/, 'a good slide still refuses');
  const refuse = ED.slice(ED.indexOf('if (dropHit) {', at), ED.indexOf('if (dropHit) {', at) + 1400);
  assert.match(refuse, /sayDropRefused\(dropHit\)/, 'a refused drop no longer says why');
});

test('2 · a bigger Square keeps the walkway: it slides close by, or the + is refused with the reason and nothing saves', () => {
  const at = ED.indexOf('const resizeTableCapacity = ');
  const body = ED.slice(at, ED.indexOf('const commitRotationExact', at));
  const check = body.indexOf('overlapsAny(at.x, at.y, bigger, rectR, posFor)');
  const save = body.indexOf('updateTableType(fd)');
  assert.ok(check > -1 && save > check, 'the + saves without asking the room first');
  assert.match(body, /if \(farM > SLIDE_MAX_M \|\| overlapsAny\(slid\.x, slid\.y, bigger, rectR, posFor\)\) \{\s*setNotice\('No room for a bigger table here\. Move it to open space first\.'\);\s*return;/, 'a + with no room is not refused with the reason');
  assert.match(body, /writeSpot\(t\.table_id, to\)/, 'the slid spot is not saved');
});

test('3 · a turn with no room is refused with its reason, through one write', () => {
  const at = ED.indexOf('const commitRotation = ');
  const body = ED.slice(at, ED.indexOf('const groupMemberIds', at));
  assert.match(body, /if \(rotationBlocked\(t, cur\.x, cur\.y, next, rect\)\)[\s\S]{0,300}setNotice\('No room to rotate that table there/, 'a blocked turn is not refused');
});

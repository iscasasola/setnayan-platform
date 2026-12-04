/**
 * 📐 THE ROOM'S WALL GRIPS SIT ON THE WALLS (walkthrough 27 Nov 2026, item 12; Guests › Seats › 2D).
 *
 * The fault: "Drag to change the room length" painted a 40 × 44 grey block over the "Has room" legend. Two causes, both
 * held here:
 *   1. the grips were drawn on the CANVAS (screen space) at its edges, while the room's wall is drawn in the WORLD layer,
 *      which pans and zooms — so the grip sat wherever the canvas edge was, not on the wall;
 *   2. the house touch floor (`button { min-height: 44px }`, globals.css) stretched the 10 px painted bar into a 44 px
 *      tall grey block.
 * Now each grip lives in the world layer on its wall, its button paints nothing (a thin bar inside marks the wall), and
 * it is scaled back by the zoom the layer publishes, so it stays a 44 px press at any zoom.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const ED = stripComments(readFileSync(join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'seating', '_components', 'seating-editor.tsx'), 'utf8'));

const grip = (edge: 'e' | 's' | 'se') => {
  const at = ED.indexOf(`data-seat-wall-grip="${edge}"`);
  assert.ok(at > 0, `the ${edge} grip is gone`);
  // The button's own opening tag: from its `<button` to the first `>` after its style.
  const start = ED.lastIndexOf('<button', at);
  const end = ED.indexOf('>', ED.indexOf('style={{', at));
  return { at, tag: ED.slice(start, end + 1) };
};

test('every wall grip is drawn in the world layer — on the room, not on the canvas edge', () => {
  const world = ED.indexOf('ref={worldRef}');
  assert.ok(world > 0);
  for (const edge of ['e', 's', 'se'] as const) {
    assert.ok(grip(edge).at > world, `the ${edge} grip is drawn on the canvas again, not on the wall`);
  }
  assert.equal((ED.match(/aria-label="Drag to change the room length"/g) ?? []).length, 1, 'a second length grip came back');
});

test('each grip is a 44 px press that paints nothing; the bar inside marks the wall', () => {
  for (const edge of ['e', 's', 'se'] as const) {
    const { tag } = grip(edge);
    assert.match(tag, /\bh-11 w-11\b/, `the ${edge} grip is no longer a 44 px press`);
    const cls = tag.match(/className="([^"]*)"/)?.[1] ?? '';
    assert.doesNotMatch(cls, /\bbg-/, `the ${edge} grip's button paints a box again (the grey block over the legend)`);
    assert.match(tag, /scale\(calc\(1 \/ var\(--seat-zoom, 1\)\)\)/, `the ${edge} grip grows and shrinks with the zoom`);
  }
});

test('the world layer publishes its zoom, and a grip drag reads the finger at that zoom', () => {
  const apply = ED.slice(ED.indexOf('const applyView = '), ED.indexOf('const nd = z >= DETAIL_AT;'));
  assert.match(apply, /worldRef\.current\.style\.setProperty\('--seat-zoom', String\(z\)\)/, 'the grips cannot keep their size: the zoom is not published');
  const down = ED.slice(ED.indexOf('const onWallGripDown = '), ED.indexOf('const onWallGripMove = '));
  assert.match(down, /ppm: pxPerMeter \* zoomRef\.current/, 'a zoomed room no longer follows the finger');
});

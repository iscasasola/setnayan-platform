/** 👗 gown/stage-fit — head, hem and the floor print all show, at a phone, a tablet and a desktop's stage shape. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gownStageFit } from './stage-fit';

const deg = (d: number) => (d * Math.PI) / 180;

/** Where a point lands on screen, −1 (bottom) … 1 (top), for a camera at (0, camY, dist) looking at (0, tgtY, 0). */
function screenY(f: { dist: number; camY: number; tgtY: number }, vfov: number, y: number, z: number): number {
  const pitch = Math.atan2(f.tgtY - f.camY, f.dist), a = Math.atan2(y - f.camY, f.dist - z);
  return Math.tan(a - pitch) / Math.tan(vfov / 2);
}

test('her head and the floor in front of her hem both show, with air, at every stage shape', () => {
  for (const aspect of [366 / 410, 788 / 600, 740 / 640]) {
    for (const nearZ of [0.15, 0.6, 1.1]) {
      const vfov = deg(28), f = gownStageFit({ h: 1.7, width: 0.6, nearZ, floorWidth: 0.42, vfov, aspect });
      const head = screenY(f, vfov, 1.7, 0), floor = screenY(f, vfov, 0, nearZ);
      assert.ok(head < 1 && head > 0.85, `head at ${head.toFixed(2)} (aspect ${aspect.toFixed(2)}, near ${nearZ})`);
      assert.ok(floor > -1 && floor < -0.85, `floor at ${floor.toFixed(2)} (aspect ${aspect.toFixed(2)}, near ${nearZ})`);
      assert.ok(f.tgtY < f.camY, 'the camera looks a little down');
    }
  }
});

test('a wider skirt or print steps the camera back, never closer', () => {
  const base = { h: 1.7, width: 0.6, floorWidth: 0.42, vfov: deg(28), aspect: 0.9 };
  assert.ok(gownStageFit({ ...base, nearZ: 1 }).dist > gownStageFit({ ...base, nearZ: 0.3 }).dist);
  assert.ok(gownStageFit({ ...base, nearZ: 0.3, width: 1.6 }).dist > gownStageFit({ ...base, nearZ: 0.3 }).dist);
});

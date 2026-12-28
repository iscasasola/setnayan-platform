/**
 * 🤏 "PINCH TO ZOOM" UNDER A GUEST'S FLOOR PLAN IS TRUE (27 Dec 2026, in the browser's touch emulation: the plan did not
 * move). The site's root keeps the browser's pinch off, and no part of a page can switch it on again on Android, so the
 * plan zooms itself. The words and what happens stand in one component.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pictureStep, WHOLE_PICTURE } from './plan-pinch';
import { stripComments } from './strip-comments';

const ROOT = join(__dirname, '..');
const FRAME = { w: 340, h: 240 };
const at = (x: number, y: number, apart: number) => ({ x, y, apart });

test('1 · fingers apart bring it closer about the point between them; together again, the whole plan is back', () => {
  const near = pictureStep(WHOLE_PICTURE, at(100, 80, 50), at(100, 80, 100), FRAME);
  assert.deepEqual(near, { k: 2, x: -100, y: -80 });
  // What was under the fingers is still under them.
  assert.equal(100 * near.k + near.x, 100);
  assert.deepEqual(pictureStep(near, at(100, 80, 100), at(100, 80, 20), FRAME), WHOLE_PICTURE, 'never smaller than its frame');
  assert.equal(pictureStep(near, at(100, 80, 10), at(100, 80, 300), FRAME).k, 4, 'and never closer than four times');
});

test('2 · one finger moves a plan that is close, never past its edge; the whole plan does not move', () => {
  const near = { k: 2, x: -100, y: -80 };
  assert.deepEqual(pictureStep(near, at(200, 100, 0), at(180, 110, 0), FRAME), { k: 2, x: -120, y: -70 });
  assert.deepEqual(pictureStep(near, at(200, 100, 0), at(900, 900, 0), FRAME), { k: 2, x: 0, y: 0 });
  assert.deepEqual(pictureStep(near, at(200, 100, 0), at(-900, -900, 0), FRAME), { k: 2, x: -340, y: -240 });
  assert.deepEqual(pictureStep(WHOLE_PICTURE, at(200, 100, 0), at(180, 110, 0), FRAME), WHOLE_PICTURE);
});

test('3 · the words stand only where the plan answers two fingers, and one finger still scrolls the page', () => {
  const code = stripComments(readFileSync(join(ROOT, 'app/_components/pinch-picture.tsx'), 'utf8'));
  assert.match(code, /any-pointer:coarse[^<]*>Pinch to zoom</, 'said to fingers only');
  for (const name of ['touchstart', 'touchmove']) assert.match(code, new RegExp(`addEventListener\\('${name}', \\w+, \\{ passive: false \\}\\)`));
  assert.match(code, /const mine = \(e: TouchEvent\) => planTouchIsPinch\(e\.touches\.length\) \|\| view\.current\.k > 1;/);
  assert.match(code, /if \(last && now && mine\(e\) && e\.cancelable\)/);
  assert.match(code, /const drawing = useMemo\([\s\S]*dangerouslySetInnerHTML[\s\S]*\[html, label\],/, 'the drawing under the fingers is not written again while they move');
  assert.match(code, />\s*Whole plan\s*</, 'and a way back');
  const others = readdirSync(join(ROOT, 'app/[slug]'), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx$/.test(f) && !/\.test\./.test(f))
    .filter((f) => /pinch to zoom/i.test(stripComments(readFileSync(join(ROOT, 'app/[slug]', f), 'utf8'))));
  assert.deepEqual(others, [], 'no other guest page promises a pinch');
});

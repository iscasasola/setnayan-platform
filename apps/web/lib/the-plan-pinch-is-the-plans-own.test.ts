/**
 * 🤏 THE 2D SEAT PLAN'S PINCH IS THE PLAN'S OWN (owner, 17 Dec 2026, on a phone: "when i try to zoom in, it shows and
 * zooms a bit but retracts back … like snapping back to a specific position only").
 *
 * The plan was the one place the app let WebKit's pinch gesture through (`data-allow-zoom`). iOS ignores `touch-action`
 * for a deliberate pinch, so that gesture became the PAGE's zoom: it took the plan's pinch over and sprang back. Now
 * the plan cancels WebKit's gesture itself and zooms from it only when no finger is on it (a Mac trackpad in Safari).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { planGestureStep, planTouchIsPinch } from './plan-pinch';
import { stripComments } from './strip-comments';

const ROOT = path.join(__dirname, '..');
const EDITOR = stripComments(fs.readFileSync(path.join(ROOT, 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8'));

test('1 · a trackpad pinch (no finger down) zooms by the step since the last gesture event', () => {
  assert.equal(planGestureStep(1, 1.5, 0), 1.5);
  assert.equal(planGestureStep(1.5, 1.8, 0), 1.2);
  assert.equal(planGestureStep(2, 1, 0), 0.5, 'pinching back in zooms out');
});

test('2 · two fingers on the plan are the pointers’ pinch: the gesture adds nothing, so a pinch is zoomed once', () => {
  assert.equal(planGestureStep(1, 1.5, 2), null);
  assert.equal(planGestureStep(1, 1.5, 1), null);
  assert.equal(planGestureStep(1, Number.NaN, 0), null, 'a gesture with no scale is not a zoom');
});

test('3 · the plan’s canvas does not hand its pinch to the browser, and cancels WebKit’s gesture itself', () => {
  const canvas = EDITOR.slice(EDITOR.indexOf('ref={canvasRef}'), EDITOR.indexOf('ref={canvasRef}') + 400);
  assert.ok(canvas.includes('onPointerDown={onCanvasPointerDown}'), 'found the canvas');
  assert.doesNotMatch(canvas, /data-allow-zoom/, 'the canvas never lets the page’s zoom take its pinch');
  for (const name of ['gesturestart', 'gesturechange']) {
    assert.match(EDITOR, new RegExp(`el\\.addEventListener\\('${name}', \\w+, \\{ passive: false \\}\\)`), `the canvas hears ${name}`);
  }
  const start = EDITOR.slice(EDITOR.indexOf('const onGestureStart'), EDITOR.indexOf('const onGestureChange'));
  const change = EDITOR.slice(EDITOR.indexOf('const onGestureChange'), EDITOR.indexOf("el.addEventListener('wheel'"));
  assert.match(start, /e\.preventDefault\(\)/, 'gesturestart is cancelled');
  assert.match(change, /e\.preventDefault\(\)/, 'gesturechange is cancelled');
  assert.match(change, /planGestureStep\([^)]*pointersRef\.current\.size\)/, 'a finger on the plan keeps the gesture from zooming twice');
});

test('4 · two fingers on the plan are cancelled for iOS, as the Grid cancels them; one finger never is', () => {
  assert.equal(planTouchIsPinch(2), true);
  assert.equal(planTouchIsPinch(3), true);
  assert.equal(planTouchIsPinch(1), false, 'a tap still clicks, a pan still pans');
  assert.equal(planTouchIsPinch(0), false);
  for (const name of ['touchstart', 'touchmove']) {
    assert.match(EDITOR, new RegExp(`el\\.addEventListener\\('${name}', onTouch, \\{ passive: false \\}\\)`), `the canvas hears ${name}, not passive`);
  }
  const touch = EDITOR.slice(EDITOR.indexOf('const onTouch'), EDITOR.indexOf("el.addEventListener('wheel'"));
  assert.match(touch, /planTouchIsPinch\(e\.touches\.length\)/, 'counted by the fingers on the screen');
  assert.match(touch, /e\.preventDefault\(\)/, 'a two-finger touch is cancelled');
});

test('5 · the 3D room cancels a two-finger touch too, so iOS never fights the orbit’s pinch', () => {
  const room = stripComments(fs.readFileSync(path.join(ROOT, 'app/dashboard/[eventId]/seating/lab/_components/seating-lab-3d.tsx'), 'utf8'));
  const at = room.indexOf('const onTouch');
  assert.ok(at > 0, 'the room hears the fingers');
  const effect = room.slice(room.lastIndexOf('useEffect', at), room.indexOf('}, []);', at));
  assert.match(effect, /wrapperRef\.current/, 'on the room’s own box');
  assert.match(effect, /planTouchIsPinch\(e\.touches\.length\)/);
  assert.match(effect, /e\.preventDefault\(\)/);
  for (const name of ['touchstart', 'touchmove']) {
    assert.match(effect, new RegExp(`el\\.addEventListener\\('${name}', onTouch, \\{ passive: false \\}\\)`), `${name}, not passive`);
  }
});

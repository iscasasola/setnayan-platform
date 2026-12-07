/**
 * One roll across the event (owner 2026-12-05, "PAPIC LOOKS PLAY THEIR TRUE ROLES", choices 5 + 6):
 *   • a clip's poster is developed through the event look (the gallery thumbnail matches the photos);
 *   • the event pool plays clips under the look's colour;
 *   • the privacy page says what the outline model does, in the approved words.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const WEB = join(__dirname, '..');
const read = (...p: string[]) => readFileSync(join(WEB, ...p), 'utf8');
const CAMERA = read('app', 'papic', 'guest', '_components', 'papic-guest-capture.tsx');

test('the clip poster is developed through the look before it is encoded', () => {
  const at = CAMERA.indexOf('const grabPoster = useCallback(');
  const body = CAMERA.slice(at, CAMERA.indexOf('}, [videoRef]);', at));
  const dev = body.indexOf('developCanvas(canvas, styleRef.current)');
  assert.ok(dev > 0, 'the poster is no longer developed — the thumbnail will not match the roll');
  assert.ok(body.indexOf("toBlob(resolve, 'image/jpeg'") > dev, 'the poster is encoded before the look');
});

test('the pool plays clips under the event look', () => {
  assert.match(read('app', 'papic', 'pool', 'page.tsx'), /clipLook=\{cssPreviewFilter\(asPapicStyle\(ev\.papic_style/);
  assert.match(read('app', 'papic', 'pool', 'gate.ts'), /papic_style/);
  assert.match(read('app', 'papic', 'pool', '_components', 'pool-grid.tsx'), /style=\{clipLook !== 'none' \? \{ filter: clipLook \} : undefined\}/);
});

test('the privacy page says what the outline model does', () => {
  const page = read('app', '(shell)', 'privacy', 'page.tsx').replace(/\s+/g, ' ');
  for (const words of [
    'the Papic camera finds the outline of people in each picture',
    'This happens on your phone',
    'is not a face scan, is used once for that photo, and is never stored or sent anywhere',
  ]) {
    assert.ok(page.includes(words), `the privacy page no longer says: "${words}"`);
  }
});

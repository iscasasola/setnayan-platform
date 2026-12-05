/**
 * 📷 THE SHUTTER (owner 2026-12-05, approved prototype `papic_challenges_fun_2026-12-05_fable.html` v11):
 *   · PHOTO — the free shutter's face is an aperture (our own drawing: cream disc, six blade lines, dark hexagon),
 *     wide open at rest (12 on a 21 disc); every photo closes it fully (0.4, blades turn 30°) and springs it open —
 *     0–35 % close, 35–50 % hold, 50–100 % open, 460 ms, smoothstep; still under reduced motion. It replaced the "S"
 *     monogram and its bounce; the flash ring and the haptic tick stay.
 *   · SNIPPET — the record button is RED (--color-cam-rec), and so are its progress ring, its hold glow and the
 *     Recording pill — even during a challenge (only the breathing ring and the banner keep the challenge colour).
 *   · STOP (v12, "red button must animate to the stop red button") — recording morphs the 52 px circle into a 30 × 30
 *     red square (radius 6, label hidden; size on spring, corner on settle), tints the shutter red, springs back after;
 *     its label is "Stop recording".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');
const IRIS = read('_components/shutter-iris.tsx');
const CAM = read('_components/papic-guest-capture.tsx');
const CSS = read('_components/papic-challenges.css');

test('photo: the aperture, by the prototype geometry and timing', () => {
  assert.match(IRIS, /const IR = 21;\nconst H0 = 12;\nconst HMIN = 0\.4;/);
  assert.match(IRIS, /const IRIS_MS = 460;/);
  assert.match(IRIS, /p < 0\.35 \? p \/ 0\.35 : p < 0\.5 \? 1 : 1 - \(p - 0\.5\) \/ 0\.5/);
  assert.match(IRIS, /k \* k \* \(3 - 2 \* k\)/, 'not smoothstep');
  assert.match(IRIS, /geometry\(H0 - \(H0 - HMIN\) \* e, 30 \* e\)/);
  assert.match(IRIS, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(IRIS, /lucide-react/, 'a stock icon');
  assert.match(CAM, /<ShutterIris shut=\{irisShut\} \/>/);
  assert.match(CAM, /setIrisShut\(\(n\) => n \+ 1\);/);
  assert.doesNotMatch(CAM, /<span className="pc-mono font-serif[^>]*>\s*S\s*<\/span>/, 'the S monogram is back');
  assert.doesNotMatch(CSS, /pc-sh-bounce/, 'the monogram bounce is back');
  // The flash ring and the tick stay.
  assert.match(CAM, /haptic\('select'\);\s*const won = challengesRef\.current\.shot\('photo'/);
  assert.match(CSS, /\.pc-fx-flash/);
});

test('snippet: red record button, ring, hold glow and pill — never the challenge colour', () => {
  assert.match(read('../../globals.css'), /--color-cam-rec: 229 72 77;/);
  assert.match(CSS, /\.pc-dot \{[^}]*background: var\(--pc-rec\)/);
  assert.match(CSS, /\.pc-shutter \.pc-ring \.pc-val \{ stroke: var\(--pc-rec\); \}/);
  assert.match(CSS, /\.pc-fx-hold \{[^}]*var\(--pc-rec\)/);
  assert.match(CSS, /\.pc-rec \{[^}]*background: var\(--pc-rec\)/);
  assert.match(CSS, /\.pc-fx-breathe \{ box-shadow: inset 0 0 0 2px var\(--pc-kc\); \}/, 'the breathing ring keeps the challenge colour');
  assert.match(CSS, /\.pc-cam\[data-rec\] \.pc-dot \{ display: grid; width: 30px; height: 30px; border-radius: var\(--pc-stop-r\); font-size: 0; \}/, 'the dot no longer morphs into the STOP square');
  assert.match(CSS, /--pc-stop-r: 6px;/);
  assert.match(CSS, /\.pc-dot \{[^}]*width var\(--sn-m-move\) var\(--sn-m-spring\), height var\(--sn-m-move\) var\(--sn-m-spring\), border-radius var\(--sn-m-move\) var\(--sn-m-settle\)/);
  assert.match(CSS, /\.pc-cam\[data-rec\] \.pc-shutter \{ background: rgb\(var\(--color-cam-rec\) \/ 0\.12\); \}/);
  assert.match(CAM, /mode === 'snippet'\s*\? 'Stop recording'/);
});

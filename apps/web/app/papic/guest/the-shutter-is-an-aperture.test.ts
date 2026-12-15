/**
 * 📷 THE SHUTTER (owner 2026-12-05, approved prototype `papic_challenges_fun_2026-12-05_fable.html` v11):
 *   · PHOTO — the free shutter's face is an aperture (our own drawing: cream disc, six blade lines, dark hexagon),
 *     wide open at rest (12 on a 21 disc); every photo closes it fully (0.4, blades turn 30°) and springs it open —
 *     0–35 % close, 35–50 % hold, 50–100 % open; still under reduced motion. It replaced the "S" monogram and its
 *     bounce; the flash ring and the haptic tick stay.
 *   · IT COVERS THE GAP (owner 14 Dec 2026) — 500 ms, tied to the finger: the press closes it, the shot springs it open
 *     (a hold or a cancel opens it too), and it runs on the compositor — Web Animations on transform and opacity of
 *     HTML wrappers, no requestAnimationFrame and no React state per frame — so it keeps moving while the page
 *     thread is busy after a photo (#9074).
 *   · ONE SHUTTER FOR EVERY EVENT (owner 14 Dec 2026, option B) — a paid event's logo is the shutter's background,
 *     clear through the open hole, under six frosted-glass blades (a once-blurred copy, never a live backdrop-filter);
 *     never a logo instead of the aperture (it overlapped the shutter on Cale-Ice).
 *   · SNIPPET — the record button is RED (--color-cam-rec), and so are its progress ring, its hold glow and the
 *     Recording pill — even during a challenge (only the breathing ring and the banner keep the challenge colour).
 *   · STOP (v12 "red button must animate to the stop red button", v13 "smoother") — recording morphs the 52 px circle into
 *     the red STOP square by scale (.58) and corner (10) on ONE curve, 400 ms, no overshoot, the same way back; the clip
 *     length fades out; the last-3-s beat stays a square (.58 → .5); the shutter tints red; its label is "Stop recording".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');
const IRIS = read('_components/shutter-iris.tsx');
const CAM = read('_components/papic-guest-capture.tsx');
const CSS = read('_components/papic-challenges.css');
/** The aperture's code without its comments (the header names what it must never do). */
const IRIS_CODE = stripComments(IRIS);

test('photo: the aperture, by the prototype geometry and the owner’s 500 ms', () => {
  assert.match(IRIS, /const IR = 21;\nconst H0 = 12;\nconst HMIN = 0\.4;/);
  assert.match(IRIS, /const IRIS_MS = 500;/);
  assert.match(IRIS, /owner 14 Dec 2026/);
  assert.match(IRIS, /const CLOSE_END = 0\.35;\nconst HOLD_END = 0\.5;/);
  // One keyframe track per layer: from the live pose → shut at 35 % (Settle) → held to 50 % → open at 100 % (Spring).
  assert.match(IRIS, /\{ \.\.\.from\[i\], offset: 0, easing: settle \},\s*\{ \.\.\.POSE\[k\]\.shut, offset: CLOSE_END \},\s*\{ \.\.\.POSE\[k\]\.shut, offset: HOLD_END, easing: spring \},\s*\{ \.\.\.POSE\[k\]\.open, offset: 1 \},\s*\],\s*\{ duration: IRIS_MS \}/);
  assert.match(IRIS, /token\('--sn-m-settle'/);
  assert.match(IRIS, /token\('--sn-m-spring'/);
  assert.match(IRIS, /prefers-reduced-motion: reduce/);
  assert.match(IRIS, /data-shutter-iris=""/);
  assert.doesNotMatch(IRIS, /lucide-react/, 'a stock icon');
  assert.doesNotMatch(CSS, /pc-sh-bounce/, 'the monogram bounce is back');
  assert.doesNotMatch(CAM, /<span className="pc-mono font-serif[^>]*>\s*S\s*<\/span>/, 'the S monogram is back');
  // The flash ring and the tick stay.
  assert.match(CAM, /haptic\('select'\);\s*const won = challengesRef\.current\.shot\('photo'/);
  assert.match(CSS, /\.pc-fx-flash/);
});

test('photo: the aperture never needs the page thread — compositor-only, no per-frame JavaScript', () => {
  assert.doesNotMatch(IRIS_CODE, /requestAnimationFrame/, 'a per-frame JavaScript loop freezes while the page is busy');
  assert.doesNotMatch(IRIS_CODE, /\buseState\b|\bsetState\b|set[A-Z]\w*\(/, 'React state drives the aperture');
  assert.doesNotMatch(IRIS_CODE, /\buseEffect\b|setTimeout|setInterval/, 'JavaScript times the aperture');
  // Every pose is transform and/or opacity, nothing else.
  const pose = IRIS.slice(IRIS.indexOf('const POSE = {'), IRIS.indexOf('} satisfies'));
  const props = [...pose.matchAll(/\b(\w+):\s*(?:`|'|\d)/g)].map((m) => m[1]);
  assert.ok(props.length >= 12, 'the poses are not read');
  for (const p of props) assert.ok(p === 'transform' || p === 'opacity', `the aperture animates ${p}`);
  // Moved by Web Animations keyframes on HTML wrappers (composited; Safari does not composite SVG attributes).
  assert.match(IRIS, /el\.animate\(frames, opts\)/);
  assert.match(IRIS, /<span className="pc-iris-layer" ref=\{keep\('hole'\)\}>/);
  assert.match(IRIS, /<span className="pc-iris-layer" ref=\{keep\('bladesOpen'\)\}>/);
  assert.match(IRIS, /<span className="pc-iris-layer pc-iris-shut" ref=\{keep\('bladesShut'\)\}>/);
  assert.match(IRIS, /<span key=\{i\} className="pc-iris-piece" style=\{p\} ref=\{keep\('piece'\)\}>/);
  assert.doesNotMatch(IRIS, /points=\{g\./, 'an SVG attribute is redrawn');
  assert.match(CSS, /\.pc-iris-layer \{[^}]*will-change: transform, opacity;/);
});

test('photo: the press plays the whole close → hold → open at once; a burst still shoots', () => {
  assert.match(CAM, /<ShutterIris ref=\{irisRef\} logo=\{shutterLogo\} \/>/);
  assert.match(CAM, /didHoldRef\.current = false;\s*(\/\/[^\n]*\n\s*)+irisRef\.current\?\.press\(\);/, 'the press does not start it');
  assert.equal((CAM.match(/irisRef\.current\?\./g) ?? []).length, 1, 'the aperture is driven from more than the press');
  // A release before CLIP_HOLD_MS is the photo, so the shot lands in the hold (which ends at 250 ms).
  assert.match(CAM, /const CLIP_HOLD_MS = 260;/);
  assert.doesNotMatch(CAM, /irisShut|setIrisShut/, 'the per-photo React state is back');
  // The aperture never holds the shutter back.
  assert.doesNotMatch(IRIS_CODE, /disabled|busy/);
});

test('one shutter for every event: a logo is the background under six frosted-glass blades, never instead of the aperture', () => {
  assert.doesNotMatch(CAM, /shutterLogo \? \(\s*<span className="pc-mono/, 'the logo replaces the aperture again');
  assert.match(CAM, /<span className="pc-mono" aria-hidden>\s*<ShutterIris ref=\{irisRef\} logo=\{shutterLogo\} \/>/);
  assert.doesNotMatch(CAM, /rounded-full bg-white/);
  assert.match(CAM, /className="pc-shutter border-4 border-cream\/80"/);
  assert.match(IRIS, /const PIECES = \[5, 4, 3, 2, 1, 0, 5\]/, 'six blades (piece 5 twice to close the overlap cycle)');
  // The clear logo stays still under the blades; each blade holds a once-blurred copy under a light tint.
  assert.match(IRIS, /<span className="pc-iris-pieces">\s*<span className="pc-iris-logo-back" data-shutter-logo="">\s*\{logo\}/);
  assert.match(IRIS, /<span className="pc-iris-logo-back pc-iris-frost">\{logo\}<\/span>\s*<span className="pc-iris-glass" \/>/);
  assert.match(CSS, /\.pc-iris-frost \{ filter: blur\(1\.8px\); \}/);
  const irisRules = CSS.split('\n').filter((l) => l.includes('.pc-iris')).join('\n');
  assert.doesNotMatch(irisRules + IRIS_CODE, /backdrop-filter|backdropFilter/, 'a live backdrop-filter on the moving blades');
  assert.match(CSS, /\.pc-iris-glass \{[^}]*background: rgb\(var\(--color-cam-logo-back\) \/ 0\.28\);/);
  assert.match(CSS, /\.pc-iris-piece \{[^}]*transform: rotate\(-30deg\);/, 'at rest the blades do not frame the hole');
  assert.match(CSS, /\.pc-iris-logo-back \{[^}]*background: var\(--pc-logo-back\);/);
  assert.match(CSS, /\.pc-iris\[data-logo\] \.pc-iris-blade \{ stroke-width: 1\.2; stroke-opacity: 0\.45; \}/);
  assert.match(CSS, /\.pc-iris\[data-logo\] \.pc-iris-hole \{ fill: none;/, 'the hole hides the logo it should show');
});

test('snippet: red record button, ring, hold glow and pill — never the challenge colour', () => {
  assert.match(CSS, /--color-cam-rec: 229 72 77;/);
  assert.match(CSS, /\.pc-dot \{[^}]*background: var\(--pc-rec\)/);
  assert.match(CSS, /\.pc-shutter \.pc-ring \.pc-val \{ stroke: var\(--pc-rec\); \}/);
  assert.match(CSS, /\.pc-fx-hold \{[^}]*var\(--pc-rec\)/);
  assert.match(CSS, /\.pc-rec \{[^}]*background: var\(--pc-rec\)/);
  assert.match(CSS, /\.pc-fx-breathe \{ box-shadow: inset 0 0 0 2px var\(--pc-kc\); \}/, 'the breathing ring keeps the challenge colour');
  assert.match(CSS, /\.pc-cam\[data-rec\] \.pc-dot \{ display: grid; transform: scale\(0\.58\); border-radius: var\(--pc-stop-r\); color: transparent; \}/, 'the dot no longer morphs into the STOP square');
  assert.match(CSS, /--pc-stop-r: 10px;/);
  assert.match(CSS, /\.pc-dot \{[^}]*transform var\(--sn-m-cam-morph\) var\(--sn-m-cam-morph-e\), border-radius var\(--sn-m-cam-morph\) var\(--sn-m-cam-morph-e\), color var\(--sn-m-cam-fade\) linear; \}/);
  assert.doesNotMatch(CSS, /\.pc-dot \{[^}]*(width|height) var\(/, 'the dot animates its size again (it must only scale)');
  assert.match(read('../../globals.css'), /--sn-m-cam-morph: +400ms;\n +--sn-m-cam-morph-e: +cubic-bezier\(\.32,\.72,0,1\);\n +--sn-m-cam-fade: +120ms;/);
  assert.match(CSS, /@keyframes pc-rec-beat \{ 0%, 100% \{ transform: scale\(0\.58\); \} 50% \{ transform: scale\(0\.5\); \} \}/);
  assert.doesNotMatch(CSS, /pc-sh-beat/, 'the old beat throws the square back to full size');
  assert.match(CSS, /\.pc-cam\[data-rec\] \.pc-shutter \{ background: rgb\(var\(--color-cam-rec\) \/ 0\.12\); \}/);
  assert.match(CAM, /mode === 'snippet'\s*\? 'Stop recording'/);
});

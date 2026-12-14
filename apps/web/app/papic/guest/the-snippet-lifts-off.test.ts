/**
 * 🎬 LIFT-OFF (owner 14 Dec 2026, Fable board `fable-snippet.html` concept 1, `fable-snippet-pick.png`):
 *   · READY — on a logo event the solid red record circle carries the logo big, as a one-colour white silhouette;
 *     a free event keeps the clip length, exactly as before.
 *   · RECORDING — the silhouette lifts out; a red timer TAG appears just above the shutter (a small full-colour logo
 *     coin on a logo event, none on a free one) with the elapsed time; the circle morphs into the STOP square (v13,
 *     unchanged); the ring fills; a thin red line frames the picture. The tag and the line are on EVERY event.
 *   · LAST 3 S — the tag grows and reads "3 s left", the line thickens, all beat once a second.
 *   · DONE — the tag turns green "Saved" and fades; the silhouette drops back. A failed save never says Saved.
 * Transform and opacity only, house speeds; reduced motion is instant (the camera's own reduced-motion block).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');
const CAM = read('_components/papic-guest-capture.tsx');
const CSS = read('_components/papic-challenges.css');
const rule = (sel: string) => {
  const i = CSS.indexOf(`\n${sel} {`) + 1;
  assert.ok(i > 0, `no rule for ${sel}`);
  return CSS.slice(i, CSS.indexOf('}', i) + 1);
};

test('ready: the logo as a white silhouette on the solid red circle; free keeps the clip length', () => {
  assert.match(CAM, /<span className="pc-dot" aria-hidden data-logo=\{shutterLogo \? '' : undefined\}>\s*\{shutterLogo \? \(\s*<span className="pc-dot-logo" data-snippet-logo="">\s*\{shutterLogo\}\s*<\/span>\s*\) : \(\s*`\$\{Math\.round\(clipLimitMs \/ 1000\)\}s`\s*\)\}/);
  assert.match(rule('.pc-dot-logo'), /width: 92%; height: 92%; opacity: 0\.55; filter: brightness\(0\) invert\(1\);/);
  assert.match(CSS, /\.pc-dot \.pc-dot-logo \* \{ background-color: transparent; \}/, 'a light plate turns into a white blob');
  assert.match(rule('.pc-dot'), /background: var\(--pc-rec\)/, 'the record button is no longer solid red');
});

test('recording: the silhouette lifts out, the timer tag (elapsed) rises over the shutter, the red line frames the picture', () => {
  assert.match(rule('.pc-cam[data-rec] .pc-dot-logo'), /opacity: 0; transform: translateY\(-70%\) scale\(0\.5\);/);
  assert.match(CAM, /const tagState = recording \? \(ending \? 'ending' : 'rec'\) : justSaved \? 'saved' : undefined;/);
  assert.match(CAM, /`0:\$\{String\(Math\.floor\(recElapsed \/ 1000\)\)\.padStart\(2, '0'\)\}`/, 'the tag does not count up');
  // The tag lives in the shutter row (above the shutter), on every event; the coin only with a logo.
  const row = CAM.slice(CAM.indexOf('<div className="pc-shrow">'), CAM.indexOf('className="pc-tagchip"'));
  assert.match(row, /<span\s+className="pc-rec"\s+role="timer"/);
  assert.match(row, /shutterLogo \? \(\s*<span className="pc-rec-coin" aria-hidden>\s*\{shutterLogo\}/);
  assert.equal((CAM.match(/className="pc-rec"/g) ?? []).length, 1, 'the old pill over the picture is back');
  assert.match(rule('.pc-shrow > .pc-rec'), /opacity: 0; transform: translateX\(-50%\) translateY\(8px\) scale\(0\.9\); transition: opacity var\(--sn-m-quick\) var\(--sn-m-settle\), transform var\(--sn-m-move\) var\(--sn-m-spring\);/);
  assert.match(rule('.pc-shrow > .pc-rec[data-state]'), /opacity: 1;/);
  assert.match(CAM, /<span aria-hidden className="pc-recframe" \/>/);
  assert.match(rule('.pc-recframe'), /box-shadow: inset 0 0 0 2px var\(--pc-rec\); opacity: 0;/);
  assert.match(CSS, /\.pc-cam\[data-rec\] \.pc-recframe \{ opacity: 1; \}/);
  assert.match(CSS, /\.pc-cam\[data-rec\] \.pc-modes \{ opacity: 0;/, 'the strip fights the tag');
});

test('last 3 s: the tag grows and counts down, the line thickens, everything beats once a second', () => {
  assert.match(CAM, /\? `\$\{recLeftS\} s left`/);
  assert.match(rule(".pc-shrow > .pc-rec[data-state='ending']"), /scale\(1\.15\); animation: pc-tag-beat var\(--sn-m-cam-second\)/);
  assert.match(CSS, /\.pc-cam\[data-rec\]\[data-ending\] \.pc-recframe::after \{ opacity: 1; animation: pc-recframe-beat var\(--sn-m-cam-second\)/);
  assert.match(CSS, /\.pc-cam\[data-rec\]\[data-ending\] \.pc-shutter \.pc-dot \{ animation: pc-rec-beat var\(--sn-m-cam-second\)/);
});

test('done: green "Saved" only when the clip really landed, then it fades on its own', () => {
  assert.match(CAM, /setJustSaved\(true\);/);
  assert.match(CAM, /: justSaved\s*\? 'Saved'/);
  assert.match(rule(".pc-shrow > .pc-rec[data-state='saved']"), /background: var\(--pc-ok\); color: var\(--pc-on\); animation: pc-tag-saved var\(--sn-m-celebrate\)/);
});

test('motion: transform and opacity only, by the house tokens; reduced motion is instant', () => {
  const lift = CSS.slice(CSS.indexOf('/* 🎬 LIFT-OFF'), CSS.indexOf('@keyframes pc-recframe-beat'));
  for (const m of lift.matchAll(/transition: ([^;]+);/g)) {
    for (const part of m[1]!.split(',')) assert.match(part.trim(), /^(opacity|transform) var\(--sn-m-[a-z-]+\) var\(--sn-m-[a-z-]+\)$/, part);
  }
  for (const k of ['pc-tag-beat', 'pc-tag-saved', 'pc-recframe-beat']) {
    const i = CSS.indexOf(`@keyframes ${k} {`);
    const body = CSS.slice(i, CSS.indexOf('} }', i));
    assert.doesNotMatch(body.replace(/transform|opacity/g, ''), /[a-z-]+:/, `${k} animates something else`);
  }
  assert.match(CSS, /\.pc-cam \*, \.pc-cam \*::before, \.pc-cam \*::after,[^}]*animation: none !important; transition: none !important;/);
});

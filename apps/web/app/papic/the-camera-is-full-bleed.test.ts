/**
 * 📱 THE PICTURE FILLS THE SCREEN (owner 14 Dec 2026, on an iPhone: "The preview is cropped small and doesn't take up
 * the whole page like the Apple camera").
 *
 * The guest camera's picture is the whole stage — the top bar and the two rows under it float OVER it on one flat
 * translucent bar — and the photo is still the ONE frame, 9:16 (lib/papic-viewfinder-crop.ts): the 9:16 box is now as
 * large as the SCREEN allows (the full width of a phone), not the space left between the bars. What the box shows is
 * what the shutter keeps. The tools on the picture keep to the part between the bars (measured, safe areas included).
 * The supplier scanner (.pc-sup) keeps its stacked layout.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { papicFrameCrop, PAPIC_PHOTO_ASPECT } from '@/lib/papic-viewfinder-crop';

const WEB = join(__dirname, '..', '..');
const CAM = readFileSync(join(WEB, 'app/papic/guest/_components/papic-guest-capture.tsx'), 'utf8');
const CSS = readFileSync(join(WEB, 'app/papic/guest/_components/papic-challenges.css'), 'utf8');

test('the stage: the picture under the bars, the bars translucent and flat, the tools between them', () => {
  assert.match(CAM, /data-bleed=""/);
  assert.match(CSS, /\.pc-cam\[data-bleed\] > \.pc-vf \{ position: absolute; inset: 0; z-index: 0; \}/, 'the picture is back between the bars');
  assert.match(CSS, /\.pc-cam\[data-bleed\] \{ --pc-bar: rgb\(var\(--color-cam-ink\) \/ 0\.7\); \}/);
  assert.match(CSS, /\.pc-uplabel:not\(\[data-tone\]\) \{ color: rgb\(var\(--color-cam-cream\) \/ 0\.88\); \}/, 'the small words on the bar are too faint over a bright picture');
  assert.match(CSS, /\.pc-cam\[data-bleed\] > \.pc-hdr \{ background: var\(--pc-bar\); \}/);
  assert.match(CSS, /\.pc-cam\[data-bleed\] > \.pc-low \{ margin-top: auto; background: var\(--pc-bar\); \}/);
  assert.doesNotMatch(CSS.slice(CSS.indexOf('.pc-cam[data-bleed] {'), CSS.indexOf('.pc-flash {')), /gradient/, 'a gradient on the bars (DESIGN rule 1)');
  assert.match(CSS, /\.pc-cam\[data-bleed\] > \.pc-vf > \[data-camera-tools\] \{ top: var\(--pc-top-h, 0px\); bottom: var\(--pc-low-h, 0px\); \}/);
  assert.match(CAM, /stage\.style\.setProperty\('--pc-top-h', `\$\{Math\.round\(top\.offsetHeight\)\}px`\);/);
  assert.match(CAM, /stage\.style\.setProperty\('--pc-low-h', `\$\{Math\.round\(low\.offsetHeight\)\}px`\);/);
  // The supplier scanner wears .pc-vf too, stacked: the full-bleed rules are the guest camera's only.
  assert.doesNotMatch(CSS, /^\.pc-vf \{[^}]*position: absolute/m);
  // The Lift-off line frames what the guest sees clear: inside the tools layer.
  const tools = CAM.indexOf('data-camera-tools=""');
  assert.ok(tools > 0 && CAM.indexOf('className="pc-recframe"') > tools, 'the red line is outside the part between the bars');
});

test('what you see is what you keep: still the one 9:16 frame, the box the full width of a phone', () => {
  assert.equal(PAPIC_PHOTO_ASPECT, 9 / 16);
  assert.match(CAM, /width: frameSideways \? 'min\(100cqw, 100cqh \* 16 \/ 9\)' : 'min\(100cqw, 100cqh \* 9 \/ 16\)'/);
  // 390 × 844 (iPhone 13) and 375 × 667 (iPhone SE): the box is the screen's width.
  for (const [w, h] of [[390, 844], [375, 667]] as const) assert.equal(Math.min(w, (h * 9) / 16), w);
  const c = papicFrameCrop({ width: 1080, height: 1920 });
  assert.deepEqual(c, { sx: 0, sy: 0, sw: 1080, sh: 1920 });
});

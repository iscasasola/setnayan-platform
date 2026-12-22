/**
 * 🛡 THE JEWELLERY MAKER'S STAGE KEEPS ITS VIEW CHIPS AND ITS CORNER MARK THEIR OWN SIZE.
 *
 * Owner, 22 Dec 2026: "keep building the next versions of the makers" — Maker walkthrough 1 (390 × 844 and 1440 × 900).
 * The Ring and Jewellery designers borrow the Cake Maker's stage (`.stage > * { height: 100% }`), so every child of the
 * stage was stretched to the stage's full height: Front · Side · On the hand stood as three tall pillars over the ring,
 * and the "made with Setnayan" corner mark became a white column down the left. The Shoe Maker already undid it for
 * its own children; the ring stage now does the same for its view chips and the corner mark.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const WEB = join(__dirname, '..');
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');

test('the ring stage undoes the cake stage’s 100% height for its chips and its corner mark', () => {
  const css = read('app/_components/ring-maker/ring-designer.module.css');
  assert.match(css, /\.stageBox > \.views,\s*\.stageBox > \[data-maker-brand-mark\] \{\s*height: auto;\s*\}/);
  // The borrowed rule is still there (so this guard still means something).
  assert.match(read('app/_components/cake-maker/cake-designer.module.css'), /\.stage > \* \{\s*height: 100%;\s*\}/);
});

test('both jewellery designers put the chips and the mark straight on that stage', () => {
  for (const f of ['app/_components/ring-maker/ring-designer.tsx', 'app/_components/ring-maker/jewel-designer.tsx']) {
    const s = read(f);
    assert.match(s, /<div className=\{`\$\{base\.stage\} \$\{css\.stageBox\}`\}>/, `${f}: the stage`);
    assert.match(s, /<div className=\{css\.views\} role="group" aria-label="View">/, `${f}: the view chips`);
    assert.match(s, /<MakerCornerMark logoUrl=\{brand\.logoUrl\}/, `${f}: the corner mark`);
  }
  assert.match(read('app/_components/plan3d/kit/maker-brand.tsx'), /data-maker-brand-mark=/);
});

/**
 * The bottom bar (same walkthrough): its title is the design's whole name ("Bridal tiara · white gold, polished"), set
 * in the Cake Maker's 20 px total — three lines on a phone, a fifth of the screen. The jewellery bar's title is smaller
 * and never more than two lines; the full name stays under the stage.
 */
test('the jewellery bar’s title is at most two lines, in both designers', () => {
  const css = read('app/_components/ring-maker/ring-designer.module.css');
  assert.match(css, /\.tot b \{[^}]*font-size: 17px;[^}]*-webkit-line-clamp: 2;[^}]*overflow: hidden;[^}]*\}/);
  for (const f of ['app/_components/ring-maker/ring-designer.tsx', 'app/_components/ring-maker/jewel-designer.tsx']) {
    assert.match(read(f), /<div className=\{`\$\{base\.tot\} \$\{css\.tot\}`\}>\s*<small>Your /, `${f}: the bar wears the clamp`);
  }
});

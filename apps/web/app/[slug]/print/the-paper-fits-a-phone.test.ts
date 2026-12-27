/**
 * 📱 THE WHOLE PAPER ON A PHONE (guest walk, 27 Dec 2026): the keepsake ended after the first words of its title. The sheet
 * keeps its 210 mm and is drawn smaller as a whole, on a screen only; the printed page is the one it always was.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KEEPSAKE_CSS } from './keepsake.css';
import { KEEPSAKE_A4_CSS } from './keepsake-a4.css';
import { KEEPSAKE_SCREEN_CSS as CSS } from './keepsake-screen.css';

test('at every width the paper fits beside its margins, whole', () => {
  const base = Number(/flex: none; zoom: ([\d.]+)/.exec(CSS)![1]);
  const steps = [...CSS.matchAll(/min-width: (\d+)px\) \{ \.keepsake-sheet, \.k4-page \{ zoom: ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
  assert.ok(steps.length > 5);
  for (let w = 280; w <= 825; w++) {
    const zoom = steps.filter(([from]) => w >= from).at(-1)?.[1] ?? base;
    const drawn = 793.7 * zoom;
    assert.ok(drawn <= w - 31, `${w}px: the paper is cut`);
    assert.ok(drawn >= (w - 32) * 0.82, `${w}px: the paper is far smaller than the screen`);
  }
  assert.match(CSS, /width: 210mm; max-width: none/);
});

test('nothing of it reaches the printer, and both formats wear it', () => {
  for (const [at] of CSS.matchAll(/^@\w+[^{]*/gm)) assert.match(at, /^@media screen/);
  assert.doesNotMatch(CSS.replace(/@media screen[\s\S]*/, ''), /[{}]/, 'a rule outside the screen');
  assert.match(KEEPSAKE_CSS, /@media print[\s\S]*size: A3 portrait[\s\S]*width: 297mm;\s+height: 420mm/);
  assert.match(KEEPSAKE_A4_CSS, /@media print[\s\S]*size: A4 portrait[\s\S]*width: 210mm;\s+height: 297mm/);
  for (const css of [KEEPSAKE_CSS, KEEPSAKE_A4_CSS]) assert.match(css, /\.keepsake-toolbar \{ display: none !important; \}/);
  const page = readFileSync(join(process.cwd(), 'app/[slug]/print/page.tsx'), 'utf8');
  assert.equal(page.match(/\(format === 'a4' \? KEEPSAKE_A4_CSS : KEEPSAKE_CSS\) \+ KEEPSAKE_SCREEN_CSS/g)!.length, 2);
});

test('the bar over the sheet has room for a thumb on a phone', () => {
  assert.match(CSS, /max-width: 640px[\s\S]*flex-wrap: wrap[\s\S]*min-height: 44px; white-space: nowrap/);
});

/** The same place as `deriveRect`, for a box of any shape: never stretched, never a bare edge, the frame kept. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deriveRect, framingFromRef } from './photo-frame-display';
import { framedImageStyleInAnyBox } from './photo-frame-any-box';

const REFS = [
  'r2://m/a-fr-5000-5000-1000-1600x900.jpg',
  'r2://m/a-fr-9000-5000-1500-1600x900.jpg',
  'r2://m/a-fr-5000-1000-1000-900x1600.jpg',
  'r2://m/a-fr-2000-7000-2500-1200x1200.jpg',
];
const BOXES = [[360, 560], [390, 627], [768, 560], [1280, 640], [300, 900], [500, 500]] as const;

/** Just enough CSS: the units and functions this style uses. */
function px(css: string, w: number, h: number, vars: Record<string, string>): number {
  let s = css;
  for (let i = 0; i < 4; i += 1) s = s.replace(/var\((--ph-[wh])\)/g, (_, v: string) => `(${vars[v]})`);
  s = s.replace(/100cqw/g, String(w)).replace(/100cqh/g, String(h)).replace(/0px/g, '0');
  s = s.replace(/\bcalc\(/g, '(').replace(/\bmax\(/g, 'Math.max(').replace(/\bmin\(/g, 'Math.min(').replace(/\bclamp\(/g, 'CLAMP(');
  return new Function('CLAMP', `return ${s};`)((lo: number, v: number, hi: number) => Math.max(lo, Math.min(v, hi))) as number;
}

test('at every box the photo keeps its own shape, covers the box, and stands where deriveRect puts it', () => {
  for (const ref of REFS) {
    const f = framingFromRef(ref)!;
    const style = framedImageStyleInAnyBox(ref, 'square') as Record<string, string>;
    const vars = { '--ph-w': style['--ph-w']!, '--ph-h': style['--ph-h']! };
    for (const [w, h] of BOXES) {
      const at = { left: px(style.left!, w, h, vars), top: px(style.top!, w, h, vars), width: px(style.width!, w, h, vars), height: px(style.height!, w, h, vars) };
      const say = `${ref} in ${w}×${h}`;
      assert.ok(Math.abs(at.width / at.height - f.width / f.height) < 0.001, `${say}: stretched`);
      assert.ok(at.left <= 0.01 && at.top <= 0.01 && at.left + at.width >= w - 0.1 && at.top + at.height >= h - 0.1, `${say}: a bare edge`);
      const r = deriveRect(f.width, f.height, 1, f, w / h);
      const k = w / r.width;
      assert.ok(Math.abs(at.width - f.width * k) < 0.5 && Math.abs(at.left + r.left * k) < 0.5 && Math.abs(at.top + r.top * k) < 0.5, `${say}: not the derived place`);
    }
  }
  assert.equal(framedImageStyleInAnyBox('r2://m/plain.jpg', 'square'), null);
});

test('the shop page’s hero, one photo or several, says its box follows the screen', () => {
  for (const f of ['shop-hero.tsx', 'shop-hero-gallery.tsx']) {
    const src = readFileSync(join(process.cwd(), 'app/v/[slug]/_components', f), 'utf8');
    for (const tag of src.match(/<MarkedPhoto[^>]*displayAspect=\{16 \/ 9\}[^>]*>/g) ?? []) assert.match(tag, /boxFollowsScreen/, f);
    assert.match(src, /boxFollowsScreen/, f);
  }
});

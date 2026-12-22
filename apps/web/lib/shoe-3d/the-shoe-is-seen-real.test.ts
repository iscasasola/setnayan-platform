/**
 * 👟 THE SHOE MAKER'S V2 · SEE IT REAL — the designed pair in 3D and a finer still of it, on the phone, never on a server.
 *
 * Owner, 22 Dec 2026: *"keep building the next versions of the makers"*. Specs SHOE_MAKER_PLAN_2026-12-12 §9.2 (owner
 * 12 Dec: *"Yes, follow them"*): *"'See it real' runs on the phone only, with the honest 'too slow on this phone'
 * message. There is no server-side still (no cost per picture)."* §7: *"The masters load on demand per style, never in
 * the first load."* §3: *"Phones: 30 fps while moving, about 4 fps idle. Buttons at least 44 px."*
 *
 *   1. The shape reads the ONE spec: every type, toe, strap and heel builds a real pair (finite points, a sole, an
 *      upper); the heel stands at the height picked; a pointed toe reaches further than a round one.
 *   2. Each style reads as itself: a sandal is open between its bands; a slingback has no back; a peep toe has its
 *      window; a pump's back is cut lower than the last; an oxford closes over the instep.
 *   3. A phone gets the lighter build.
 *   4. The engine: no new dependency and nothing fetched (three.js and its OrbitControls only; no path tracer, no CDN);
 *      nothing uploaded; it draws only when something moved; the honest "too slow" stop; it gives every GPU object back.
 *   5. The ONE maker branding: the floor print laid from `lib/maker-brand.ts`; the corner mark stays the designer's.
 *   6. The designer: the drawing first; 3D only when asked, through next/dynamic with ssr off, so three.js never rides
 *      the first load; See it real says so when the phone is too slow or cannot draw 3D; every button is 44 px.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '../strip-comments';
import { SHOE_HEELS, SHOE_STRAPS, SHOE_TOES, SHOE_TYPES, fitShoeConfig, shoeFigureSpec, startingShoeConfig, type ShoeConfig } from '../shoe-config';
import { lastHeight, shoeParts, shoeShape, upperCut } from './geometry';

const WEB = process.cwd();
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
const spec = (over: Partial<ShoeConfig>) => shoeFigureSpec(fitShoeConfig({ ...startingShoeConfig(over.wearer ?? 'bride'), ...over }));
const finite = (a: Float32Array) => a.every((v) => Number.isFinite(v));

test('1 · every type, toe, strap and heel builds a real pair', () => {
  for (const t of SHOE_TYPES) {
    const wearer = t.line === 'men' ? 'groom' : t.line === 'kids' ? (t.id === 'kids_loafer' ? 'ring_bearer' : 'flower_girl') : 'bride';
    for (const toe of t.toes)
      for (const strap of t.straps)
        for (const heel of t.heels) {
          const p = shoeParts(spec({ wearer, type: t.id, toe, strap, heel }));
          for (const g of [...p.upper, p.insole, ...p.sole, ...p.heel]) assert.ok(finite(g.pts), `${t.id} ${toe} ${strap} ${heel}`);
          assert.equal(p.upper.length, 2);
          assert.ok(p.box.max[1] > 30 && p.box.max[2] > 150, `${t.id} has no size`);
        }
  }
  assert.ok(SHOE_TOES.length && SHOE_STRAPS.length && SHOE_HEELS.length);
  const lifts = (['flat', 'low', 'mid', 'high', 'very_high'] as const).map((heel) => shoeShape(spec({ type: 'pumps', heel: heel === 'flat' ? 'low' : heel })).lift);
  assert.ok(lifts.slice(1).every((v, i) => v >= lifts[i]!), 'a higher heel stands lower');
  const high = shoeParts(spec({ type: 'pumps', heel: 'very_high' }));
  const top = Math.max(...Array.from(high.heel[0]!.pts).filter((_, i) => i % 3 === 1));
  assert.ok(top > 100, 'the heel does not reach the seat');
  assert.ok(shoeShape(spec({ type: 'pumps', toe: 'pointed' })).len > shoeShape(spec({ type: 'pumps', toe: 'round' })).len, 'a pointed toe is no longer than a round one');
});

test('2 · each style reads as itself', () => {
  const L = 240;
  const sandal = spec({ type: 'sandals', strap: 'ankle' });
  const sS = shoeShape(sandal);
  assert.equal(upperCut(sandal, sS, 0.5 * L), 0, 'a sandal is closed under the instep');
  assert.equal(upperCut(sandal, sS, 0.8 * L), Infinity, 'a sandal has no toe band');
  const sling = spec({ type: 'pumps', strap: 'slingback' });
  assert.equal(upperCut(sling, shoeShape(sling), 0.1 * L), 0, 'a slingback has a back');
  const peep = spec({ type: 'pumps', toe: 'peep' });
  const pS = shoeShape(peep);
  assert.ok(upperCut(peep, pS, pS.len - 5) < lastHeight(pS, pS.len - 5), 'a peep toe has no window');
  const pump = spec({ type: 'pumps' });
  const pumpS = shoeShape(pump);
  assert.ok(upperCut(pump, pumpS, 0.4 * L) < lastHeight(pumpS, 0.4 * L), 'a pump is closed over the instep');
  assert.equal(upperCut(pump, pumpS, 0.8 * L), Infinity, 'a pump has no vamp');
  const ox = spec({ wearer: 'groom', type: 'oxford' });
  assert.equal(upperCut(ox, shoeShape(ox), 0.45 * 270), Infinity, 'an oxford is open over the instep');
  assert.equal(shoeParts(ox).laces.length, 5, 'an oxford has no laces');
  assert.equal(shoeParts(spec({ type: 'pumps', strap: 'ankle' })).straps.length, 1);
  assert.equal(shoeParts(spec({ type: 'pumps', embellishment: 'crystals' })).deco.length > 20, true);
  assert.ok(shoeParts(spec({ type: 'pumps', toe: 'peep' })).edges.length > shoeParts(pump).edges.length, 'the peep window has no finished edge');
});

test('3 · a phone gets the lighter build', () => {
  const s = spec({ type: 'pumps', embellishment: 'crystals' });
  const full = shoeParts(s, 'full');
  const phone = shoeParts(s, 'phone');
  assert.ok(phone.upper[0]!.pts.length < full.upper[0]!.pts.length);
  assert.ok(phone.deco.length < full.deco.length);
});

test('4 · the engine: no new dependency, nothing fetched or uploaded, drawn on demand, honest when slow', () => {
  const e = read('lib/shoe-3d/engine.ts');
  const imports = [...e.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(imports.sort(), ['./geometry', '@/lib/maker-brand', '@/lib/shoe-config', 'three', 'three/examples/jsm/controls/OrbitControls.js'].sort());
  assert.doesNotMatch(e, /https?:\/\/|fetch\(|import\(|supabase|XMLHttpRequest|sendBeacon/, 'the 3D fetches or sends something');
  assert.match(e, /powerPreference: 'low-power'/);
  assert.match(e, /Math\.min\(window\.devicePixelRatio \|\| 1, phone \? 1\.5 : 2\)/, 'the phone pixel ratio is not capped');
  assert.match(e, /if \(\(moved \|\| interacting\) && !raf\) raf = requestAnimationFrame\(loop\);/, 'the 3D runs a loop at rest');
  assert.match(e, /if \(i === 0 && performance\.now\(\) - f0 > SHOE_STILL_SLOW_MS\) \{\s*out = \{ ok: false, why: 'slow' \};/, 'a slow phone spins instead of saying so');
  assert.match(e, /renderer\.forceContextLoss\(\);/);
  assert.match(e, /canvas\.removeEventListener\('webglcontextlost', onLost\);/);
  const pkg = JSON.parse(readFileSync(join(WEB, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
  assert.ok(pkg.dependencies.three, 'three.js is not a dependency');
  assert.ok(!Object.keys(pkg.dependencies).some((d) => /pathtracer|mesh-bvh/.test(d)), 'a path tracer was added');
});

test('5 · the one maker branding: the floor print from lib/maker-brand.ts', () => {
  const e = read('lib/shoe-3d/engine.ts');
  assert.match(e, /opacity: MAKER_FLOOR_PRINT\.opacity/);
  assert.match(e, /makerFloorPrintDepth\(printW\)/);
  const f = read('app/_components/shoe-maker/shoe-figure-3d.tsx');
  assert.match(f, /useMakerFloorPicture\(brand, false\)/);
  assert.match(f, /studio\.current\?\.setFloorPrint\(print\);/);
  assert.match(read('app/_components/shoe-maker/shoe-designer.tsx'), /<MakerCornerMark logoUrl=\{logoUrl\} shopName=\{shopName\} maker="shoe" \/>/);
});

test('6 · the designer: the drawing first, 3D only when asked, three.js never in the first load', () => {
  const d = read('app/_components/shoe-maker/shoe-designer.tsx');
  assert.match(d, /const ShoeFigure3D = dynamic\(\(\) => import\('\.\/shoe-figure-3d'\), \{ ssr: false, loading: \(\) => null \}\);/);
  assert.match(d, /const \[look3d, setLook3d\] = useState\(false\);/, 'the 3D opens without being asked');
  assert.match(d, /\{look3d && !no3d \? \(\s*<ShoeFigure3D/);
  for (const f of ['app/_components/shoe-maker/shoe-designer.tsx', 'app/_components/shoe-maker/shoe-chat-maker.tsx', 'app/_components/shoe-maker/shoe-figure.tsx', 'app/_components/chat/cards/shoe-design-card.tsx']) {
    const src = read(f);
    assert.doesNotMatch(src, /from 'three'/, `${f} imports three.js`);
    assert.doesNotMatch(src, /^import (?!type )[^;]*from '(\.\/shoe-figure-3d|@\/lib\/shoe-3d\/[a-z-]+)';/m, `${f} loads the 3D eagerly`);
  }
  assert.match(d, /This phone is too slow to finish the picture\. Your live 3D view is unchanged\./);
  assert.match(d, /This device can’t draw the 3D\. The drawing and the words show your design\./);
  const css = readFileSync(join(WEB, 'app/_components/shoe-maker/shoe-designer.module.css'), 'utf8');
  assert.match(css, /\.chip3d \{[^}]*min-height: 44px;/, 'a 3D button is under 44 px');
});

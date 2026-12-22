/**
 * 🛡 THE BOUQUET MAKER, PHASE B1 — THE PROTOTYPE'S DESIGN, ITS RULES, AND ITS 3D BEHIND THE MAKERS' ONE DOOR.
 *
 * Owner, 22 Dec 2026: "keep building the next versions of the makers" (specs BOUQUET_MAKER_PLAN_2026-12-22, B1: the
 * approved P5 prototype in the app, admin only, not on sale).
 *
 *   1. The design is the prototype's: its opening bouquet, its catalogue, kept to a florist's library.
 *   2. The rules say what the prototype says: a missing flower or a nameless copy blocks; the rest only advise.
 *   3. The 3D engine is reached only through `bouquet-figure-3d.tsx`, which only `bouquet-view.tsx` loads, lazily
 *      (`next/dynamic`, ssr off) — three.js reaches no page that does not open the Bouquet Maker. The designer is
 *      opened only by the admin Makers tab and the dev lab.
 *   4. The phone budget holds: the prototype's levels of detail stay (`lodPick`), the shadow map is made on change only,
 *      the pixel ratio follows `PHONE_3D`, no shared three.js shader chunk is rewritten, no debugging hook is left.
 *   5. No price anywhere on the bouquet side.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import {
  BQ_FLOWERS,
  BQ_FOCAL,
  BQ_PAL,
  BQ_SHAPES,
  bouquetChecks,
  bouquetDescribe,
  bouquetRecipe,
  bouquetSizeLine,
  fullBouquetOffer,
  newBouquetCopy,
  startingBouquetConfig,
  type BouquetBuiltInfo,
} from './bouquet-config';

const WEB = process.cwd();
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

const INFO: BouquetBuiltInfo = { counts: { rose: 9, peony: 2 }, rOut: 1.6, Lh: 15, L: 30 };

test('1 · the opening bouquet is the prototype’s, and a library keeps it to what the florist offers', () => {
  const c = startingBouquetConfig();
  assert.equal(c.shape, 'round');
  assert.equal(c.size, 'm');
  assert.deepEqual(BQ_FOCAL.filter((t) => c.fl[t].on), ['rose', 'peony']);
  assert.equal(c.fl.rose.col, 'blush');
  assert.equal(c.wrap, 'satin');
  assert.deepEqual(c.copies, []);
  for (const t of BQ_FOCAL) for (const k of BQ_FLOWERS[t].pal) assert.ok(BQ_PAL[k], `${t}: colour ${k} is not in the palette`);
  const narrow = { ...fullBouquetOffer(), shapes: ['posy' as const], flowers: ['tulip' as const], wraps: ['twine' as const] };
  const n = startingBouquetConfig(narrow);
  assert.equal(n.shape, 'posy');
  assert.deepEqual(BQ_FOCAL.filter((t) => n.fl[t].on), ['tulip']);
  assert.equal(n.wrap, 'twine');
  // A bridesmaid's copy is a size smaller; a flower girl carries a small posy; a ninong a boutonniere.
  assert.deepEqual(newBouquetCopy(c, 'Bridesmaid'), { role: 'Bridesmaid', name: '', piece: 'same', size: 's' });
  assert.equal(newBouquetCopy(c, 'Flower girl').size, 's');
  assert.equal(newBouquetCopy(c, 'Ninong').piece, 'bout');
  assert.equal(newBouquetCopy({ shape: 'bout', size: 'm' }, 'Maid of honour').piece, 'posy');
});

test('2 · the rules: no flower or a nameless copy blocks; the rest only advise', () => {
  const offer = fullBouquetOffer();
  const c = startingBouquetConfig();
  const ok = bouquetChecks(c, INFO, offer);
  assert.deepEqual(ok.blocks, []);
  assert.ok(ok.oks.includes('About 9 roses and 2 peonies.'));
  assert.ok(ok.warns.some((w) => /Peonies are flown in/.test(w)));
  const none = { ...c, fl: Object.fromEntries(BQ_FOCAL.map((t) => [t, { ...c.fl[t], on: false }])) as typeof c.fl };
  assert.deepEqual(bouquetChecks(none, INFO, offer).blocks, ['Choose at least one flower.']);
  const nameless = { ...c, copies: [newBouquetCopy(c, 'Bridesmaid')] };
  assert.match(bouquetChecks(nameless, INFO, offer).blocks[0]!, /1 copy has no name/);
  assert.deepEqual(bouquetChecks(nameless, INFO, { ...offer, copies: { max: 12, nameRequired: false } }).blocks, []);
  const beach = bouquetChecks({ ...c, setting: 'beach', wrap: 'lace' }, INFO, offer);
  assert.ok(beach.warns.some((w) => /Lace catches sand/.test(w)));
  assert.equal(bouquetSizeLine(c, INFO), 'About 27 cm across. The handle is about 3.2 cm thick and 15 cm long.');
  assert.deepEqual(bouquetRecipe(INFO), ['9 roses', '2 peonies']);
  assert.equal(bouquetDescribe(c, INFO)[0], 'Round, size M: about 27 cm across');
  assert.equal(bouquetDescribe({ ...c, shape: 'cascade' }, INFO)[0], `Cascade, size M: about 24 cm across, falling ${BQ_SHAPES.cascade.tail!.m} cm`);
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(relative(WEB, p));
  }
  return out;
}

test('3 · the engine is reached only through the lazy figure; the designer opens from the chat (B2), the admin tab and the lab', () => {
  const SOURCES = [...walk(join(WEB, 'app')), ...walk(join(WEB, 'lib')), ...walk(join(WEB, 'components'))];
  const importers = (re: RegExp) => SOURCES.filter((f) => re.test(read(f))).sort();
  assert.deepEqual(importers(/from '@\/lib\/bouquet-3d(?:\/engine)?'/), ['app/_components/bouquet-maker/bouquet-figure-3d.tsx']);
  assert.deepEqual(importers(/bouquet-3d\/engine'/), [], 'nothing reaches past lib/bouquet-3d/index.ts');
  assert.deepEqual(importers(/import\('\.\/bouquet-figure-3d'\)|bouquet-maker\/bouquet-figure-3d'/), ['app/_components/bouquet-maker/bouquet-view.tsx']);
  assert.match(read('app/_components/bouquet-maker/bouquet-view.tsx'), /dynamic\(\(\) => import\('\.\/bouquet-figure-3d'\), \{\s*ssr: false/);
  // B2 (22 Dec 2026): the chat's invite card opens it too; the ＋ tile and "Change my design" reach it through bouquet-plus.
  assert.deepEqual(importers(/bouquet-maker\/bouquet-designer'/), ['app/_components/chat/cards/bouquet-invite-card.tsx', 'app/admin/studio/_surfaces/makers-surface.tsx', 'app/dev/bouquet-maker-lab/lab.tsx']);
  assert.deepEqual(importers(/import\('\.\/bouquet-designer'\)/), ['app/_components/bouquet-maker/bouquet-plus.tsx']);
  assert.match(read('app/admin/studio/_surfaces/makers-surface.tsx'), /open && canOpenMaker\(viewer, makerOf\(open\)\) \? <MakerPreview/, 'the admin tab opens a maker through canOpenMaker');
});

test('4 · the phone budget holds and nothing global is rewritten', () => {
  const eng = read('lib/bouquet-3d/engine.ts');
  assert.match(eng, /function lodPick\(/, 'the prototype’s levels of detail are gone');
  assert.match(eng, /renderer\.shadowMap\.autoUpdate = false/, 'the shadow map is made per frame');
  assert.match(eng, /opts\.phone \? PHONE_DPR : 2/, 'the phone’s pixel ratio is not capped');
  assert.match(eng, /KEY\.shadow\.intensity = 1 - SHADOW_KEEP/);
  assert.doesNotMatch(eng, /ShaderChunk|window\.__|globalThis|document\.querySelector|localStorage|fetch\(/, 'the engine reaches outside its canvas');
  assert.match(eng, /if \(gone\) return; raf = requestAnimationFrame\(tick\)/, 'the loop does not stop on dispose');
  assert.match(eng, /from '@\/lib\/bouquet-config'/, 'the engine keeps its own copy of the catalogue');
});

test('5 · no price on the bouquet side', () => {
  for (const f of ['lib/bouquet-config.ts', 'app/_components/bouquet-maker/bouquet-designer.tsx', 'app/_components/bouquet-maker/bouquet-view.tsx', 'app/dev/bouquet-maker-lab/lab.tsx']) {
    assert.doesNotMatch(read(f), /₱|centavos|\bprice\b|\bcost\b/i, `${f} carries a price`);
  }
});

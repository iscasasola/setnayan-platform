/**
 * 🛡 THE 3D CAKE STUDIO IS THE CAKE MAKER'S VIEW, AND IT OPENS ONLY THROUGH THE MAKERS' ONE GATE.
 *
 * Controller, 1 Dec 2026 ("start the 3d cake build now"): the approved v2 3D cake prototype is built into the app.
 * Admins see it on Admin › Studio › Makers (preview, Send off); shops only if they bought the Cake Maker. Nothing about
 * who may open it changes:
 *
 *   1. The engine (`lib/cake-3d/engine.ts`) is imported by ONE file, `cake-figure-3d.tsx`, through `lib/cake-3d`, and
 *      that file is loaded only by `cake-view.tsx` with `next/dynamic` (ssr off) — three.js never reaches a page that
 *      does not open a cake in 3D, and no page draws the 3D cake around the designer.
 *   2. The designer that holds the 3D view is opened by the admin Makers tab (through `canOpenMaker`, preview, Send
 *      off), the dev lab, and the chat's doors (the ＋ tiles, the invite, design and share cards) — and in a chat it
 *      draws only after `cakeAction({ op: 'open' })` says yes, which asks `readShopCakeToolOpen` → `readShopMakerOpen`.
 *   3. The Cake Maker's server gate is still `readShopMakerOpen(admin, vendorProfileId, 'cake')`, and the cake actions
 *      still ask it before they save or send.
 *   4. Every picture set the engine names ships in `public/cake-3d/`, so no finish fails for a missing file.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const WEB = process.cwd();
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(relative(WEB, p));
  }
  return out;
}
const SOURCES = [...walk(join(WEB, 'app')), ...walk(join(WEB, 'lib')), ...walk(join(WEB, 'components'))];
const importers = (re: RegExp) => SOURCES.filter((f) => re.test(read(f)));

test('1 · the engine is reached only through cake-figure-3d.tsx, lazily', () => {
  assert.deepEqual(importers(/from '@\/lib\/cake-3d(?:\/engine)?'/), ['app/_components/plan3d/kit/cake-figure-3d.tsx']);
  assert.deepEqual(importers(/from '\.\/engine'/).filter((f) => f.startsWith('lib/cake-3d/')), ['lib/cake-3d/index.ts']);
  assert.deepEqual(importers(/cake-3d\/engine'/), [], 'nothing reaches past lib/cake-3d/index.ts');
  assert.deepEqual(importers(/import\('\.\/cake-figure-3d'\)|from '\.\/cake-figure-3d'|kit\/cake-figure-3d'/), ['app/_components/plan3d/kit/cake-view.tsx']);
  const view = read('app/_components/plan3d/kit/cake-view.tsx');
  assert.match(view, /dynamic\(\(\) => import\('\.\/cake-figure-3d'\), \{\s*ssr: false/, 'next/dynamic, ssr off');
});

test('2 · the designer opens only behind the makers gate (admin tab through canOpenMaker; every chat door through the gated open)', () => {
  const openers = importers(/cake-maker\/cake-designer'|import\('\.\/cake-designer'\)/).sort();
  for (const f of openers) {
    assert.ok(
      f.startsWith('app/_components/cake-maker/') || f.startsWith('app/_components/chat/cards/') || f === 'app/admin/studio/_surfaces/makers-surface.tsx' || f === 'app/dev/cake-maker-lab/lab.tsx',
      `${f} opens the Cake Maker designer outside its doors (the cake maker, a chat card, the admin Makers tab, the dev lab)`,
    );
  }
  const surface = read('app/admin/studio/_surfaces/makers-surface.tsx');
  assert.match(surface, /open && canOpenMaker\(viewer, makerOf\(open\)\) \? <MakerPreview/, 'the admin tab opens a maker through canOpenMaker');
  assert.match(surface, /<CakeDesigner threadId="admin-preview" seed=\{cakeSeed\} preview /, 'the admin cake is a preview (Send off)');
  // In a chat the designer opens only on the server's word: op 'open' asks the gate and refuses a shop without it.
  assert.match(read('app/_components/cake-maker/cake-designer.tsx'), /cakeAction\(\{ op: 'open', threadId \}\)/);
  const actions = read('app/_components/cake-maker/cake-actions.ts');
  assert.match(actions, /readShopCakeToolOpen\(admin, t\.vendor_profile_id, t\.event_id\)/);
  assert.match(actions, /!allowed\.data\) return fail\('This shop’s Cake Maker isn’t on\.'\)/);
});

test('3 · the Cake Maker gate is still the makers one door, and the actions still ask it', () => {
  assert.match(read('lib/cake-maker.server.ts'), /readShopCakeToolOpen[\s\S]{0,200}readShopMakerOpen\(admin, vendorProfileId, 'cake'/);
  assert.match(read('lib/makers.server.ts'), /canOpenMaker\(\{ setnayanAdmin: false, shopHolds: held\.data \}, maker\)/);
  const actions = read('app/_components/cake-maker/cake-actions.ts');
  assert.match(actions, /readShopCakeToolOpen\(/, 'the cake actions read the gate');
  // The 3D view adds no door of its own: it calls no action and reads no table.
  for (const f of ['app/_components/plan3d/kit/cake-figure-3d.tsx', 'lib/cake-3d/engine.ts', 'lib/cake-3d/index.ts']) {
    const src = read(f);
    assert.doesNotMatch(src, /supabase|cakeAction|'use server'/, `${f} reads and writes nothing`);
  }
});

test('4 · every picture set the engine fetches ships in public/cake-3d', () => {
  const eng = read('lib/cake-3d/engine.ts');
  const finish = [...eng.matchAll(/sets: \[([^\]]*)\]/g)].flatMap((m) => [...m[1]!.matchAll(/'(\w+)'/g)].map((x) => x[1]!));
  const acc = eng.match(/const ACC_SETS = (\{[^\n]*\});/)![1]!;
  const used = new Set([...[...acc.matchAll(/'(\w+)'/g)].map((x) => x[1]!), 'buttercream', 'fondant', 'crumb']);
  // palette and ganache are prototype-only finishes the app's spec never asks for (FINISH_KEY).
  for (const k of finish) if (k !== 'palette' && k !== 'ganache') used.add(k);
  used.delete('font');
  for (const k of used) for (const n of ['color', 'normal', 'rough']) assert.ok(existsSync(join(WEB, 'public/cake-3d/tex', `${k}_${n}.webp`)), `${k}_${n}.webp ships`);
  assert.ok(existsSync(join(WEB, 'public/cake-3d/tex/studio_rgbe.png')), 'the studio light ships');
  assert.ok(existsSync(join(WEB, 'public/cake-3d/gentilis_bold.typeface.json')), 'the lettering font ships');
  assert.match(eng, /const FINISH_KEY = \{ buttercream: 'buttercream', fondant: 'fondant', semi_naked: 'seminaked' \}/);
});

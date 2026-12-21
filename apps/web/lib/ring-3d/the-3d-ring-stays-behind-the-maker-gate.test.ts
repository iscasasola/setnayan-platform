/**
 * 🛡 THE 3D RING STUDIO IS THE RING MAKER'S VIEW, AND IT OPENS ONLY THROUGH THE MAKERS' ONE GATE.
 *
 * Owner, 21 Dec 2026: "make ring maker and other makers live" (RING_MAKER_PLAN_2026-12-12 R2 → R5). The approved R0
 * prototype's 3D ring is built into the app. Admins see it on Admin › Studio › Makers (preview, Send off); a jeweller's
 * couples only when the jeweller holds the Ring Maker. Nothing about who may open it is new:
 *
 *   1. The engine (`lib/ring-3d/engine.ts`) is imported by ONE file, `ring-figure-3d.tsx`, through `lib/ring-3d`, and
 *      that file is loaded only by `ring-designer.tsx` with `next/dynamic` (ssr off) — three.js never reaches a page
 *      that does not open the Ring Maker.
 *   2. The designer is opened only by the ring maker's own doors (the ＋ tile, the invite and design cards) and the admin
 *      Makers tab (through `canOpenMaker`, in preview). In a chat it draws only after `ringAction({ op: 'open' })` says
 *      yes, which asks `readShopRingToolOpen` → `readShopMakerOpen(…, 'jewellery')`.
 *   3. A send is checked on the server against the jeweller's own library and the same gate, never the browser's copy.
 *   4. The couple never sees a cost: the design message and the stored design carry no peso amount.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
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

test('1 · the engine is reached only through ring-figure-3d.tsx, lazily', () => {
  assert.deepEqual(importers(/from '@\/lib\/ring-3d(?:\/engine)?'/), ['app/_components/ring-maker/ring-figure-3d.tsx']);
  assert.deepEqual(importers(/from '\.\/engine'/).filter((f) => f.startsWith('lib/ring-3d/')), ['lib/ring-3d/index.ts']);
  assert.deepEqual(importers(/ring-3d\/engine'/), [], 'nothing reaches past lib/ring-3d/index.ts');
  assert.deepEqual(importers(/import\('\.\/ring-figure-3d'\)|from '\.\/ring-figure-3d'|ring-maker\/ring-figure-3d'/), ['app/_components/ring-maker/ring-designer.tsx']);
  assert.match(read('app/_components/ring-maker/ring-designer.tsx'), /dynamic\(\(\) => import\('\.\/ring-figure-3d'\), \{\s*ssr: false/, 'next/dynamic, ssr off');
});

test('2 · the designer opens only behind the makers gate', () => {
  const openers = importers(/ring-maker\/ring-designer'|import\('\.\/ring-designer'\)/).sort();
  assert.ok(openers.length > 0);
  for (const f of openers) {
    assert.ok(
      f.startsWith('app/_components/ring-maker/') || f === 'app/admin/studio/_surfaces/makers-surface.tsx',
      `${f} opens the Ring Maker outside its doors (the ring maker itself, the admin Makers tab)`,
    );
  }
  const surface = read('app/admin/studio/_surfaces/makers-surface.tsx');
  assert.match(surface, /open && canOpenMaker\(viewer, makerOf\(open\)\) \? <MakerPreview/, 'the admin tab opens a maker through canOpenMaker');
  assert.match(surface, /<RingDesigner shopName=\{MAKERS_PREVIEW_SHOP\} preview /, 'the admin ring is a preview (Send off)');
  // In a chat the designer opens only on the server's word.
  const plus = read('app/_components/ring-maker/ring-plus.tsx');
  assert.match(plus, /ringAction\(\{ op: 'open', threadId \}\)/);
  assert.match(plus, /open\.at === 'ok' \? \(\s*<Suspense fallback=\{null\}>\s*<RingDesigner/, 'the designer draws only after the open says yes');
  const actions = read('app/_components/ring-maker/ring-actions.ts');
  assert.match(actions, /readShopRingToolOpen\(admin, t\.vendor_profile_id, t\.event_id\)/);
  assert.match(actions, /!allowed\.data\) return fail\('This jeweller’s Ring Maker isn’t on\.'\)/);
});

test('3 · the gate is the makers one door; a send is checked on the server against the library and the gate', () => {
  const server = read('lib/ring-maker.server.ts');
  assert.match(server, /readShopRingToolOpen[\s\S]{0,200}readShopMakerOpen\(admin, vendorProfileId, 'jewellery'/);
  assert.match(server, /buildRingDesign[\s\S]{0,400}readShopRingToolOpen\(admin, args\.vendorProfileId, args\.eventId\)[\s\S]{0,400}sanitizeRingConfig\(args\.config, ringOfferOf\(options\.data\)\)/);
  assert.match(read('app/_actions/supplier-scan-actions.ts'), /case 'ring_tool':\s*return \{ op: 'ring_tool', result: await runRingAction\(req\.input\) \};/);
});

test('4 · no peso amount on the couple’s side', () => {
  for (const f of ['lib/ring-config.ts', 'app/_components/ring-maker/ring-designer.tsx', 'app/_components/chat/cards/ring-invite-card.tsx']) {
    assert.doesNotMatch(read(f), /₱|centavos|Centavos/, `${f} carries a price`);
  }
  // The quote is built only for the jeweller's face.
  const actions = read('app/_components/ring-maker/ring-actions.ts');
  assert.match(actions, /viewer === 'vendor'[\s\S]{0,500}ringQuoteOf\(/);
});

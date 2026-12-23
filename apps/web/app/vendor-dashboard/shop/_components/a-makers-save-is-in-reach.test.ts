/**
 * 💾 A MAKER'S SAVE IS IN REACH, AND CLOSING NEVER DROPS A PRICE IN SILENCE (supplier walk 4, 23 Dec 2026).
 *
 * The six makers are on sale (owner, 23 Dec 2026: "Put Bouquet on sale"). Walking each setup page as a shop:
 *   1. five of the six kept their one Save at the end of a page several thousand pixels long;
 *   2. × , Escape or a tap on the bottom nav closed the page with every typed price dropped, and nothing said;
 *   3. the Attire Maker's prices were dropped by a look at its own Fabrics or Looks tab;
 *   4. after "Turn on Bag Maker" / "Turn on Bouquet Maker" worked, the button still asked to turn it on.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (rel: string) => readFileSync(join(process.cwd(), 'app/vendor-dashboard', rel), 'utf8');
const panel = (k: string) => read(`shop/_components/${k}-maker-panel.tsx`);

test('1 · every maker keeps its Save at the foot of the panel', () => {
  assert.match(read('shop/_components/maker-save-bar.tsx'), /className="sticky -bottom-6 /);
  for (const k of ['gown', 'shoe', 'ring', 'bag', 'bouquet']) assert.match(panel(k), new RegExp(`<MakerSaveBar dirty=\\{kept\\.dirty\\}[^>]*data="data-${k}-save"`), k);
  assert.match(panel('cake'), /className=\{styles\.saveRow\}/);
});

test('2 · something not saved is marked, and the panel asks before it closes over it', () => {
  assert.match(read('shop/_components/maker-save-bar.tsx'), /data-unsaved=\{dirty \? '' : undefined\}/);
  assert.match(panel('cake'), /data-unsaved=/);
  const body = read('_components/body-panel.tsx');
  assert.match(body, /querySelector\('\[data-unsaved\]'\)/);
  assert.equal(body.match(/askFirst\(\)/g)?.length, 3, '×, Escape and the bottom nav must each ask');
  assert.match(body, /title="Leave without saving\?"/);
});

test('3 · the Attire Maker keeps typed prices while Fabrics or Looks is open', () => {
  assert.match(panel('gown'), /<div hidden=\{view !== 'prices'\}>\s*<GownMakerEditor/);
});

test('4 · a save that worked is what the button reads next', () => {
  for (const k of ['gown', 'shoe', 'ring', 'bag', 'bouquet']) assert.match(panel(k), /kept\.markSaved\(o\);/, k);
  for (const k of ['bag', 'bouquet']) assert.match(panel(k), /label=\{kept\.on \? 'Save' : 'Turn on /, k);
});

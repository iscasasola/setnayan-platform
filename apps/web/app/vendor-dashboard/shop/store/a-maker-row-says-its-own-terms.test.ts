/**
 * 🛠 A MAKER'S ROW SAYS ITS OWN TERMS (supplier walk 4, 23 Dec 2026).
 *
 * Six makers are on sale by the month or the year (owner 2026-12-01, specs DECISION_LOG e3d4af51: "a calendar month on
 * the Manila calendar"; the sixth on 23 Dec 2026: "Put Bouquet on sale"). Walking the Toolkit with all six found:
 *   1. every maker's row read "· one-time" beside a button that says "₱…/month", under a heading that said "Buy once";
 *   2. five of the six said "For: Any shop" — a Bouquet Maker is for a florist, and the card gate already keeps it there;
 *   3. the Attire and Bag Makers left out the chat card and the quote line the other four list;
 *   4. an availability template showed our own code ("AV-DAY") to the shop.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAKER_STORE_TOOLS, storeToolOf, toolTags } from '@/lib/supplier-store';
import { AV_TEMPLATES, avStyleLine } from '@/lib/toolkit-templates';

const read = (f: string) => readFileSync(join(process.cwd(), 'app/vendor-dashboard/shop/store/_components', f), 'utf8');
const VIEWS = read('store-views.tsx');
const SCREENS = read('store-screens.tsx');

test('1 · a maker is never "one-time", and the heading over the rows is true of the rows', () => {
  assert.match(VIEWS, /s\.kind === 'buy' && !isMakerBuy\(s\) \? `\$\{row\.tool\.line\} · one-time`/);
  assert.match(SCREENS, /data-web-only="">\{withPlanWords\(paid\)\}<\/p>/);
  assert.match(SCREENS, /Makers are paid by the month or year, on Pro or Ultra\./);
  assert.doesNotMatch(SCREENS, /label: 'One-time' \}/, 'the filter that lists the makers calls them one-time');
});

test('2 · every maker names the kind of shop it is for', () => {
  assert.ok(MAKER_STORE_TOOLS.length >= 6);
  for (const key of MAKER_STORE_TOOLS) assert.ok(toolTags(storeToolOf(key)!).length > 0, `${key} says "Any shop"`);
});

test('3 · every maker lists its tile, its chat card and its quote', () => {
  const adds = SCREENS.slice(SCREENS.indexOf('function addsOf'), SCREENS.indexOf('function ToolItem'));
  for (const key of MAKER_STORE_TOOLS) assert.ok(adds.includes(`key === '${key}'`), `${key} lists only a tile`);
});

test('4 · an availability template is named in words, never by our code', () => {
  for (const t of AV_TEMPLATES) assert.doesNotMatch(avStyleLine(t), /AV-/);
});

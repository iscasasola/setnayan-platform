/**
 * GUARD — SHOP ON A COMPUTER IS LAYOUT A, AND THE PHONE IS UNCHANGED (owner 16 Nov, DECISION_LOG "SUPPLIER DESKTOP MAIN
 * PAGES APPROVED", picks 3 · 4 · 5; P1 drawing `prototypes/supplier_desktop_main_2026-11-16/`).
 *
 *   1. One side column holds Makers (Templates, then Specialized tools) → Analytics → Badges, in that order (owner 19 Nov); the service list follows it inside one wrapper.
 *   2. Below 1280 both wrappers draw nothing (`display: contents` at the top level of the stylesheet).
 *   3. From 1280: side column 400px beside the cards; the analytics carousel is a grid; cards 2 across.
 *   4. From 1600: side column 440px; cards 3 across. Both widths are ONE token (`--shop-desk-side`).
 *   5. The thumb row starts right of the side column, from the same tokens.
 *
 * Sabotage: move `<ShopMakers` out of the side column (1 red) · wrap the `contents` rule in a media query (2 red) ·
 * drop the 2-across rule (3 red) · drop the 1600 block (4 red) · drop the thumb row's `left` (5 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const PAGE = stripComments(readFileSync(join(import.meta.dirname, 'page.tsx'), 'utf8'));
const CSS = stripComments(readFileSync(join(import.meta.dirname, '../_components/supplier-frame.css'), 'utf8'));
const SHOP = CSS.slice(CSS.indexOf('[data-shop-desk],'));

// Store drawing v10 (owner 23 Nov 2026): Analytics → Badges → Your tools + Templates (ShopMakers) → Services.
test('1 · the Shop face is one column on every width; the two-column desk is the service list’s, not the face’s', () => {
  // RE-AIMED (five tabs, 1 Dec 2026; drawing frame `shop`): the face is the public page edited in place — one column —
  // and the side column it held (Analytics → Badges → tools) became tiles. The desk wrappers and their CSS (below) stay
  // for the service list on the Service cards tab.
  const FACE = stripComments(readFileSync(join(import.meta.dirname, '_components/shop-cover.tsx'), 'utf8'));
  assert.doesNotMatch(PAGE + FACE, /data-shop-desk|<OneAnalyticsSection|<ShopBadgeRow|<ShopMakers/, 'the desk side column is back on the face');
  assert.match(FACE, /className="mx-auto w-full max-w-3xl [^"]*" data-shop-tab="" data-shop-face=""/, 'the face is no longer one centred column');
  assert.match(CSS, /\[data-shop-desk\] > \[data-shop-desk-side\] \{[^}]*grid-column: 1;/, 'the side column is not pinned to column 1');
  assert.match(CSS, /\[data-shop-desk\] > \[data-shop-services\] \{[^}]*grid-column: 2;/, 'the services are not pinned to column 2');
});

test('2 · below 1280 the wrappers draw nothing', () => {
  const i = CSS.search(/\[data-shop-desk\],\s*\[data-shop-desk-side\]\s*\{\s*display:\s*contents;/);
  assert.ok(i > 0, 'the `display: contents` rule for the Shop wrappers is gone');
  const before = CSS.slice(0, i);
  assert.equal((before.match(/\{/g) ?? []).length - (before.match(/\}/g) ?? []).length, 0, 'the rule sits inside a media query');
});

const block = (from: string) => {
  const i = SHOP.indexOf(from);
  if (i < 0) return '';
  let d = 0;
  for (let j = SHOP.indexOf('{', i); j < SHOP.length; j++) {
    if (SHOP[j] === '{') d++;
    else if (SHOP[j] === '}' && --d === 0) return SHOP.slice(i, j + 1);
  }
  return '';
};
const WIDE = block('@media (min-width: 1280px)');
const WIDER = SHOP.slice(SHOP.indexOf(WIDE) + WIDE.length);

test('3 · from 1280: the 320px side column (one token), analytics as a grid, cards one per row until each has 320 (B11)', () => {
  assert.match(CSS, /:root\s*\{[^}]*--desk-gap:\s*28px;[^}]*--shop-desk-side:\s*320px;[^}]*--shop-card-min:\s*320px;/, 'the side column and the card floor are said once, as tokens');
  assert.match(WIDE, /\[data-shop-desk\]\s*\{[^}]*grid-template-columns:\s*var\(--shop-desk-side\) minmax\(0, 1fr\)/);
  assert.match(WIDE, /column-gap:\s*var\(--desk-gap\)/);
  assert.match(WIDE, /\[data-shop-analytics\] \[data-snap-track\]\s*\{[^}]*display:\s*grid/);
  assert.match(WIDE, /\[data-shop-card-list\]\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fill, minmax\(var\(--shop-card-min\), 1fr\)\)/, 'cards are split two-up before each has 320');
  assert.match(WIDE, /\[data-shop-card-group\]\s*\{\s*grid-column:\s*1 \/ -1;/, 'a group name does not span the row');
});

test('4 · from 1600: the side column stays 320 and no fixed card count returns (B11)', () => {
  assert.doesNotMatch(CSS, /--shop-desk-side:\s*(?!320px)\d+px/, 'the side column changes size again');
  assert.doesNotMatch(WIDER, /\[data-shop-card-list\]\s*\{[^}]*grid-template-columns:\s*repeat\(\d/, 'a fixed card count is back');
  assert.doesNotMatch(CSS, /grid-template-columns:[^;]*\d+px/, 'a desk column width is typed again instead of read');
  assert.doesNotMatch(CSS, /column-gap:\s*\d+px/, 'a desk gap is typed again instead of read');
});

test('5 · the thumb row starts right of the side column, from the same tokens (owner 17 Nov audit, item 2)', () => {
  const rule = WIDE.match(/html:has\(\[data-shop-desk\]\) \[data-supplier-thumb='services'\]:not\(\[data-thumb-up\]\)\s*\{([^}]*)\}/);
  assert.ok(rule, 'the Shop thumb row no longer moves beside the side column from 1280');
  assert.match(rule[1] ?? '', /left:\s*calc\(var\(--thumb-left, 0px\) \+ var\(--shop-desk-side\) \+ var\(--desk-gap\)\)/);
  // RE-AIMED (five tabs, owner 1 Dec 2026): the Shop's services thumb row was retired with the list's move; the Service
  // cards tab's row is its one Add (`service-cards`), so no row named `services` may come back without this rule's desk.
  const tab = readFileSync(join(import.meta.dirname, '../services/page.tsx'), 'utf8');
  assert.match(tab, /<SupplierThumbRow\s+name="service-cards"/, 'the Service cards tab lost its own thumb row');
  assert.doesNotMatch(tab + PAGE, /<SupplierThumbRow\s+name="services"/, 'a `services` thumb row is back without the desk it is placed beside');
});

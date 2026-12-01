/**
 * GUARD — Shop is the five sections of the approved supplier dashboard v13, each on ONE pinned row with its figures.
 *
 * Owner 2026-10-29 *"Approved."* (prototype `carry-2026-10-29/supplier-dashboard-proto/index.html`, Shop ▾): Details ·
 * Services · Page · Gallery · Analytics, one dropdown (any set of choices is ONE dropdown), each section's three figures
 * on its pinned row (DECISION_LOG "EVERY SUPPLIER-DASHBOARD PAGE: THE TOP ROWS COMPRESS INTO ONE PINNED ROW ON SCROLL").
 *
 * 🔁 RE-AIMED ON PURPOSE 2026-11-19 (owner, "Yes, all three" · drawing `shop_final_with_spaces_2026-11-19`, Part 8, approved):
 * THE MENU FOLLOWS THE PAGE — Details · Portfolio · Templates · Specialized tools · Analytics · Bundles and services. Page
 * and Promote LEFT the menu (View shop and the Promote button already open them); their own screens still name their
 * section on the pinned row (`SHOP_SEGMENT_ALL`). Checks 2–4 are unchanged.
 *
 *   1. ONE SOURCE: the five, in the prototype's order and words, in `shop-sections.ts` — + Promote after Page (owner
 *      2026-11-05: the shop's QR codes leave Customers for Shop, "beside the website, print materials and gifts") — the
 *      bar's page menu from 701 lists exactly them (never a copy).
 *   2. The row is the dropdown, never pills; it folds with the shared `usePinFold`; only the ▾ steps aside from 701.
 *   3. Every Shop screen hands the row ITS section's figures — read by that page, never typed (Gallery's albums screen
 *      is a sub-screen and draws the row without figures).
 *   4. An unread figure draws "—" with "couldn't load", never 0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { SHOP_SEGMENT_HREF, SHOP_SEGMENT_LABEL, SHOP_SEGMENT_ORDER } from './_components/shop-sections';
import { supplierPageMenuOf } from '../_components/supplier-page-menu';

(globalThis as unknown as { React: unknown }).React = React;

const HERE = dirname(fileURLToPath(import.meta.url));
const VD = join(HERE, '..');
const read = (rel: string) => stripComments(readFileSync(join(VD, rel), 'utf8'));

test('1 · the sections in the page’s own order and words (19 Nov) — and the bar menu lists exactly them', () => {
  assert.deepEqual(
    SHOP_SEGMENT_ORDER.map((s) => SHOP_SEGMENT_LABEL[s]),
    // ✂ Templates left (five tabs, 1 Dec 2026): it shares the Service cards address with Bundles and services.
    ['Details', 'Portfolio', 'Specialized tools', 'Analytics', 'Bundles and services'],
  );
  // 🖼 THE ONE BUILD (L1, 2026-11-08): the gallery's address is the PORTFOLIO tab now — it names Portfolio until the Shop
  // lane drops the segment (C4), which then also drops 'Portfolio' from the list above and this filter.
  for (const s of SHOP_SEGMENT_ORDER.filter((x) => x !== 'gallery')) {
    const m = supplierPageMenuOf(SHOP_SEGMENT_HREF[s], null);
    assert.equal(m?.tab, 'Shop', `${s} does not name Shop`);
    assert.equal(m?.section, SHOP_SEGMENT_LABEL[s], `${s}: the bar menu names "${m?.section}"`);
    assert.deepEqual(m?.sections?.map((x) => x.label), SHOP_SEGMENT_ORDER.map((x) => SHOP_SEGMENT_LABEL[x]));
  }
  // Page and Promote left the list, but their screens are still Shop's and still say which section they are.
  for (const s of ['page', 'promote'] as const) {
    assert.ok(!SHOP_SEGMENT_ORDER.includes(s), `${s} is back in the Shop menu (its button on the cover is its one door)`);
    const m = supplierPageMenuOf(SHOP_SEGMENT_HREF[s], null);
    assert.equal(m?.tab, 'Shop');
    assert.equal(m?.section, SHOP_SEGMENT_LABEL[s], `${s}: its own screen no longer names its section`);
  }
  assert.doesNotMatch(read('_components/supplier-page-menu.tsx'), /\['services',\s*'page'/, 'the bar menu holds its own copy of the list');
});

test('2 · the row is ONE dropdown on a pinned, folding row — never pills; only the ▾ steps aside from 701', () => {
  const src = read('shop/_components/shop-segments.tsx');
  assert.doesNotMatch(src, /PillLink|PillTrack/, 'the sections are pills again — any set of choices is one dropdown');
  assert.match(src, /<PickMenu\b/, 'the ▾ is not the house PickMenu');
  assert.match(src, /usePinFold\(pinRef\)/, 'the row does not fold on scroll');
  assert.match(src, /data-pin-fold=""/);
  assert.match(src, /data-first-row=""/);
  assert.match(src, /className="sticky top-0/, 'the row is not pinned');
  // `data-shop-segmented` (what supplier-frame.css hides from 701) sits on the ▾'s own span — the figures stay.
  const at = src.indexOf('data-shop-segmented=""');
  const span = src.slice(src.lastIndexOf('<span', at), src.indexOf('</span>', at));
  assert.match(span, /<PickMenu/, 'data-shop-segmented is not on the ▾ itself — from 701 it would hide the figures too');
  assert.doesNotMatch(span, /PinFigures/);
});

const SCREENS: Array<[seg: string, file: string, maker: RegExp]> = [
  ['details', 'profile/_components/details-screen.tsx', /figures=\{detailsFigures\(/],
  // ✂ THE ONE BUILD (v113, owner-approved 8 Nov): the Shop TAB itself (`shop/page.tsx`) no longer draws the ▾ row — it
  // is ONE scroll whose pinned row is the cover's ("Shop · ★ · events · View shop ↗ · ⚙", `shop-cover.tsx`); the
  // sub-screens below keep their row. Held by `shop/the-shop-tab-is-v113.test.ts`.
  ['page', 'website/page.tsx', /figures=\{pageFigures\(/],
  // 📣 Promote (2026-11-05) — part 1 drew its row WITHOUT figures (only the QR codes, nothing counted). Part 2 brought
  // the gift stock, and with it the row's one figure: `promoteFigures(` fed by the gifts section's own read.
  ['promote', 'shop/promote/page.tsx', /figures=\{promoteFigures\(\{\s*giftCredits:\s*gifts\.stock\b/],
  // ✂ THE ONE BUILD (v113/v114): Portfolio is its OWN bar tab (`collections/page.tsx` → `portfolio-view.tsx`, pinned row
  // "Portfolio · N of 50 free photos · Show · ⚙"); its ▾ entry still opens it from the Shop sub-screens.
  // 🎠 `insights` is no sub-screen any more: since 11 Nov 2026 Analytics IS the Shop tab's carousel (owner: "Analytics
  // should be the carousel"), its three numbers are the carousel's own count cards — `analytics-is-the-carousel.test.ts`.
];

test('3 · every Shop screen hands its row its own section and its own figures', () => {
  let n = 0;
  for (const [seg, file, maker] of SCREENS) {
    const src = read(file);
    const rows = [...src.matchAll(new RegExp(`<ShopSegments\\s+on="${seg}"[^>]*>`, 'g'))].map((m) => m[0]);
    assert.ok(rows.length >= 1, `${file} draws no <ShopSegments on="${seg}">`);
    assert.ok(rows.some((r) => maker.test(r)), `${file}: the row carries no ${seg} figures`);
    n += 1;
  }
  assert.equal(n, 3, 'a Shop sub-screen (Details · Page · Promote) is missing from this check');
  // UPDATED ON PURPOSE (owner 2026-11-19, "simple (no header)" · "portfolio simpler approved"): the Portfolio tab has no header and so no
  // pinned row; its ⚙ sits at the right of Row 1's heading (`collections/the-portfolio-is-simpler.test.ts`).
  assert.doesNotMatch(read('collections/_components/portfolio-view.tsx'), /<PinWord\b/, 'the Portfolio tab has a pinned row again');
  assert.doesNotMatch(read('shop/page.tsx'), /<ShopSegments\b/, 'the Shop tab draws the retired ▾ row again (v113)');
  // RE-AIMED (five tabs, 1 Dec 2026): the face has no pinned row of its own — it is the public page edited in place, its
  // name the page's own h1, under the one top bar.
  assert.match(read('shop/_components/shop-cover.tsx'), /data-shop-name=""/, 'the Shop face lost its name');
  // Analytics' three numbers are the funnel's own counts — the window's funnel stages, never a second count.
  assert.match(read('performance/_components/analytics-carousel.tsx'), /const f = props\.view\.windows\[win\]\.booking\.funnel;/, 'Analytics figures are not the funnel’s own counts');
  // The albums screen is Gallery's sub-screen: it lights Gallery.
  assert.match(read('collections/albums/page.tsx'), /<ShopSegments\s+on="gallery"/);
});

test('4 · an unread figure draws "—" and says so — never 0', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { PinFigures } = await import('../_components/pin-figures');
  const html = renderToStaticMarkup(
    React.createElement(PinFigures, {
      name: 'shop',
      label: 'Shop · Gallery',
      figures: [
        { key: 'photos', value: '48', word: 'photos', href: '/vendor-dashboard/collections' },
        { key: 'credits', value: null, word: 'credits left', href: '/vendor-dashboard/collections' },
      ],
    }),
  );
  assert.equal([...html.matchAll(/data-pin-door=""/g)].length, 2, 'a figure is not a fold door');
  assert.equal([...html.matchAll(/<a\b/g)].length, 2, 'a figure is not a link');
  // 📌 2026-10-31 (one door, `PinDoor`): the face says "— couldn't load"; which figure it is stays in its name.
  assert.match(html, /aria-label="credits left · couldn’t load" data-shop-figure="credits"[^]*?—[^]*?couldn’t load/, 'the unread figure does not say so (and which figure it is)');
  assert.doesNotMatch(html.slice(html.indexOf('data-shop-figure="credits"')), /data-pin-n="">0</, 'the unread figure reads 0');
});

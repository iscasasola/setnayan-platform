/**
 * GUARD — ONE FILLED MAIN BUTTON PER SCREEN (walkthrough 5 § 2, drawing `prototypes/walkthrough5_two_drawings_2026-12-01.html`,
 * owner 1 Dec 2026 "Build all"; house standard K1). The walk found four screens with several competing filled buttons.
 * Each now has ONE, and every other button is quiet (a soft grey secondary, an outline, or a text link):
 *
 *   2a  /vendor-dashboard/shop            "New service card" on the services head (View shop is a quiet row; the
 *                                         supplier bar's "+ Create service card" steps aside on this tab)
 *   2b  /[supplier] (app/v/[slug])        the floating Inquire (Get directions is a secondary; ↑ Top floats off the tabs)
 *   2c  /dashboard/[eventId]/memories     "Add photos" on the Papic block (no Add cell, no second ＋; "Get more credits")
 *   2d  /dashboard/[eventId]/suppliers    "Add a category" (Find · Build · Book is the ink switch; Unlock is a text link)
 *
 * Read on the source (comments stripped): each fill a screen could draw is named, so a second one fails here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const count = (src: string, re: RegExp) => (src.match(new RegExp(re.source, 'g')) ?? []).length;
/** Every way a filled main button is written in this codebase. */
const FILLED = /\bmain\b(?=[\s}=:,])|main: true|button-primary|bg-ink text-|bg-\[rgb\(var\(--sn-accent\)\)\]|bg-sn-accent|bg-mulberry\b|fd-btn-gold/;

test('2a · the Shop: the face\'s "View my page" is the one fill; the services head keeps its own on its tab', () => {
  // RE-AIMED (five tabs, owner 1 Dec 2026; drawing frame `shop`): the face draws ONE main button, View my page (live or
  // waiting — two branches, one drawn), and a quiet Share. The services head moved with the cards to their tab.
  const cover = read('app/vendor-dashboard/shop/_components/shop-cover.tsx');
  const face = cover.slice(cover.indexOf('export function ShopFace'), cover.indexOf('function LogoFace'));
  assert.ok(face.length > 0, 're-anchor: the face moved');
  const row = face.slice(face.indexOf('data-shop-view-row=""'), face.indexOf('data-shop-tools=""'));
  assert.equal(count(row, FILLED), 2, 'View my page is not the one fill (live · waiting)');
  assert.equal(count(face.replace(row, ''), FILLED), 0, 'a second filled button is on the face');
  assert.match(row, /tone="neutral" quiet icon=\{<Share/, 'Share is not the quiet button');

  // The services head (its "New service card") was retired with the move: the Service cards tab's one fill is
  // "Add a service card" (2c below), and the bundles it carries there draw no fill of their own.
  assert.ok(!existsSync(join(WEB, 'app/vendor-dashboard/shop/_components/shop-services-head.tsx')), 'the old services head is back beside the tab’s own Add');
  assert.equal(count(read('app/vendor-dashboard/shop/_components/shop-bundles.tsx'), FILLED), 0, 'the bundles draw a filled button beside the tab’s one Add');

  const page = read('app/vendor-dashboard/shop/page.tsx');
  assert.equal(count(page.slice(page.indexOf('<ShopFace')), FILLED), 0, 'the Shop page draws a filled button of its own');
  // 🔁 The supplier bar's create door LEFT (five tabs, owner 1 Dec 2026) — nothing beside the Shop's fill to step aside.
  assert.doesNotMatch(read('app/vendor-dashboard/layout.tsx'), /data-create-service-card/, 'the bar\'s Create button is back beside the Shop\'s own');
});

test('2c · the Service cards tab: "Add a service card" is the one fill (five tabs, owner 1 Dec 2026)', () => {
  const page = read('app/vendor-dashboard/services/page.tsx');
  assert.equal(count(page, FILLED), 1, 'the Service cards tab draws more (or fewer) than its one main button');
  assert.match(page, /label="Add a service card"/);
  // The empty tab draws no filled button of its own (its action is the tab's one Add).
  const manager = read('app/vendor-dashboard/services/_components/services-manager.tsx');
  const empty = manager.slice(manager.indexOf("services.length === 0 && face === 'list'"), manager.indexOf(') : services.length === 0 ? ('));
  assert.ok(empty.length > 0, 're-anchor: the empty Service cards tab moved');
  assert.equal(count(empty, FILLED), 0, 'the empty Service cards tab draws a filled button of its own');
});

test('2b · the public supplier page: Inquire is the one fill; Get directions is a secondary; ↑ Top floats off the tabs', () => {
  const page = read('app/v/[slug]/page.tsx');
  assert.equal(count(page, /className=\{SHOP_MAIN_INQUIRE_CLASS\}/), 2, 'the one Inquire (or its booked Message twin) moved');
  assert.match(read('app/v/[slug]/_components/shop-columns.ts'), /export const SHOP_MAIN_INQUIRE_CLASS =\s*'button-primary /);
  const dir = read('app/_components/get-directions.tsx');
  const template = dir.slice(dir.indexOf("look === 'template' ?"), dir.indexOf(') : ('));
  assert.ok(template.includes('<ActionButton'), 're-anchor: the template look moved');
  assert.match(template, /tone="neutral"/, 'Get directions is not the secondary on a supplier\'s page');
  assert.equal(count(template, FILLED), 0, 'Get directions is a second filled button again');
  const bar = read('app/v/[slug]/_components/shop-section-bar.tsx');
  const nav = bar.slice(bar.indexOf('const bar = ('), bar.indexOf('</nav>'));
  assert.doesNotMatch(nav, /Back to the top|ArrowUp/, '↑ Top is back on the tab strip');
  assert.match(bar, /data-shop-to-top=""/);
  assert.match(bar, /actionButtonClass\('neutral', \{\s*extra: 'fixed /, '↑ Top is not a floating secondary');
});

test('2c · Memories: the Papic block\'s "Add photos" is the one fill; no Add cell, no second ＋; "Get more credits"', () => {
  const add = read('app/_components/memories/memories-add-photos.tsx');
  assert.match(add, /tone="brand"\s*main\s*icon=\{<Plus[\s\S]*?\/>\}\s*label="Add photos"/, 'Add photos is not the main button');
  const page = read('app/dashboard/[eventId]/memories/page.tsx');
  assert.equal(count(page, FILLED), 0, 'the Memories page draws a filled button of its own');
  assert.doesNotMatch(page, /label="Add more"/);
  const gallery = read('app/_components/memories/event-memories-gallery.tsx');
  assert.doesNotMatch(gallery, /<AddCell\b|data-memories-add-cell/, 'the grid\'s Add photo tile is back');
  assert.match(gallery, /action=\{addPhotos && rowAdds \?/, 'the thumb row\'s floating ＋ shows beside the Papic block');
});

test('2d · Suppliers: Find draws no fill, My list’s one fill is Ask; the face’s one fill is Find suppliers; Unlock is a text link; a title', () => {
  const takeover = read('app/dashboard/[eventId]/vendors/_components/services-takeover.tsx');
  // No drawn title since 11 Dec 2026 (owner, his 21 Aug rule): the one h1 is screen-reader-only.
  assert.match(takeover, /<PageMasthead title="Suppliers" \/>/, 'the page lost its h1');
  // 🧭 The face's ONE main button is "Find suppliers"; the shell's pinned row is the Find | My list switch and draws no
  // fill (Builds and its ‹ Suppliers way back retired 3 Dec 2026, drawing S11/S12).
  const stick = takeover.slice(takeover.indexOf('data-suppliers-stick=""'), takeover.indexOf('</div>', takeover.indexOf('data-suppliers-stick=""')));
  assert.match(stick, /<PillSelector\b/, 'the pinned row lost the switch');
  assert.doesNotMatch(stick, /\bmain\b|tone="brand"/, 'the pinned row draws a main button');
  const face = read('app/dashboard/[eventId]/vendors/_components/suppliers-face.tsx');
  const faceList = face.slice(face.indexOf('export function SuppliersFace('), face.indexOf('\nfunction FaceThumbRow('));
  assert.doesNotMatch(faceList, /tone="brand"|\bmain\b/, 'the face list draws a fill of its own beside Find suppliers');
  assert.match(face, /<FindSuppliersButton \/>/, 'the face’s thumb row lost Find suppliers');
  assert.match(read('app/dashboard/[eventId]/vendors/_components/find-suppliers-button.tsx'), /tone="brand"\s+main\s+icon=\{Store\}\s+label="Find suppliers"/, 'Find suppliers is not the face’s main button');
  // Owner 3 Dec: retire the old bench. Find is the grid — its cards' Add to list is quiet, so Find draws no fill of its
  // own; My list's one fill is Ask (its empty state, a separate screen, has Go to Find).
  const grid = read('app/dashboard/[eventId]/vendors/_components/find-grid.tsx');
  // …but where nobody is listed there is no card to add: adding one's own is then the one way on, and its one fill.
  const nobody = grid.slice(grid.indexOf('data-find-nobody-listed=""'), grid.indexOf('data-find-word-is-category=""'));
  assert.equal(count(nobody, /\bmain\b/), 1, 'the empty Find draws more than the one main button');
  assert.equal(count(grid.replace(nobody, ''), /\bmain\b|main: true/), 0, 'Find draws a main button of its own');
  const myList = read('app/dashboard/[eventId]/vendors/_components/my-list.tsx');
  const listBody = myList.slice(myList.indexOf('data-my-list=""'));
  assert.equal(count(listBody, /\bmain\b/), 1, 'My list draws more than the one main button');
  assert.match(listBody, /tone="brand"\s+main\s+icon=\{Send\}/, 'Ask is not My list’s main button');
  const page = read('app/dashboard/[eventId]/vendors/page.tsx');
  const offer = page.slice(page.indexOf('const aiOfferBanner = saiOffered ? ('), page.indexOf(') : null;', page.indexOf('const aiOfferBanner')));
  assert.match(offer, /data-sai-unlock=""/);
  assert.doesNotMatch(offer, /bg-mulberry px|rounded-md bg-/, 'Unlock is a filled button again');
  // …and it sits under the couple's own list, not above it.
  // (Owner 3 Dec 2026: the couple's own list is My list; the offer is its end slot, drawn after every row.)
  // (3 Dec, drawing S11/S12: the end slot also keeps the retired Build tab's extras — the offer stays its last piece.)
  assert.match(page, /<MyList\b[\s\S]{0,2000}?endSlot=\{\s*<>[\s\S]{0,900}?\{aiOfferBanner\}\s*<\/>\s*\}/, 'the AI upsell sits above the list again');
  const list = read('app/dashboard/[eventId]/vendors/_components/my-list.tsx');
  assert.ok(list.indexOf(': endSlot}') > list.indexOf('groups.map('), 'the AI upsell sits above the list again');
});

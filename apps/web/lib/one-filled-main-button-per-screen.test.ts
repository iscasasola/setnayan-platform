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
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const count = (src: string, re: RegExp) => (src.match(new RegExp(re.source, 'g')) ?? []).length;
/** Every way a filled main button is written in this codebase. */
const FILLED = /\bmain\b(?=[\s}=:,])|main: true|button-primary|bg-ink text-|bg-\[rgb\(var\(--sn-accent\)\)\]|bg-sn-accent|bg-mulberry\b|fd-btn-gold/;

test('2a · the Shop: the services head\'s "New service card" is the one fill; the cover is quiet', () => {
  const cover = read('app/vendor-dashboard/shop/_components/shop-cover.tsx');
  const doors = cover.slice(cover.indexOf('data-shop-cover-doors=""'), cover.indexOf('{shareOpen && d.shareUrl'));
  assert.ok(doors.length > 0, 're-anchor: the cover doors moved');
  assert.equal(count(doors, FILLED), 0, 'a filled button is back among the cover doors (View shop · Toolkit · Share · Promote)');
  const pin = cover.slice(cover.indexOf('data-pinned-row=""'), cover.indexOf('data-shop-cover=""'));
  assert.equal(count(pin, FILLED), 0, 'the pinned row\'s View shop is filled again');
  assert.match(cover, /data-view-shop=""/);
  assert.match(cover, /actionButtonClass\('neutral', \{ quiet: true, extra: 'min-w-0 flex-1' \}\)/, 'View shop is not the quiet full-width row');

  const head = read('app/vendor-dashboard/shop/_components/shop-services-head.tsx');
  // Two branches (bundles on · off), one button drawn: both are the labelled "New service card".
  assert.equal(count(head, /<span className="lbl">New service card<\/span>|label="New service card" href=/), 2, 'the services head lost its labelled "New service card"');
  assert.equal(count(head, FILLED), 2, 'the services head draws more (or fewer) than its one main button per branch');

  const page = read('app/vendor-dashboard/shop/page.tsx');
  // The drawn Shop (from the cover to the thumb row) — the failed-read state's own "Try again" is another screen.
  const drawn = page.slice(page.indexOf('<ShopCover'), page.indexOf('<ShopServicesThumb />'));
  assert.ok(drawn.length > 0, 're-anchor: the Shop body moved');
  assert.equal(count(drawn, FILLED), 0, 'the Shop page draws a filled button of its own');
  // The supplier bar's create door is the same door — it steps aside while the Shop tab is on screen.
  assert.match(read('app/vendor-dashboard/layout.tsx'), /className="fd-btn-gold" data-create-service-card=""/);
  const css = read('app/vendor-dashboard/_components/supplier-frame.css');
  assert.match(css, /html:has\(\[data-shop-tab\]\) \[data-create-service-card\] \{\s*display: none;/, 'the bar\'s Create button shows beside the Shop\'s own');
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

test('2d · Suppliers: "Add a category" is the one fill; the face’s one fill is Find suppliers; Unlock is a text link; a title', () => {
  const takeover = read('app/dashboard/[eventId]/vendors/_components/services-takeover.tsx');
  assert.match(takeover, /<PageMasthead title="Suppliers" shown \/>/, 'the page has no drawn title');
  // 🧭 The face (owner 1 Dec 2026, drawing S1): no view switch any more — its ONE main button is "Find suppliers"; the
  // way back from Find or Build is a neutral ‹ Suppliers, never a second fill.
  const back = takeover.slice(takeover.indexOf('data-sup-back=""'), takeover.indexOf('</nav>', takeover.indexOf('data-sup-back=""')));
  assert.match(back, /tone="neutral"/, '‹ Suppliers is not a quiet button');
  assert.doesNotMatch(back, /\bmain\b|tone="brand"/, '‹ Suppliers is a second main button');
  const face = read('app/dashboard/[eventId]/vendors/_components/suppliers-face.tsx');
  const faceList = face.slice(face.indexOf('export function SuppliersFace('), face.indexOf('\nfunction FaceThumbRow('));
  assert.doesNotMatch(faceList, /tone="brand"|\bmain\b/, 'the face list draws a fill of its own beside Find suppliers');
  assert.match(face, /<FindSuppliersButton \/>/, 'the face’s thumb row lost Find suppliers');
  assert.match(read('app/dashboard/[eventId]/vendors/_components/find-suppliers-button.tsx'), /tone="brand"\s+main\s+icon=\{Store\}\s+label="Find suppliers"/, 'Find suppliers is not the face’s main button');
  const bench = read('app/dashboard/[eventId]/vendors/_components/shortlist-categories.tsx');
  assert.equal(count(bench, /main: true/), 1, 'Find draws more than the one main button');
  assert.match(bench, /dataAttr="data-add-category"[\s\S]{0,700}?actionButtonClass\('brand', \{ main: true/, 'Add a category is not the main button');
  const page = read('app/dashboard/[eventId]/vendors/page.tsx');
  const offer = page.slice(page.indexOf('const aiOfferBanner = saiOffered ? ('), page.indexOf(') : null;', page.indexOf('const aiOfferBanner')));
  assert.match(offer, /data-sai-unlock=""/);
  assert.doesNotMatch(offer, /bg-mulberry px|rounded-md bg-/, 'Unlock is a filled button again');
  // …and it sits under the couple's own list, not above it.
  const master = page.slice(page.indexOf('const shortlistMaster = ('), page.indexOf('const shortlistContent = ('));
  assert.ok(master.indexOf('<ShortlistCategories') > -1 && master.indexOf('<ShortlistCategories') < master.indexOf('{aiOfferBanner}'), 'the AI upsell sits above the list again');
});

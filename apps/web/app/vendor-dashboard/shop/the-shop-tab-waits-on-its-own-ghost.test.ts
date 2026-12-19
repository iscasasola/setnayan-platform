/**
 * 👻 THE SHOP TAB AND ITS QR PAGES WAIT ON THEIR OWN GHOST (Phase 8 · Supplier 1, 8 Dec 2026; boards
 * `build-sessions/phase8-layouts-2026-12-08/layout-home-dashboard.html` § "Supplier · Shop tab" and
 * `layout-qr-share-card.html` § "Supplier · one of My QRs"; PLAN.md § "Supplier 1").
 *
 * Before this batch nothing under `shop/` had a loading file, so a tap on Shop, Shop › Business or one of My QRs drew
 * TODAY's skeleton (a date, a title, five rows) and then jumped to a different page. What this holds:
 *
 *   1 · Shop draws its face as a Ghost: the same column as `ShopFace`, the three number words and the six tool words
 *       exactly as the face draws them (known, so shown at once), the rest grey.
 *   2 · Shop › Business and My QRs › a code each have their own Ghost, in `ToolPage`'s column, with the words their page
 *       always draws (the "Business" title; "Print it" with Door print · Prints) and nothing read shown as known.
 *   3 · No other page under Shop inherits the face: each has a loading file of its own folder.
 *   4 · Every Ghost renders through the one skeleton system: aria-busy, grey blocks or known words, never "Loading",
 *       never a pulse or a spinner.
 *   5 · Add a client (`/vendor-dashboard/invite`): a bare visit forwards to My QRs › Shortlist (the board's
 *       "A bare visit forwards"), decided before anything is read.
 *
 * 🛡 Mutation-checked (8 Dec 2026), each seen RED, then restored: "Cards live" renamed in the Ghost (1); the business
 * loading file deleted (2); `promote/loading.tsx` deleted (3); `animate-pulse` added to the QR Ghost (4);
 * `supplierQrModeOf`'s fallback changed to 'locked' (5).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import { isPromoteQrMode, myQrHref, supplierQrModeOf } from '@/lib/supplier-qr-codes';

(globalThis as unknown as { React: unknown }).React = React;

const SHOP = resolve(__dirname);
const WEB = resolve(SHOP, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const FACE = read('app/vendor-dashboard/shop/_components/shop-cover.tsx');
const GHOST = read('app/vendor-dashboard/shop/loading.tsx');

const visibleText = (html: string) => html.replace(/<span class="sr-only">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, ' ');

async function rendered(rel: string): Promise<string> {
  const mod = (await import(join(WEB, rel))) as { default: () => React.ReactElement };
  assert.equal(typeof mod.default, 'function', `${rel} has no default export`);
  return renderToStaticMarkup(mod.default());
}

test('1 · Shop draws its face as a Ghost: the face’s column, its number words and its six tools', async () => {
  assert.match(GHOST, /from '@\/components\/skeletons'/, 'the Shop Ghost is not built from the one skeleton system');
  // The face's own column (ShopFace's outermost div) — the Ghost sits exactly where the face lands.
  assert.match(FACE, /className="mx-auto w-full max-w-3xl [^"]*px-4 pb-32 pt-3"/, 'ShopFace changed its column: move the Ghost with it');
  assert.match(GHOST, /className="mx-auto w-full max-w-3xl px-4 pb-32 pt-3"/, 'the Ghost is not in the face’s column');

  const faceNumbers = [...FACE.matchAll(/<Num value=\{[^}]+\} word="([^"]+)"/g)].map((m) => m[1]);
  const faceTools = [...FACE.matchAll(/<ToolTile href=\{[^}]+\} icon=\{(\w+)\} word="([^"]+)"/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.equal(faceNumbers.length, 3, 'anti-vacuity: the face’s three numbers were not found');
  assert.equal(faceTools.length, 6, 'anti-vacuity: the face’s six tools were not found');
  const ghostNumbers = /NUMBER_WORDS = \[([^\]]+)\]/.exec(GHOST)?.[1]?.match(/'([^']+)'/g)?.map((w) => w.slice(1, -1));
  const ghostTools = [...GHOST.matchAll(/\{ icon: (\w+), word: '([^']+)' \}/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepEqual(ghostNumbers, faceNumbers, 'the Ghost’s number words are not the face’s');
  assert.deepEqual(ghostTools, faceTools, 'the Ghost’s six tools are not the face’s, in its order');

  const html = await rendered('app/vendor-dashboard/shop/loading.tsx');
  for (const w of [...faceNumbers, 'Business', 'Settings']) assert.ok(visibleText(html).includes(w!), `"${w}" is not shown at once`);
  // A loading screen has nothing to press: no link, no button.
  assert.doesNotMatch(html, /<a\b|<button\b/, 'the Shop Ghost draws something pressable');
});

test('2 · Shop › Business and My QRs › a code each wait on their own Ghost, with only the words their page always draws', async () => {
  const business = read('app/vendor-dashboard/shop/business/page.tsx');
  assert.match(business, /<ToolPin route="\/vendor-dashboard\/shop\/business" title="Business" \/>/);
  const bGhost = read('app/vendor-dashboard/shop/business/loading.tsx');
  assert.match(bGhost, /<ToolPinGhost title="Business" \/>/, 'the Business Ghost does not name the page as the page does');
  // "Graphs", not "Business" a second time (19 Dec 2026): the loaded card reads "N graphs" under the page's own name.
  assert.match(bGhost, /known="Graphs"/, 'the Business Ghost lost its card’s word');
  assert.doesNotMatch(bGhost, /known="Business"/, 'the Business Ghost says Business twice');
  for (const t of ['Graphs', 'Booked this month', 'Portfolio', 'Track record']) {
    assert.match(business, new RegExp(`title="${t}"`), `Business no longer draws "${t}"`);
    assert.match(bGhost, new RegExp(`title: '${t}'`), `the Business Ghost does not draw "${t}"`);
  }
  // The Track record line is fixed on the page, so it is known in the Ghost — the same words.
  const track = /title="Track record"\s+line="([^"]+)"/.exec(business)?.[1];
  assert.ok(track && bGhost.includes(`line: '${track}'`), 'the Track record line in the Ghost is not the page’s');

  const opened = read('app/vendor-dashboard/shop/qrs/_components/my-qr-code.tsx');
  const qGhost = read('app/vendor-dashboard/shop/qrs/[code]/loading.tsx');
  assert.match(opened, /<ToolSection label="Print it"/);
  assert.match(qGhost, /label="Print it"/, 'the QR Ghost lost "Print it"');
  for (const [title, line] of [...opened.matchAll(/<TemplateRow\b[\s\S]*?title="([^"]+)" line="([^"]+)"/g)].map((m) => [m[1], m[2]])) {
    assert.ok(qGhost.includes(`title: '${title}', line: '${line}'`), `the QR Ghost’s "${title}" row is not the page’s`);
  }
  // The code's name and address are read: never known in the Ghost.
  assert.match(qGhost, /<ToolPinGhost sub \/>/, 'the QR Ghost names a code it cannot know yet');
  // The plate at QrCard's real size (200 px).
  assert.match(read('app/_components/qr-card.tsx'), /h-\[200px\] w-\[200px\]/);
  assert.match(qGhost, /<Sk className="h-\[200px\] w-\[200px\]/, 'the QR Ghost’s plate is not the card’s size');

  for (const rel of ['app/vendor-dashboard/shop/business/loading.tsx', 'app/vendor-dashboard/shop/qrs/[code]/loading.tsx']) {
    assert.match(read(rel), /tool-page-ghost/, `${rel} does not draw ToolPage’s frame`);
  }
  assert.match(read('app/vendor-dashboard/_components/tool-page-ghost.tsx'), /mx-auto w-full tab:max-w-3xl px-4 pb-16 sm:px-6/);
  assert.match(read('app/vendor-dashboard/_components/tool-page.tsx'), /mx-auto w-full tab:max-w-3xl px-4 pb-16 sm:px-6/, 'ToolPage changed its column: move the Ghost with it');
  // The pinned row's Ghost steps aside where the row does: risen (BackWhenNotRisen), and in a supplier panel when it only
  // repeats the panel's name (#8843's `ToolPinRow`) — else a sheet shows "Business" twice while it reads.
  const pinGhost = read('app/vendor-dashboard/_components/tool-page-ghost.tsx');
  assert.match(pinGhost, /<ToolPinRow ghost title=\{title \?\? ''\} whole=\{!sub\}/, 'the row’s Ghost does not step aside in a panel');
  assert.match(pinGhost, /<BackWhenNotRisen>\s*<SkCircle/, 'the back’s Ghost is drawn where the back is not');
  assert.match(pinGhost, /return sub \? row : <BackWhenNotRisen>\{row\}<\/BackWhenNotRisen>;/);
});

test('3 · no other page under Shop inherits the face', () => {
  const pages: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory() && !e.name.startsWith('_')) walk(join(dir, e.name));
      else if (e.name === 'page.tsx') pages.push(dir);
    }
  };
  walk(SHOP);
  assert.ok(pages.length >= 8, `anti-vacuity: only ${pages.length} pages under shop/`);
  for (const dir of pages) {
    if (dir === SHOP) continue;
    let cur = dir;
    while (!existsSync(join(cur, 'loading.tsx'))) cur = dirname(cur);
    assert.notEqual(cur, SHOP, `${relative(SHOP, dir)} waits on the Shop face’s Ghost — give its folder its own loading.tsx`);
  }
});

test('4 · every Ghost of this batch renders through the one skeleton system', async () => {
  const files = [
    'app/vendor-dashboard/shop/loading.tsx',
    'app/vendor-dashboard/shop/business/loading.tsx',
    'app/vendor-dashboard/shop/qrs/[code]/loading.tsx',
  ];
  for (const rel of files) {
    assert.doesNotMatch(read(rel), /animate-pulse|animate-spin|Spinner|Loader2/, `${rel} draws a pulse or a spinner`);
    const html = await rendered(rel);
    assert.match(html, /aria-busy="true"/, `${rel} does not announce the wait`);
    assert.match(html, /class="skeleton/, `${rel} paints no grey block`);
    assert.match(html, /data-ghost="known"/, `${rel} shows nothing known at once`);
    assert.doesNotMatch(visibleText(html), /loading/i, `${rel} shows the word "Loading"`);
  }
});

test('5 · Add a client: a bare visit forwards to My QRs › Shortlist, before anything is read', () => {
  const bare = supplierQrModeOf(undefined);
  assert.equal(bare, 'shortlist', 'a bare /vendor-dashboard/invite no longer means the Shortlist code');
  assert.ok(isPromoteQrMode(bare), 'the Shortlist code left My QRs');
  assert.equal(myQrHref(bare, {}), '/vendor-dashboard/shop/qrs/shortlist', 'My QRs › Shortlist moved');
  const page = read('app/vendor-dashboard/invite/page.tsx');
  const forward = page.indexOf('redirect(myQrHref(asked');
  assert.ok(forward > 0, 'the forward is gone');
  assert.ok(forward < page.indexOf('createClient()'), 'the forward waits for a read it does not need');
  // The booked one-use code (Add a client) stays here, on the shared card.
  assert.equal(supplierQrModeOf('locked'), 'locked');
  assert.ok(!isPromoteQrMode('locked'));
});

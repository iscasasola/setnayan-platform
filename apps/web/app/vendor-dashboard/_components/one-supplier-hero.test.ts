/**
 * 🔒 ONE HEADER FOR TODAY, SHOP AND PORTFOLIO (Build 3 Lane E item 10, owner 9 Nov: *"Today shop and portfolio initial
 * header should have the same height"*).
 *   1 · No tab draws a photo header (five tabs, 1 Dec 2026: the Shop face is the page itself).
 *   2 · The hero part is retired; a sample photo never passes as the supplier's cover.
 *   3 · Portfolio has ONE add door (item 3): the hero's Upload pill is gone; the hero offers Upload only as a placeholder.
 *   4 · Portfolio's thumb row is Shop's shape (item 4): Search photos · ⇅ · ＋ Add photos.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { stripComments } from '@/lib/strip-comments';

// The parts use the classic JSX runtime under tsx — the house test setup (`every-supplier-top-row-is-one-selector`).
(globalThis as unknown as { React: unknown }).React = React;

const SUPPLIER = join(process.cwd(), 'app/vendor-dashboard');
const read = (rel: string) => stripComments(readFileSync(join(SUPPLIER, rel), 'utf8'));

// UPDATED ON PURPOSE (owner 2026-11-19, "simple (no header)" · "portfolio simpler approved"): Portfolio has NO header any more, so it
// mounts no hero. Today and Shop still mount the one hero, exactly once each.
// RE-AIMED ON PURPOSE (owner 19 Nov, on live Today: "remove the photo of that header" · "it was suppose to look like focus"; Today v3 part 1): Today has no photo header either —
// its top is a two-line mast (`today-is-focus-shaped.test.ts`). The hero is now Shop's alone, mounted exactly once.
test('1 · Shop mounts the one hero; Today and Portfolio have no photo header', () => {
  assert.doesNotMatch(read('collections/_components/portfolio-view.tsx'), /<SupplierHero\b/, 'Portfolio has a header again');
  assert.doesNotMatch(read('_components/today-cover.tsx'), /<SupplierHero\b|supplier-hero'/, 'Today has a photo header again');
  // 🔁 RE-AIMED (five tabs, owner 1 Dec 2026; drawing frames `shop` · `shop-new`): the Shop face is the public page edited
  // in place — its own cover band, and a dashed "Add a cover photo" slot when there is none, never a sample photo. So
  // no tab mounts the hero now; the part stays (held below) until a tab asks for it again.
  const face = read('shop/_components/shop-cover.tsx');
  assert.doesNotMatch(face, /<SupplierHero\b/, 'the Shop face draws a sample-photo hero over its own cover again');
  assert.match(face, /data-shop-cover=""/, 'the face lost its own cover band');
  assert.match(face, /data-shop-slot="cover"/, 'an empty cover is no longer a dashed slot');
});

// 🔁 RE-AIMED (five tabs, owner 1 Dec 2026): no tab mounts the hero, so the part itself was retired (git keeps it) — an
// unmounted part is an orphan in the Ugat map. Its promise is still held: the Shop face never passes a SAMPLE photo off
// as the supplier's own cover — an empty cover is the dashed "Add a cover photo" slot, never the category placeholder.
test('2 · the Shop face never shows a sample photo as the supplier’s cover', () => {
  const face = read('shop/_components/shop-cover.tsx');
  assert.doesNotMatch(face, /placeholders\/vendor\.webp|HERO_PLACEHOLDER_FILE|placeholderRefs/, 'the face draws a sample photo as a cover');
  assert.doesNotMatch(read('shop/page.tsx'), /HERO_PLACEHOLDER_FILE|placeholderRefs|supplier-hero\.server/, 'the face reads a sample photo for its cover');
  assert.doesNotMatch(
    [read('_components/today-cover.tsx'), read('collections/_components/portfolio-view.tsx'), face].join('\n'),
    /from '\.{1,2}\/(?:\.\.\/)*_components\/supplier-hero'|<SupplierHero\b/,
    'a tab mounts the retired hero again — bring the part back from git with its own drawing first',
  );
});

// UPDATED ON PURPOSE (owner 2026-11-19, "simple (no header)" · "portfolio simpler approved"): there is no band, so no Upload on it. The
// ONE add is the device's picker in place (＋ when the search matches nothing, and an empty Row 1's Upload).
test('3 · Portfolio has one add door: the device picker in place — no band, no link to a page', () => {
  const view = read('collections/_components/portfolio-view.tsx');
  assert.doesNotMatch(view, /data-portfolio-upload=""/, 'a hero Upload pill is back');
  assert.doesNotMatch(view, /'#gallery-media'/, 'the add went back to a link');
  assert.match(view, /<PortfolioUploadDoor facts=\{uploadFacts\}/, 'the add is not the shipped device-picker door');
});

// UPDATED ON PURPOSE (owner 2026-11-19, "simple (no header)" · "portfolio simpler approved") · "just one: show and sort": the row is
// Search or add · ONE Show-and-sort round (held in full by `collections/the-portfolio-is-simpler.test.ts`).
test('4 · Portfolio’s thumb row: Search or add · one Show-and-sort round', () => {
  const view = read('collections/_components/portfolio-view.tsx');
  assert.match(view, /<ThumbRow\b/);
  assert.match(view, /placeholder: 'Search or add'/);
  assert.match(view, /label: 'Sort',/);
  assert.doesNotMatch(view, /Search portfolio/);
});

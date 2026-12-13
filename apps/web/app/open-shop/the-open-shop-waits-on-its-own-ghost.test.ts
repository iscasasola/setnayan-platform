/**
 * 👻 /open-shop WAITS ON ITS OWN GHOST AND FAILS HONESTLY (Phase 8 · Supplier 1, 8 Dec 2026; board
 * `build-sessions/phase8-layouts-2026-12-08/layout-start-flow.html` § "Supplier · /open-shop as shipped"; PLAN.md
 * § "Supplier 1": "The Ghost loading and the failed state. Steps stay two" — owner, question 18).
 *
 *   1 · The page's `<Suspense>` fallback is a Ghost of the wizard's own step, not a generic form: the step's field names
 *       are the wizard's words, shown at once; the step bars are `OPEN_SHOP_STEP_COUNT` (two), never a typed count.
 *   2 · It stays a page fallback: /open-shop has no `loading.tsx` (it decides before it streams).
 *   3 · /open-shop/logo's Ghost draws the page's two bars and its Cover photo part.
 *   4 · A refused read says so inside the setup layer: `error.tsx` draws the one `ErrorState`'s three beats and one
 *       Try again that re-reads in place AND redraws the segment.
 *   5 · The fee line names a host, never "a couple" (the word rules; board note "Fix the word in the supplier batch").
 *
 * 🛡 Mutation-checked (8 Dec 2026), each seen RED, then restored: the fallback put back to `FormPageSkeleton` (1);
 * "Mobile number" renamed in the Ghost (1); an `open-shop/loading.tsx` added (2); the logo Ghost's bars typed as five
 * (3); `reset()` dropped from Try again (4); "a couple books you" restored in the wizard (5).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import { OPEN_SHOP_STEP_COUNT } from '@/lib/open-shop-error-field';
import { OPEN_SHOP_STEP_NAMES } from '@/lib/supplier-onboarding';

(globalThis as unknown as { React: unknown }).React = React;

const HERE = resolve(__dirname);
const read = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));
const PAGE = read('page.tsx');
const GHOST = read('_components/open-shop-ghost.tsx');
const WIZARD = read('_components/open-shop-wizard.tsx');
const visibleText = (html: string) => html.replace(/<span class="sr-only">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, ' ');

test('1 · the fallback is a Ghost of the wizard’s step, in the wizard’s words', async () => {
  assert.match(PAGE, /<Suspense fallback=\{<OpenShopGhost step=\{refusalStep\(null, Number\(step\) \|\| undefined\)\} guest=\{guest\} claim=\{Boolean\(claimToken\)\} \/>\}>/);
  assert.doesNotMatch(PAGE, /FormPageSkeleton/, 'the generic form skeleton is back');
  // The Ghost opens on the same step the wizard opens on.
  assert.match(PAGE, /initialStep=\{refusalStep\(null, Number\(step\) \|\| undefined\)\}/, 'the wizard’s first step moved: move the Ghost with it');

  const fields = /SHOP_FIELDS = \[([^\]]+)\]/.exec(GHOST)?.[1] ?? '';
  const words = [...fields.matchAll(/'([^']+)'/g)].map((m) => m[1]!);
  assert.equal(words.length, 4, 'anti-vacuity: the Ghost’s typed field names were not found');
  // Each name is one of the wizard's LABELS — `label('…'` or a label span's own text — not merely a word somewhere in it.
  const flat = WIZARD.replace(/\s+/g, ' ');
  for (const w of words) {
    assert.ok(flat.includes(`label('${w}'`) || flat.includes(`> ${w} <`), `the wizard no longer asks "${w}" — the Ghost promises a field that is gone`);
  }
  assert.match(fields, /IN_BUSINESS_SINCE_LABEL/, 'the start-year field name is not read from its one home');
  assert.match(GHOST, /length: OPEN_SHOP_STEP_COUNT/, 'the step bars are typed, not read');

  const { OpenShopGhost } = await import('./_components/open-shop-ghost');
  const one = renderToStaticMarkup(React.createElement(OpenShopGhost, { step: 1, guest: true, claim: false }));
  assert.match(one, /aria-busy="true"/);
  assert.match(one, /class="skeleton/);
  for (const w of [...words, ...OPEN_SHOP_STEP_NAMES]) assert.ok(visibleText(one).includes(w), `"${w}" is not shown at once on step 1`);
  assert.equal((one.match(/rounded-full" style="background:/g) ?? []).length, OPEN_SHOP_STEP_COUNT, 'the Ghost does not draw two step bars');
  assert.doesNotMatch(visibleText(one), /loading/i);
  assert.doesNotMatch(one, /<a\b|<button\b|<input\b/, 'the Ghost draws something pressable');
  const claim = renderToStaticMarkup(React.createElement(OpenShopGhost, { step: 1, guest: true, claim: true }));
  for (const w of words) assert.ok(!visibleText(claim).includes(w), `the claim door's Ghost promises the wizard's "${w}"`);
});

test('2 · /open-shop keeps deciding before it streams: no loading.tsx of its own', () => {
  assert.equal(existsSync(join(HERE, 'loading.tsx')), false, 'a loading.tsx here would stream before the redirects are decided');
});

test('3 · /open-shop/logo’s Ghost draws the page’s two bars and its Cover photo part', () => {
  const ghost = read('logo/loading.tsx');
  const page = read('logo/_components/add-your-logo.tsx');
  assert.match(page, /length: OPEN_SHOP_STEP_COUNT/);
  assert.match(ghost, /length: OPEN_SHOP_STEP_COUNT/, 'the logo Ghost types its step bars');
  assert.doesNotMatch(ghost, /\[1, 2, 3, 4, 5\]/, 'the logo Ghost draws five steps again');
  for (const w of ['Cover photo', 'The big photo at the top of your page. Your first portfolio photo becomes it.']) {
    assert.ok(page.includes(w), `the logo page no longer says "${w}"`);
    assert.ok(ghost.includes(`known="${w}"`), `the logo Ghost does not show "${w}" at once`);
  }
});

test('4 · a refused read says so inside the setup layer, with the one ErrorState and one Try again', () => {
  const src = read('error.tsx');
  assert.match(src, /^'use client'/, 'an error boundary must be a client component');
  assert.match(src, /from '@\/app\/_components\/states\/error-state'/);
  assert.match(src, /<ErrorState\b/);
  for (const beat of ['title', 'broke', 'survived', 'todo']) {
    const m = new RegExp(`\\b${beat}="([^"]*)"`).exec(src);
    assert.ok(m && m[1]!.trim().length > 8, `the "${beat}" beat is missing or empty`);
  }
  assert.doesNotMatch(src, /<h1\b|<button\b|Something on our end|EmptyState|No \w+ yet/, 'a hand-made card, or a failure drawn as emptiness');
  assert.equal((src.match(/label="Try again"/g) ?? []).length, 1, 'one Try again');
  assert.match(src, /router\.refresh\(\);\s*reset\(\);/, 'Try again must re-read in place and redraw the segment');
  assert.match(src, /recoverStaleTab\(error\)/, 'a stale tab is reloaded, not reported as a crash');
  // The pages it catches throw on a refused read (never read as "no shop").
  assert.match(PAGE, /if \(ownedError\) \{\s*throw new Error/);
  assert.match(read('logo/gate.ts'), /if \(error\) throw new Error/);
});

test('5 · the fee line names a host, never a couple', () => {
  assert.equal((WIZARD.match(/You pay only when a host books you through Setnayan\./g) ?? []).length, 2);
  assert.doesNotMatch(WIZARD, /a couple books you/);
});

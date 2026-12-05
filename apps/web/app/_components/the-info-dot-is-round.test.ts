/**
 * the-info-dot-is-round.test.ts — 2026-09-25. Owner: *"(i) is not round."*
 *
 * On Your Team the per-category ⓘ rendered as tall pills (and clipped at the
 * right edge); the bench's ⓘ too. 🔑 ROOT CAUSE, one line of globals.css: the
 * base touch-target rule gives EVERY <button> `min-height: 44px`, which beats
 * a 16px or 22px `height` — so a circle drawn `h-4 w-4 rounded-full` (the
 * design foundation's <InfoTip>) or `.cat-info` (22×22) came out 44px tall at
 * its own width. Nothing about the circles themselves was wrong.
 *
 * `.sn-dot-btn` is the one opt-out (min-height 0, square aspect, no flex
 * squeeze, an invisible halo that keeps a usable target). This pins the rule
 * and every ⓘ that must wear it, and that the Your Team head rows can shrink
 * so the ⓘ is not pushed off a phone's right edge.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..');
const read = (...p: string[]) => stripComments(readFileSync(join(WEB, ...p), 'utf8'));

const CSS = read('app', 'globals.css');

function ruleBody(selector: string): string {
  const i = CSS.indexOf(`${selector} {`);
  assert.ok(i >= 0, `globals.css has no \`${selector}\` rule`);
  return CSS.slice(i, CSS.indexOf('}', i));
}

test('the premise: every <button> still gets the 44px floor that stretches a small circle', () => {
  assert.match(CSS, /button,\s*\[role='button'\],\s*a\.button,\s*input\[type='submit'\]\s*\{\s*min-height:\s*44px;/);
});

test('ⓘ .sn-dot-btn drops the floor and pins the circle square', () => {
  const body = ruleBody('.sn-dot-btn');
  assert.match(body, /min-height:\s*0\s*;/, 'the 44px floor still applies — the circle stretches into a pill');
  assert.match(body, /aspect-ratio:\s*1\s*\/\s*1\s*;/, 'nothing holds the box square');
  assert.match(body, /flex-shrink:\s*0\s*;/, 'a flex row can still squeeze the circle into an oval');
  // The touch target is not given up: a halo wider than the circle. How far it reaches (44 × 44 for the 16-px ⓘ) is
  // the arithmetic of `lib/the-shared-controls-press-at-44.test.ts`; here, only that it reaches past the circle.
  assert.match(ruleBody('.sn-dot-btn::after'), /inset:\s*(?:-\d+px|min\(\s*-\d+px\s*,[^;]+\))\s*;/, 'the halo that keeps the target usable is gone');
});

test('ⓘ every info circle wears it — InfoTip', () => {
  const infoTip = read('app', '_components', 'info-tip.tsx');
  assert.match(infoTip, /<button[\s\S]*?className="[^"]*\bsn-dot-btn\b[^"]*"[\s\S]*?<span aria-hidden="true">i<\/span>/);

  // owner 3 Dec: retire the old bench — its folder and category ⓘs went with it; Find and My list draw no ⓘ.
  // (The bench's page-level ⓘ left with the "Cover your event" header — owner 2026-11-12, the organized-Find
  // prototype folds that header into the pinned row, which has no ⓘ. Every ⓘ still on the page is asserted above.)
});

// owner 3 Dec: retire the old bench — the Your Team head-row min-width test was about its layout only.

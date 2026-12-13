#!/usr/bin/env node
/**
 * lint-type-scale.mjs — NO NEW HAND-TYPED FONT SIZE.
 *
 * The house type scale is NAMED: `text-sn-3xs` 9 · `2xs` 10 · `xs` 11 · `sm` 12 · `md` 13 · `base` 14 · `lg` 15 ·
 * `xl` 17 · `2xl` 19 · `3xl` 22 · `title` 30; a numeric `text-sn-13` is no class (corpus
 * HOUSE_DESIGN_STANDARD_2026-11-20.md; CLAUDE.md § 3 "Type": never `text-[Npx]`, never half pixels). An arbitrary
 * Tailwind size — `text-[13px]`, `md:text-[10.5px]` — is a size one token edit can no longer reach.
 *
 * Phase 4 of the consolidation plan (owner, 8 Dec 2026): the tree holds thousands of them, and moving them is the
 * Phase 8 codemod (after the half-pixel rounding ruling). So this is a RATCHET at the day it was switched on: the
 * committed `type-scale.baseline.txt` freezes each file's count, and only a NEW one fails. The mechanism is
 * `lint-no-card.mjs`'s, shared through `scripts/lib/file-ratchet.mjs`.
 *
 * Counted: every `text-[<number>px]` in a `.ts` / `.tsx` under app, components, lib (variants read through:
 * `sm:text-[12px]`, `!text-[9.5px]`), comments stripped first. Half-pixel uses are also reported on every run.
 * Not counted: `text-[var(--…)]`, `text-[length:…]`, `text-[clamp(…)]`, rem/em sizes — a token or a formula.
 *
 * Usage (from apps/web):
 *   pnpm lint:type-scale
 *   node scripts/lint-type-scale.mjs --update-baseline     # Ship only, and only to LOWER counts
 */

import { stripComments } from './port-controls.mjs';
import { fileRatchet, isEntry, usesOf } from './lib/file-ratchet.mjs';

/** A hand-typed font size: `text-[13px]`, `text-[10.5px]`. The boundary keeps `context-[…]`-like words out. */
export const TYPED_SIZE = /(?<![\w-])text-\[(\d+(?:\.\d+)?)px\]/g;

/** Every typed size in one file's source: `{ lineNumber, text }`, one per use. */
export function typedSizes(source) {
  return usesOf(stripComments(source), source, TYPED_SIZE);
}

/** How many of the uses in this source are half-pixel (`10.5px`). */
export function halfPixelCount(source) {
  return [...stripComments(source).matchAll(TYPED_SIZE)].filter((m) => m[1].includes('.')).length;
}

export const guard = fileRatchet({
  name: 'lint:type-scale',
  baselineFile: 'type-scale.baseline.txt',
  what: 'a hand-typed font size `text-[Npx]` (the scale is text-sn-*)',
  hitsIn: (source) => typedSizes(source),
  summary: (hits) => {
    const half = Object.values(hits)
      .flat()
      .filter((h) => /text-\[\d+\.\d+px\]/.test(h.text)).length;
    return `(lines holding a half-pixel size: ${half})`;
  },
  annotation:
    'A hand-typed font size. Use the named house scale: text-sn-3xs 9 · 2xs 10 · xs 11 · sm 12 · md 13 · base 14 · lg 15 · xl 17 · 2xl 19 · 3xl 22 · title 30 (never text-sn-13, never text-[Npx], never a half pixel).',
  fix: [
    '1. Use the named house type scale: `text-sn-3xs` 9 · `2xs` 10 · `xs` 11 · `sm` 12 · `md` 13 · `base` 14 ·',
    '   `lg` 15 · `xl` 17 · `2xl` 19 · `3xl` 22 · `title` 30. A numeric `text-sn-13` is no class: it draws nothing.',
    '   (tailwind.config.ts; values in corpus HOUSE_DESIGN_STANDARD_2026-11-20.md). Never a half pixel.',
    '2. A size the scale lacks is a design question for the corpus standard, not a new `text-[Npx]`.',
  ],
});

if (isEntry(import.meta.url)) process.exit(guard.main());

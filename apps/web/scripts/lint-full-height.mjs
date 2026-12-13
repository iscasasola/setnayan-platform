#!/usr/bin/env node
/**
 * lint-full-height.mjs — NO NEW `vh` FULL-HEIGHT SCREEN.
 *
 * Design polish checklist rule 15 (DESIGN.md § "Polish checklist", owner 13 Dec 2026): a full-height screen uses
 * `svh` / `dvh`, never `vh`. On iOS Safari (and Chrome on Android) `100vh` is the TALLEST the viewport ever gets,
 * measured with the browser's bars hidden, so a `100vh` screen hides its bottom row (the main button, the bottom
 * nav) under the bars whenever they show.
 *
 *   · a floor that must fit on screen with the bars showing: `min-h-svh` / `100svh`;
 *   · a box that should track the bars as they slide: `h-dvh` / `100dvh`;
 *   · Tailwind 3.4 ships `h-svh`, `min-h-svh`, `h-dvh`, `min-h-dvh`, `max-h-dvh` — no arbitrary value needed.
 *
 * A RATCHET at the day it was switched on: `full-height.baseline.txt` freezes each file's count; only a NEW use
 * fails. Mechanism: `scripts/lib/file-ratchet.mjs`.
 *
 * Counted, per use, comments stripped: the Tailwind classes `h-screen`, `min-h-screen`, `max-h-screen` (any
 * variant) and any `100vh` (`calc(100vh - …)`, `h-[100vh]`, `height: '100vh'`), in `.ts`, `.tsx` and `.css`.
 *
 * Usage (from apps/web):
 *   pnpm lint:full-height
 *   node scripts/lint-full-height.mjs --update-baseline     # Ship only, and only to LOWER counts
 */

import { stripComments } from './port-controls.mjs';
import { stripCssComments } from './lib/css-comments.mjs';
import { fileRatchet, isEntry, usesOf } from './lib/file-ratchet.mjs';

export const FULL_HEIGHT_VH = /(?<![\w-])(?:min-|max-)?h-screen(?![\w-])|(?<![\w.])100vh(?![\w-])/g;

/** Every `vh` full-height use in one file's source: `{ lineNumber, text }`, one per use. */
export function vhHeights(source, rel = '') {
  const code = rel.endsWith('.css') ? stripCssComments(source) : stripComments(source);
  return usesOf(code, source, FULL_HEIGHT_VH);
}

export const guard = fileRatchet({
  name: 'lint:full-height',
  baselineFile: 'full-height.baseline.txt',
  what: 'a `vh` full-height (`h-screen`, `min-h-screen`, `100vh`)',
  hitsIn: (source, rel) => vhHeights(source, rel),
  extensions: ['.tsx', '.ts', '.css'],
  annotation:
    'A vh full-height. On a phone 100vh is taller than the visible screen; use min-h-svh / h-dvh (or 100svh / 100dvh).',
  fix: [
    '1. A floor that must fit with the browser bars showing: `min-h-svh` (CSS `100svh`).',
    '2. A box that should follow the bars as they slide: `h-dvh` (CSS `100dvh`).',
    '3. `calc(100vh - X)` becomes `calc(100dvh - X)`.',
  ],
});

if (isEntry(import.meta.url)) process.exit(guard.main());

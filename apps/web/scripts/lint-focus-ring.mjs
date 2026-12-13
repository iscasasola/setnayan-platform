#!/usr/bin/env node
/**
 * lint-focus-ring.mjs — NO NEW FOCUS RING TAKEN AWAY WITHOUT A VISIBLE ONE PUT BACK.
 *
 * Design polish checklist rule 11 (DESIGN.md § "Polish checklist", owner 13 Dec 2026): keep the focus ring.
 * `app/globals.css` (A11Y-1) already draws ONE keyboard ring on every interactive element through `:focus-visible`.
 * A Tailwind `outline-none` (any variant: `focus:outline-none`, `focus-visible:outline-none`) or an inline
 * `outline: 'none'` / `outline: 0` removes it; that is fine ONLY when the same class string puts a visible
 * replacement back (`focus-visible:ring-*`, `focus-visible:outline-<colour|width>`, `focus-visible:shadow-*`,
 * `focus-visible:border-*`, or the `focus:` / `focus-within:` forms of the same). Otherwise a keyboard user loses
 * their place (WCAG 2.4.7).
 *
 * A RATCHET at the day it was switched on: `focus-ring.baseline.txt` freezes each file's count; only a NEW
 * unreplaced removal fails. Mechanism: `scripts/lib/file-ratchet.mjs` (the one `lint-no-card.mjs` invented).
 *
 * Counted, per use, comments stripped: each `outline-none` class token and each inline `outline: 'none' | 0`
 * whose LINE carries no replacement from the list above. One line is the unit on purpose: the house writes a
 * control's classes on one line, and a split `cn(...)` that hides the ring on the next line is still counted;
 * move the ring beside the removal.
 *
 * Usage (from apps/web):
 *   pnpm lint:focus-ring
 *   node scripts/lint-focus-ring.mjs --update-baseline     # Ship only, and only to LOWER counts
 */

import { stripComments } from './port-controls.mjs';
import { fileRatchet, isEntry, usesOf } from './lib/file-ratchet.mjs';

/** A removal: the Tailwind class (any variant chain, `!` important) or an inline style value. */
export const REMOVAL = /(?<![\w-])(?:[\w-]+:)*!?outline-none(?![\w-])|\boutline:\s*(?:['"]none['"]|0(?![\w.]))/g;

/** A visible replacement on the same line. `focus-visible:outline-none` is NOT one (it is the removal). */
export const REPLACEMENT =
  /(?<![\w-])(?:focus-visible|focus|focus-within|group-focus-visible|peer-focus-visible):(?:!?ring(?![\w-]*-0\b)|!?outline-(?!none)|!?shadow-|!?border-|!?underline)/;

/** Every unreplaced focus-ring removal in one file's source: `{ lineNumber, text }`, one per use. */
export function bareRemovals(source) {
  const code = stripComments(source);
  const codeLines = code.split('\n');
  return usesOf(code, source, REMOVAL).filter((h) => !REPLACEMENT.test(codeLines[h.lineNumber - 1] ?? ''));
}

export const guard = fileRatchet({
  name: 'lint:focus-ring',
  baselineFile: 'focus-ring.baseline.txt',
  what: 'a focus ring removed (`outline-none`, `outline: none`) with no visible `focus-visible:` replacement on the line',
  hitsIn: (source) => bareRemovals(source),
  inlineOk: 'focus-ring-ok',
  annotation:
    'A focus ring removed with no visible replacement. Drop `outline-none` (globals.css already draws the ring on :focus-visible), or put `focus-visible:ring-2 focus-visible:ring-mulberry` beside it.',
  fix: [
    '1. Usually: delete the `outline-none`. app/globals.css (A11Y-1) already draws the house ring on :focus-visible.',
    '2. A custom ring: keep the removal and put the replacement on the SAME line — `focus-visible:ring-2 focus-visible:ring-mulberry focus-visible:ring-offset-2`.',
    '3. A button is ActionButton (components/action-button.tsx): its `.ab:focus-visible` ring is already there.',
  ],
});

if (isEntry(import.meta.url)) process.exit(guard.main());

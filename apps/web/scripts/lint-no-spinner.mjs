#!/usr/bin/env node
/**
 * lint-no-spinner.mjs — NO NEW SPINNER, NO NEW PULSE.
 *
 * Loading has ONE look: the skeleton draws only what the page draws (`components/skeletons/index.tsx` — `Sk`,
 * `Ghost`). CLAUDE.md § 3 "Loading": no `animate-pulse`, no spinners. A busy button says its step in words
 * (`SubmitButton`'s pendingLabel — "no spinner", final check B19).
 *
 * Phase 4 of the consolidation plan (owner, 8 Dec 2026): a RATCHET at the day it was switched on. The committed
 * `no-spinner.baseline.txt` freezes each file's count, and only a NEW use fails. Mechanism: `lint-no-card.mjs`'s,
 * shared through `scripts/lib/file-ratchet.mjs`.
 *
 * Counted, per use, comments stripped: the Tailwind classes `animate-spin` and `animate-pulse` (variants read
 * through), and the lucide `Loader2` icon wherever it is USED (`<Loader2 …/>`, `icon={Loader2}`). Its import line
 * is not a use, so un-importing it is not double credit.
 *
 * Usage (from apps/web):
 *   pnpm lint:no-spinner
 *   node scripts/lint-no-spinner.mjs --update-baseline     # Ship only, and only to LOWER counts
 */

import { stripComments } from './port-controls.mjs';
import { fileRatchet, isEntry, usesOf } from './lib/file-ratchet.mjs';

export const SPINNER = /(?<![\w-])animate-(?:spin|pulse)(?![\w-])|(?<![\w$.])Loader2(?![\w$])/g;

/** `import { Loader2, X } from 'lucide-react'` — the import names the icon; it does not draw one. Blanked, newlines kept. */
function blankImports(code) {
  return code.replace(/\bimport\b[^;]*?\bfrom\s*['"][^'"]+['"]/g, (m) => m.replace(/[^\n]/g, ' '));
}

/** Every spinner or pulse in one file's source: `{ lineNumber, text }`, one per use. */
export function spinners(source) {
  return usesOf(blankImports(stripComments(source)), source, SPINNER);
}

export const guard = fileRatchet({
  name: 'lint:no-spinner',
  baselineFile: 'no-spinner.baseline.txt',
  what: 'a spinner or a pulse (`animate-spin`, `animate-pulse`, `Loader2`)',
  hitsIn: (source) => spinners(source),
  annotation:
    'A spinner or a pulse. Loading is the skeleton (components/skeletons: Sk, Ghost) drawing what the page draws; a busy button says its step in words.',
  fix: [
    '1. A loading region: the skeleton — `Sk` / `Ghost` from `components/skeletons` — drawing only what the page draws.',
    '2. A busy button: `SubmitButton` / `ActionButton` already say the step in words (pendingLabel). No icon spins.',
    '3. Empty, loading and failure never look alike: `states/empty-state.tsx`, `error-state.tsx`, `ReadFailed`.',
  ],
});

if (isEntry(import.meta.url)) process.exit(guard.main());

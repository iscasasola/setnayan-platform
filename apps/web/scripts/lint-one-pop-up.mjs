#!/usr/bin/env node
/**
 * lint-one-pop-up.mjs — NO NEW HAND-BUILT POP-UP.
 *
 * Anything that floats over the page is one of the shared pieces (CLAUDE.md § 3 "Floating surface"):
 *   · `app/_components/sheet.tsx` (`Sheet`) — opens at half on a phone;
 *   · `app/_components/rise/rise-screen.tsx` (`RiseScreen`) — a full-screen tool;
 *   · `app/_components/confirm-dialog.tsx` — the one question, for the irreversible;
 *   · `app/_components/overlay-backdrop.tsx` — the one scrim (held at zero hand-made scrims by `lib/one-scrim.test.ts`).
 * "No new hand-rolled `aria-modal`." A pop-up built by hand gets its own focus trap, Escape, scrim, height and motion,
 * and each one drifts on its own; `lib/modal-a11y-adoption.test.ts` only checks the focus half of that.
 *
 * Phase 4 of the consolidation plan (owner, 8 Dec 2026): Phase 8 rebuilds the old pop-ups area by area, so this is a
 * RATCHET at the day it was switched on — the committed `one-pop-up.baseline.txt` freezes each file's count, and
 * only a NEW one fails. Mechanism: `lint-no-card.mjs`'s, shared through `scripts/lib/file-ratchet.mjs`.
 *
 * Counted, per use, in `.tsx`, comments stripped: what makes an element a modal pop-up —
 *   `aria-modal` · `role="dialog"` / `role="alertdialog"` (any quoting) · a native `<dialog>`.
 * Not counted: the four shared pieces above (they ARE the pop-up), and everything that USES them.
 *
 * Usage (from apps/web):
 *   pnpm lint:one-pop-up
 *   node scripts/lint-one-pop-up.mjs --update-baseline     # Ship only, and only to LOWER counts
 */

import { stripComments } from './port-controls.mjs';
import { fileRatchet, isEntry, usesOf } from './lib/file-ratchet.mjs';

/** The shared pieces: each one IS a pop-up, so its own markup is the point, not a finding. */
export const SHARED_POP_UPS = new Set([
  'app/_components/sheet.tsx',
  'app/_components/rise/rise-screen.tsx',
  'app/_components/confirm-dialog.tsx',
  'app/_components/overlay-backdrop.tsx',
]);

export const POP_UP = /(?<![\w-])aria-modal(?![\w-])|(?<![\w-])role\s*=\s*\{?\s*["'`](?:alert)?dialog["'`]|<dialog(?![\w-])/g;

/** Every hand-built pop-up marker in one file's source: `{ lineNumber, text }`, one per use. */
export function popUps(source) {
  return usesOf(stripComments(source), source, POP_UP);
}

export const guard = fileRatchet({
  name: 'lint:one-pop-up',
  baselineFile: 'one-pop-up.baseline.txt',
  what: 'a hand-built pop-up (`aria-modal`, `role="dialog"`, `<dialog>`) instead of Sheet / RiseScreen / ConfirmDialog',
  hitsIn: (source) => popUps(source),
  extensions: ['.tsx'],
  skip: (rel) => SHARED_POP_UPS.has(rel),
  minFiles: 2000,
  annotation:
    'A hand-built pop-up. Float it with the shared piece: Sheet (app/_components/sheet.tsx), RiseScreen for a full-screen tool, ConfirmDialog (useConfirm) for the irreversible; the scrim is OverlayBackdrop.',
  fix: [
    '1. A short list or a form over the page: `Sheet` (`app/_components/sheet.tsx`) — it opens at half on a phone.',
    '2. A full-screen tool: `RiseScreen` (`app/_components/rise/rise-screen.tsx`).',
    '3. A question before something irreversible: `useConfirm()` (`app/_components/confirm-dialog.tsx`).',
    '   The pieces bring the focus trap, Escape, the one scrim and the motion; no `aria-modal` of your own.',
  ],
});

if (isEntry(import.meta.url)) process.exit(guard.main());

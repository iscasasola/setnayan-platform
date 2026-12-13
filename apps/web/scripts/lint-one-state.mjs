#!/usr/bin/env node
/**
 * lint-one-state.mjs — NO NEW LOCAL EMPTY OR FAILURE STATE.
 *
 * Empty, loading and failure never look alike, and each has ONE piece (CLAUDE.md § 3 "Empty / error"):
 * `app/_components/states/empty-state.tsx`, `error-state.tsx`, and `ReadFailed` (today
 * `app/admin/_components/read-failed.tsx`; the consolidation audit § 4.2 moves it into `states/`). A page that draws
 * its own "nothing here yet" or "couldn't read" drifts in words, colour and the Try again door.
 *
 * Phase 4 of the consolidation plan (owner, 8 Dec 2026): a RATCHET at the day it was switched on — the committed
 * `one-state.baseline.txt` freezes each file's count, and only a NEW one fails. Mechanism: `lint-no-card.mjs`'s,
 * shared through `scripts/lib/file-ratchet.mjs`.
 *
 * Counted, comments stripped (the consolidation audit § 4.4 "one-state" row):
 *   · a component DEFINED outside `states/` whose name says it is a state — `…ReadFailed`, `…Empty…`, `Empty…`
 *     (`function CocktailReadFailed(`, `const EmptyRail = …`);
 *   · an `error.tsx` route boundary that does not render `ErrorState` (one per file).
 * Not counted: the shared pieces themselves, and any USE of them.
 * A true exception (a name that only sounds like a state — a placeholder monogram): `// one-state-ok: <why>`.
 *
 * Usage (from apps/web):
 *   pnpm lint:one-state
 *   node scripts/lint-one-state.mjs --update-baseline     # Ship only, and only to LOWER counts
 */

import { stripComments } from './port-controls.mjs';
import { fileRatchet, isEntry, usesOf } from './lib/file-ratchet.mjs';

/** The shared pieces, where defining a state is the point. */
export const SHARED_STATES = new Set(['app/admin/_components/read-failed.tsx']);
const isShared = (rel) => rel.startsWith('app/_components/states/') || SHARED_STATES.has(rel);

/** A PascalCase component definition whose name says "empty state" or "read failed". */
export const LOCAL_STATE =
  /(?<![\w$])(?:function\s+|(?:const|let)\s+)(?:[A-Z]\w*ReadFailed|ReadFailed[A-Z]?\w*|[A-Z]\w*Empty[A-Z]?\w*|Empty[A-Z]\w*)(?![\w$])/g;

/** Every local state in one file's source (and, for an `error.tsx`, a boundary without ErrorState). */
export function localStates(source, relFromWeb = '') {
  const code = stripComments(source);
  const hits = usesOf(code, source, LOCAL_STATE);
  if (/(?:^|\/)error\.tsx$/.test(relFromWeb) && !/\bErrorState\b/.test(code)) {
    const first = source.split('\n').findIndex((l) => /export\s+default/.test(l));
    const lineNumber = first >= 0 ? first + 1 : 1;
    hits.push({ lineNumber, text: `${relFromWeb}: an error boundary that does not render ErrorState` });
  }
  return hits;
}

export const guard = fileRatchet({
  name: 'lint:one-state',
  baselineFile: 'one-state.baseline.txt',
  what: 'a local empty or failure state (`…Empty…`, `…ReadFailed`, an error.tsx without ErrorState)',
  hitsIn: (source, rel) => localStates(source, rel),
  extensions: ['.tsx'],
  skip: isShared,
  inlineOk: 'one-state-ok',
  minFiles: 2000,
  annotation:
    'A local empty or failure state. Use the shared one: EmptyState / ErrorState (app/_components/states/) and ReadFailed; an error.tsx renders ErrorState.',
  fix: [
    '1. Nothing here yet: `EmptyState` (`app/_components/states/empty-state.tsx`) with its one door.',
    '2. A read that failed: `ReadFailed` — never ₱0, "Free" or an empty list (CLAUDE.md § 5 rule 4).',
    '3. A route\'s `error.tsx`: render `ErrorState` (`app/_components/states/error-state.tsx`).',
  ],
});

if (isEntry(import.meta.url)) process.exit(guard.main());

#!/usr/bin/env node
/**
 * lint-one-confirm.mjs — NO NEW BROWSER DIALOG.
 *
 * A question to the person is ONE piece: `app/_components/confirm-dialog.tsx` (`useConfirm()` → `confirm({ … })`),
 * and a failure is a toast with a plain reason plus Try again (CLAUDE.md § 3 "Toast"). The browser's own
 * `window.confirm`, `alert` and `prompt` cannot be styled, translated, put in dark mode or tested, and on a phone
 * they freeze the page.
 *
 * Phase 4 of the consolidation plan (owner, 8 Dec 2026): a RATCHET at the day it was switched on. The committed
 * `one-confirm.baseline.txt` freezes each file's count, and only a NEW call fails. Mechanism: `lint-no-card.mjs`'s,
 * shared through `scripts/lib/file-ratchet.mjs`.
 *
 * Counted, per call, comments stripped:
 *   · `window.confirm(` · `window.alert(` · `window.prompt(` (also `globalThis.` / `self.`);
 *   · a bare `confirm(` · `alert(` · `prompt(` — the browser's global — UNLESS the file binds that name itself
 *     (`const { confirm } = useConfirm()`, `function confirm(…)`, a parameter, an import), which is the house dialog
 *     or a local helper, not the browser's.
 *
 * Usage (from apps/web):
 *   pnpm lint:one-confirm
 *   node scripts/lint-one-confirm.mjs --update-baseline     # Ship only, and only to LOWER counts
 */

import { stripComments } from './port-controls.mjs';
import { fileRatchet, isEntry, usesOf } from './lib/file-ratchet.mjs';

const NAMES = ['confirm', 'alert', 'prompt'];

/** Does this (comment-stripped) code bind `name` itself, so a bare `name(` is not the browser's global? */
export function bindsName(code, name) {
  const n = name;
  return [
    new RegExp(`\\b(?:const|let|var|function|class)\\s+${n}\\b`), // const confirm = … · function confirm(
    new RegExp(`\\{[^{}]*\\b${n}\\b[^{}]*\\}\\s*(?:=|:\\s*[\\w<{])`), // const { confirm } = … · ({ confirm }: P)
    new RegExp(`\\bimport\\s*\\{[^}]*\\b${n}\\b[^}]*\\}`), // import { confirm } from …
    new RegExp(`\\bimport\\s+${n}\\b`), // import confirm from …
    new RegExp(`\\(\\s*(?:[\\w$]+\\s*,\\s*)*${n}\\s*[,):]`), // (confirm) => … · function x(a, confirm)
    new RegExp(`^\\s*(?:async\\s+)?${n}\\s*\\([^)]*\\)\\s*\\{`, 'm'), // a method: confirm() { … }
  ].some((re) => re.test(code));
}

/** Every browser dialog call in one file's source: `{ lineNumber, text }`, one per call. */
export function browserDialogs(source) {
  const code = stripComments(source);
  const bare = NAMES.filter((n) => !bindsName(code, n));
  const parts = [`(?<![\\w$.])(?:window|globalThis|self)\\s*\\.\\s*(?:${NAMES.join('|')})\\s*\\(`];
  // A call is `confirm(` with nothing between; prose in a string ("Force-confirm (…)", "a prompt (for …)") is not.
  if (bare.length) parts.push(`(?<![\\w$.-]|\\.\\s)(?:${bare.join('|')})\\(`);
  return usesOf(code, source, new RegExp(parts.join('|'), 'g'));
}

export const guard = fileRatchet({
  name: 'lint:one-confirm',
  baselineFile: 'one-confirm.baseline.txt',
  what: 'a browser dialog (`window.confirm`, `alert`, `prompt`)',
  hitsIn: (source) => browserDialogs(source),
  annotation:
    'A browser dialog. Ask with the house ConfirmDialog (useConfirm from app/_components/confirm-dialog.tsx); report a failure with a toast. Confirm only the irreversible.',
  fix: [
    '1. A question: `const { confirm, dialog } = useConfirm()` from `app/_components/confirm-dialog.tsx`,',
    '   then `if (!(await confirm({ title, body }))) return;` and render `{dialog}`. Confirm only the irreversible.',
    '2. A message: a toast (`app/_components/toast`) — success small, failure with a plain reason plus Try again.',
  ],
});

if (isEntry(import.meta.url)) process.exit(guard.main());

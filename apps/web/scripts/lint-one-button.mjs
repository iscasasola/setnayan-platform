#!/usr/bin/env node
/**
 * lint-one-button.mjs — NO NEW LEGACY BUTTON.
 *
 * A button is ONE piece: `components/action-button.tsx` (`ActionButton`), and `actionButtonClass()` for a link or a
 * form's `SubmitButton` (CLAUDE.md § 3 "Button": "`.button-primary` and per-page `.btn` are legacy: do not add
 * more"; design-and-wiring § D 12).
 *
 * Phase 4 of the consolidation plan (owner, 8 Dec 2026): a RATCHET at the day it was switched on — the committed
 * `one-button.baseline.txt` freezes each file's count, and only a NEW one fails. Mechanism: `lint-no-card.mjs`'s,
 * shared through `scripts/lib/file-ratchet.mjs`.
 *
 * Counted, per use, comments stripped (the consolidation audit § 4.4 "one-button" row):
 *   · the legacy global classes `button-primary` / `button-secondary`, as a class word in any string;
 *   · a per-page button class: `btn` / `btn-…` as a class word in a string, or a CSS-module member `s.btn…`
 *     read from a `*.module.css` import;
 *   · a `<SubmitButton … className=…>` that styles itself instead of reading `actionButtonClass(…)`.
 * Not counted: a variable named `btn`, `ActionButton`, a `SubmitButton` with no className, or one whose className
 * reads `actionButtonClass`.
 *
 * Usage (from apps/web):
 *   pnpm lint:one-button
 *   node scripts/lint-one-button.mjs --update-baseline     # Ship only, and only to LOWER counts
 */

import { stripComments } from './port-controls.mjs';
import { fileRatchet, isEntry } from './lib/file-ratchet.mjs';

/** A legacy button class as a whole class word: `button-primary`, `button-secondary`, `btn`, `btn-back`. */
const LEGACY_CLASS = /^(?:button-(?:primary|secondary)|btn(?:-[a-z][\w-]*)?)$/;
/** A sentence, not a class list: words then ", " or ". ", or closing punctuation. Class lists have neither. */
const PROSE = /\w[,;] \w|\w\. [A-Za-z]|[A-Za-z][.?!]$/;
/** One-line string literals, read one by one so a class word is only ever looked for INSIDE a string. */
const STRING = /(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g;

function lineOf(code, index) {
  let n = 1;
  for (let i = 0; i < index; i++) if (code.charCodeAt(i) === 10) n++;
  return n;
}

/** The text of a JSX opening tag that starts at `start` (`<SubmitButton`), up to its closing `>` at depth 0. */
export function openingTag(code, start) {
  let depth = 0;
  for (let i = start + 1; i < code.length; i++) {
    const c = code[i];
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0 && code[i - 1] !== '=') return code.slice(start, i + 1);
  }
  return code.slice(start);
}

/** Every legacy button in one file's source: `{ lineNumber, text }`, one per use. */
export function legacyButtons(source) {
  const code = stripComments(source);
  const raw = source.split('\n');
  const at = (index) => {
    const lineNumber = lineOf(code, index);
    return { lineNumber, text: (raw[lineNumber - 1] ?? '').trim() };
  };
  const hits = [];
  for (const m of code.matchAll(STRING)) {
    // A template's `${…}` is code, not class words.
    const text = m[2].replace(/\$\{[^}]*\}/g, ' ');
    if (PROSE.test(text.trim())) continue;
    const words = text.split(/\s+/);
    for (const w of words) if (LEGACY_CLASS.test(w.split(':').pop().replace(/^!/, ''))) hits.push(at(m.index));
  }
  for (const imp of code.matchAll(/\bimport\s+(\w+)\s+from\s*['"][^'"]+\.module\.css['"]/g)) {
    for (const m of code.matchAll(new RegExp(`(?<![\\w$.])${imp[1]}\\.btn\\w*`, 'g'))) hits.push(at(m.index));
  }
  for (const m of code.matchAll(/<SubmitButton(?![\w$])/g)) {
    const tag = openingTag(code, m.index);
    if (/\bclassName\s*=/.test(tag) && !/\bactionButtonClass\b/.test(tag)) hits.push(at(m.index));
  }
  return hits.sort((a, b) => a.lineNumber - b.lineNumber);
}

export const guard = fileRatchet({
  name: 'lint:one-button',
  baselineFile: 'one-button.baseline.txt',
  what: 'a legacy button (`.button-primary`, a per-page `.btn`, a self-styled `SubmitButton`) instead of ActionButton',
  hitsIn: (source) => legacyButtons(source),
  annotation:
    'A legacy button. A button is ActionButton (components/action-button.tsx), and actionButtonClass() for a link or a SubmitButton; .button-primary and a per-page .btn are retired.',
  fix: [
    '1. A button: `ActionButton` (`components/action-button.tsx`) — icon + word, `tone` required.',
    '2. A link or a form\'s `SubmitButton`: `className={actionButtonClass({ tone, … })}`.',
    '3. One main verb per screen. No new `.button-primary`, `.button-secondary` or per-page `.btn`.',
  ],
});

if (isEntry(import.meta.url)) process.exit(guard.main());

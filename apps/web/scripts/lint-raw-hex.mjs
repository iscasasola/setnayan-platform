#!/usr/bin/env node
/**
 * lint-raw-hex.mjs — NO NEW RAW HEX COLOUR OUTSIDE THE TOKEN HOME.
 *
 * Design polish checklist rule 10 (DESIGN.md § "Polish checklist", owner 13 Dec 2026), and CLAUDE.md § 3 "Colour":
 * never a hex in a component. Colour has ONE home, "THE ONE COLOUR SET, BY JOB" (`--color-*`) in
 * `app/globals.css`, mirrored in `design/design-tokens.json`. The per-page template score (`lib/template-score.ts`)
 * already counts `bg-[#…]` on pages; it does not see `components/`, `lib/`, a stylesheet beside a part, or a hex
 * typed into a `style={{ … }}`. This is the app-wide net (docs/design-token-map.md § 0 "Missing (e)").
 *
 * A RATCHET at the day it was switched on: `raw-hex.baseline.txt` freezes each file's count; only a NEW hex fails.
 * Mechanism: `scripts/lib/file-ratchet.mjs`. Couple-picked event themes (invite, save-the-date, the guest Event Hub)
 * are product data and keep their maps in `lib/` (design-and-wiring § D 13): those maps are frozen in the baseline,
 * and a true new one carries a `// hex-ok: <why>` comment on its line.
 *
 * Counted, per use, comments stripped: a `#` followed by exactly 3, 4, 6 or 8 hex digits, not preceded by a word
 * character, `&`, `/` or `-` (so `&#123;`, `/page#fade` and `a-#…` are not colours), in `.ts`, `.tsx` and `.css`
 * under app, components, lib. Not scanned: `app/globals.css` (the token home itself).
 *
 * Usage (from apps/web):
 *   pnpm lint:raw-hex
 *   node scripts/lint-raw-hex.mjs --update-baseline     # Ship only, and only to LOWER counts
 */

import { stripComments } from './port-controls.mjs';
import { stripCssComments } from './lib/css-comments.mjs';
import { fileRatchet, isEntry, usesOf } from './lib/file-ratchet.mjs';

export const RAW_HEX = /(?<![\w&/#-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;

/** Every raw hex colour in one file's source: `{ lineNumber, text }`, one per use. */
export function rawHexes(source, rel = '') {
  const code = rel.endsWith('.css') ? stripCssComments(source) : stripComments(source);
  return usesOf(code, source, RAW_HEX);
}

export const guard = fileRatchet({
  name: 'lint:raw-hex',
  baselineFile: 'raw-hex.baseline.txt',
  what: 'a raw hex colour (`#C24E25`, `bg-[#fff]`)',
  hitsIn: (source, rel) => rawHexes(source, rel),
  extensions: ['.tsx', '.ts', '.css'],
  skip: (rel) => rel === 'app/globals.css',
  inlineOk: 'hex-ok',
  annotation:
    'A raw hex colour. Use the token by its job: --color-* in app/globals.css ("THE ONE COLOUR SET, BY JOB"), e.g. text-ink, bg-frame, rgb(var(--color-mulberry)).',
  fix: [
    '1. Find the job in docs/design-token-map.md (page, frame, wash, ink, decision, money…) and use its token.',
    '2. Tailwind: the named class (`text-ink`, `bg-frame`, `text-mulberry`). CSS / inline style: `rgb(var(--color-…))`.',
    '3. A colour with no job yet is a new token in design/design-tokens.json + globals.css, light and dark paired.',
  ],
});

if (isEntry(import.meta.url)) process.exit(guard.main());

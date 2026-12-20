/**
 * GUARD — a `?folder=` / `?tile=` a shipped link carries must be a REAL one.
 *
 * 🚨 WHAT THIS CAUGHT, LIVE IN PRODUCTION. Three of the couple's seven Wedding
 * Essentials buttons pointed at folders that do not exist:
 *
 *     Browse venues     → /explore?folder=reception
 *     Browse caterers   → /explore?folder=catering
 *     Browse officiants → /explore?folder=ceremony
 *
 * `reception`, `catering` and `ceremony` are TILE words, not folder words —
 * leftovers from the 12-folder model the 2026-05-31 shrink replaced with 15
 * folders keyed `venue` · `feast` · … `/explore` validates `?folder=` against
 * that list and, finding no match, **silently drops the scope**: no error, no
 * empty state, no 404 — the couple is simply dropped into the entire catalogue.
 *
 * Measured on www.setnayan.com before the fix, not inferred:
 *   ?folder=feast      → 1 section rendered   (scoped, correct)
 *   ?folder=venue      → 1 section rendered   (scoped, correct)
 *   ?folder=catering   → 28 sections          (the whole marketplace)
 *   ?folder=reception  → 28 sections
 *   ?folder=ceremony   → 28 sections
 *
 * 🔑 THE CLASS: a query param that reads perfectly and means nothing. The
 * validator fails OPEN by design (a typo'd share link should not 404), which is
 * right for a stranger's URL and is exactly what hides a wrong link we ship
 * ourselves. Same family as the phantom column / enum value / RPC argument:
 * rejected, not thrown, and the only symptom is an absence — here, an absence of
 * narrowing, which looks like a working page.
 *
 * 🔑 WHY IT ALSO SCANS THE SOURCE AND NOT JUST THE SEVEN ESSENTIALS. Guarding
 * the file where the bug happened to live is how the NEXT one ships from a
 * different file. Case 3 sweeps every hardcoded `folder=…` in `app/` and `lib/`
 * — one shape is not a survey.
 *
 * ⚠ It STRIPS COMMENTS FIRST. Eight of the nine surviving `folder=reception` /
 * `folder=ceremony` occurrences in this repo are stale PROSE describing the old
 * model. A raw-source match reports the defect it just fixed.
 *
 * 20 Dec 2026 (couple walk, round 2): the seven Wedding Essentials themselves (`lib/wedding-essentials.ts`) were
 * dead code — nothing drew them — and one pointed at `/dashboard/{event}/settings`, a page that does not exist.
 * The list is deleted, and with it the three tests that read it. The source sweep below is what stays; the owner's
 * 27 Aug 2026 officiant ruling ("under their church") is held by the catalogue itself — officiant services are
 * marketplace-hidden — and `lib/the-hosts-clock-is-manilas.test.ts` keeps the list from coming back.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { WEDDING_FOLDER_SLUG } from './taxonomy';

const FOLDER_SLUGS = new Set<string>(Object.values(WEDDING_FOLDER_SLUG));

/** Every .ts/.tsx under app/ and lib/, excluding tests. */
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

/** Block and line comments removed — stale prose must not read as a link. */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

test('no file anywhere ships a hardcoded folder= that is not a folder', () => {
  const roots = ['app', 'lib'].filter((d) => {
    try {
      return statSync(d).isDirectory();
    } catch {
      return false;
    }
  });
  assert.ok(roots.length === 2, `expected to scan app/ and lib/, resolved ${roots.join(', ')}`);

  const files = roots.flatMap((r) => sourceFiles(r));
  // Floor: the scan must actually be reading this codebase.
  assert.ok(files.length > 500, `expected to scan the app, only found ${files.length} files`);

  const offenders: string[] = [];
  let checked = 0;
  for (const file of files) {
    const lines = stripComments(readFileSync(file, 'utf8')).split('\n');
    lines.forEach((line, i) => {
      for (const m of line.matchAll(/folder=([a-z][a-z0-9_-]*)/g)) {
        const slug = m[1]!;
        checked += 1;
        if (!FOLDER_SLUGS.has(slug)) offenders.push(`${file}:${i + 1}  folder=${slug}`);
      }
    });
  }
  // Second floor: if the regex stops matching, "0 offenders" means "0 looked at".
  assert.ok(checked > 0, 'the scan matched no folder= literal at all — it is measuring nothing');

  assert.deepEqual(
    offenders,
    [],
    `${offenders.length} hardcoded folder scope(s) name a folder that does not ` +
      'exist. /explore drops an unknown scope silently, so the link looks fine ' +
      `and shows the whole catalogue:\n  ${offenders.join('\n  ')}`,
  );
});

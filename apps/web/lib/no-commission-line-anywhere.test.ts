/**
 * NO COMMISSION LINE, ANYWHERE (owner, 6 Dec 2026).
 *
 * Owner, verbatim: "Exactly. So saying 0% commission for hosts is wrong." then "Change that and never use those
 * lines" (specs DECISION_LOG 6 Dec 2026). Other booking sites charge hosts nothing either, so the line sold nothing,
 * and hosts DO pay for event plans, so it could read as "free". It retires the one sentence brand.md used to allow,
 * "Hosts pay 0% commission.", together with every other way of saying it: "0% commission", "zero commission",
 * "no commission", "commission-free".
 *
 * Every source file under app/, lib/ and components/ is read with its comments stripped, so a docblock that quotes
 * the old words to explain a fix does not trip it. The supplier's booking fee keeps its own guard
 * (one-commission-promise.test.ts); this one only bans the "nothing to pay" lines.
 *
 * SABOTAGE (run 6 Dec 2026, each turned this file red): " Hosts pay 0% commission." put back on the Setnayan AI
 * closing · "charges no commission" put back on /refunds.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');
const ROOTS = ['app', 'lib', 'components'];

/** Files allowed to hold the words, each for a reason that is not telling anyone the line. */
const ALLOWED: Readonly<Record<string, string>> = {
  'lib/llms-txt.ts': 'tells AI answer engines NOT to summarise Setnayan as "0% commission"',
  'lib/seo/ai-answers.ts': 'names the wrong claim an AI answer must correct',
  'lib/seo/stale-claims.ts': 'patterns that catch the old claim in the wild',
  'lib/ugat/scan-shown-values.ts': 'a regex of money words, not copy',
  'lib/journal-edits-after-import.ts': '`from` is the old production wording, on purpose',
};

// The pricing post's old slug `what-…-commission-…` stays in lib/journal-move.ts as a forward (hyphens, so not matched).
const BANNED = /\b(?:0\s?%|zero|no)\s+commission\b|\bcommission[\s-]free\b|Hosts pay 0\s?%/i;

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|mjs)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

test('no page, article or help answer tells anyone "0% commission" or any other commission line', () => {
  const hits: string[] = [];
  for (const root of ROOTS) {
    for (const file of walk(join(WEB, root), [])) {
      const rel = relative(WEB, file);
      if (ALLOWED[rel]) continue;
      // The edits after the import keep the OLD production wording in `from` on purpose.
      if (rel.startsWith('lib/blog-batches/edits-after-import-')) continue;
      const src = stripComments(readFileSync(file, 'utf8'));
      const m = BANNED.exec(src);
      if (m) {
        const at = src.lastIndexOf('\n', m.index) + 1;
        hits.push(`${rel}: "${src.slice(at, src.indexOf('\n', m.index)).trim().slice(0, 140)}"`);
      }
    }
  }
  assert.deepEqual(hits, [], `a commission line is back (owner 6 Dec 2026: "never use those lines"):\n${hits.join('\n')}`);
});

test('the allow-list still names files that exist', () => {
  for (const rel of Object.keys(ALLOWED)) {
    assert.ok(statSync(join(WEB, rel)).isFile(), `${rel} is gone — drop it from ALLOWED`);
  }
});

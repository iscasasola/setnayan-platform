/**
 * 🛡 AN ANONYMOUS COMMENT NEVER FEEDS A SUPPLIER'S REVIEWS, BADGES OR TRUST (Articles Stage 1, owner 5 Dec 2026:
 * "honest and true"; drawing prototypes/articles_reddit_2026-12-05 "Waiting for review").
 *
 * Reviews come from completed bookings only. An article, a reply — anonymous, held or shown — is talk, not a review,
 * and must never move a shop's stars, its badges or its trust. This holds that by construction: no reader whose job
 * is reviews, badges or trust (a lib file named so, or a SQL function named so in any migration) may read the
 * article tables (and, from Stage 2, the Helpful votes). The day one does, this goes red and the author has to say
 * why here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)); // apps/web/lib
const MIGRATIONS = path.resolve(HERE, '../../../supabase/migrations');
const JOB = /review|badge|trust/i;
// Stage 2 adds the Helpful votes (migration 20271380934589): a score only orders the feed and a thread, and is
// never a shop's number (drawing rule 5), so no review, badge or trust reader may read them either.
const ARTICLE_TABLES = /creator_chapters|creator_chapter_replies|article_helpful_votes/;

function libFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return libFiles(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

test('no review, badge or trust reader in lib/ reads the article tables', () => {
  const readers = libFiles(HERE).filter((f) => JOB.test(path.basename(f)));
  assert.ok(readers.length > 5, `expected the review/badge/trust readers to be found, got ${readers.length}`);
  const offenders = readers.filter((f) => ARTICLE_TABLES.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(offenders.map((f) => path.relative(HERE, f)), []);
});

test('no SQL function named for reviews, badges or trust reads the article tables', () => {
  const offenders: string[] = [];
  let functions = 0;
  for (const file of fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql'))) {
    const sql = fs.readFileSync(path.join(MIGRATIONS, file), 'utf8');
    // Each CREATE FUNCTION … AS $tag$ body $tag$ — the body is what the function reads.
    const re = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?"?([a-z0-9_]+)"?\s*\([\s\S]*?AS\s+(\$[a-z_]*\$)([\s\S]*?)\2/gi;
    for (const m of sql.matchAll(re)) {
      const [, name, , body] = m;
      if (!JOB.test(name!)) continue;
      functions += 1;
      if (ARTICLE_TABLES.test(body!)) offenders.push(`${file}: ${name}`);
    }
  }
  assert.ok(functions > 5, `expected review/badge/trust functions in the migrations, found ${functions}`);
  assert.deepEqual(offenders, []);
});

/**
 * 🕶 A HELD OR ANONYMOUS COMMENT NEVER FEEDS A SUPPLIER'S REVIEWS, BADGES OR TRUST
 * (owner 2026-12-05, honesty rule 3: "It never counts toward that supplier's reviews, badges or trust. Reviews stay only
 * from completed bookings." Migration 20271378851984; drawing "Articles like Reddit", screens 20 and 23).
 *
 * The Articles store (`creator_chapters`, `creator_chapter_replies`) and the shop a held comment named
 * (`held_vendor_id`) are moderation context only. This guard proves none of them reaches the code that decides what a
 * supplier is shown to have earned:
 *   1. No TypeScript reader of reviews, badges, ratings or trust names either articles table or `held_vendor_id`.
 *   2. No SQL function about reviews, badges, ratings or trust, in any migration, names them either.
 *   3. `held_vendor_id` is read in exactly two places: the migration that holds the words, and the admin desk.
 * Comments are stripped first, so a sentence that explains the rule is not counted as breaking it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = join(web, '..', '..', 'supabase', 'migrations');
const ARTICLES = /creator_chapter_replies|creator_chapters|held_vendor_id/;
const SUPPLIER_EARNED = /review|badge|trust|rating/i;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

const code = [...walk(join(web, 'lib')), ...walk(join(web, 'app'))];

test('1 · no reviews, badges, ratings or trust reader in the app reads the Articles store', () => {
  const readers = code.filter((p) => SUPPLIER_EARNED.test(relative(web, p)));
  assert.ok(readers.length >= 20, `the scan sees the supplier readers (found ${readers.length})`);
  const offenders = readers.filter((p) => ARTICLES.test(stripComments(readFileSync(p, 'utf8'))));
  assert.deepEqual(offenders.map((p) => relative(web, p)), [], 'a supplier reviews/badges/trust reader reads Articles');
});

test('2 · no SQL function about reviews, badges, ratings or trust reads the Articles store', () => {
  const offenders: string[] = [];
  let seen = 0;
  for (const f of readdirSync(migrationsDir).filter((n) => n.endsWith('.sql'))) {
    const sql = readFileSync(join(migrationsDir, f), 'utf8').replace(/--[^\n]*/g, '');
    const re = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?"?([a-z0-9_]+)"?\s*\(([\s\S]*?)(\$[a-z_]*\$)([\s\S]*?)\3/gi;
    for (const m of sql.matchAll(re)) {
      if (!SUPPLIER_EARNED.test(m[1]!)) continue;
      seen += 1;
      if (ARTICLES.test(m[4]!)) offenders.push(`${f} · ${m[1]}`);
    }
  }
  assert.ok(seen >= 10, `the scan sees the supplier functions (found ${seen})`);
  assert.deepEqual(offenders, [], 'a reviews/badges/trust function reads Articles');
});

test('3 · the shop a held comment named is read only by the desk', () => {
  const readersOfHeldShop = code
    .filter((p) => /held_vendor_id/.test(stripComments(readFileSync(p, 'utf8'))))
    .map((p) => relative(web, p));
  assert.deepEqual(readersOfHeldShop, ['app/admin/user-reports/page.tsx']);
});

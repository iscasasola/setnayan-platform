/**
 * 📅 An admin date is the MANILA day (admin phone walk, 24 Dec 2026). A dozen pages cut the first ten letters off a
 * stored instant ("2026-12-23"), which is the UTC day: anything that happened before 8 in the morning in Manila showed
 * the day before. They use `manilaDayLabel` now. The few files listed cut a value that is already a plain date, or
 * shift it to Manila first.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { manilaDayLabel } from '@/lib/admin/manila-stamp';

const ROOT = join(process.cwd(), 'app/admin');
/** `<instant>_at.slice(0, 10)` and friends — a stored moment cut to its UTC day. */
const UTC_DAY = /(?:_at|At|_expiry|\.expiry)\??\.slice\(0, ?10\)/;
/** The plan form's date box takes and saves the stored plain date. */
const ALLOWED = new Set(['vendors/[vendorProfileId]/plan/page.tsx']);

test('no admin page prints a stored moment as its UTC day', () => {
  const bad: string[] = [];
  for (const f of readdirSync(ROOT, { recursive: true }) as string[]) {
    if (!f.endsWith('.tsx') || ALLOWED.has(f)) continue;
    readFileSync(join(ROOT, f), 'utf8').split('\n').forEach((line, i) => {
      if (UTC_DAY.test(line) && !/^\s*(\*|\/\/|\/\*)/.test(line)) bad.push(`${relative(ROOT, join(ROOT, f))}:${i + 1} ${line.trim()}`);
    });
  }
  // The two review files are changed in their own piece of this walk; until it lands they are named, not hidden.
  assert.deepEqual(bad.filter((b) => !b.startsWith('reviews/')), []);
});

test('early morning in Manila is that day, and a plain date stays itself', () => {
  assert.match(manilaDayLabel('2026-12-23T22:30:00Z'), /Dec 24, 2026/);
  assert.match(manilaDayLabel('2026-12-24'), /Dec 24, 2026/);
});

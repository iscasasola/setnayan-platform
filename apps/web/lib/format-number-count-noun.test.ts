/**
 * countNoun — a count with its noun, singular or plural by the count (quality sweep 2026-10-19 row C8: "1 CATEGORIES").
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { countNoun } from './format-number';
import { stripComments } from './strip-comments';

test('only exactly one is singular', () => {
  assert.equal(countNoun(1, 'category', 'categories'), '1 category');
  assert.equal(countNoun(0, 'category', 'categories'), '0 categories');
  assert.equal(countNoun(2, 'category', 'categories'), '2 categories');
  assert.equal(countNoun(15, 'category', 'categories'), '15 categories');
});

test('the figure keeps its thousands comma', () => {
  assert.equal(countNoun(1240, 'category', 'categories'), '1,240 categories');
});

test('the plural is the one passed, never a guessed "s"', () => {
  assert.equal(countNoun(3, 'person', 'people'), '3 people');
  assert.equal(countNoun(1, 'person', 'people'), '1 person');
});

test('Suppliers never prints a count before a fixed plural "categories" — one category reads "1 categories"', () => {
  // Owner 3 Dec 2026: retire the old bench — its folder line left with it; the rule holds for Find and My list (the
  // set strip's "N of M categories"). JSX text counts as well as a template.
  const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
  for (const rel of [
    'app/dashboard/[eventId]/vendors/_components/find-grid.tsx',
    'app/dashboard/[eventId]/vendors/_components/my-list.tsx',
    'lib/my-list.ts',
  ]) {
    const src = stripComments(readFileSync(join(WEB, rel), 'utf8'));
    assert.ok(src.length > 2000, `${rel} read as ${src.length} chars`);
    assert.doesNotMatch(src, /(\$\{[^}]*\}|\{formatCount\([^)]*\)\})\s+categories\b/, `${rel}: a count is printed before a fixed plural "categories"`);
  }
});

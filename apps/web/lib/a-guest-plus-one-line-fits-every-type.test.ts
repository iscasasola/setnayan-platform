/**
 * Walkthrough round 17 (30 Dec 2026): a guest naming their +1s on a debut, a birthday or a corporate event was told
 * "The couple is not taking names for your guests right now." It says "the hosts" now.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

test('the +1 names refusal says "the hosts"', () => {
  const s = readFileSync(join(__dirname, '..', 'app/[slug]/actions.ts'), 'utf8');
  assert.ok(s.includes("'The hosts aren’t taking names for your guests right now.'"));
  assert.doesNotMatch(s, /The couple is not taking names/);
});

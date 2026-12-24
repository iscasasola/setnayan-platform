/** 🔎 An order found from the admin's search says its state in words, and a service its name (phone walk, 24 Dec 2026). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

test('no search row prints a status or a price code as stored', () => {
  const s = readFileSync(join(process.cwd(), 'lib/ugat/data.ts'), 'utf8');
  assert.doesNotMatch(s, /sub: `[^`]*\$\{o\.(status|service_key)/);
  assert.equal((s.match(/orderStateWords\(o\.status\)/g) ?? []).length, 2);
  assert.doesNotMatch(s, /Taxonomy leaf/);
  assert.match(s, /title: displayServiceLabel\(t\.canonical_service/);
});

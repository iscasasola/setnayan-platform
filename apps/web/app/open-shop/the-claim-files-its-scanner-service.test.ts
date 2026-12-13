/**
 * 🍩 #9046 B7 — the claim action files a coverage for a couple's service the supplier answered no "Which one?" for, so
 * the truck the couple approves can scan on the day with no setup beyond Once. The rule itself is judged on the
 * replayed taxonomy in tests/db/a-claim-files-its-scanner-service.db.test.ts; this holds the wiring.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const here = dirname(fileURLToPath(import.meta.url));
const src = stripComments(readFileSync(join(here, 'claim-actions.ts'), 'utf8'));

test('a record service with no picked leaf files the leaf the couple’s record names, through the one coverage write', () => {
  const loop = src.slice(src.indexOf('const leaves: string[] = [];'), src.indexOf('const wanted ='));
  assert.match(loop, /else if \(s\.fromRecord && recorded\.has\(s\.category\)\)/, 'only the couple’s own services file one');
  assert.match(loop, /recordServiceLeaf\(pickerTree, \{ category: rec\.category, tileId: rec\.tileId \}\)/);
  assert.match(loop, /pickerTree \?\?= await getOpenShopServiceTree\(\)/, 'the tree is not the picker’s own');
  assert.match(loop, /leaves\.push\(leaf\)/);
  // Every leaf in `leaves` goes through insertCoverage — the filed one included.
  assert.match(src, /for \(const leaf of leaves\) \{\s*const res = await insertCoverage\(admin, vendorProfileId, \{ canonicalService: leaf/);
});

/**
 * A shop owned by a test account or the owner's own account is never offered to a search engine (owner 2026-12-05).
 * Live that day: /sitemap-vendors.xml listed exactly three shops, all of them test shops, every one `index, follow`.
 *
 *   1 · who is a test account — the booking-fee waiver's definition, never a second one
 *   2 · the sitemap leaves test shops out
 *   3 · the shop page is noindex for a test shop, and still opens (no notFound / redirect from this rule)
 *   4 · the read is service-role, reads only the two flags, and a refused read is logged, never thrown
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from './strip-comments';
import { ownerIsTestAccount } from './test-shops';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · a test account is is_test_account OR is_internal — the same as the booking-fee waiver', () => {
  assert.equal(ownerIsTestAccount({ is_test_account: true, is_internal: false }), true);
  assert.equal(ownerIsTestAccount({ is_test_account: false, is_internal: true }), true);
  assert.equal(ownerIsTestAccount({ is_test_account: false, is_internal: false }), false);
  assert.equal(ownerIsTestAccount({}), false);
  assert.equal(ownerIsTestAccount(null), false);
  assert.match(src('lib/booking-fee-test-run.ts'), /a\.isTestAccount === true \|\| a\.isInternal === true/, 'the waiver changed its definition — keep the two in step');
});

test('2 · the sitemap leaves test shops out', () => {
  const route = src('app/sitemap-vendors.xml/route.ts');
  assert.match(route, /const testShops = await testShopSlugs\(rows\.map/);
  assert.match(route, /!testShops\.has\(row\.business_slug\)/);
});

test('3 · the shop page is noindex for a test shop and still opens', () => {
  const page = src('app/v/[slug]/page.tsx');
  assert.match(page, /const testShop =[\s\S]{0,200}testAccountIds\(\[vendor\.user_id\]\)\)\.has\(vendor\.user_id\)/);
  assert.match(page, /\.\.\.\(testShop \? \{ robots: \{ index: false, follow: false \} \} : \{\}\)/);
  assert.doesNotMatch(page, /testShop[^\n]*(notFound|redirect)\(/);
});

test('4 · the read is service-role, two flags only, and a refusal is logged', () => {
  const server = src('lib/test-shops.server.ts');
  assert.match(server, /import 'server-only'/);
  assert.match(server, /createAdminClient\(\)\s*\.from\('users'\)\s*\.select\('user_id, is_test_account, is_internal'\)/);
  assert.doesNotMatch(server, /email|full_name|display_name/, 'reads no personal field');
  assert.equal((server.match(/logQueryError\(/g) ?? []).length, 2);
});

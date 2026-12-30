/**
 * A contract's PDF sits in a PRIVATE bucket, so a page may only link to it through `contractFileHref`. Four pages linked to
 * the stored address, where the file is not: "View / download" was a "not found" page for the couple and the shop
 * (whole-event walk, 30 Dec 2026). Run: npx tsx lib/a-contract-file-opens.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { contractFileRef } from './contract-file-ref';
import { stripComments } from './strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
const SHOP = '5a5a5a5a-0000-4000-8000-0000000000a1';
const OTHER = '5a5a5a5a-0000-4000-8000-0000000000b2';
const KEY = `${SHOP}/1798640766230_ad0hbtrc/contract.pdf`;
const REF = `r2://setnayan-vendor-contracts/${KEY}`;

test('both stored shapes name the same private file', () => {
  assert.equal(contractFileRef(REF, SHOP), REF);
  assert.equal(contractFileRef(`https://media.example.test/setnayan-vendor-contracts/${KEY}`, SHOP), REF);
});

test('anything but a file in that shop’s own contract folder gives no link', () => {
  for (const bad of [
    null,
    '',
    'https://example.test/anything.pdf',
    `r2://setnayan-vendor-contracts/${OTHER}/1_a/contract.pdf`,
    `https://media.example.test/setnayan-vendor-contracts/${OTHER}/1_a/contract.pdf`,
    `https://media.example.test/setnayan-vendor-contracts/${SHOP}/..%2F${OTHER}/contract.pdf`,
    'r2://setnayan-vendor-contracts/paperwork/e1/licence.pdf',
    `r2://setnayan-vendor-verification/${SHOP}/id.pdf`,
    'https://media.example.test/setnayan-vendor-contracts/%E0%A4%A',
  ]) {
    assert.equal(contractFileRef(bad, SHOP), null, String(bad));
  }
  assert.equal(contractFileRef(REF, null), null);
});

test('no page links to the stored value, and the upload stores a ref', () => {
  const pages = [
    'app/dashboard/[eventId]/contracts/[contractId]/page.tsx',
    'app/vendor-dashboard/contracts/[contractId]/page.tsx',
    'app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx',
    'app/vendor-dashboard/clients/[eventId]/page.tsx',
  ];
  for (const p of pages) assert.match(code(p), /contractFileHref\(/, `${p} does not sign the contract file`);
  for (const p of [...pages, 'app/vendor-dashboard/contracts/[contractId]/contract-body.tsx'])
    assert.doesNotMatch(code(p), /href=\{(contract|c)\.file_url\}|safeHttpUrl\(c\.file_url\)/, `${p} links to the stored value`);
  assert.match(code('lib/contract-file.ts'), /if \(!ref\) return null;/);
  assert.match(code('app/vendor-dashboard/contracts/actions.ts'), /fileUrl = encodeR2Ref\(R2_BUCKETS\.vendorContracts, key\)/);
});

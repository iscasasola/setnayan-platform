/**
 * 🗂 THE SUPPLIER'S PAGE SAYS ITS REASON (31 Dec 2026) — "What's included" and the contact card. Their reasons were THROWN, and a
 * thrown sentence reaches the browser without its words, so the page only said that it could not save.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const V = join(__dirname, '..', 'app/dashboard/[eventId]/vendors');
const code = (p: string) => stripComments(readFileSync(join(V, p), 'utf8'));
const act = code('[vendorId]/workspace/actions.ts');

test('a sentence of ours is answered, never thrown', () => {
  for (const w of ['SHEET_RELOAD', 'KEEPS_MOVING', 'address\\.message', 'payWays\\.message', "\\s*'Add a contact person", "\\s*'This supplier is on Setnayan now"]) {
    assert.match(act, new RegExp(`return said\\(${w}`), w);
    assert.doesNotMatch(act, new RegExp(`throw new Error\\(${w}`), w);
  }
});

test('both forms print it and stop before "Saved"', () => {
  for (const f of ['host-service-details.tsx', 'self-added-contact-card.tsx']) {
    assert.match(code(`[vendorId]/workspace/_components/${f}`), /if \(refusal\) \{\s*setErr\(refusal\.message\);\s*return;\s*\}[\s\S]*setSaved\(true\)/, f);
  }
});

test('nobody who calls them takes a refusal for a save', () => {
  assert.match(act, /const refusal = await saveSelfAddedServiceCard\(fd\);\s*if \(refusal\) return \{ ok: false, error: refusal\.message \};/);
  const add = code('actions.ts');
  assert.match(add, /const refusal = await saveSelfAddedServiceCard\(cardFd\);\s*if \(refusal\) return refusal;/);
  assert.equal(add.match(/await updateHostServiceDetails\(/g)?.length, add.match(/if \(await updateHostServiceDetails\(detailsFd\)\)/g)?.length);
});

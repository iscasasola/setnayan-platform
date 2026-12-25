/** A refused shop save is said in words, never in the database's (shop walk, 25 Dec 2026). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { SHOP_SAVE_REFUSED, shopSaveRefused } from '@/lib/shop-save-refused';

test('the one refusal a person can act on keeps its sentence; every other one is plain', () => {
  assert.equal(shopSaveRefused('t', { message: 'new row violates row-level security policy' }, 'Only shop admins.'), 'Only shop admins.');
  assert.equal(shopSaveRefused('t', { message: 'permission denied for function x' }, 'Only shop admins.'), SHOP_SAVE_REFUSED);
  assert.equal(shopSaveRefused('t', { message: 'new row violates row-level security policy' }), SHOP_SAVE_REFUSED);
});

test('no shop save hands the database’s own words to the screen', () => {
  const dir = join(process.cwd(), 'app/vendor-dashboard');
  const files = ['actions.ts', ...readdirSync(join(dir, 'shop')).filter((f) => f.endsWith('-actions.ts')).map((f) => `shop/${f}`)];
  assert.ok(files.length >= 8, 'the shop’s action files moved');
  for (const f of files) {
    const src = stripComments(readFileSync(join(dir, f), 'utf8'));
    assert.doesNotMatch(src, /error: \w*[eE]rr(or)?\.message|:\s*error\.message;/, `${f} shows the raw database message`);
  }
});

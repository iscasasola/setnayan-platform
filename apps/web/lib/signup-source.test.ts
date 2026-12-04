/**
 * signup-source.test.ts — 🎯 THE AD THAT BROUGHT AN ACCOUNT IS KEPT AS WORDS, NEVER AS A CLICK ID (30 Nov 2026).
 * SABOTAGE (run once, reverted): store the fbclid value → (a) RED; drop the recordSignupSource call from the
 * callback → (c) RED; drop it from signUp's autoconfirm branch → (c) RED.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeFirstTouch, encodeFirstTouch, firstTouchFromSearch } from './signup-source';

const code = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

test('(a) the ad link reads to words and a boolean — the click id value is never kept', () => {
  const t = firstTouchFromSearch(
    new URLSearchParams('as=vendor&utm_source=Facebook&utm_medium=paid&utm_campaign=supplier_signup&fbclid=IwAR0SECRET'),
  );
  assert.deepEqual(t, { utmSource: 'facebook', utmMedium: 'paid', utmCampaign: 'supplier_signup', fbclidPresent: true });
  assert.ok(!encodeFirstTouch(t!).includes('SECRET'));
  assert.equal(firstTouchFromSearch(new URLSearchParams('as=vendor&next=%2F')), null, 'no utm, no cookie');
});

test('(b) the cookie round-trips and a forged one is cleaned or refused', () => {
  const t = { utmSource: 'facebook', utmMedium: 'paid', utmCampaign: 'couple_signup', fbclidPresent: false };
  assert.deepEqual(decodeFirstTouch(encodeFirstTouch(t)), t);
  assert.equal(decodeFirstTouch('a|b'), null);
  assert.equal(decodeFirstTouch('||| '), null);
  assert.equal(decodeFirstTouch('<script>|x|y|1')?.utmSource, 'script');
  assert.equal(decodeFirstTouch('a'.repeat(200) + '|||0')?.utmSource?.length, 64);
});

test('(c) every door that makes an account writes the source, and the cookie is first-touch only', () => {
  const actions = code('app/signup/actions.ts');
  assert.equal((actions.match(/await recordSignupSource\(userId\)/g) ?? []).length, 2, 'email + anon-convert');
  assert.match(code('app/auth/callback/route.ts'), /isBrandNewAccount\(\{[^}]*\}\)\) \{\s*await recordSignupSource\(userId\)/);
  assert.match(code('middleware.ts'), /!request\.cookies\.has\(FIRST_TOUCH_COOKIE\)/);
  assert.match(code('lib/signup-source.server.ts'), /ignoreDuplicates: true/);
});

/**
 * 🔒 A DEPLOYED BUILD NEVER MARKS AN UNPROVEN EMAIL AS CONFIRMED.
 *
 * Sign-up's `email_confirm: true` (two doors in app/signup/actions.ts, one in lib/open-shop-account.server.ts) runs
 * only when `isEmailVerificationRequired()` is false. On production and on every preview (which share the production
 * database) it is now true whatever `NEXT_PUBLIC_REQUIRE_EMAIL_VERIFICATION` says — unset, `false`, or mistyped — so
 * none of those doors can confirm an address nobody proved. Off a deployed build the flag still decides, so local
 * sign-up keeps working without an inbox.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isEmailVerificationRequired, postSignupMessage } from '@/lib/email-verification';

type Env = Record<string, string | undefined>;
function withEnv<T>(env: Env, fn: () => T): T {
  const saved: Env = {};
  for (const k of Object.keys(env)) saved[k] = process.env[k];
  try {
    for (const [k, v] of Object.entries(env)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    return fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

const FLAG = 'NEXT_PUBLIC_REQUIRE_EMAIL_VERIFICATION';

test('production and preview require verification even when the flag is unset, false or mistyped', () => {
  for (const deployed of [{ VERCEL_ENV: 'production' }, { VERCEL_ENV: 'preview' }, { NODE_ENV: 'production' }]) {
    for (const flag of [undefined, 'false', '0', 'ture', '']) {
      const required = withEnv({ NODE_ENV: 'test', VERCEL_ENV: undefined, ...deployed, [FLAG]: flag }, () =>
        isEmailVerificationRequired(),
      );
      assert.equal(required, true, `${JSON.stringify(deployed)} with flag ${JSON.stringify(flag)} would auto-confirm`);
    }
  }
});

test('a deployed sign-up is told to check their email, never that the account is ready', () => {
  const msg = withEnv({ VERCEL_ENV: 'production', [FLAG]: undefined }, () => postSignupMessage());
  assert.match(msg, /Check your email/);
});

test('off a deployed build the flag still decides (local sign-up needs no inbox by default)', () => {
  assert.equal(withEnv({ NODE_ENV: 'test', VERCEL_ENV: undefined, [FLAG]: undefined }, isEmailVerificationRequired), false);
  assert.equal(withEnv({ NODE_ENV: 'development', VERCEL_ENV: undefined, [FLAG]: 'true' }, isEmailVerificationRequired), true);
});

test('every auto-confirm site is behind the gate, and a verification-required sign-up is not sent to sign in', () => {
  const signup = readFileSync(join(process.cwd(), 'app/signup/actions.ts'), 'utf8');
  assert.match(signup, /isEmailVerificationRequired\(\) \? \{\} : \{ email_confirm: true \}/, 'the draft-conversion door');
  assert.match(
    signup,
    /isEmailVerificationRequired\(\)\s*\?\s*Promise\.resolve\(null\)\s*:\s*admin\.auth\.admin\.updateUserById\(userId, \{ email_confirm: true \}\)/,
    'the main sign-up door',
  );
  assert.match(signup, /autoConfirmed = !isEmailVerificationRequired\(\) && updateResult\.status === 'fulfilled';/);
  const shop = readFileSync(join(process.cwd(), 'lib/open-shop-account.server.ts'), 'utf8');
  assert.match(shop, /mustConfirm \? Promise\.resolve\(null\) : admin\.auth\.admin\.updateUserById\(userId, \{ email_confirm: true \}\)/);
});

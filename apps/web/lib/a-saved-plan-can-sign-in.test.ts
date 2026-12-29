/**
 * a-saved-plan-can-sign-in.test.ts — a couple who planned first and then made an account can sign in to it (walk of
 * 29 Dec 2026). A deployed build confirms no address by itself, and "Secure my plan" makes its account through the
 * admin API, which sends no mail: she was told "Your account is ready" and could not sign in.
 *
 *   1 · that door sends the ordinary confirmation email, and says "ready" only where nothing has to be proven;
 *   2 · a send that failed is said, with a way to send it again;
 *   3 · a sign-in to an unproven address offers the link again — people already stuck included;
 *   4 · once the address is proven the account loses its "no account" mark, and only then;
 *   5 · an address that is not free: plain words, never "that address has an account".
 */
import { test } from 'node:test';
import Module from 'node:module';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from './strip-comments';
import { CONFIRM_LINK_WORDS } from './dead-link-words';
import { humanAuthError } from './human-auth-error';

const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));

const signup = read('app/signup/actions.ts');
const convert = signup.slice(signup.indexOf('if (existingUser?.is_anonymous)'), signup.indexOf('await supabase.auth.signUp('));

test('1 · the plan-first door sends the confirmation email wherever an address must be proven', () => {
  assert.ok(convert.length > 0, 'the plan-first door is gone');
  assert.match(convert, /const mustConfirm = isEmailVerificationRequired\(\);/);
  assert.match(convert, /mustConfirm\s*\? await supabase\.auth\.resend\(\{\s*type: 'signup',\s*email,/, 'no confirmation email is sent');
  // The email words are picked by the same key as an ordinary sign-up's.
  assert.match(convert, /user_metadata: \{ account_type: 'customer', signup_door: 'couple' \}/);
  // "Ready" and "sign in any time" are only said when nothing has to be proven.
  assert.match(convert, /mustConfirm\s*\? `\/login\?check_email=[\s\S]*: `\/login\?ready=/, 'told "ready" while the account cannot sign in');
  assert.match(convert, /if \(!mustConfirm\) void sendEmail\(/);
});

test('2 · an email that did not go out is said, with a way to send it again', () => {
  assert.match(convert, /linkError \? `&\$\{LINK_EXPIRED_PARAM\}=\$\{LINK_UNSENT_VALUE\}` : ''/);
  const card = read('app/login/_components/sign-in-card.tsx');
  assert.match(card, /linkUnsent \? CONFIRM_LINK_WORDS\.unsent/);
  assert.match(read('app/login/_components/login-data.ts'), /linkUnsent: Boolean\(justSignedUpEmail\) && params\.link === LINK_UNSENT_VALUE/);
});

test('3 · a sign-in to an address nobody has proven offers the link again, through the one limited send', () => {
  assert.equal(humanAuthError('Email not confirmed'), CONFIRM_LINK_WORDS.open);
  const card = read('app/login/_components/sign-in-card.tsx');
  assert.match(card, /const confirmFirst = shownError === CONFIRM_LINK_WORDS\.open;/);
  assert.match(card, /const sendAgain = linkUnsent \|\| confirmFirst \|\| Boolean\(justSignedUpEmail && !shownError\);/);
  const form = card.slice(card.indexOf('{sendAgain || (linkExpired'), card.indexOf('{shownError && !confirmFirst'));
  assert.match(form, /<form\s+action=\{sendRelink\}/);
  assert.match(form, /name="intent" value="relink"/);
  assert.match(form, /sendAgain \? CONFIRM_LINK_WORDS\.button : DEAD_LINK_WORDS\.button/);
});

test('4 · a proven address makes it a full account; an unproven one is never touched', async () => {
  type Load = (request: string, ...rest: unknown[]) => unknown;
  const loader = Module as unknown as { _load: Load };
  const load = loader._load;
  loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
    return request === 'server-only' ? {} : load.call(this, request, ...rest);
  };
  const { settleProvenDraft } = await import('./settle-proven-draft.server').finally(() => (loader._load = load));
  const run = async (user: Record<string, unknown> | null, error: { message: string } | null = null) => {
    const calls: unknown[] = [];
    const admin = () => ({ auth: { admin: { updateUserById: async (...a: unknown[]) => (calls.push(a), { error }) } } }) as unknown as SupabaseClient;
    let refreshed = 0;
    const own = { auth: { refreshSession: async () => (refreshed += 1, {}) } } as unknown as SupabaseClient;
    return { said: await settleProvenDraft(own, user as never, admin), calls, refreshed };
  };
  const proven = { id: 'u1', email: 'a@b.test', is_anonymous: true, email_confirmed_at: '2026-12-29' };
  assert.deepEqual(await run(proven), { said: 'settled', calls: [['u1', { email: 'a@b.test', email_confirm: true }]], refreshed: 1 });
  for (const other of [{ ...proven, email_confirmed_at: null }, { ...proven, email: '' }, { ...proven, is_anonymous: false }, null]) {
    assert.deepEqual(await run(other), { said: 'nothing', calls: [], refreshed: 0 }, JSON.stringify(other));
  }
  assert.equal((await run(proven, { message: 'no' })).said, 'failed');
  // Both ways in: the email's link (sign-up, new link, forgotten password) and the password.
  assert.match(read('app/auth/confirm/route.ts'), /verifyOtp\([\s\S]*await settleProvenDraft\(supabase, proven\.user\);/);
  assert.match(read('app/login/actions.ts'), /signInWithPassword\([\s\S]*await settleProvenDraft\(supabase, signedIn\.user\);/);
});

test('5 · an address that is not free leaves the plan where it is, and never says who holds it', () => {
  assert.match(convert, /taken \? 'email_not_free' : convertError\.message/);
  const words = /email_not_free:\s*'([^']+)'/.exec(read('app/signup/page.tsx'))?.[1] ?? '';
  assert.match(words, /Your plan is still open on this phone/);
  assert.match(words, /If you already have an account/, 'it states that the address has an account');
});

test('6 · Home waits for the email instead of asking for one again', () => {
  assert.match(read('app/dashboard/layout.tsx'), /<SecureAccountBanner waitingFor=\{user\.email \|\| null\} \/>/);
  assert.match(read('app/dashboard/_components/secure-account-banner.tsx'), /title="Open the link we emailed you"/);
});

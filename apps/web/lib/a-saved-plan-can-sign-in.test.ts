/**
 * a-saved-plan-can-sign-in.test.ts — a couple who planned first gets an account they can sign in to, and never loses
 * sight of the plan on the way (walk of 29 Dec 2026). "Secure my plan" set a password (which ends every open session:
 * the plan closed on her own phone), mailed nothing, and said "Your account is ready".
 *
 *   1 · the email first: it only waits, the plan stays open, and only the link is mailed to it — a mistyped one is
 *       simply sent again to the right one, and a mail that did not go out is said;
 *   2 · opening the link changes nothing; one press does, once, and only the newest link;
 *   3 · "This isn't mine" forgets the address and touches nothing else;
 *   4 · pressed on another device the earlier phone is signed out: nobody shares an account through a typing mistake;
 *   5 · an address with an account: the same on the screen, the truth in the mail, nothing moved;
 *   6 · the 30-day clean-up never takes a plan whose account holds an address, or that somebody else hosts too;
 *   7 · people already stuck: "Send the link again" and "Forgot password?" both end in a full account.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from './strip-comments';
import { CONFIRM_LINK_WORDS } from './dead-link-words';
import { humanAuthError } from './human-auth-error';
import { pendingPlanOf, planLinkLive, PENDING_PLAN_KEY } from './pending-plan';

const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));

type Load = (request: string, ...rest: unknown[]) => unknown;
const loader = Module as unknown as { _load: Load };
async function serverModule<T>(load: () => Promise<T>): Promise<T> {
  const was = loader._load;
  loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
    return request === 'server-only' ? {} : was.call(this, request, ...rest);
  };
  process.env.GUEST_SESSION_SECRET ??= 'a-test-secret-that-is-long-enough-000000';
  try {
    return await load();
  } finally {
    loader._load = was;
  }
}
const plans = () => serverModule(() => import('./pending-plan.server'));

type Account = { id: string; email: string; is_anonymous: boolean; email_confirmed_at: string | null; app_metadata: Record<string, unknown>; user_metadata: Record<string, unknown> };
/** The sign-in service and the one table the step writes, in memory. Clearing the mark needs address AND proof, as the real one. */
function world(accounts: Account[]) {
  const rows = new Map(accounts.map((a) => [a.id, { user_id: a.id, email: a.is_anonymous ? `anon+${a.id}@anon.setnayan.local` : a.email }]));
  const mails: { to: string; subject: string; text: string }[] = [];
  const calls: Record<string, unknown>[] = [];
  const admin = {
    auth: {
      admin: {
        getUserById: async (id: string) => ({ data: { user: structuredClone(accounts.find((a) => a.id === id)) ?? null } }),
        updateUserById: async (id: string, p: Record<string, unknown>) => {
          calls.push(p);
          const a = accounts.find((x) => x.id === id)!;
          if (p.app_metadata) a.app_metadata = { ...a.app_metadata, ...(p.app_metadata as object) };
          if (p.user_metadata) a.user_metadata = { ...a.user_metadata, ...(p.user_metadata as object) };
          if (p.email) a.email = p.email as string;
          if (p.email && p.email_confirm) Object.assign(a, { is_anonymous: false, email_confirmed_at: 'now' });
          return { error: null };
        },
        generateLink: async () => ({ data: { properties: { hashed_token: 'h' } } }),
      },
    },
    from: () => {
      let email = '';
      let not = '';
      let patch: Record<string, string> | null = null;
      const q = {
        select: () => q, limit: async () => ({ data: [...rows.values()].filter((r) => r.email.toLowerCase() === email && r.user_id !== not) }),
        ilike: (_: string, v: string) => ((email = v.replace(/\\/g, '').toLowerCase()), q), neq: (_: string, v: string) => ((not = v), q),
        update: (p: Record<string, string>) => ((patch = p), q),
        eq: (_: string, id: string) => (Object.assign(rows.get(id)!, patch), q),
        then: (ok: (v: unknown) => void) => ok({ error: null }),
      };
      return q;
    },
  } as unknown as SupabaseClient;
  const browser = (uid: string | null) => {
    const seen = { refreshed: 0, signedIn: 0 };
    const own = { auth: { getUser: async () => ({ data: { user: uid ? { id: uid } : null } }), refreshSession: async () => (seen.refreshed++, { error: null }), verifyOtp: async () => (seen.signedIn++, { error: null }) } } as unknown as SupabaseClient;
    return { own, seen };
  };
  const send = async (m: { to: string; subject: string; text: string }) => (mails.push(m), { ok: true as const });
  return { admin, browser, mails, calls, rows, send: send as never };
}
const draft = (): Account => ({ id: '11111111-1111-4111-8111-111111111111', email: '', is_anonymous: true, email_confirmed_at: null, app_metadata: {}, user_metadata: {} });
const linkIn = (text: string) => decodeURIComponent(/plan=(\S+)/.exec(text)![1]!);

test('1 · the address only waits, the plan stays open, and a mistyped one is sent again to the right one', async () => {
  const { askPlanEmail, readPlanLink } = await plans();
  const me = draft();
  const w = world([me]);
  assert.deepEqual(await askPlanEmail(w.admin, { userId: me.id, email: 'typo@b.test', next: '/dashboard/e1' }, w.send), { sent: true });
  // Not the account's address, not held against anybody else, and nothing that ends a session (a password, an address).
  assert.equal(me.email, '');
  assert.equal(me.is_anonymous, true);
  assert.match(w.rows.get(me.id)!.email, /@anon\.setnayan\.local$/);
  assert.deepEqual(w.calls.map((c) => Object.keys(c)), [['app_metadata']]);
  assert.equal(pendingPlanOf(me)!.email, 'typo@b.test');
  const wrong = linkIn(w.mails[0]!.text);
  await askPlanEmail(w.admin, { userId: me.id, email: 'right@b.test', next: '/dashboard/e1' }, w.send);
  assert.equal(await readPlanLink(w.admin, wrong), null, 'the link sent to the mistyped address still works');
  assert.equal((await readPlanLink(w.admin, linkIn(w.mails[1]!.text)))!.pending.email, 'right@b.test');
  const failed = (async () => ({ ok: false as const, reason: 'x' })) as never;
  assert.deepEqual(await askPlanEmail(w.admin, { userId: me.id, email: 'right@b.test', next: '/' }, failed), { sent: false });
  assert.equal(me.is_anonymous, true);

  const signup = read('app/signup/actions.ts');
  const first = signup.slice(signup.indexOf('if (emailFirst && existingUser)'), signup.indexOf('const appUrl = siteOrigin();'));
  assert.match(signup, /const emailFirst = Boolean\(existingUser\?\.is_anonymous\) && isEmailVerificationRequired\(\);/);
  assert.match(first, /verifyTurnstileToken\([\s\S]*rateLimit\(`planlink:email:[\s\S]*rateLimit\(`planlink:ip:/, 'the send lost its limits');
  assert.match(first, /terms_accepted_at: new Date\(\)\.toISOString\(\),\s*terms_version: TERMS_VERSION/, 'the agreement and its date are not kept');
  assert.match(first, /if \(!sent\) return redirect\(signupRetryPath\('link_not_sent'/);
  assert.match(first, /next\.startsWith\('\/dashboard'\) \? next/, 'she is taken away from her plan');
  assert.doesNotMatch(first, /password|signOut|updateUserById/, 'something here ends the session of the phone the plan is open on');
  assert.match(read('app/signup/page.tsx'), /link_not_sent: 'The email did not go out\. Your plan is still open here\./);
  assert.match(read('app/dashboard/layout.tsx'), /waitingFor=\{pendingPlanOf\(user\)\?\.email \?\? null\} until=\{draftDeletesOn\(user\.created_at\)\.toISOString\(\)\}/);
});

test('2 · opening the link changes nothing; one press makes the account, once', async () => {
  const { askPlanEmail, confirmPlanLink, readPlanLink } = await plans();
  const me = draft();
  const w = world([me]);
  await askPlanEmail(w.admin, { userId: me.id, email: 'a@b.test', next: '/dashboard/e1' }, w.send);
  const link = linkIn(w.mails[0]!.text);
  const before = structuredClone(me);
  await readPlanLink(w.admin, link);
  assert.deepEqual(me, before, 'opening the link changed the account');
  assert.match(read('app/signup/page.tsx'), /if \(params\.plan\) return <PlanLinkCard/);
  const card = read('app/signup/plan-link-card.tsx');
  assert.doesNotMatch(card, /confirmPlanLink|refusePlanLink|updateUserById/, 'the page itself confirms');

  const phone = w.browser(me.id);
  const ended: string[] = [];
  const done = await confirmPlanLink(w.admin, phone.own, link, async (id) => (ended.push(id), { ok: true }));
  assert.equal(done.state, 'saved');
  assert.deepEqual([me.email, me.is_anonymous, me.user_metadata.needs_password], ['a@b.test', false, true]);
  assert.equal(w.rows.get(me.id)!.email, 'a@b.test');
  assert.deepEqual([ended, phone.seen.refreshed], [[], 1], 'the phone the plan is open on was signed out');
  assert.equal((await confirmPlanLink(w.admin, phone.own, link, async () => ({ ok: true }))).state, 'gone', 'the link works twice');
  // A day later, and anything that is not such a link.
  const old = { ...pendingPlanOf({ app_metadata: { [PENDING_PLAN_KEY]: { email: 'a@b.test', nonce: 'n', at: '2026-12-01T00:00:00Z', next: '/' } } })! };
  assert.equal(planLinkLive(old, Date.parse('2026-12-01T23:59:00Z')), true);
  assert.equal(planLinkLive(old, Date.parse('2026-12-02T00:01:00Z')), false);
  assert.equal(await readPlanLink(w.admin, 'not-a-link'), null);
});

test('3 · "This isn’t mine" forgets the address and nothing else', async () => {
  const { askPlanEmail, readPlanLink, refusePlanLink } = await plans();
  const me = draft();
  const w = world([me]);
  await askPlanEmail(w.admin, { userId: me.id, email: 'stranger@b.test', next: '/dashboard/e1' }, w.send);
  const link = linkIn(w.mails[0]!.text);
  await refusePlanLink(w.admin, link);
  assert.equal(pendingPlanOf(me), null);
  assert.deepEqual([me.email, me.is_anonymous], ['', true]);
  assert.equal(await readPlanLink(w.admin, link), null);
});

test('4 · pressed on another device, the earlier phone is signed out before anybody is signed in here', async () => {
  const { askPlanEmail, confirmPlanLink } = await plans();
  for (const other of [null, '99999999-9999-4999-8999-999999999999']) {
    const me = draft();
    const w = world([me]);
    await askPlanEmail(w.admin, { userId: me.id, email: 'a@b.test', next: '/dashboard/e1' }, w.send);
    const link = linkIn(w.mails[0]!.text);
    const laptop = w.browser(other);
    const order: string[] = [];
    const done = await confirmPlanLink(w.admin, laptop.own, link, async (id) => (order.push(id, String(laptop.seen.signedIn)), { ok: true }));
    assert.deepEqual([done.state, order, laptop.seen.signedIn], ['saved', [me.id, '0'], 1]);
  }
  const me = draft();
  const w = world([me]);
  await askPlanEmail(w.admin, { userId: me.id, email: 'a@b.test', next: '/dashboard/e1' }, w.send);
  const laptop = w.browser(null);
  const done = await confirmPlanLink(w.admin, laptop.own, linkIn(w.mails[0]!.text), async () => ({ ok: false }));
  assert.deepEqual([done.state, done.state === 'saved' && done.signedIn, laptop.seen.signedIn], ['saved', false, 0], 'two people share the account');
});

test('5 · an address with an account: the same answer on the screen, the truth in the mail, nothing moved', async () => {
  const { askPlanEmail } = await plans();
  const me = draft();
  const w = world([me, { ...draft(), id: '22222222-2222-4222-8222-222222222222', email: 'Held@b.test', is_anonymous: false }]);
  assert.deepEqual(await askPlanEmail(w.admin, { userId: me.id, email: 'held@b.test', next: '/dashboard/e1' }, w.send), { sent: true });
  assert.equal(pendingPlanOf(me)!.email, 'held@b.test', 'the screen would differ');
  assert.equal(w.mails[0]!.subject, 'You already have a Setnayan account');
  assert.doesNotMatch(w.mails[0]!.text, /plan=/, 'the mail carries a link that would make a second account');
  assert.deepEqual([me.email, me.is_anonymous], ['', true]);
});

test('6 · the clean-up leaves a plan whose account holds an address, a fresh link, or another host', () => {
  const sweep = read('lib/anon-draft-sweep.ts');
  const loop = sweep.slice(sweep.indexOf('for (const row of rows)'), sweep.indexOf("rpc('sweep_delete_abandoned_events'"));
  assert.match(loop, /is_anonymous !== true\) \{[\s\S]*?continue;\s*\}\s*if \(got\.user\.email \|\| planLinkLive\(pendingPlanOf\(got\.user\), Date\.now\(\)\)\) \{\s*await markSkipped\(uid\);\s*continue;/);
  assert.match(loop, /\.in\('event_id', eventIds\)\s*\.eq\('member_type', 'couple'\)\s*\.neq\('user_id', uid\)[\s\S]*?if \(othersErr \|\| \(others \?\? \[\]\)\.length > 0\) \{\s*await markSkipped\(uid\);\s*continue;/);
});

test('7 · people already stuck: the link again and the forgotten password both end in a full account', async () => {
  assert.equal(humanAuthError('Email not confirmed'), CONFIRM_LINK_WORDS.open);
  const card = read('app/login/_components/sign-in-card.tsx');
  assert.match(card, /const confirmFirst = shownError === CONFIRM_LINK_WORDS\.open;/);
  const form = card.slice(card.indexOf('{sendAgain || (linkExpired'), card.indexOf('{shownError && !confirmFirst'));
  assert.match(form, /<form\s+action=\{sendRelink\}/);
  assert.match(form, /name="intent" value="relink"/);
  assert.match(form, /sendAgain \? CONFIRM_LINK_WORDS\.button : DEAD_LINK_WORDS\.button/);

  const { settleProvenDraft } = await serverModule(() => import('./settle-proven-draft.server'));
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
  assert.match(read('app/auth/confirm/route.ts'), /verifyOtp\([\s\S]*await settleProvenDraft\(supabase, proven\.user\);/);
  assert.match(read('app/login/actions.ts'), /signInWithPassword\([\s\S]*await settleProvenDraft\(supabase, signedIn\.user\);/);
});

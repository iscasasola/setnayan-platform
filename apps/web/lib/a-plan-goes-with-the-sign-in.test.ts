/**
 * a-plan-goes-with-the-sign-in.test.ts — "Secure my plan" with an account the person already has, or with Google / Apple:
 * the plan goes to that account, and nothing else ever does (30 Dec 2026). The move itself: tests/db/a-saved-plan-moves.
 *
 *   1 · the note names the plan open HERE, read by the server, and is spent by the next sign-in;
 *   2 · nothing goes along: no note, a changed or expired one, a shared phone where somebody else's session is now, a
 *       real account in this browser, a second use;
 *   3 · a move that fails gives the plan's own session back, cookie by cookie, and says why; one that works ends the
 *       emptied account's sessions;
 *   4 · only "Secure my plan" starts it; any other Google / Apple start and a sign-out throw the note away;
 *   5 · the pages say it before and after, and the phone and desktop apps say why Google and Apple are not there.
 *
 * Google and Apple themselves can't be pressed in a test: their start and return are read here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SignJWT } from 'jose';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from './strip-comments';
import { planSavedHref } from './pending-plan';

const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));
type Load = (request: string, ...rest: unknown[]) => unknown;
const loader = Module as unknown as { _load: Load };
async function carry() {
  const was = loader._load;
  loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
    return request === 'server-only' ? {} : was.call(this, request, ...rest);
  };
  process.env.GUEST_SESSION_SECRET ??= 'a-test-secret-that-is-long-enough-000000';
  try {
    return await import('./carry-my-plan.server');
  } finally {
    loader._load = was;
  }
}
const PLAN = '11111111-1111-4111-8111-111111111111';
const jarOf = (start: Record<string, string>) => {
  const m = new Map(Object.entries(start));
  return {
    m,
    get: (n: string) => (m.has(n) ? { name: n, value: m.get(n)! } : undefined),
    getAll: () => [...m].map(([name, value]) => ({ name, value })),
    set: (n: string, v: string, o?: { maxAge?: number }) => void (o?.maxAge === 0 ? m.delete(n) : m.set(n, v)),
  } as never as Parameters<Awaited<ReturnType<typeof carry>>['noteCarry']>[1] & { m: Map<string, string> };
};
type Who = { id: string; is_anonymous: boolean; email?: string } | null;
/** This browser: `who` is whoever its session belongs to right now. */
const browser = (who: Who) => {
  const b = { who, signedOut: [] as unknown[], client: null as unknown as SupabaseClient };
  b.client = { auth: { getUser: async () => ({ data: { user: b.who } }), signOut: async (o: unknown) => (b.signedOut.push(o), {}) } } as unknown as SupabaseClient;
  return b;
};
const db = (message: string | null) => {
  const calls: unknown[] = [];
  return { calls, admin: () => ({ rpc: async (f: string, a: unknown) => (calls.push([f, a]), { error: message ? { message } : null }) }) as unknown as SupabaseClient };
};
const plan: Who = { id: PLAN, is_anonymous: true, email: '' };

test('1 · the note is the server’s own reading, and one sign-in spends it', async () => {
  const c = await carry();
  const jar = jarOf({ 'sb-x-auth-token': 'plan-session' });
  const b = browser(plan);
  assert.equal(await c.noteCarry(b.client, jar), true);
  assert.ok(jar.m.get(c.CARRY_COOKIE));
  assert.deepEqual(await c.holdPlan(b.client, jar), { userId: PLAN, session: [{ name: 'sb-x-auth-token', value: 'plan-session' }] });
  assert.equal(jar.m.has(c.CARRY_COOKIE), false, 'the note outlives its sign-in');
  assert.equal(await c.holdPlan(b.client, jar), null, 'used twice');
  const src = read('lib/carry-my-plan.server.ts');
  assert.match(src, /c\.set\(CARRY_COOKIE, token, \{ httpOnly: true, sameSite: 'lax', secure: process\.env\.NODE_ENV === 'production', path: '\/', maxAge: MAX_AGE_S \}\)/);
  assert.match(src, /const MAX_AGE_S = 15 \* 60;/);
});

test('2 · nothing goes along unless the plan is still the one open here', async () => {
  const c = await carry();
  // Not a plan without an account: no note at all.
  for (const who of [null, { id: 'u', is_anonymous: false, email: 'a@b.test' }, { id: 'u', is_anonymous: true, email: 'stuck@b.test' }] as Who[]) {
    const jar = jarOf({ [c.CARRY_COOKIE]: 'old' });
    assert.equal(await c.noteCarry(browser(who).client, jar), false);
    assert.equal(jar.m.has(c.CARRY_COOKIE), false);
  }
  // A shared phone: noted for one plan, and by the time of the sign-in somebody else's session is here.
  for (const next of [null, { id: '22222222-2222-4222-8222-222222222222', is_anonymous: true, email: '' }, { id: PLAN, is_anonymous: false, email: 'a@b.test' }] as Who[]) {
    const jar = jarOf({});
    const b = browser(plan);
    await c.noteCarry(b.client, jar);
    b.who = next;
    assert.equal(await c.holdPlan(b.client, jar), null);
    assert.equal(jar.m.has(c.CARRY_COOKIE), false, 'spent all the same');
  }
  // Expired, changed, signed for something else.
  const key = new TextEncoder().encode(process.env.GUEST_SESSION_SECRET);
  const sign = (p: Record<string, unknown>, exp: number) => new SignJWT(p).setProtectedHeader({ alg: 'HS256' }).setExpirationTime(exp).sign(key);
  const now = Math.floor(Date.now() / 1000);
  const good = await sign({ purpose: 'carry_plan', uid: PLAN }, now + 60);
  assert.ok(await c.holdPlan(browser(plan).client, jarOf({ [c.CARRY_COOKIE]: good })), 'this check would pass on anything');
  for (const bad of [await sign({ purpose: 'carry_plan', uid: PLAN }, now - 60), await sign({ purpose: 'plan_email', uid: PLAN }, now + 60), `${good.slice(0, -4)}AAAA`, PLAN]) {
    assert.equal(await c.holdPlan(browser(plan).client, jarOf({ [c.CARRY_COOKIE]: bad })), null);
  }
});

test('3 · a move that fails gives the plan back; one that works ends the emptied account', async () => {
  const c = await carry();
  const held = { userId: PLAN, session: [{ name: 'sb-x-auth-token.0', value: 'p0' }, { name: 'sb-x-auth-token.1', value: 'p1' }] };
  for (const [message, why] of [['plan_has_money', 'plan_has_money'], ['plan_seat_taken', 'plan_seat_taken'], ['fetch failed', 'plan_not_moved'], ['plan_no_such_account', 'plan_not_moved']] as const) {
    const jar = jarOf({ 'sb-x-auth-token.0': 'n0', 'sb-x-auth-token.1': 'n1', 'sb-x-auth-token.2': 'n2', other: 'kept' });
    const b = browser({ id: 'to', is_anonymous: false, email: 'a@b.test' });
    const ended: string[] = [];
    assert.deepEqual(await c.deliverPlan(held, 'to', b.client, async (id) => ended.push(id), jar, db(message).admin), { ok: false, why });
    assert.deepEqual(Object.fromEntries(jar.m), { 'sb-x-auth-token.0': 'p0', 'sb-x-auth-token.1': 'p1', other: 'kept' }, 'the plan’s session is not what it was');
    assert.deepEqual([b.signedOut, ended], [[{ scope: 'local' }], []], 'the new session stays behind, or the plan’s own was ended');
    assert.match(c.CARRY_REFUSALS[why], /still open here/);
  }
  for (const k of ['plan_has_money', 'plan_seat_taken'] as const) assert.match(c.CARRY_REFUSALS[k], /Use an email that has no account yet, and everything stays as it is\.$/);
  const jar = jarOf({ 'sb-x-auth-token.0': 'n0' });
  const b = browser({ id: 'to', is_anonymous: false, email: 'a@b.test' });
  const ended: string[] = [];
  const d = db(null);
  assert.deepEqual(await c.deliverPlan(held, 'to', b.client, async (id) => ended.push(id), jar, d.admin), { ok: true });
  assert.deepEqual(d.calls, [['move_my_saved_plan', { p_from: PLAN, p_to: 'to' }]]);
  assert.deepEqual([ended, b.signedOut, jar.m.get('sb-x-auth-token.0')], [[PLAN], [], 'n0']);
});

test('4 · only "Secure my plan" starts it, on every way in', () => {
  const login = read('app/login/actions.ts');
  assert.match(login, /const held = formData\.get\(CARRY_FIELD\) === '1' \? await holdPlan\(supabase\) : null;[\s\S]*signInWithPassword\(/);
  assert.match(login, /if \(held && signedIn\.user\) \{\s*const carried = await deliverPlan\(held, signedIn\.user\.id, supabase, revokeAllSessions\);\s*if \(!carried\.ok\) return \{ ok: false, error: CARRY_REFUSALS\[carried\.why\]/);
  assert.match(login, /if \(error\) \{\s*if \(held\) await noteCarry\(supabase\);/, 'a mistyped password loses the plan');
  assert.match(read('app/auth/oauth-actions.ts'), /if \(formData\.get\(CARRY_FIELD\) === '1'\) await noteCarry\(supabase\);\s*else await dropCarry\(\);[\s\S]*signInWithOAuth\(/);
  const back = read('app/auth/callback/route.ts');
  assert.match(back, /const held = await holdPlan\(await createClient\(\)\);[\s\S]*exchangeCodeForSession\(code\)[\s\S]*if \(held && data\.user\) \{\s*const carried = await deliverPlan\(held, data\.user\.id, supabase, revokeAllSessions\);\s*if \(!carried\.ok\) \{\s*return forgetProvider\(NextResponse\.redirect\(new URL\(`\/signup\?error=\$\{carried\.why\}/);
  assert.match(read('app/auth/sign-out/route.ts'), /signOut\(\{ scope: 'local' \}\);\s*await dropCarry\(\);/);
  assert.match(read('app/signup/actions.ts'), /if \(planAnswer === 'carry'\) \{\s*const carry = await noteCarry\(await createClient\(\)\);/);
});

test('5 · it is said before and after, and where it can’t be done', () => {
  const page = read('app/signup/page.tsx');
  assert.match(page, /\{planName\}<\/span> goes to the account you continue with\./);
  assert.match(page, /<OAuthButtonRow next=\{next\} withAccountType defaultAccountType=\{accountType\} carry=\{emailFirst\} \/>/);
  assert.match(page, /const appHidesOAuth = gate\.show && emailFirst && \(gate\.desktop \|\| gate\.native\);\s*const showOAuth = gate\.show && !appHidesOAuth;/);
  assert.match(page, /appHidesOAuth \? ' Google and Apple can’t take it along in this app, so use your email here\.'/);
  assert.match(page, /\.\.\.CARRY_REFUSALS,/);
  assert.match(read('app/_components/oauth-button-row.tsx'), /\{carry \? <input type="hidden" name="carry" value="1" \/> : null\}/);
  const card = read('app/login/_components/sign-in-card.tsx');
  assert.match(card, /\{carrying\}<\/span> goes to the account you sign in to\./);
  assert.match(card, /\{carrying \? <input type="hidden" name="carry" value="1" \/> : null\}/);
  assert.match(read('app/login/_components/login-data.ts'), /const showOAuth = gate\.show && !carrying;/);
  assert.equal(planSavedHref('/dashboard/e1?a=1'), '/dashboard/e1?a=1&plan_saved=1');
  assert.equal(planSavedHref('/'), '/');
  assert.match(read('app/dashboard/_components/secure-account-banner.tsx'), /`Your plan is saved to \$\{email\}`/);
});

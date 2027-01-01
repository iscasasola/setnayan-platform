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
import { routes } from './routes';
import { CONFIRM_LINK_WORDS } from './dead-link-words';
import { humanAuthError } from './human-auth-error';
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
  return { calls, admin: () => ({ rpc: async (f: string, a: unknown) => (calls.push([f, a]), { data: message ? null : { moved: ['e1'], already_there: 0 }, error: message ? { message } : null }) }) as unknown as SupabaseClient };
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
  assert.deepEqual(await c.deliverPlan(held, 'to', b.client, async (id) => ended.push(id), jar, d.admin), { ok: true, eventId: 'e1' });
  assert.deepEqual(d.calls, [['move_my_saved_plan', { p_from: PLAN, p_to: 'to' }]]);
  assert.deepEqual([ended, b.signedOut, jar.m.get('sb-x-auth-token.0')], [[PLAN], [], 'n0']);
});

test('3b · an answer that never came is asked for once more; a named refusal is not', async () => {
  const c = await carry();
  const held = { userId: PLAN, session: [{ name: 'sb-x-auth-token', value: 'p' }] };
  /** One answer per call: null = moved, a string = refused with it, an Error = the connection was lost. */
  const run = async (answers: (null | string | Error)[]) => {
    const jar = jarOf({ 'sb-x-auth-token': 'new' });
    const b = browser({ id: 'to', is_anonymous: false, email: 'a@b.test' });
    let calls = 0;
    const ended: string[] = [];
    const admin = () =>
      ({
        rpc: async () => {
          const a = answers[calls++];
          if (a instanceof Error) throw a;
          return { error: a == null ? null : { message: a } };
        },
      }) as unknown as SupabaseClient;
    return { r: await c.deliverPlan(held, 'to', b.client, async (id) => ended.push(id), jar, admin), calls, ended, session: jar.m.get('sb-x-auth-token') };
  };
  // The first call moved it and its answer was lost: the second says so, and she lands in the account with the plan.
  for (const lost of [new Error('fetch failed'), 'canceling statement due to statement timeout'])
    assert.deepEqual(await run([lost, null]), { r: { ok: true, eventId: null }, calls: 2, ended: [PLAN], session: 'new' });
  assert.deepEqual(await run([new Error('fetch failed'), new Error('fetch failed')]), { r: { ok: false, why: 'plan_not_moved' }, calls: 2, ended: [], session: 'p' });
  for (const named of ['plan_has_money', 'plan_seat_taken', 'plan_no_such_account', 'plan_not_a_saved_plan']) assert.equal((await run([named])).calls, 1);
  // An old session that can't be ended is no reason to say the plan did not move.
  const b = browser({ id: 'to', is_anonymous: false, email: 'a@b.test' });
  assert.deepEqual(await c.deliverPlan(held, 'to', b.client, async () => Promise.reject(new Error('x')), jarOf({}), db(null).admin), { ok: true, eventId: 'e1' });
});

test('3c · why a plan stays is said only after the account’s own sign-in worked, and names nobody', async () => {
  const { CARRY_REFUSALS } = await carry();
  for (const words of Object.values(CARRY_REFUSALS)) assert.doesNotMatch(words, /@|\$\{|has an account|owner|host/i);
  const login = read('app/login/actions.ts');
  // A wrong password has answered, in the sentence everybody gets, before the plan is looked at.
  const wrong = login.slice(login.indexOf('  if (error) {'), login.indexOf('await deliverPlan('));
  assert.match(wrong, /return \{\s*ok: false,\s*error: explained\.message,/);
  assert.doesNotMatch(wrong, /CARRY_REFUSALS|plan:/);
  const back = read('app/auth/callback/route.ts');
  assert.ok(back.indexOf('return failedSignIn(error.message') < back.indexOf('await deliverPlan('));
});

test('4 · only "Secure my plan" starts it, on every way in', () => {
  const login = read('app/login/actions.ts');
  assert.match(login, /const held = formData\.get\(CARRY_FIELD\) === '1' \? await holdPlan\(supabase\) : null;[\s\S]*signInWithPassword\(/);
  assert.match(login, /if \(held && signedIn\.user\) \{\s*const carried = await deliverPlan\(held, signedIn\.user\.id, supabase, revokeAllSessions\);\s*if \(!carried\.ok\) return \{ ok: false, error: CARRY_REFUSALS\[carried\.why\]/);
  // Said where the way out is (another email), not on the sign-in card, whose `?error=` prints only sentences it knows.
  assert.match(login, /if \(result\.plan\) return redirect\(`\/signup\?error=\$\{result\.plan\}&next=/);
  assert.match(login, /if \(error\) \{\s*if \(held\) await noteCarry\(supabase\);/, 'a mistyped password loses the plan');
  assert.match(read('app/auth/oauth-actions.ts'), /if \(formData\.get\(CARRY_FIELD\) === '1'\) await noteCarry\(supabase\);\s*else await dropCarry\(\);[\s\S]*signInWithOAuth\(/);
  const back = read('app/auth/callback/route.ts');
  assert.match(back, /const held = request\.cookies\.get\(CARRY_COOKIE\) \? await holdPlan\(await createClient\(\)\) : null;[\s\S]*exchangeCodeForSession\(code\)[\s\S]*if \(held && data\.user\) \{\s*const carried = await deliverPlan\(held, data\.user\.id, supabase, revokeAllSessions\);\s*if \(!carried\.ok\) \{\s*return forgetProvider\(NextResponse\.redirect\(new URL\(`\/signup\?error=\$\{carried\.why\}/);
  assert.match(read('app/auth/sign-out/route.ts'), /signOut\(\{ scope: 'local' \}\);\s*await dropCarry\(\);/);
  const press = read('app/signup/plan-answer.ts');
  assert.match(press, /export async function signInWithMyPlan\(formData: FormData\): Promise<never> \{\s*const carry = await noteCarry\(await createClient\(\)\);/);
  assert.match(read('app/signup/page.tsx'), /<form action=\{signInWithMyPlan\}/);
  // An account with two-step sign-in: the plan is moved, and the code step hands on the same address the plan is at.
  assert.match(login, /return \{ ok: true, destination: held \? planSavedHref\(destination, planEventId\) : resumed, secondStep \};/);
  assert.match(login, /if \(result\.secondStep\) return redirect\(routes\.loginCode\(result\.destination\)\);/);
  assert.match(read('app/login/code/code-step-card.tsx'), /planWaits=\{next\.includes\(`\$\{PLAN_SAVED_PARAM\}=1`\)\}/);
  assert.match(read('app/login/_components/code-step.tsx'), /\{planWaits \? <p[^>]*>\{W\.planWaits\}<\/p> : null\}/);
  assert.equal(routes.loginCode(planSavedHref('/dashboard/e1')), '/login/code?next=%2Fdashboard%2Fe1%3Fplan_saved%3D1');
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
  // It opens the plan that moved, never the list or the account's usual landing.
  for (const nowhere of ['/', '/dashboard', '/dashboard?hub=1']) assert.equal(planSavedHref(nowhere, 'e1'), '/dashboard/e1?plan_saved=1');
  assert.equal(planSavedHref('/dashboard/e1/guests', 'e1'), '/dashboard/e1/guests?plan_saved=1');
  // A page she came for wins: an invitation, a payment, another event.
  for (const named of ['/open-shop', '/join/e2/connect', '/pay/abc?x=1']) assert.equal(planSavedHref(named, 'e1'), named);
  for (const named of ['/dashboard/e2/orders', '/dashboard/profile', '/dashboard/create-event']) assert.equal(planSavedHref(named, 'e1'), `${named}?plan_saved=1`);
  const callback = read('app/auth/callback/route.ts');
  assert.match(callback, /planLanding = planSavedHref\(fallbackNext, carried\.eventId\);/);
  assert.match(callback, /if \(planLanding\) landing = landing === youHref\(fallbackNext\) \? youHref\(planLanding\) : planLanding;[\s\S]*new URL\(landing, url\.origin\)/);
  assert.match(read('app/dashboard/_components/secure-account-banner.tsx'), /`Your plan is saved to \$\{email\}`/);
});

test('a tour seen before the account is not shown again after it', async () => {
  const c = await carry();
  const b = browser({ id: 'to', is_anonymous: false, email: 'a@x.test' });
  const run = async (rows: { user_id: string; tour_seen_keys: string[] | null }[]) => {
    const written: unknown[] = [];
    const admin = () =>
      ({
        rpc: async () => ({ data: { moved: ['e1'] }, error: null }),
        from: () => ({ select: () => ({ in: async () => ({ data: rows, error: null }) }), update: (v: unknown) => ({ eq: async (_: string, id: string) => (written.push([id, v]), { error: null }) }) }),
      }) as unknown as SupabaseClient;
    assert.deepEqual(await c.deliverPlan({ userId: 'from', session: [] }, 'to', b.client, async () => undefined, jarOf({}), admin), { ok: true, eventId: 'e1' });
    return written;
  };
  assert.deepEqual(await run([{ user_id: 'from', tour_seen_keys: ['a', 'b'] }, { user_id: 'to', tour_seen_keys: ['b', 'c'] }]), [['to', { tour_seen_keys: ['b', 'c', 'a'] }]]);
  assert.deepEqual(await run([{ user_id: 'from', tour_seen_keys: ['b'] }, { user_id: 'to', tour_seen_keys: ['b', 'c'] }]), [], 'nothing new, nothing written');
  assert.deepEqual(await run([{ user_id: 'from', tour_seen_keys: ['b'] }]), [], 'an account that could not be read is left alone');
});

test('6 · every other page that signs in says there is an unsaved plan, and moves nothing', () => {
  const line = read('app/_components/auth/unsaved-plan-line.tsx');
  assert.match(line, /if \(!user\?\.is_anonymous \|\| user\.email\) return;/);
  assert.match(line, /\.eq\('user_id', user\.id\)\s*\.eq\('member_type', 'couple'\)/, 'a photo helper would be told of a plan');
  assert.match(line, /You have an unsaved plan here: <strong>\{plan\.name\}<\/strong>/);
  assert.match(line, /Save it first/);
  assert.doesNotMatch(line, /rpc\(|\.update\(|\.insert\(|signOut/);
  for (const page of ['app/login/_components/sign-in-card.tsx', 'app/forgot-password/page.tsx', 'app/open-shop/_components/taken-sign-in.tsx']) assert.match(read(page), /<UnsavedPlanLine className=/, page);
  // Every form that signs in is one of these, or the sign-up page, which IS "Secure my plan".
  const card = read('app/login/_components/sign-in-card.tsx');
  assert.match(card, /\{carrying \? \(\s*<p[\s\S]*?\) : \(\s*<>\s*<UnsavedPlanLine[^>]*\/>[\s{}]*PASSKEYS_ON && !desktopOAuth \? <FaceIdSignIn next=\{next\} \/> : null\}\s*<\/>\s*\)\}/);
  assert.equal(humanAuthError(CONFIRM_LINK_WORDS.elsewhere), CONFIRM_LINK_WORDS.elsewhere);
  // The carry card offers no way in that would leave the plan behind.
  assert.match(card, /const shownProvider: KnownProvider \| null = shownError \? \(carrying \? null :/);
  assert.match(card, /\{carrying \? null : \(\s*<Link href="\/forgot-password"/);
  assert.match(card, /carrying && errorMessage === CONFIRM_LINK_WORDS\.open \? CONFIRM_LINK_WORDS\.elsewhere : errorMessage/);
});

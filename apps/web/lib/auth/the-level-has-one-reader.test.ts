/**
 * 🔐 THE LEVEL HAS ONE READER (plan `build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md` § 3.2, § 8).
 *
 * "Is this session strong enough?" has exactly one answer in the app: `lib/auth/assurance.ts`. Only that file asks
 * Supabase for the assurance level (`getAuthenticatorAssuranceLevel`) or reads a session's `aal` / `amr` claims. A
 * second reader is a second answer to one question — the admin gate (PR 2) and the supplier money settings (PR 3)
 * would drift apart the first time one of them learnt about Face ID (Q4) and the other did not.
 *
 * And the one reader FAILS CLOSED (Hard rule 4): a factor list that could not be read is never "no factor" and never
 * strong — it is `factors: 'failed'`, and the sign-in owes its code step.
 *
 * Sabotage (must go red): read `session.aal` in any page; or make `readAssuranceWith` return `factors: 'read'` with
 * an empty list when `getUser` fails.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path, { join, relative } from 'node:path';
import { createRequire } from 'node:module';
import { stripComments } from '@/lib/strip-comments';

/* ── `server-only` shim (the shape of lib/a-booking-freezes-the-plan-it-agreed-to.test.ts) ── */
type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const nodeRequire = createRequire(import.meta.url);
const CjsModule = (nodeRequire('node:module') as { Module: CjsModuleCtor }).Module;
const SERVER_ONLY_STUB = path.join(process.cwd(), '__server_only_stub_assurance__.js');
{
  const stub = new CjsModule(SERVER_ONLY_STUB);
  stub.filename = SERVER_ONLY_STUB;
  stub.loaded = true;
  stub.exports = {};
  stub.paths = [];
  CjsModule._cache[SERVER_ONLY_STUB] = stub;
  const originalResolve = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return SERVER_ONLY_STUB;
    return originalResolve.call(this, request, ...rest);
  };
}

const WEB = join(__dirname, '..', '..');
const THE_READER = 'lib/auth/assurance.ts';

/** Reading the level, in any of the ways it can be read. */
const READS_THE_LEVEL: readonly RegExp[] = [
  /getAuthenticatorAssuranceLevel/,
  /currentAuthenticationMethods/,
  /\.aal\b/,
  /\[\s*['"`]aal['"`]\s*\]/,
  /['"`]aal['"`]\s*\]?\s*(?:===|!==|\?\?|\))/,
  /\bamr\b/,
];

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx|mts)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

const readsTheLevel = (src: string) => READS_THE_LEVEL.some((re) => re.test(src));

test('the matcher is not blind — each way of reading the level is caught', () => {
  for (const src of [
    'const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();',
    'if (payload.aal === "aal2") go();',
    "const level = claims['aal'];",
    'const strong = jwt.amr.some((m) => m.method === "totp");',
    'const m = data.currentAuthenticationMethods;',
  ]) {
    assert.equal(readsTheLevel(src), true, src);
  }
  // A type that NAMES a level is not a read of one.
  assert.equal(readsTheLevel("type AssuranceLevel = 'aal1' | 'aal2';"), false);
});

test('only lib/auth/assurance.ts reads aal / amr or asks Supabase for the level', () => {
  const files = ['app', 'lib', 'components'].flatMap((d) => sourceFiles(join(WEB, d)));
  assert.ok(files.length > 1000, `the walk is blind: only ${files.length} files`);
  const offenders = files
    .map((f) => relative(WEB, f))
    .filter((rel) => rel !== THE_READER && readsTheLevel(stripComments(readFileSync(join(WEB, rel), 'utf8'))));
  assert.deepEqual(offenders, [], `a second reader of the session's level: ${offenders.join(', ')} — use readAssurance()`);
  assert.ok(readsTheLevel(stripComments(readFileSync(join(WEB, THE_READER), 'utf8'))), 'the one reader no longer reads the level');
});

/* ── Behaviour, on a stubbed Supabase client ─────────────────────────────────────────────────────────────────── */

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (claims: Record<string, unknown>) => `${b64({ alg: 'HS256' })}.${b64(claims)}.sig`;
const TOTP = { id: 'f-totp', factor_type: 'totp', status: 'verified', friendly_name: 'Setnayan · bea@example.com', created_at: '2026-12-08T03:00:00Z' };
const CODES = { id: 'f-codes', factor_type: 'recovery_code', status: 'verified', created_at: '2026-12-08T03:01:00Z' };
const HALF = { id: 'f-half', factor_type: 'totp', status: 'unverified', created_at: '2026-12-08T02:00:00Z' };

type UserAnswer = { data: { user: unknown }; error: { status?: number; message: string } | null } | 'throw';
function client(token: string | null, answer: UserAnswer) {
  let askedWith: string | undefined;
  const c = {
    auth: {
      getSession: async () => ({ data: { session: token ? { access_token: token } : null }, error: null }),
      getUser: async (t?: string) => {
        askedWith = t;
        if (answer === 'throw') throw new Error('network down');
        return answer;
      },
    },
  };
  return { c: c as never, askedWith: () => askedWith };
}

const load = () => import('./assurance');

test('no session, or an anonymous account, is signed out — no step owed', async () => {
  const { readAssuranceWith, owesSecondStep } = await load();
  const none = await readAssuranceWith(client(null, { data: { user: null }, error: null }).c);
  assert.equal(none.signedIn, false);
  assert.equal(owesSecondStep(none), false);
  const anon = await readAssuranceWith(client(jwt({ aal: 'aal1' }), { data: { user: { is_anonymous: true, factors: [] } }, error: null }).c);
  assert.equal(anon.signedIn, false);
});

test('a failed factor read FAILS CLOSED: never strong, never "no factor", and the code step is owed', async () => {
  const { readAssuranceWith, isStrongSession, owesSecondStep } = await load();
  for (const answer of [{ data: { user: null }, error: { status: 500, message: 'boom' } }, 'throw'] as UserAnswer[]) {
    // Even a token that claims aal2: an unread account is not a strong one.
    const a = await readAssuranceWith(client(jwt({ aal: 'aal2' }), answer).c);
    assert.equal(a.factors, 'failed');
    assert.equal(a.signedIn, true);
    assert.equal(isStrongSession(a), false);
    assert.equal(owesSecondStep(a), true);
    assert.deepEqual(a.totp, []);
  }
});

test('the token Supabase is asked to vouch for is the one whose claims are read', async () => {
  const { readAssuranceWith } = await load();
  const token = jwt({ aal: 'aal1', amr: [{ method: 'password' }] });
  const s = client(token, { data: { user: { factors: [TOTP] } }, error: null });
  await readAssuranceWith(s.c);
  assert.equal(s.askedWith(), token);
  const passed = jwt({ aal: 'aal1' });
  const t = client(null, { data: { user: { factors: [] } }, error: null });
  await readAssuranceWith(t.c, passed);
  assert.equal(t.askedWith(), passed, 'a sign-in that hands its new token over is read with that token');
});

test('one step with an authenticator owes the code; two steps are strong; no authenticator owes nothing', async () => {
  const { readAssuranceWith, isStrongSession, owesSecondStep, secondStepOf } = await load();
  const owed = await readAssuranceWith(client(jwt({ aal: 'aal1' }), { data: { user: { factors: [HALF, CODES, TOTP] } }, error: null }).c);
  assert.equal(owed.level, 'aal1');
  assert.equal(owed.next, 'aal2');
  assert.equal(owesSecondStep(owed), true);
  assert.equal(isStrongSession(owed), false);
  assert.deepEqual(secondStepOf(owed), { factorId: 'f-totp', hasBackupCodes: true });
  assert.deepEqual(owed.totp.map((f) => f.id), ['f-totp'], 'a half-finished enrolment is not an authenticator');

  const strong = await readAssuranceWith(client(jwt({ aal: 'aal2' }), { data: { user: { factors: [TOTP] } }, error: null }).c);
  assert.equal(isStrongSession(strong), true);
  assert.equal(owesSecondStep(strong), false);

  const plain = await readAssuranceWith(client(jwt({ aal: 'aal1' }), { data: { user: { factors: [HALF] } }, error: null }).c);
  assert.equal(plain.next, 'aal1');
  assert.equal(owesSecondStep(plain), false);
  assert.equal(isStrongSession(plain), false);
});

test('a Face ID (passkey) sign-in is read, and counts as strong only from PR 4 (Q4)', async () => {
  const { readAssuranceWith, isStrongSession } = await load();
  const a = await readAssuranceWith(client(jwt({ aal: 'aal1', amr: [{ method: 'passkey', timestamp: 1 }] }), { data: { user: { factors: [] } }, error: null }).c);
  assert.equal(a.viaPasskey, true);
  assert.equal(isStrongSession(a), false);
});

test('a finished first step goes to /login/code only when the code is owed, keeping where it was going', async () => {
  const { secondStepLanding } = await load();
  const owed = await secondStepLanding(client(jwt({ aal: 'aal1' }), { data: { user: { factors: [TOTP] } }, error: null }).c, '/vendor-dashboard/clients');
  assert.equal(owed, '/login/code?next=%2Fvendor-dashboard%2Fclients');
  const none = await secondStepLanding(client(jwt({ aal: 'aal1' }), { data: { user: { factors: [] } }, error: null }).c, '/dashboard');
  assert.equal(none, '/dashboard');
  const unread = await secondStepLanding(client(jwt({ aal: 'aal1' }), 'throw').c, '/dashboard');
  assert.equal(unread, '/login/code?next=%2Fdashboard', 'a failed read is owed, never waved through');
});

test('every first step asks the one reader: the password action, Google / Apple, an email link, the desktop app', () => {
  const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
  assert.match(code('app/login/actions.ts'), /secondStepOwed\(supabase, signedIn\.session\?\.access_token\)/);
  assert.match(code('app/login/actions.ts'), /redirect\(result\.secondStep \? routes\.loginCode\(result\.destination\) : result\.destination\)/);
  assert.match(code('app/auth/callback/route.ts'), /landing = await secondStepLanding\(supabase, landing,/);
  assert.match(code('app/auth/confirm/route.ts'), /await secondStepLanding\(supabase, landingForAccount\(next, accountType\)/);
  assert.match(code('lib/desktop-oauth.ts'), /window\.location\.assign\(routes\.loginCode\(safeNext\(next\)\)\)/);
});

/**
 * passkey-experiment-lives-in-one-file.test.ts — Supabase's experimental passkey API has ONE door (plan #8879 § 5.5, § 8).
 *
 * Supabase says the passkey API "may change without notice". If it does, one file changes: `lib/auth/passkey.ts`.
 * So only that file may turn the experiment on (`experimental: { passkey`) or call `auth.passkey.*` /
 * `signInWithPasskey` / `registerPasskey`. Also held here:
 *   · supabase-js is pinned to an exact version (a caret would pull a changed experimental API on any install);
 *   · Face ID sign-in is behind its switch everywhere it is drawn, and the desktop app's card never fetches it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { passkeysOn } from './passkey-flag';

const WEB = join(__dirname, '..', '..');
const DOOR = 'lib/auth/passkey.ts';
/** The server's door (admin side: the two-step reset removes passkeys). Server-only, its own client. */
const SERVER_DOOR = 'lib/auth/passkey-admin.server.ts';
const TOUCHES_THE_EXPERIMENT = /experimental\s*:\s*\{\s*passkey|auth\.passkey\.|\.signInWithPasskey\(|\.registerPasskey\(|auth\.admin\.passkey/;

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx|mjs)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('only the two passkey doors touch the experimental passkey API', () => {
  const offenders: string[] = [];
  let scanned = 0;
  for (const root of ['app', 'lib', 'components']) {
    for (const f of sourceFiles(join(WEB, root))) {
      scanned++;
      const rel = relative(WEB, f).split('\\').join('/');
      if (rel === DOOR || rel === SERVER_DOOR) continue;
      if (TOUCHES_THE_EXPERIMENT.test(stripComments(readFileSync(f, 'utf8')))) offenders.push(rel);
    }
  }
  assert.ok(scanned > 500, `the walk is blind: only ${scanned} files scanned`);
  assert.deepEqual(offenders, [], `the passkey experiment leaked out of ${DOOR}`);
});

test('the door itself still holds it (a guard on an empty file proves nothing)', () => {
  const door = src(DOOR);
  assert.match(door, /experimental\s*:\s*\{\s*passkey\s*:\s*true/);
  assert.match(door, /isSingleton\s*:\s*false/, 'the app singleton ignores later options: the door makes its own client');
  for (const call of ['startAuthentication', 'verifyAuthentication', 'startRegistration', 'verifyRegistration', 'list', 'delete']) {
    assert.match(door, new RegExp(`auth\\.passkey\\.${call}\\(`), `passkey.ts no longer calls auth.passkey.${call}`);
  }
  // Our ceremony, so Face ID / the fingerprint is required (the server only prefers it).
  assert.match(door, /withFaceCheck\(/);
  assert.match(door, /forThisDevice\(/);
  assert.doesNotMatch(door, /\.registerPasskey\(|\.signInWithPasskey\(/, "supabase-js's one-call ceremony asks with the server's 'preferred'");
});

test('the server door is server-only, waits for the switch, and fails honestly', () => {
  const door = src(SERVER_DOOR);
  assert.match(door, /^import 'server-only';/m, 'the service key never reaches a browser bundle');
  assert.match(door, /experimental\s*:\s*\{\s*passkey\s*:\s*true/);
  assert.match(door, /auth\.admin\.passkey\.listPasskeys\(/);
  assert.match(door, /auth\.admin\.passkey\.deletePasskey\(/);
  assert.match(door, /if \(!passkeysOn\(\)\) return \{ ok: true, removed: 0, skipped: true \}/, 'off: nothing asked of the auth server');
  assert.match(door, /if \(error \|\| !data\) return \{ ok: false/, 'an unread list is never "none"');
  assert.doesNotMatch(src(DOOR), /auth\.admin\.passkey|SERVICE_ROLE/, 'the browser door holds no admin call and no server key');
});

test('supabase-js is pinned to an exact version', () => {
  const pkg = JSON.parse(readFileSync(join(WEB, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
  assert.match(pkg.dependencies['@supabase/supabase-js'] ?? '', /^\d+\.\d+\.\d+$/, 'a range would pull a changed experimental API');
});

test('the switch is off unless it is plainly on', () => {
  assert.equal(passkeysOn(undefined), false);
  assert.equal(passkeysOn(''), false);
  assert.equal(passkeysOn('false'), false);
  assert.equal(passkeysOn('ture'), false);
  assert.equal(passkeysOn('true'), true);
  assert.equal(passkeysOn(' 1 '), true);
});

test('every place that draws Face ID sign-in checks the switch first, and fetches it only then', () => {
  const card = src('app/login/_components/sign-in-card.tsx');
  assert.match(card, /const PASSKEYS_ON = passkeysOn\(\)/);
  assert.match(card, /dynamic\(\s*\(\)\s*=>\s*import\('\.\/face-id-sign-in'\)/, 'the button is fetched only when drawn');
  assert.match(card, /PASSKEYS_ON && !desktopOAuth \? <FaceIdSignIn/, 'off, or in the desktop app, the card draws no Face ID');
  const code = src('app/login/_components/code-step.tsx');
  assert.match(code, /dynamic\(\s*\(\)\s*=>\s*import\('\.\/use-face-id-instead'\)/);
  assert.match(code, /PASSKEYS_ON \? <UseFaceIdInstead/);
  const profile = src('app/dashboard/(account)/profile/page.tsx');
  assert.match(profile, /passkeysOn\(\) && !isAnon/);
  // And the door itself asks too: a stray caller still finds nothing to press with the switch off.
  assert.match(src(DOOR), /passkeysOn\(\) && \(await deviceCanCheck\(\)\)/);
});

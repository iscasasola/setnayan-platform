/**
 * apple-secret-renewal.test.ts — the Sign in with Apple client secret renews itself (owner, 13 Dec 2026).
 * Held: the minter makes a JWT that VERIFIES against a freshly generated P-256 key, with Apple's header and claims and
 * at most 180 days; the renewal changes only the secret and proves Apple is still on with the same client IDs; the
 * workflow is scheduled off the hour, reads the key from a secret, masks the JWT and never prints it; each run records
 * itself on Admin › Maintenance with parameterised SQL (success resets the clock, failure only writes its note).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(process.cwd(), '../..');
/** The two scripts are plain .mjs (no types): their shapes, as used here. */
type Minter = {
  APPLE_MAX_DAYS: number;
  mintAppleClientSecret: (o: { privateKeyPem: string; teamId: string; keyId: string; clientId: string; days?: number; nowSeconds?: number }) => { jwt: string; exp: number };
};
type Renewer = { appleConfigProblems: (before: unknown, after: unknown) => string[] };

test('the JWT verifies against a generated P-256 key, with Apple\'s header and claims', async () => {
  const { mintAppleClientSecret, APPLE_MAX_DAYS } = (await import(join(ROOT, 'scripts/apple-client-secret.mjs'))) as Minter;
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const now = 1_800_000_000;
  const { jwt, exp } = mintAppleClientSecret({ privateKeyPem: pem, teamId: 'P95JPDWWB3', keyId: '327N5SP3F7', clientId: 'com.setnayan.web', nowSeconds: now });
  const [h, p, s] = jwt.split('.');
  assert.ok(verify('sha256', Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s!, 'base64url')));
  assert.deepEqual(JSON.parse(Buffer.from(h!, 'base64url').toString()), { alg: 'ES256', kid: '327N5SP3F7', typ: 'JWT' });
  assert.deepEqual(JSON.parse(Buffer.from(p!, 'base64url').toString()), {
    iss: 'P95JPDWWB3', iat: now, exp: now + 180 * 86_400, aud: 'https://appleid.apple.com', sub: 'com.setnayan.web',
  });
  assert.equal(exp, now + APPLE_MAX_DAYS * 86_400);
  const capped = mintAppleClientSecret({ privateKeyPem: pem, teamId: 'T', keyId: 'K', clientId: 'C', days: 999, nowSeconds: now });
  assert.equal(capped.exp, now + 180 * 86_400, 'never longer than Apple allows');
  const escaped = mintAppleClientSecret({ privateKeyPem: pem.replace(/\n/g, '\\n'), teamId: 'T', keyId: 'K', clientId: 'C', nowSeconds: now });
  assert.ok(escaped.jwt.split('.').length === 3, 'a key pasted with literal \\n still reads');
  assert.throws(() => mintAppleClientSecret({ privateKeyPem: '', teamId: 'T', keyId: 'K', clientId: 'C' }), /Missing privateKeyPem/);
});

test('the read-back: Apple still on, client IDs unchanged, or it fails', async () => {
  const { appleConfigProblems } = (await import(join(ROOT, 'scripts/apple-secret-renew.mjs'))) as Renewer;
  const before = { external_apple_enabled: true, external_apple_client_id: 'com.setnayan.web', external_apple_additional_client_ids: 'com.setnayan.app' };
  assert.deepEqual(appleConfigProblems(before, { ...before, external_apple_secret: 'x' }), []);
  assert.equal(appleConfigProblems(before, { ...before, external_apple_enabled: false }).length, 1);
  assert.deepEqual(appleConfigProblems(before, { ...before, external_apple_client_id: 'other' }), ['external_apple_client_id changed']);
  assert.ok(appleConfigProblems(before, null).length > 0, 'nothing read back is a failure');
});

test('the renewal sends ONLY the secret, never prints it, and stops if Apple is off', () => {
  const src = readFileSync(join(ROOT, 'scripts/apple-secret-renew.mjs'), 'utf8');
  assert.match(src, /api\('PATCH', `\/projects\/\$\{ref\}\/config\/auth`, token, \{ external_apple_secret: jwt \}\)/);
  assert.match(src, /console\.log\(`::add-mask::\$\{jwt\}`\)/);
  assert.equal((src.match(/\$\{jwt\}/g) ?? []).length, 1, 'the JWT appears in output only inside the mask command');
  assert.match(src, /if \(before\.json\.external_apple_enabled !== true\)/);
  assert.match(src, /APPLE_SIGNIN_PRIVATE_KEY:\s*'Add the Sign in with Apple key/, 'a missing key fails loudly, by name');
});

test('the workflow: monthly off the hour, by hand too, key from a secret, ids overridable, an issue on failure', () => {
  const wf = readFileSync(join(ROOT, '.github/workflows/apple-secret-renew.yml'), 'utf8');
  const cron = /- cron: '(\d+) (\S+) (\S+) \* \*'/.exec(wf);
  assert.ok(cron, 'a monthly schedule');
  assert.notEqual(cron![1], '0', 'never on the hour');
  assert.match(wf, /workflow_dispatch:/);
  assert.match(wf, /APPLE_SIGNIN_PRIVATE_KEY: \$\{\{ secrets\.APPLE_SIGNIN_PRIVATE_KEY \}\}/);
  assert.match(wf, /SUPABASE_ACCESS_TOKEN: \$\{\{ secrets\.SUPABASE_ACCESS_TOKEN \}\}/);
  assert.match(wf, /APPLE_TEAM_ID: \$\{\{ vars\.APPLE_TEAM_ID \|\| 'P95JPDWWB3' \}\}/);
  assert.match(wf, /APPLE_KEY_ID: \$\{\{ vars\.APPLE_KEY_ID \|\| '327N5SP3F7' \}\}/);
  assert.match(wf, /APPLE_SERVICES_ID: \$\{\{ vars\.APPLE_SERVICES_ID \|\| 'com\.setnayan\.web' \}\}/);
  assert.match(wf, /if: failure\(\)[\s\S]*STATUS: Apple sign-in secret renewal failed/);
  assert.doesNotMatch(wf, /echo .*(secret|jwt|KEY)/i, 'nothing secret is echoed');
});

type Recorder = {
  maintenanceRecord: (o: { ok: boolean; validUntil?: string; today?: string; runUrl?: string }) => { query: string; parameters: string[] };
  MAINTENANCE_SECRET_ID: string;
  MAINTENANCE_ROTATED_BY: string;
};

test('each run records itself on Admin › Maintenance: parameterised SQL, success resets the clock, failure only notes', async () => {
  const { maintenanceRecord, MAINTENANCE_SECRET_ID, MAINTENANCE_ROTATED_BY } = (await import(join(ROOT, 'scripts/apple-secret-renew.mjs'))) as Recorder;
  assert.equal(MAINTENANCE_SECRET_ID, 'apple_client_secret');
  assert.equal(MAINTENANCE_ROTATED_BY, 'github-actions:apple-secret-renew');
  const run = 'https://github.com/iscasasola/setnayan-platform/actions/runs/42';

  const ok = maintenanceRecord({ ok: true, validUntil: '2027-06-11', runUrl: run });
  assert.match(ok.query, /^insert into public\.platform_secret_rotations \(secret_id, last_rotated_at, rotated_by, note, updated_at\) values \(\$1, now\(\), \$2, \$3, now\(\)\) on conflict \(secret_id\) do update set last_rotated_at = excluded\.last_rotated_at/);
  assert.deepEqual(ok.parameters, ['apple_client_secret', 'github-actions:apple-secret-renew', `auto · valid until 2027-06-11 · ${run}`]);

  const bad = maintenanceRecord({ ok: false, today: '2026-12-13', runUrl: run });
  assert.equal(bad.query, 'update public.platform_secret_rotations set note = $2, updated_at = now() where secret_id = $1');
  assert.deepEqual(bad.parameters, ['apple_client_secret', `failed · 2026-12-13 · ${run}`]);
  assert.doesNotMatch(bad.query, /last_rotated_at|insert/, 'a failure never resets the clock and never makes a row');

  for (const r of [ok, bad]) {
    for (const v of r.parameters) assert.ok(!r.query.includes(v), `a value was spliced into the SQL: ${v}`);
  }
});

test('the record goes to the SQL endpoint, never fails a good renewal, and records failures only with a token', () => {
  const src = readFileSync(join(ROOT, 'scripts/apple-secret-renew.mjs'), 'utf8');
  assert.match(src, /api\('POST', `\/projects\/\$\{ref\}\/database\/query`, token, record\)/);
  assert.doesNotMatch(src, /query:\s*`/, 'the SQL is never a template string (no interpolated values)');
  // recordRun swallows its own errors: it warns, it never throws or exits.
  const rec = src.slice(src.indexOf('async function recordRun'), src.indexOf('async function main'));
  assert.match(rec, /::warning::/);
  assert.doesNotMatch(rec, /process\.exit|throw /);
  assert.match(src, /await recordRun\(token, ref, maintenanceRecord\(\{ ok: true, validUntil: until, runUrl: process\.env\.RUN_URL \}\)\)/);
  assert.match(src, /if \(token && ref\) \{[\s\S]*?maintenanceRecord\(\{ ok: false/);
  const wf = readFileSync(join(ROOT, '.github/workflows/apple-secret-renew.yml'), 'utf8');
  assert.match(wf, /RUN_URL: \$\{\{ github\.server_url \}\}\/\$\{\{ github\.repository \}\}\/actions\/runs\/\$\{\{ github\.run_id \}\}/);
});

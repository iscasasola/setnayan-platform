/**
 * maintenance-guide.test.ts — Admin › Maintenance (owner 13 Dec 2026, "one place for all maintenance").
 * Held: the guide renderer makes plain blocks (nothing becomes HTML); every registry row that names a guide has the
 * file, with the seven parts, in order; the renewals the owner listed are rows; the retired Apple facts are gone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { GUIDE_PARTS, guidePath, missingGuideParts, parseGuide, parseInline } from './maintenance-guide';
import { SECRET_REGISTRY, getSecretDef, APPLE_SECRET_WORKFLOW } from './secrets/rotation-registry';

const ROOT = join(process.cwd(), '../..');

test('inline: `code` and **bold** are runs; everything else is text, HTML included', () => {
  assert.deepEqual(parseInline('Run `node x` then **Save** <b>x</b>'), [
    { kind: 'text', text: 'Run ' },
    { kind: 'code', text: 'node x' },
    { kind: 'text', text: ' then ' },
    { kind: 'bold', text: 'Save' },
    { kind: 'text', text: ' <b>x</b>' },
  ]);
});

test('blocks: the # title is dropped, ## is a heading, lists, code fences and paragraphs', () => {
  const blocks = parseGuide('# Title\n\n## Steps\n\n1. One\n   more\n2. Two\n\n- a\n- b\n\n```\nnode x --y\n```\n\nPlain <script>x</script> words.\n');
  assert.deepEqual(blocks, [
    { kind: 'heading', text: 'Steps' },
    { kind: 'ol', items: [[{ kind: 'text', text: 'One more' }], [{ kind: 'text', text: 'Two' }]] },
    { kind: 'ul', items: [[{ kind: 'text', text: 'a' }], [{ kind: 'text', text: 'b' }]] },
    { kind: 'code', text: 'node x --y' },
    { kind: 'para', runs: [{ kind: 'text', text: 'Plain <script>x</script> words.' }] },
  ]);
});

test('a guide name is a slug, never a path', () => {
  assert.equal(guidePath('domain'), 'docs/maintenance/domain.md');
  assert.throws(() => guidePath('../secrets'));
  assert.throws(() => guidePath('a/b'));
});

test('every row that names a guide has the file, with the seven parts in order', () => {
  const named = SECRET_REGISTRY.filter((d) => d.guide);
  assert.ok(named.length >= 7, 'the renewals and the two tokens carry guides');
  for (const def of named) {
    const file = join(ROOT, guidePath(def.guide!));
    assert.ok(existsSync(file), `${def.id}: ${guidePath(def.guide!)} is missing`);
    const md = readFileSync(file, 'utf8');
    assert.deepEqual(missingGuideParts(md), [], `${def.id}: the guide is missing parts`);
    const order = GUIDE_PARTS.map((p) => md.replace(/[‘’]/g, "'").indexOf(`## ${p.replace(/[‘’]/g, "'")}`));
    assert.deepEqual([...order].sort((a, b) => a - b), order, `${def.id}: the seven parts are out of order`);
  }
  // No orphan guide: every file in docs/maintenance is some row's guide.
  const used = new Set(named.map((d) => `${d.guide}.md`));
  for (const f of readdirSync(join(ROOT, 'docs/maintenance'))) assert.ok(used.has(f), `docs/maintenance/${f} is no row's guide`);
});

test('every renewal is a guided row; the Apple row runs in GitHub Actions and only it does', () => {
  for (const def of SECRET_REGISTRY.filter((d) => d.group === 'renewals')) {
    assert.ok(def.guide, `${def.id}: a renewal needs a guide`);
    assert.ok(def.policyDays !== null || def.oneTimeFrom, `${def.id}: a renewal needs a cadence or a first day`);
  }
  for (const id of ['apple_client_secret', 'apple_developer_membership', 'ios_distribution_certificate', 'domain_setnayan_com', 'vercel_secrets_cleanup_2026_12']) {
    assert.equal(getSecretDef(id)?.group, 'renewals', `${id} is a renewal row`);
  }
  const apple = getSecretDef('apple_client_secret')!;
  assert.equal(apple.policyDays, 150);
  assert.equal(apple.store, 'github');
  assert.equal(apple.editable, 'instructions-only');
  assert.equal(apple.runUrl, APPLE_SECRET_WORKFLOW);
  assert.deepEqual(SECRET_REGISTRY.filter((d) => d.runUrl).map((d) => d.id), ['apple_client_secret']);
  assert.equal(getSecretDef('vercel_secrets_cleanup_2026_12')?.oneTimeFrom, '2026-12-18');
  assert.equal(getSecretDef('vercel_secrets_cleanup_2026_12')?.policyDays, null);
  assert.equal(getSecretDef('supabase_access_token')?.guide, 'supabase-and-vercel-tokens');
  assert.equal(getSecretDef('vercel_api_token')?.guide, 'supabase-and-vercel-tokens');
});

test('the certificate row cites the CI secret names the desktop build really reads', () => {
  const wf = readFileSync(join(ROOT, '.github/workflows/build-desktop.yml'), 'utf8');
  for (const name of getSecretDef('ios_distribution_certificate')!.envVars) {
    assert.match(wf, new RegExp(`secrets\\.${name}\\b`), `${name} is not read by build-desktop.yml`);
  }
});

test('the Apple guide carries the manual fallback and the lost-key steps, with today’s facts', () => {
  const md = readFileSync(join(ROOT, 'docs/maintenance/apple-client-secret.md'), 'utf8');
  assert.ok(md.includes('node scripts/apple-client-secret.mjs --p8 <file> --team-id P95JPDWWB3 --key-id 327N5SP3F7 --client-id com.setnayan.web'));
  assert.match(md, /Supabase › Authentication › Sign In \/ Providers › Apple/);
  assert.match(md, /Secret Key \(for OAuth\)/);
  assert.match(md, /only \*\*2\*\* Sign in with Apple keys/);
  assert.match(md, /P95JPDWWB3\.com\.setnayan\.app/);
  for (const name of ['APPLE_SIGNIN_PRIVATE_KEY', 'APPLE_SIGNIN_KEY_ID', 'APPLE_KEY_ID', 'Sensitive']) assert.ok(md.includes(name), name);
  assert.match(md, /2027-06-11/);
  assert.doesNotMatch(md, /mint\.cjs|setnayan-apple-renew|launchd/, 'the old Mac path is gone');
});

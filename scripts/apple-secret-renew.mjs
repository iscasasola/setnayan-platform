#!/usr/bin/env node
/**
 * Renew the Sign in with Apple client secret in Supabase, by itself. Run by `.github/workflows/apple-secret-renew.yml`
 * (monthly + by hand); see docs/ops/apple-sign-in-secret.md.
 *
 *  1. Mint a fresh 180-day secret from the Sign in with Apple key (scripts/apple-client-secret.mjs).
 *  2. Read the project's auth config (Supabase Management API), and refuse to touch it if Apple is not switched on.
 *  3. PATCH only `external_apple_secret`.
 *  4. Read it back: Apple still on, and the client IDs exactly as before.
 *
 * 🔒 The secret is never printed: on GitHub it is masked before anything else (`::add-mask::`), and no line here ever
 * writes it. A missing setting fails loudly, by name. Any failure exits non-zero, so the run fails and GitHub emails.
 *
 * Env: APPLE_SIGNIN_PRIVATE_KEY (the .p8 text, a GitHub secret) · SUPABASE_ACCESS_TOKEN (a GitHub secret) ·
 *      SUPABASE_PROJECT_REF · APPLE_TEAM_ID · APPLE_KEY_ID · APPLE_SERVICES_ID.
 */
import { fileURLToPath } from 'node:url';
import { mintAppleClientSecret } from './apple-client-secret.mjs';

const API = 'https://api.supabase.com/v1';

function need(name) {
  const v = process.env[name];
  if (!v || v.trim() === '') {
    console.error(`::error::${name} is not set. ${HELP[name] ?? ''}`);
    process.exit(1);
  }
  return v;
}

const HELP = {
  APPLE_SIGNIN_PRIVATE_KEY:
    'Add the Sign in with Apple key (.p8 file contents, -----BEGIN PRIVATE KEY----- … ) as the GitHub Actions secret APPLE_SIGNIN_PRIVATE_KEY (repo Settings › Secrets and variables › Actions).',
  SUPABASE_ACCESS_TOKEN: 'The Supabase access token the deploy uses (GitHub secret SUPABASE_ACCESS_TOKEN).',
  SUPABASE_PROJECT_REF: 'The repo variable SUPABASE_PROJECT_REF (the deploy uses it too).',
};

async function api(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

/** Pure: did the PATCH leave Apple as it was (on, same client IDs)? Returns the problems, or []. */
export function appleConfigProblems(before, after) {
  const problems = [];
  if (!after || after.external_apple_enabled !== true) problems.push('Apple sign-in is not switched on after the change');
  for (const k of ['external_apple_client_id', 'external_apple_additional_client_ids']) {
    if ((before?.[k] ?? null) !== (after?.[k] ?? null)) problems.push(`${k} changed`);
  }
  return problems;
}

async function main() {
  const privateKeyPem = need('APPLE_SIGNIN_PRIVATE_KEY');
  const token = need('SUPABASE_ACCESS_TOKEN');
  const ref = need('SUPABASE_PROJECT_REF');
  const teamId = need('APPLE_TEAM_ID');
  const keyId = need('APPLE_KEY_ID');
  const clientId = need('APPLE_SERVICES_ID');

  let jwt;
  let exp;
  try {
    ({ jwt, exp } = mintAppleClientSecret({ privateKeyPem, teamId, keyId, clientId }));
  } catch (e) {
    console.error(`::error::Could not make the secret from APPLE_SIGNIN_PRIVATE_KEY: ${e instanceof Error ? e.message : 'unreadable key'}`);
    process.exit(1);
  }
  if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${jwt}`);

  const before = await api('GET', `/projects/${ref}/config/auth`, token);
  if (before.status !== 200 || !before.json) {
    console.error(`::error::Could not read the auth config (HTTP ${before.status}). Nothing was changed.`);
    process.exit(1);
  }
  if (before.json.external_apple_enabled !== true) {
    console.error('::error::Apple sign-in is switched off in Supabase, so nothing was changed. Switch it on first.');
    process.exit(1);
  }

  const patched = await api('PATCH', `/projects/${ref}/config/auth`, token, { external_apple_secret: jwt });
  if (patched.status !== 200) {
    console.error(`::error::Supabase refused the new secret (HTTP ${patched.status}). The old one is still in place.`);
    process.exit(1);
  }

  const after = await api('GET', `/projects/${ref}/config/auth`, token);
  const problems = after.status === 200 ? appleConfigProblems(before.json, after.json) : [`read back failed (HTTP ${after.status})`];
  if (problems.length) {
    console.error(`::error::The secret was sent, but the read-back is wrong: ${problems.join('; ')}.`);
    process.exit(1);
  }
  const until = new Date(exp * 1000).toISOString().slice(0, 10);
  console.log(`Apple client secret renewed. It runs out on ${until}; the next monthly run renews it again.`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Apple client secret renewed · runs out ${until} · client IDs unchanged · Apple on.\n`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(`::error::Renewal failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    process.exit(1);
  });
}

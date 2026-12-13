#!/usr/bin/env node
/**
 * Renew the Sign in with Apple client secret in Supabase, by itself. Run by `.github/workflows/apple-secret-renew.yml`
 * (monthly + by hand); see docs/maintenance/apple-client-secret.md.
 *
 *  1. Mint a fresh 180-day secret from the Sign in with Apple key (scripts/apple-client-secret.mjs).
 *  2. Read the project's auth config (Supabase Management API), and refuse to touch it if Apple is not switched on.
 *  3. PATCH only `external_apple_secret`.
 *  4. Read it back: Apple still on, and the client IDs exactly as before.
 *  5. Record the run on Admin › Maintenance (row `apple_client_secret` in `platform_secret_rotations`), through the
 *     Management API's SQL endpoint with PARAMETERS, never values spliced into the SQL. Success resets the clock;
 *     a failure only writes its note (and only when the row already exists). A record that fails to write warns and
 *     never fails a good renewal.
 *
 * 🔒 The secret is never printed: on GitHub it is masked before anything else (`::add-mask::`), and no line here ever
 * writes it. A missing setting fails loudly, by name. Any failure exits non-zero, so the run fails and GitHub emails.
 *
 * Env: APPLE_SIGNIN_PRIVATE_KEY (the .p8 text, a GitHub secret) · SUPABASE_ACCESS_TOKEN (a GitHub secret) ·
 *      SUPABASE_PROJECT_REF · APPLE_TEAM_ID · APPLE_KEY_ID · APPLE_SERVICES_ID · RUN_URL (the run's own page).
 */
import { fileURLToPath } from 'node:url';
import { mintAppleClientSecret } from './apple-client-secret.mjs';

const API = 'https://api.supabase.com/v1';

/** A failure the run reports by name (`::error::`), records on Admin › Maintenance, then exits non-zero. */
class RenewalFailure extends Error {}
function fail(message) {
  throw new RenewalFailure(message);
}

function need(name) {
  const v = process.env[name];
  if (!v || v.trim() === '') fail(`${name} is not set. ${HELP[name] ?? ''}`);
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

/** The Maintenance row this job keeps (lib/secrets/rotation-registry.ts › apple_client_secret). */
export const MAINTENANCE_SECRET_ID = 'apple_client_secret';
export const MAINTENANCE_ROTATED_BY = 'github-actions:apple-secret-renew';

/**
 * Pure: the parameterised SQL that records one run. Values travel ONLY in `parameters` ($1, $2 …), never inside the
 * query text.
 *   · success → upsert: last_rotated_at = now(), rotated_by, note `auto · valid until YYYY-MM-DD · <run url>`;
 *   · failure → note `failed · YYYY-MM-DD · <run url>` on the row that exists; last_rotated_at is NOT touched, and no
 *     row is made (last_rotated_at is NOT NULL, and a failure must never look like a renewal).
 */
export function maintenanceRecord({ ok, validUntil, today, runUrl }) {
  const where = runUrl || 'run url unknown';
  if (ok) {
    return {
      query:
        'insert into public.platform_secret_rotations (secret_id, last_rotated_at, rotated_by, note, updated_at) ' +
        'values ($1, now(), $2, $3, now()) ' +
        'on conflict (secret_id) do update set last_rotated_at = excluded.last_rotated_at, ' +
        'rotated_by = excluded.rotated_by, note = excluded.note, updated_at = excluded.updated_at',
      parameters: [MAINTENANCE_SECRET_ID, MAINTENANCE_ROTATED_BY, `auto · valid until ${validUntil} · ${where}`],
    };
  }
  return {
    query: 'update public.platform_secret_rotations set note = $2, updated_at = now() where secret_id = $1',
    parameters: [MAINTENANCE_SECRET_ID, `failed · ${today} · ${where}`],
  };
}

/** Write the record (POST /v1/projects/{ref}/database/query). Never throws: a failed record only warns. */
async function recordRun(token, ref, record) {
  try {
    const res = await api('POST', `/projects/${ref}/database/query`, token, record);
    if (res.status < 200 || res.status >= 300) {
      console.log(`::warning::Couldn't record this run on Admin › Maintenance (HTTP ${res.status}). The renewal itself is unaffected.`);
      return false;
    }
    return true;
  } catch (e) {
    console.log(`::warning::Couldn't record this run on Admin › Maintenance (${e instanceof Error ? e.message : 'unknown error'}). The renewal itself is unaffected.`);
    return false;
  }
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
    fail(`Could not make the secret from APPLE_SIGNIN_PRIVATE_KEY: ${e instanceof Error ? e.message : 'unreadable key'}`);
  }
  if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${jwt}`);

  const before = await api('GET', `/projects/${ref}/config/auth`, token);
  if (before.status !== 200 || !before.json) {
    fail(`Could not read the auth config (HTTP ${before.status}). Nothing was changed.`);
  }
  if (before.json.external_apple_enabled !== true) {
    fail('Apple sign-in is switched off in Supabase, so nothing was changed. Switch it on first.');
  }

  const patched = await api('PATCH', `/projects/${ref}/config/auth`, token, { external_apple_secret: jwt });
  if (patched.status !== 200) {
    fail(`Supabase refused the new secret (HTTP ${patched.status}). The old one is still in place.`);
  }

  const after = await api('GET', `/projects/${ref}/config/auth`, token);
  const problems = after.status === 200 ? appleConfigProblems(before.json, after.json) : [`read back failed (HTTP ${after.status})`];
  if (problems.length) {
    fail(`The secret was sent, but the read-back is wrong: ${problems.join('; ')}.`);
  }
  const until = new Date(exp * 1000).toISOString().slice(0, 10);
  console.log(`Apple client secret renewed. It runs out on ${until}; the next monthly run renews it again.`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Apple client secret renewed · runs out ${until} · client IDs unchanged · Apple on.\n`);
  }
  await recordRun(token, ref, maintenanceRecord({ ok: true, validUntil: until, runUrl: process.env.RUN_URL }));
}

/** A failed run: say why, record it (only when the token and project are known), and exit non-zero. */
async function failed(e) {
  console.error(`::error::${e instanceof RenewalFailure ? e.message : `Renewal failed: ${e instanceof Error ? e.message : 'unknown error'}`}`);
  const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();
  const ref = process.env.SUPABASE_PROJECT_REF?.trim();
  if (token && ref) {
    const today = new Date().toISOString().slice(0, 10);
    await recordRun(token, ref, maintenanceRecord({ ok: false, today, runUrl: process.env.RUN_URL }));
  }
  process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(failed);
}

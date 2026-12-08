#!/usr/bin/env node
/**
 * vercel-deploy-sha — deploy EXACTLY the commit deploy-prod just migrated, then
 * prove production serves it.
 *
 * 🚨 WHY (8 Dec 2026). deploy-prod ran `supabase db push` on its checkout of
 * c5782cd and then POSTed the Vercel deploy hook. A hook carries no commit:
 * Vercel builds the branch TIP when the build starts. #8888 (f4ec586, which adds
 * the table `papic_pending_records`, migration 20271382259175) merged in between,
 * so production served f4ec586 with that migration NOT applied while the
 * deploy-prod run for f4ec586 sat queued. The fail-closed `db push` only ever
 * covered the sha it checked out.
 *
 * So this creates the production deployment through the Vercel API with
 * `gitSource.sha` = the migrated commit. Vercel builds that commit and no
 * other, however far `main` has moved. It then waits for the build, checks
 * Vercel built the commit it was asked for, and checks that the health
 * endpoint serves it. Any doubt is a red step, so the `deployed-prod` marker
 * is not moved.
 *
 * Input (env):
 *   VERCEL_TOKEN          the repo's VERCEL_API_TOKEN
 *   VERCEL_ORG_ID         the team the project belongs to
 *   VERCEL_PROJECT_ID     the production project
 *   DEPLOY_SHA            ${{ github.sha }}: the commit `db push` ran on (40 hex)
 *   GITHUB_REPOSITORY_ID  ${{ github.repository_id }} (Vercel's gitSource.repoId)
 *   DEPLOY_REF            the production branch (default main)
 *   HEALTH_URL            default https://setnayan.com/api/health
 *   WAIT_MIN              how long to wait for the build (default 15)
 *
 * Exit 0 only when Vercel says READY for this sha AND the health endpoint
 * serves it. Exit 1 otherwise. Tested by scripts/deploy-prod-pins-sha.test.mjs.
 */

import { pathToFileURL } from 'node:url';

export const SHA_RE = /^[0-9a-f]{40}$/;

/** The production deployment of ONE commit. Throws on anything that is not a full sha. */
export function pinnedDeploymentBody({ projectName, projectId, repoId, ref = 'main', sha }) {
  if (!SHA_RE.test(String(sha ?? ''))) throw new Error(`DEPLOY_SHA must be a full 40-character commit, got "${sha}" — a branch name would build whatever the tip is`);
  if (!projectName || !projectId) throw new Error('the Vercel project name and id are both needed');
  if (!/^\d+$/.test(String(repoId ?? ''))) throw new Error(`GITHUB_REPOSITORY_ID must be GitHub's numeric repository id, got "${repoId}"`);
  return {
    name: projectName,
    project: projectId,
    target: 'production',
    gitSource: { type: 'github', repoId: Number(repoId), ref, sha },
  };
}

/** Did Vercel build the commit it was asked for? A missing sha is NOT a yes. */
export function builtWhatWasAsked(deployment, sha) {
  const built = deployment?.meta?.githubCommitSha ?? deployment?.gitSource?.sha ?? null;
  return { ok: built === sha, built };
}

/** `/api/health` reports `version` = the first 7 characters of the served commit. */
export function servesSha(health, sha) {
  const v = typeof health?.version === 'string' ? health.version : '';
  return v.length >= 7 && String(sha).startsWith(v);
}

/** READY is done; ERROR / CANCELED / BLOCKED failed; anything else is still going. */
export function buildState(readyState) {
  if (readyState === 'READY') return 'ready';
  if (['ERROR', 'CANCELED', 'BLOCKED'].includes(readyState)) return 'failed';
  return 'waiting';
}

async function main() {
  const {
    VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID, DEPLOY_SHA, GITHUB_REPOSITORY_ID,
    DEPLOY_REF = 'main', HEALTH_URL = 'https://setnayan.com/api/health', WAIT_MIN = '15',
  } = process.env;
  const API = process.env.VERCEL_API_URL || 'https://api.vercel.com';
  const POLL_MS = Number(process.env.POLL_MS || 15000);
  const HEALTH_TRIES = Number(process.env.HEALTH_TRIES || 12);
  const fail = (msg) => {
    console.error(`::error title=pinned deploy::${msg}`);
    process.exit(1);
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  if (!VERCEL_TOKEN || !VERCEL_ORG_ID || !VERCEL_PROJECT_ID) fail('VERCEL_TOKEN, VERCEL_ORG_ID and VERCEL_PROJECT_ID are all needed. Nothing was deployed.');
  const team = `teamId=${encodeURIComponent(VERCEL_ORG_ID)}`;
  const vercel = async (method, path, body) => {
    let res;
    try {
      res = await fetch(`${API}${path}${path.includes('?') ? '&' : '?'}${team}`, {
        method,
        headers: { authorization: `Bearer ${VERCEL_TOKEN}`, ...(body ? { 'content-type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch (e) {
      fail(`Could not reach Vercel (${method} ${path.split('?')[0]}): ${e?.message ?? e}`);
    }
    const text = await res.text();
    if (!res.ok) fail(`Vercel answered ${res.status} to ${method} ${path.split('?')[0]}: ${text.slice(0, 300)}`);
    return JSON.parse(text);
  };

  // Refuse a bad sha or repo id BEFORE any network call.
  const pin = (projectName) => pinnedDeploymentBody({ projectName, projectId: VERCEL_PROJECT_ID, repoId: GITHUB_REPOSITORY_ID, ref: DEPLOY_REF, sha: DEPLOY_SHA });
  try {
    pin('not-read-yet');
  } catch (e) {
    fail(`${e.message}. Nothing was deployed.`);
  }
  const project = await vercel('GET', `/v9/projects/${encodeURIComponent(VERCEL_PROJECT_ID)}`);
  const body = pin(project.name);

  console.log(`Deploying ${DEPLOY_SHA} — the commit db push migrated — to production, pinned (not the branch tip).`);
  let d = await vercel('POST', '/v13/deployments', body);
  console.log(`  deployment ${d.id} (${d.url ?? '?'}) — ${d.readyState ?? d.status ?? '?'}`);
  const early = builtWhatWasAsked(d, DEPLOY_SHA);
  if (early.built && !early.ok) fail(`Vercel accepted a deployment of ${early.built}, not ${DEPLOY_SHA}. Cancel ${d.id} in Vercel; the marker is not moved.`);

  const deadline = Date.now() + Number(WAIT_MIN) * 60_000;
  for (;;) {
    const state = buildState(d.readyState ?? d.status);
    if (state === 'ready') break;
    if (state === 'failed') fail(`Vercel deployment ${d.id} ended ${d.readyState ?? d.status}. Production still serves the previous deployment.`);
    if (Date.now() > deadline) fail(`Vercel deployment ${d.id} was not READY after ${WAIT_MIN} min (still ${d.readyState ?? d.status}). Check it in Vercel; the marker is not moved.`);
    await sleep(POLL_MS);
    d = await vercel('GET', `/v13/deployments/${encodeURIComponent(d.id)}`);
  }
  const asked = builtWhatWasAsked(d, DEPLOY_SHA);
  if (!asked.ok) fail(`Vercel built ${asked.built ?? 'an unknown commit'}, not ${DEPLOY_SHA} — the commit whose migrations were pushed.`);
  console.log(`  READY, built ${asked.built}.`);

  // Production must now SERVE it. A few tries: the production alias moves a moment after READY.
  let health = null;
  for (let i = 0; i < HEALTH_TRIES; i++) {
    try {
      const res = await fetch(`${HEALTH_URL}${HEALTH_URL.includes('?') ? '&' : '?'}pin=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
      health = res.ok ? await res.json() : null;
    } catch {
      health = null;
    }
    if (servesSha(health, DEPLOY_SHA)) {
      console.log(`  ${HEALTH_URL} serves ${health.version}: production is the migrated commit.`);
      return;
    }
    await sleep(Math.min(POLL_MS, 10_000));
  }
  fail(`Vercel says ${d.id} is READY for ${DEPLOY_SHA}, but ${HEALTH_URL} serves "${health?.version ?? 'nothing readable'}". Check the production alias in Vercel.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

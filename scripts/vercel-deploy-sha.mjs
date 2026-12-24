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
 * 🚨 NEVER BACKWARD (controller review of #8918). Pinning removed the hook's
 * accidental safety: the hook always built the tip, so re-running an OLD
 * deploy-prod run was harmless. Pinned, "Re-run jobs" on a run from hours ago,
 * or a workflow_dispatch of an older ref, would deploy OLD code on top of a
 * NEWER database. That is a rollback, and its own health check would pass.
 * So BEFORE anything is created, this script reads the FULL sha production
 * serves (Vercel's deployment for PROD_HOST, cross-checked against
 * /api/health) and asks GitHub's compare API two questions:
 *   served...DEPLOY_SHA   must be `ahead` or `identical` (never older than production);
 *   DEPLOY_SHA...DEPLOY_REF must be `ahead` or `identical` (DEPLOY_SHA is on main).
 * `behind`, `diverged`, an unreadable served sha or a failed compare: red,
 * nothing deployed, marker not moved (deployDirection). Never a guess.
 *
 * Input (env):
 *   VERCEL_TOKEN          the repo's VERCEL_API_TOKEN
 *   VERCEL_ORG_ID         the team the project belongs to
 *   VERCEL_PROJECT_ID     the production project
 *   DEPLOY_SHA            ${{ github.sha }}: the commit `db push` ran on (40 hex)
 *   GITHUB_REPOSITORY_ID  ${{ github.repository_id }} (Vercel's gitSource.repoId)
 *   DEPLOY_REF            the production branch (default main)
 *   HEALTH_URL            default https://setnayan.com/api/health
 *   PROD_HOST             the production hostname (default setnayan.com)
 *   GH_TOKEN, GITHUB_REPOSITORY  for the compare API (contents: read)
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

/**
 * May this run deploy DEPLOY_SHA? Pure: every input was read by the caller.
 * @param {{deploySha:string, servedSha:string|null, healthVersion:string|null, servedVsDeploy:string|null, deployVsMain:string|null, ref?:string}} a
 *   servedVsDeploy  GitHub compare `served...deploy` status (ahead | identical | behind | diverged), null if unread
 *   deployVsMain    GitHub compare `deploy...<ref>` status, null if unread
 * @returns {{ok:boolean, reason:string}}
 */
export function deployDirection({ deploySha, servedSha, healthVersion, servedVsDeploy, deployVsMain, ref = 'main' }) {
  const short = (x) => String(x ?? '').slice(0, 9);
  if (!SHA_RE.test(String(servedSha ?? ''))) return { ok: false, reason: `could not read the full sha production serves (got "${servedSha ?? 'nothing'}") — refusing rather than guessing` };
  if (!healthVersion || !servedSha.startsWith(healthVersion) || healthVersion.length < 7) {
    return { ok: false, reason: `Vercel says production is ${short(servedSha)} but /api/health says "${healthVersion ?? 'nothing readable'}" — refusing rather than guessing which one is live` };
  }
  const OK = ['ahead', 'identical'];
  if (!OK.includes(deployVsMain)) {
    return { ok: false, reason: deployVsMain ? `${short(deploySha)} is not on ${ref} (compare ${short(deploySha)}...${ref} is "${deployVsMain}") — refusing to deploy it` : `could not compare ${short(deploySha)} with ${ref} — refusing rather than guessing` };
  }
  if (!OK.includes(servedVsDeploy)) {
    return { ok: false, reason: servedVsDeploy ? `refusing to deploy backward: production serves ${short(servedSha)}, this run is ${short(deploySha)} (compare is "${servedVsDeploy}"). Re-running an old deploy-prod run, or dispatching an old ref, would put old code on a newer database.` : `could not compare production (${short(servedSha)}) with ${short(deploySha)} — refusing rather than guessing` };
  }
  return { ok: true, reason: servedVsDeploy === 'identical' ? `production already serves ${short(deploySha)}; redeploying the same commit` : `${short(deploySha)} is ahead of production (${short(servedSha)}) and on ${ref}` };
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
    PROD_HOST = 'setnayan.com', GH_TOKEN, GITHUB_REPOSITORY,
  } = process.env;
  const API = process.env.VERCEL_API_URL || 'https://api.vercel.com';
  const GH_API = process.env.GITHUB_API_URL || 'https://api.github.com';
  const POLL_MS = Number(process.env.POLL_MS || 15000);
  const READ_TIMEOUT_MS = Number(process.env.READ_TIMEOUT_MS || 30_000);
  const HEALTH_TRIES = Number(process.env.HEALTH_TRIES || 12);
  const fail = (msg) => {
    console.error(`::error title=pinned deploy::${msg}`);
    process.exit(1);
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  if (!VERCEL_TOKEN || !VERCEL_ORG_ID || !VERCEL_PROJECT_ID) fail('VERCEL_TOKEN, VERCEL_ORG_ID and VERCEL_PROJECT_ID are all needed. Nothing was deployed.');
  if (!GH_TOKEN || !GITHUB_REPOSITORY) fail('GH_TOKEN and GITHUB_REPOSITORY are needed to check this run is not older than production. Nothing was deployed.');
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

  /**
   * One look at a build that is already running. A look that got no answer (network, timeout, 429 or 5xx)
   * says nothing about the build, so it returns null and the caller looks again until its own deadline.
   * 24 Dec 2026: one dropped look turned a good deploy red while production served it, and the unmoved
   * marker would have paid for a second build. Only this read is retried, NEVER the POST that creates a deployment.
   */
  const readBuild = async (id) => {
    const path = `/v13/deployments/${encodeURIComponent(id)}`;
    let res;
    try {
      res = await fetch(`${API}${path}?${team}`, { headers: { authorization: `Bearer ${VERCEL_TOKEN}` }, signal: AbortSignal.timeout(READ_TIMEOUT_MS) });
      if (res.ok) return await res.json();
    } catch (e) {
      console.log(`  could not read the build (${e?.message ?? e}); looking again.`);
      return null;
    }
    if (res.status !== 429 && res.status < 500) fail(`Vercel answered ${res.status} to GET ${path}. Check ${id} in Vercel; the marker is not moved.`);
    console.log(`  Vercel answered ${res.status} while building; looking again.`);
    return null;
  };

  // Refuse a bad sha or repo id BEFORE any network call.
  const pin = (projectName) => pinnedDeploymentBody({ projectName, projectId: VERCEL_PROJECT_ID, repoId: GITHUB_REPOSITORY_ID, ref: DEPLOY_REF, sha: DEPLOY_SHA });
  try {
    pin('not-read-yet');
  } catch (e) {
    fail(`${e.message}. Nothing was deployed.`);
  }
  // NEVER BACKWARD: what does production serve, in full, and is this run ahead of it and on main?
  const readHealth = async () => {
    try {
      const res = await fetch(`${HEALTH_URL}${HEALTH_URL.includes('?') ? '&' : '?'}pin=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  };
  const compare = async (base, head) => {
    try {
      const res = await fetch(`${GH_API}/repos/${GITHUB_REPOSITORY}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`, {
        headers: { authorization: `Bearer ${GH_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
      });
      if (!res.ok) return null;
      return (await res.json())?.status ?? null;
    } catch {
      return null;
    }
  };
  let served = null;
  try {
    const res = await fetch(`${API}/v13/deployments/${encodeURIComponent(PROD_HOST)}?${team}`, { headers: { authorization: `Bearer ${VERCEL_TOKEN}` } });
    served = res.ok ? await res.json() : null;
  } catch {
    served = null;
  }
  const servedSha = builtWhatWasAsked(served, '').built;
  const health = await readHealth();
  const direction = deployDirection({
    deploySha: DEPLOY_SHA,
    servedSha,
    healthVersion: typeof health?.version === 'string' ? health.version : null,
    servedVsDeploy: SHA_RE.test(String(servedSha ?? '')) ? await compare(servedSha, DEPLOY_SHA) : null,
    deployVsMain: await compare(DEPLOY_SHA, DEPLOY_REF),
    ref: DEPLOY_REF,
  });
  if (!direction.ok) fail(`${direction.reason}. Nothing was deployed; the marker is not moved.`);
  console.log(`Direction check: ${direction.reason}.`);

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
    d = (await readBuild(d.id)) ?? d;
  }
  const asked = builtWhatWasAsked(d, DEPLOY_SHA);
  if (!asked.ok) fail(`Vercel built ${asked.built ?? 'an unknown commit'}, not ${DEPLOY_SHA} — the commit whose migrations were pushed.`);
  console.log(`  READY, built ${asked.built}.`);

  // Production must now SERVE it. A few tries: the production alias moves a moment after READY.
  let after = null;
  for (let i = 0; i < HEALTH_TRIES; i++) {
    after = await readHealth();
    if (servesSha(after, DEPLOY_SHA)) {
      console.log(`  ${HEALTH_URL} serves ${after.version}: production is the migrated commit.`);
      return;
    }
    await sleep(Math.min(POLL_MS, 10_000));
  }
  fail(`Vercel says ${d.id} is READY for ${DEPLOY_SHA}, but ${HEALTH_URL} serves "${after?.version ?? 'nothing readable'}". Check the production alias in Vercel.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

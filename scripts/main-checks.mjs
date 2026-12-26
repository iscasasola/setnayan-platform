#!/usr/bin/env node
/**
 * main-checks — runs the full checks on main every two hours instead of on every merge (owner, 2026-12-25).
 *
 * Runs on every push to main, takes seconds, and does two things:
 *   1. Starts ci.yml and e2e.yml on main when the last run of each began two hours ago or more.
 *   2. Goes red, once, for each full run on main that failed since it last looked. A run started by a workflow belongs
 *      to github-actions[bot], so GitHub emails nobody when it fails. This job belongs to whoever merged.
 *
 * Why not just a `schedule:` in ci.yml: GitHub runs schedules late. deploy-prod's two-hourly one fired 5–8 hours apart
 * on 24–25 Dec 2026. A merge is a reliable clock; the schedule in main-checks.yml only covers the last merges of a day.
 *
 *   env GITHUB_TOKEN (actions: write), GITHUB_REPOSITORY, GITHUB_SHA, RUN_ID
 */
import { pathToFileURL } from 'node:url';

export const WORKFLOWS = ['ci.yml', 'e2e.yml'];
export const EVERY_MS = 2 * 60 * 60 * 1000;

/** Runs that checked main. A cancelled run checked nothing, so it neither resets the clock nor counts as a failure. */
const onMain = (runs) =>
  runs.filter((r) => r.head_branch === 'main' && r.event !== 'pull_request' && r.conclusion !== 'cancelled');

/** @returns {{ start: boolean, why: string }} */
export function isDue(runs, tip, now) {
  const mine = onMain(runs);
  if (mine.some((r) => r.head_sha === tip)) return { start: false, why: 'this commit is already checked or being checked' };
  if (mine.length === 0) return { start: true, why: 'no earlier run found' };
  const age = now - Math.max(...mine.map((r) => Date.parse(r.created_at)));
  return { start: age >= EVERY_MS, why: `the last run began ${Math.round(age / 60_000)} min ago` };
}

/** When main-checks last finished a look, or null. Runs GitHub dropped from the queue never looked. */
export function lastLook(ownRuns, runId) {
  const looked = ownRuns.filter((r) => String(r.id) !== String(runId) && ['success', 'failure'].includes(r.conclusion));
  return looked.length ? Math.max(...looked.map((r) => Date.parse(r.created_at))) : null;
}

/** Full runs on main that finished badly since `since`. */
export function newlyRed(runs, since) {
  if (since === null) return [];
  return onMain(runs).filter(
    (r) => r.status === 'completed' && r.conclusion !== 'success' && Date.parse(r.updated_at) >= since,
  );
}

async function main() {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_SHA, RUN_ID } = process.env;
  const base = `${process.env.GITHUB_API_URL || 'https://api.github.com'}/repos/${GITHUB_REPOSITORY}/actions/workflows`;
  const call = async (method, path, body) => {
    const res = await fetch(`${base}/${path}`, {
      method,
      headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json' },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status} ${await res.text()}`);
    return res.status === 204 ? null : res.text().then((t) => (t ? JSON.parse(t) : null));
  };
  const runsOf = async (file) => (await call('GET', `${file}/runs?branch=main&per_page=50`)).workflow_runs;

  const since = lastLook(await runsOf('main-checks.yml'), RUN_ID);
  for (const file of WORKFLOWS) {
    const runs = await runsOf(file);
    const { start, why } = isDue(runs, GITHUB_SHA, Date.now());
    if (start) await call('POST', `${file}/dispatches`, { ref: 'main' });
    console.log(`${file}: ${start ? 'started' : 'not started'} — ${why}`);
    for (const r of newlyRed(runs, since)) {
      console.log(`::error::${file} FAILED on main (${r.conclusion}) at ${r.head_sha.slice(0, 9)}: ${r.html_url}`);
      process.exitCode = 1;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

#!/usr/bin/env node
/**
 * ci-report-checks — post REQUIRED checks under their exact names from inside
 * one job (the last step of the `guards` and `build` jobs in .github/workflows/ci.yml).
 *
 * WHY (2026-11-18): GitHub Pro runs at most 40 jobs at once on this account,
 * and one ci.yml run used to start 24 — eight of them seconds-long jobs that
 * were each a REQUIRED check under its own name. They are steps of `guards`
 * now. Branch protection still waits for each name, so this script posts one
 * result per name to the PR's head commit.
 *
 * 🚨 COMMIT STATUSES, NOT CHECK RUNS (2026-12-08, PR #8881 head 4d33e4f7ec).
 * Until today this posted check runs (POST /check-runs). GitHub files a check
 * run created with GITHUB_TOKEN into the commit's FIRST github-actions check
 * suite — on #8881 that was auto-merge.yml's. A second `pull_request` event on
 * the same commit (`labeled`, `ready_for_review`) starts a NEWER run of that
 * workflow, its newer suite supersedes the old one, and branch protection stops
 * reading every check run in the old one. The PR sat BLOCKED with every check
 * green: "9 of 13 required status checks are expected". The only cure was a
 * new commit.
 *
 * A commit status (POST /statuses/<sha>) belongs to no check suite, so no
 * later run of any workflow can strand it, and for one context the NEWEST
 * status wins. Created with the job's GITHUB_TOKEN, its creator is the GitHub
 * Actions app — the app (15368) branch protection pins these names to — so
 * nothing in branch protection changes. scripts/lib/ci-shape.mjs ›
 * strandableCheckProblems fails any other script that creates check runs.
 *
 * Input (env):
 *   REPORT        one line per check: `<exact name>=<outcome>[,<outcome>…]`
 *   HEAD_SHA      the commit branch protection reads (PR head, not the merge commit)
 *   GITHUB_TOKEN  the job's token (needs `statuses: write`)
 *   GITHUB_REPOSITORY, RUN_URL
 *
 * FAIL-CLOSED: a check is green only when every outcome on its line is exactly
 * `success` (scripts/lib/ci-shape.mjs › reportConclusions). This script exits
 * non-zero if any post is refused, so a check that could not be reported is a
 * red step in the job, never a silent "expected" on the PR.
 */

import { reportConclusions, reportStatusBody } from './lib/ci-shape.mjs';

const { REPORT, HEAD_SHA, GITHUB_TOKEN, GITHUB_REPOSITORY, RUN_URL = '' } = process.env;
const api = process.env.GITHUB_API_URL || 'https://api.github.com';

const checks = reportConclusions(REPORT);
if (checks.length === 0) {
  console.error('::error title=report required checks::REPORT is empty — no required check was posted.');
  process.exit(1);
}
if (!HEAD_SHA || !GITHUB_TOKEN || !GITHUB_REPOSITORY) {
  console.error('::error title=report required checks::HEAD_SHA, GITHUB_TOKEN and GITHUB_REPOSITORY are all needed.');
  process.exit(1);
}

let refused = 0;
for (const c of checks) {
  const ok = c.conclusion === 'success';
  let res;
  try {
    res = await fetch(`${api}/repos/${GITHUB_REPOSITORY}/statuses/${encodeURIComponent(HEAD_SHA)}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${GITHUB_TOKEN}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'content-type': 'application/json',
      },
      body: JSON.stringify(reportStatusBody(c, RUN_URL)),
    });
  } catch (e) {
    refused++;
    console.error(`::error title=report ${c.name}::Could not reach GitHub to post the status: ${e?.message ?? e}`);
    continue;
  }
  if (!res.ok) {
    refused++;
    console.error(`::error title=report ${c.name}::GitHub refused the commit status (${res.status}): ${(await res.text()).slice(0, 300)}`);
    continue;
  }
  const body = await res.json();
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${c.name}  → status ${body.id} (${body.state}, by ${body.creator?.login ?? '?'}) on ${HEAD_SHA.slice(0, 9)}`);
}
if (refused) process.exit(1);
console.log(`\nPosted ${checks.length} required check(s) by name, as commit statuses.`);

#!/usr/bin/env node
/**
 * lint-ci-gate — is the required CI gate still worth requiring?
 *
 * "typecheck + lint" passes when every job in its `needs:` passed. That is only
 * a control if the LIST is right, and a list fails open quietly. This reads the
 * workflow text (no network, no install) and fails when:
 *
 *   · a job is in nobody's `needs:` and is not itself a required name — it goes
 *     red on the PR page and the PR merges anyway;
 *   · a required name is no longer reported by exactly one place (the name of
 *     one job, or one line of a "report the required checks" step) — branch
 *     protection would wait on a check that never reports, or on an ambiguous one;
 *   · a report step could be skipped, posts to the merge commit instead of the
 *     PR head, lacks `statuses: write`, or reads a step id its job does not have;
 *   · any script or workflow creates check runs through the API outside
 *     CHECK_RUN_WRITERS — a later run on the same commit strands them (#8881);
 *   · the gate lost `if: always()` (a skipped required check counts as passed),
 *     or stopped reading the whole `needs` list;
 *   · something the gate used to run as a step is run by no job it needs;
 *   · a shard list skips a number, lacks `fail-fast: false`, or its flag sits
 *     where node ignores it;
 *   · a test step is piped through `tee` without `shell: bash` (no pipefail).
 *
 * The rules are in scripts/lib/ci-shape.mjs; scripts/ci-gate.test.mjs holds
 * each of them to a sabotaged workflow.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shapeProblems, parseJobs, parseReportedChecks, strandableCheckProblems, checkWriterCandidates, GATE_NAME, REQUIRED_CONTEXTS } from './lib/ci-shape.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WF = path.join(ROOT, '.github', 'workflows');
const ci = fs.readFileSync(path.join(WF, 'ci.yml'), 'utf8');
const others = {};
for (const f of fs.readdirSync(WF)) {
  if (f !== 'ci.yml' && /\.ya?ml$/.test(f)) others[f] = fs.readFileSync(path.join(WF, f), 'utf8');
}
const webPackage = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps', 'web', 'package.json'), 'utf8'));

// Every script and workflow that could create a check run through the API (#8881: those can be stranded).
const candidates = {};
const walk = (rel) => {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return;
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const r = path.posix.join(rel, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(r); }
    else if (checkWriterCandidates(r)) candidates[r] = fs.readFileSync(path.join(ROOT, r), 'utf8');
  }
};
for (const dir of ['scripts', 'apps/web/scripts', '.github']) walk(dir);

const problems = [...shapeProblems({ ci, others, webPackage }), ...strandableCheckProblems(candidates)];
if (problems.length) {
  console.error(`FAIL · lint-ci-gate — ${problems.length} problem(s) with the required CI gate:\n`);
  for (const p of problems) console.error(`  ✗ ${p}\n`);
  console.error('The required names are a mirror of branch protection. Re-measure before changing the list:');
  console.error("  gh api repos/iscasasola/setnayan-platform/branches/main/protection --jq '.required_status_checks.contexts'");
  process.exit(1);
}
const gate = parseJobs(ci).find((j) => j.name === GATE_NAME);
const reported = parseReportedChecks(ci);
console.log(`✓ lint-ci-gate: "${GATE_NAME}" stands for ${gate.needs.length} jobs (${gate.needs.join(', ')}); all ${REQUIRED_CONTEXTS.length} required names are each reported exactly once (${REQUIRED_CONTEXTS.length - reported.length} as job names, ${reported.length} posted by name as commit statuses from the ${[...new Set(reported.map((r) => r.job))].join(', ') || '—'} job); no script creates a check run a later suite could strand.`);

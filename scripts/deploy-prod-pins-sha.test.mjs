/**
 * Production never serves a commit whose migrations were not pushed (8 Dec 2026).
 *
 * Run: node --test scripts/deploy-prod-pins-sha.test.mjs   (pure node, no install)
 *
 * Measured: deploy-prod ran `db push` on c5782cd, #8888 (f4ec586, migration
 * 20271382259175) merged, and the Vercel deploy HOOK built main's tip, so
 * production served f4ec586 with that migration unapplied. A hook carries no
 * commit. These tests hold the fix in place:
 *   · no workflow fires a deploy hook (or any deploy that names no commit);
 *   · deploy-prod's only deploy is scripts/vercel-deploy-sha.mjs, given github.sha,
 *     reached only after `db push` succeeded on that same checkout;
 *   · Vercel's own git builds of main stay off (they would build the tip too);
 *   · the script pins gitSource.sha, refuses anything but a full sha, and is red
 *     when Vercel builds another commit or production serves another commit;
 *   · it NEVER deploys backward: a re-run of an old run, or a dispatch of an old
 *     ref, would put old code over a newer database (controller review of #8918).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pinnedDeploymentBody, builtWhatWasAsked, servesSha, buildState, deployDirection } from './vercel-deploy-sha.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const WF = path.join(ROOT, '.github/workflows');
const workflows = Object.fromEntries(fs.readdirSync(WF).filter((f) => /\.ya?ml$/.test(f)).map((f) => [f, fs.readFileSync(path.join(WF, f), 'utf8')]));
const DEPLOY = workflows['deploy-prod.yml'];
const code = (text) => text.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');

/** deploy-prod's steps, in order: { name, id, if, body }. */
function steps(text) {
  const out = [];
  const lines = text.split('\n');
  let cur = null;
  for (const l of lines) {
    const m = /^ {6}- (?:name|uses|id):\s*(.*)$/.exec(l);
    if (m) {
      if (cur) out.push(cur);
      cur = { body: l + '\n' };
      continue;
    }
    if (cur && (/^ {8}\S/.test(l) || /^ {10,}/.test(l) || l.trim() === '' || /^\s*#/.test(l))) cur.body += l + '\n';
    else if (cur && /^ {0,5}\S/.test(l)) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out.map((s) => ({
    ...s,
    name: /^ {6}- name:\s*(.*)$|^ {8}name:\s*(.*)$/m.exec(s.body)?.slice(1).find(Boolean)?.trim() ?? '',
    id: /^ {6}- id:\s*(\S+)|^ {8}id:\s*(\S+)/m.exec(s.body)?.slice(1).find(Boolean) ?? '',
    if: /^ {8}if:\s*(.*)$/m.exec(s.body)?.[1]?.trim() ?? '',
    run: /^ {8}run:\s*(.*)$/m.exec(s.body)?.[1]?.trim() ?? '',
  }));
}

/* ── the workflows ──────────────────────────────────────────────────────────*/

test('🚨 no workflow fires a Vercel deploy hook — a hook builds the branch TIP, not the migrated commit', () => {
  for (const [f, text] of Object.entries(workflows)) {
    const c = code(text);
    assert.doesNotMatch(c, /VERCEL_DEPLOY_HOOK_URL|\/integrations\/deploy\//, `${f} fires a deploy hook`);
    assert.doesNotMatch(c, /\bvercel\b[^\n]*\s--prod\b/, `${f} runs \`vercel --prod\` — use scripts/vercel-deploy-sha.mjs, which pins the sha`);
  }
});

test('🚨 deploy-prod deploys ONLY through the pinned script, given github.sha', () => {
  const s = steps(DEPLOY);
  const deploys = s.filter((x) => /vercel-deploy-sha\.mjs/.test(x.run));
  assert.equal(deploys.length, 1, 'exactly one deploy step');
  assert.equal(deploys[0].run, 'node scripts/vercel-deploy-sha.mjs');
  assert.match(deploys[0].body, /^ {10}DEPLOY_SHA:\s*\$\{\{\s*github\.sha\s*\}\}\s*$/m, 'DEPLOY_SHA must be github.sha — the commit the checkout (and db push) used');
  assert.match(deploys[0].body, /^ {10}GITHUB_REPOSITORY_ID:\s*\$\{\{\s*github\.repository_id\s*\}\}\s*$/m);
  assert.match(DEPLOY, /^ {6}VERCEL_TOKEN:\s*\$\{\{\s*secrets\.VERCEL_API_TOKEN\s*\}\}/m);
  assert.match(deploys[0].body, /^ {10}GH_TOKEN:\s*\$\{\{\s*github\.token\s*\}\}\s*$/m, 'the never-backward check needs the compare API');
});

test('🚨 the deploy is reached only after `db push` SUCCEEDED on the same checkout', () => {
  const s = steps(DEPLOY);
  const iCheckout = s.findIndex((x) => /actions\/checkout@/.test(x.body));
  const iPush = s.findIndex((x) => x.run === 'supabase db push --include-all --yes');
  const iDeploy = s.findIndex((x) => /vercel-deploy-sha\.mjs/.test(x.run));
  assert.ok(iCheckout >= 0 && iPush > iCheckout && iDeploy > iPush, 'checkout → db push → deploy, in that order');
  assert.doesNotMatch(s[iCheckout].body, /^ {10}ref:/m, 'the checkout must be github.sha (no `ref:`) — the commit DEPLOY_SHA names');
  assert.equal(s[iPush].id, 'push');
  assert.doesNotMatch(s[iPush].body, /continue-on-error/, 'a failed db push must stop the job');
  // The deploy's `if:` must keep the implicit success(): a failed db push skips it.
  assert.doesNotMatch(s[iDeploy].if, /always\(\)|failure\(\)|cancelled\(\)/, 'the deploy step must not run after a failed step');
  assert.doesNotMatch(s[iDeploy].body, /continue-on-error/);
  for (const x of s.slice(iPush + 1, iDeploy)) {
    assert.doesNotMatch(x.body, /actions\/checkout@|git (checkout|switch|reset|pull)\b/, `step "${x.name}" moves the checkout between db push and the deploy`);
  }
  // Nothing else in the job deploys after a failure either: the marker moves only on success, to the same sha.
  const marker = s.find((x) => /deployed-prod/.test(x.name));
  assert.match(marker.body, /git tag -f deployed-prod "\$GITHUB_SHA"/);
  assert.doesNotMatch(marker.if, /always\(\)|failure\(\)/);
});

test("🚨 Vercel's own git builds of main stay OFF — they would build the tip with no db push at all", () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/web/vercel.json'), 'utf8'));
  assert.equal(vercel.git?.deploymentEnabled?.main, false);
});

/* ── the script's pure core ─────────────────────────────────────────────────*/

const SHA = 'f4ec586428b4cb8103c54f195c6d8f08e13e3924';
const OTHER = 'c5782cd161aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

test('the deployment body pins gitSource.sha to production, and refuses anything but a full sha', () => {
  assert.deepEqual(pinnedDeploymentBody({ projectName: 'web', projectId: 'prj_1', repoId: '42', sha: SHA }), {
    name: 'web', project: 'prj_1', target: 'production', gitSource: { type: 'github', repoId: 42, ref: 'main', sha: SHA },
  });
  for (const bad of ['main', 'f4ec586', '', undefined, SHA.toUpperCase(), `${SHA}0`]) {
    assert.throws(() => pinnedDeploymentBody({ projectName: 'web', projectId: 'prj_1', repoId: '42', sha: bad }), /full 40-character commit/, String(bad));
  }
  assert.throws(() => pinnedDeploymentBody({ projectName: 'web', projectId: 'prj_1', repoId: 'iscasasola/setnayan-platform', sha: SHA }), /numeric repository id/);
});

test('only the exact commit counts as built and served; a missing answer is never a yes', () => {
  assert.equal(builtWhatWasAsked({ meta: { githubCommitSha: SHA } }, SHA).ok, true);
  assert.equal(builtWhatWasAsked({ meta: { githubCommitSha: OTHER } }, SHA).ok, false);
  assert.equal(builtWhatWasAsked({}, SHA).ok, false);
  assert.equal(servesSha({ version: 'f4ec586' }, SHA), true);
  assert.equal(servesSha({ version: 'c5782cd' }, SHA), false);
  assert.equal(servesSha({ version: 'dev' }, SHA), false);
  assert.equal(servesSha(null, SHA), false);
  assert.deepEqual(['READY', 'ERROR', 'CANCELED', 'BLOCKED', 'BUILDING', 'QUEUED', undefined].map(buildState), ['ready', 'failed', 'failed', 'failed', 'waiting', 'waiting', 'waiting']);
});

test('🚨 NEVER BACKWARD: identical or ahead of production, and on main — everything else, or anything unread, is red', () => {
  const base = { deploySha: SHA, servedSha: OTHER, healthVersion: OTHER.slice(0, 7), servedVsDeploy: 'ahead', deployVsMain: 'identical' };
  assert.equal(deployDirection(base).ok, true, 'ahead of production, main tip');
  assert.equal(deployDirection({ ...base, deployVsMain: 'ahead' }).ok, true, 'an ancestor of main that is still ahead of production');
  assert.equal(deployDirection({ ...base, servedSha: SHA, healthVersion: SHA.slice(0, 7), servedVsDeploy: 'identical' }).ok, true, 'redeploying what production serves');
  const no = (patch, re) => {
    const r = deployDirection({ ...base, ...patch });
    assert.equal(r.ok, false, JSON.stringify(patch));
    assert.match(r.reason, re);
  };
  no({ servedVsDeploy: 'behind' }, /refusing to deploy backward: production serves c5782cd16, this run is f4ec58642/);
  no({ servedVsDeploy: 'diverged' }, /refusing to deploy backward/);
  no({ deployVsMain: 'behind' }, /is not on main/);
  no({ deployVsMain: 'diverged' }, /is not on main/);
  no({ servedVsDeploy: null }, /could not compare production/);
  no({ deployVsMain: null }, /could not compare f4ec58642 with main/);
  no({ servedSha: null }, /could not read the full sha production serves/);
  no({ servedSha: 'c5782cd' }, /could not read the full sha/);
  no({ healthVersion: null }, /\/api\/health says "nothing readable"/);
  no({ healthVersion: 'f4ec586' }, /refusing rather than guessing which one is live/);
});

/* ── end to end, against a stub Vercel and a stub health endpoint ───────────*/

/**
 * @param {{built?:string, states?:string[], served?:string, env?:object}} o
 */
async function deployAgainst(o = {}) {
  const calls = [];
  let polls = 0;
  const states = o.states ?? ['QUEUED', 'BUILDING', 'READY'];
  let looks = 0;
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : null;
      calls.push({ method: req.method, url: req.url, body });
      const send = (code, json) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(json));
      const dep = (state) => ({ id: 'dpl_1', url: 'x.vercel.app', readyState: state, meta: { githubCommitSha: o.built ?? body?.gitSource?.sha ?? SHA } });
      if (req.method === 'GET' && req.url.startsWith('/v13/deployments/setnayan.com?teamId=team_1')) {
        return o.prod === null ? send(404, {}) : send(200, { id: 'dpl_prod', meta: { githubCommitSha: o.prod ?? OTHER } });
      }
      if (req.method === 'GET' && req.url.startsWith('/repos/o/r/compare/')) {
        const [b, h] = decodeURIComponent(req.url.slice('/repos/o/r/compare/'.length)).split('...');
        const key = h === 'main' ? 'toMain' : 'fromProd';
        const status = (o.compare ?? {})[key] ?? (b === h || key === 'toMain' ? 'identical' : 'ahead');
        return status === 500 ? send(500, {}) : send(200, { status });
      }
      if (req.method === 'GET' && req.url.startsWith('/v9/projects/prj_1?teamId=team_1')) return send(200, { name: 'setnayan-platform-web' });
      if (req.method === 'POST' && req.url === '/v13/deployments?teamId=team_1') return send(200, dep(states[0]));
      if (req.method === 'GET' && req.url.startsWith('/v13/deployments/dpl_1?teamId=team_1')) {
        const blip = (o.blips ?? [])[looks++] ?? (o.alwaysBlip || null);
        if (blip === 'drop') return req.socket.destroy();
        if (blip === 'hang') return undefined;
        if (blip) return send(blip, {});
        return send(200, dep(states[Math.min(++polls, states.length - 1)]));
      }
      if (req.method === 'GET' && req.url.startsWith('/api/health')) {
        const created = calls.some((c) => c.method === 'POST');
        return send(200, { ok: true, version: (created ? o.served ?? SHA : o.prod ?? OTHER).slice(0, 7) });
      }
      return send(404, {});
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const env = {
    PATH: process.env.PATH, VERCEL_TOKEN: 't', VERCEL_ORG_ID: 'team_1', VERCEL_PROJECT_ID: 'prj_1', DEPLOY_SHA: SHA, GITHUB_REPOSITORY_ID: '42',
    VERCEL_API_URL: base, HEALTH_URL: `${base}/api/health`, POLL_MS: '1', HEALTH_TRIES: '3', WAIT_MIN: '1',
    GH_TOKEN: 'g', GITHUB_REPOSITORY: 'o/r', GITHUB_API_URL: base, ...o.env,
  };
  const out = await new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(HERE, 'vercel-deploy-sha.mjs')], { env });
    let text = '';
    child.stdout.on('data', (d) => (text += d));
    child.stderr.on('data', (d) => (text += d));
    child.on('close', (status) => resolve({ status, text }));
  });
  server.closeAllConnections();
  server.close();
  return { ...out, calls, creates: calls.filter((c) => c.method === 'POST') };
}

test('🔒 end to end: one production deployment of EXACTLY the migrated sha, green only once production serves it', async () => {
  const r = await deployAgainst();
  assert.equal(r.status, 0, r.text);
  assert.equal(r.creates.length, 1);
  assert.deepEqual(r.creates[0].body, { name: 'setnayan-platform-web', project: 'prj_1', target: 'production', gitSource: { type: 'github', repoId: 42, ref: 'main', sha: SHA } });
});

test('🚨 end to end: red when Vercel built another commit, the build failed, or production serves another commit', async () => {
  const other = await deployAgainst({ built: OTHER });
  assert.equal(other.status, 1);
  assert.match(other.text, /not f4ec586428b4/);
  const failed = await deployAgainst({ states: ['QUEUED', 'ERROR'] });
  assert.equal(failed.status, 1);
  assert.match(failed.text, /ended ERROR/);
  const stale = await deployAgainst({ served: OTHER });
  assert.equal(stale.status, 1);
  assert.match(stale.text, /serves "c5782cd"/);
});

test('🚨 end to end NEVER BACKWARD: behind, diverged, off main or an unreadable production deploys NOTHING', async () => {
  for (const [label, o] of [
    ['behind production (a re-run of an old run)', { compare: { fromProd: 'behind' } }],
    ['diverged from production', { compare: { fromProd: 'diverged' } }],
    ['not on main (a dispatch of another ref)', { compare: { toMain: 'diverged' } }],
    ['the compare failed', { compare: { fromProd: 500 } }],
    ['production unreadable', { prod: null }],
  ]) {
    const r = await deployAgainst(o);
    assert.equal(r.status, 1, label);
    assert.equal(r.creates.length, 0, `${label}: nothing may be deployed`);
    assert.match(r.text, /Nothing was deployed; the marker is not moved/, label);
  }
  const back = await deployAgainst({ compare: { fromProd: 'behind' } });
  assert.match(back.text, /refusing to deploy backward: production serves c5782cd16, this run is f4ec58642/);
  const same = await deployAgainst({ prod: SHA });
  assert.equal(same.status, 0, `redeploying what production serves is allowed: ${same.text}`);
  const noGh = await deployAgainst({ env: { GH_TOKEN: '' } });
  assert.equal(noGh.status, 1);
  assert.equal(noGh.calls.length, 0);
});

test('🚨 end to end: a branch name, a short sha or missing secrets deploy NOTHING', async () => {
  for (const DEPLOY_SHA of ['main', 'f4ec586', '']) {
    const r = await deployAgainst({ env: { DEPLOY_SHA } });
    assert.equal(r.status, 1, DEPLOY_SHA);
    assert.equal(r.calls.length, 0, `no call to Vercel for DEPLOY_SHA="${DEPLOY_SHA}"`);
  }
  const r = await deployAgainst({ env: { VERCEL_TOKEN: '' } });
  assert.equal(r.status, 1);
  assert.equal(r.calls.length, 0);
});

test('🔒 end to end: a look at the build that gets no answer is looked at again, and creates nothing twice', async () => {
  const r = await deployAgainst({ blips: ['drop', 502, 'hang', 429], env: { READ_TIMEOUT_MS: '200' } });
  assert.equal(r.status, 0, r.text);
  assert.equal(r.creates.length, 1, 'one deployment, however many looks failed');
});

test('🚨 end to end: never an answer, or a refusal, is still red', async () => {
  const silent = await deployAgainst({ alwaysBlip: 'drop', env: { WAIT_MIN: '0.01' } });
  assert.equal(silent.status, 1, silent.text);
  assert.match(silent.text, /not READY after/);
  const refused = await deployAgainst({ blips: [403] });
  assert.equal(refused.status, 1, refused.text);
  assert.match(refused.text, /answered 403/);
});

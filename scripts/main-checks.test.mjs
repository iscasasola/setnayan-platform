import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { EVERY_MS, WORKFLOWS, isDue, lastLook, newlyRed } from './main-checks.mjs';

const NOW = Date.parse('2026-12-26T12:00:00Z');
const ago = (min) => new Date(NOW - min * 60_000).toISOString();
const run = (o = {}) => ({
  id: 1, head_branch: 'main', event: 'workflow_dispatch', status: 'completed', conclusion: 'success',
  head_sha: 'old', created_at: ago(60), updated_at: ago(40), html_url: 'https://run', ...o,
});

test('due at two hours, not before', () => {
  assert.equal(EVERY_MS, 7_200_000);
  assert.equal(isDue([run({ created_at: ago(119) })], 'new', NOW).start, false);
  assert.equal(isDue([run({ created_at: ago(120) })], 'new', NOW).start, true);
  assert.equal(isDue([], 'new', NOW).start, true);
});

test('the newest run sets the clock, and a run in progress counts', () => {
  const runs = [run({ created_at: ago(500) }), run({ created_at: ago(10), status: 'in_progress', conclusion: null })];
  assert.equal(isDue(runs, 'new', NOW).start, false);
});

test('a cancelled run or a pull request run does not reset the clock', () => {
  const runs = [run({ created_at: ago(5), conclusion: 'cancelled' }), run({ created_at: ago(5), event: 'pull_request' }), run({ created_at: ago(180) })];
  assert.equal(isDue(runs, 'new', NOW).start, true);
});

test('a commit that was already checked is not checked again, however old the run', () => {
  assert.equal(isDue([run({ head_sha: 'tip', created_at: ago(900) })], 'tip', NOW).start, false);
  assert.equal(isDue([run({ head_sha: 'tip', created_at: ago(900), conclusion: 'cancelled' })], 'tip', NOW).start, true);
});

test('a failed run is reported by the next look only', () => {
  const failed = run({ conclusion: 'failure', updated_at: ago(30) });
  assert.equal(newlyRed([failed], Date.parse(ago(45))).length, 1);
  assert.equal(newlyRed([failed], Date.parse(ago(15))).length, 0);
  assert.equal(newlyRed([run({ conclusion: 'timed_out', updated_at: ago(30) })], Date.parse(ago(45))).length, 1);
  assert.equal(newlyRed([run(), run({ conclusion: 'cancelled' }), run({ status: 'in_progress', conclusion: null })], 0).length, 0);
});

test('a look that was dropped from the queue, or is this one, is not the last look', () => {
  const own = [run({ id: 9, created_at: ago(0) }), run({ id: 8, created_at: ago(5), conclusion: 'cancelled' }), run({ id: 7, created_at: ago(25), conclusion: 'failure' })];
  assert.equal(lastLook(own, '9'), Date.parse(ago(25)));
  assert.equal(lastLook([], '9'), null);
});

/** Run the real script against a stand-in GitHub. */
async function look(files, refuse = false) {
  const posts = [];
  const server = http.createServer((req, res) => {
    const file = req.url.match(/workflows\/([^/]+)\//)[1];
    if (req.method === 'POST') {
      let body = '';
      req.on('data', (c) => (body += c));
      return req.on('end', () => { posts.push([file, JSON.parse(body)]); res.writeHead(refuse ? 403 : 204).end(); });
    }
    res.end(JSON.stringify({ workflow_runs: files[file] ?? [] }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const env = { ...process.env, GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, GITHUB_REPOSITORY: 'o/r', GITHUB_SHA: 'tip', RUN_ID: '9', GITHUB_TOKEN: 't' };
  const out = await new Promise((r) => execFile(process.execPath, [fileURLToPath(new URL('./main-checks.mjs', import.meta.url))], { env }, (e, stdout) => r({ code: e?.code ?? 0, stdout })));
  server.close();
  return { ...out, posts };
}
const recent = (min, o) => run({ created_at: new Date(Date.now() - min * 60_000).toISOString(), updated_at: new Date(Date.now() - min * 60_000).toISOString(), ...o });

test('it starts the checks on main when they are due, and not before', async () => {
  const due = await look({ 'ci.yml': [recent(200)] });
  assert.deepEqual(due.posts, [['ci.yml', { ref: 'main' }]]);
  assert.equal(due.code, 0);
  assert.deepEqual((await look({ 'ci.yml': [recent(20)] })).posts, []);
});

test('a failed full run turns it red, and a due check is still started', async () => {
  const r = await look({ 'main-checks.yml': [recent(300, { id: 7 })], 'ci.yml': [recent(200, { conclusion: 'failure' })] });
  assert.equal(r.code, 1);
  assert.match(r.stdout, /::error::ci\.yml FAILED on main/);
  assert.deepEqual(r.posts.map(([f]) => f), WORKFLOWS);
});

test('a refused start is red, never quiet', async () => {
  assert.notEqual((await look({}, true)).code, 0);
});

test('the workflows it starts can be started, never run on a push, and always finish on main', () => {
  for (const file of WORKFLOWS) {
    const yml = fs.readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), 'utf8');
    const on = yml.slice(yml.indexOf('\non:'), yml.indexOf('\nconcurrency:'));
    assert.match(on, /^ {2}workflow_dispatch:/m, file);
    assert.doesNotMatch(on, /^ {2}push:/m, `${file} runs on every merge again`);
    assert.match(yml, /^ {2}cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}$/m, file);
  }
});

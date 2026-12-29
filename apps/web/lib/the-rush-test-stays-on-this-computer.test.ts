/**
 * 🛡 THE RUSH TEST NEVER LEAVES THIS COMPUTER (DECISION_LOG 2026-10-28 "NO EVENT HUB MAY CRASH"; a fan-out at the live
 * site on 20 Aug took it down). Two locks, both RUN here: the test refuses any address that is not local, and the server
 * it drives runs behind a preload that refuses every outside connection.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';

const scripts = join(__dirname, '..', 'scripts');
const env = { ...process.env, GUEST_SESSION_SECRET: 'a-made-up-value-for-this-test-only-000', NODE_OPTIONS: '' };
const run = (args: string[], more: Record<string, string> = {}) =>
  spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...env, ...more }, timeout: 20_000 });

for (const flag of ['--base', '--stub']) {
  test(`the rush test refuses a ${flag} that is not this computer`, () => {
    const r = run([join(scripts, 'load-test-rsvp-papic.mjs'), flag, 'https://example.invalid']);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /^refusing https:\/\/example\.invalid/);
  });
}

test('behind the preload, no outside address can be reached — by fetch or by https', () => {
  const code = `
    fetch('https://example.invalid/').then(() => console.log('REACHED'), (e) => console.log('fetch', e.cause && e.cause.message));
    require('node:https').get('https://example.invalid/', () => console.log('REACHED')).on('error', (e) => console.log('https', e.message));`;
  const r = run(['--require', join(scripts, 'lab-only-network.cjs'), '-e', code], { LAB_STUB: 'http://127.0.0.1:9' });
  assert.doesNotMatch(r.stdout, /REACHED/);
  assert.match(r.stdout, /fetch lab-only-network: refused example\.invalid/);
  assert.match(r.stdout, /https lab-only-network: refused example\.invalid/);
});

test('the preload will not start with a stand-in that is somewhere else', () => {
  const r = run(['--require', join(scripts, 'lab-only-network.cjs'), '-e', '0'], { LAB_STUB: 'https://example.invalid' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /LAB_STUB must be on this computer/);
});

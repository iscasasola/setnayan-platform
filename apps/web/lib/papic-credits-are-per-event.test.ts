/**
 * PAPIC CREDITS ARE PER EVENT. Owner, 4 Dec 2026: *"change it to per event. It has always been per event."*
 *
 * Papic credits belong to one event (DECISION_LOG 2026-08-21 "it needs to be in a new event"; 2026-12-01: a guest's own
 * credits expire with the event, no carry-over). So no line a person reads may say credits "never expire", "don't
 * expire", or that "nothing here renews or expires". The sweep reads every non-test source file under `app/` and `lib/`
 * with comments stripped, so a docblock that quotes the old words cannot trip it and cannot satisfy it either.
 *
 * Out of scope on purpose: supplier wallets, badge rewards and quotes have their own rules ("never expires" is true of
 * them), and none of their sentences pair "credits" with an expiry the way the old Papic copy did.
 *
 * SABOTAGE: put "Credits never expire" back into the Papic page's "What it costs" block → RED.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const FOREVER_CREDITS = [
  /credits?[^.\n]{0,40}\b(?:never|don[’']t|do not|doesn[’']t|does not|won[’']t|will not)\s+expire/i,
  /\b(?:never|don[’']t|do not)\s+expire[^.\n]{0,40}\bcredits?\b/i,
  /hindi nag-e-expire ang credits|credits?[^.\n]{0,40}hindi nag-e-expire/i,
  /nothing here renews or expires/i,
];

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(join(WEB, dir), { withFileTypes: true })) {
    const rel = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.next' || e.name === 'dev') continue;
      sourceFiles(rel, out);
    } else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && !/\.lab\.tsx$/.test(e.name)) {
      out.push(rel);
    }
  }
  return out;
}

test('no line a person reads says Papic credits never expire', () => {
  const files = [...sourceFiles('app'), ...sourceFiles('lib')];
  assert.ok(files.length > 500, `the sweep read only ${files.length} files: it is not reading the app`);
  const hits: string[] = [];
  for (const f of files) {
    const s = src(f);
    for (const re of FOREVER_CREDITS) {
      const m = s.match(re);
      if (m) hits.push(`${relative(WEB, join(WEB, f))}: "${m[0]}"`);
    }
  }
  assert.deepEqual(hits, [], 'Papic credits are per event (owner, 4 Dec 2026). Say "Credits are per event."');
});

test('the Papic page says credits are per event, where the old promise stood', () => {
  const page = src('app/(shell)/papic/page.tsx');
  assert.match(page, /Credits are per event, and they are not a subscription\./, 'the FAQ / cost line lost its per-event words');
  assert.match(page, /you don’t spend stays with that event\./, 'the cost block no longer says what happens to unspent credits');
});

test('the patterns catch the old sentences (a guard that never fires is not a guard)', () => {
  for (const old of [
    'Credits never expire, and they are not a subscription.',
    'one credit a photo, never expire.',
    'Every amount is repeatable, and nothing here renews or expires.',
    'Hindi nag-e-expire ang credits at walang subscription.',
    'Add credits any time; they never expire before your day.',
  ]) {
    assert.ok(FOREVER_CREDITS.some((re) => re.test(old)), `no pattern catches: ${old}`);
  }
  for (const ok of ['Credits are per event.', 'Purchased tokens never expire while your shop exists.', 'it never expires unused.']) {
    assert.ok(!FOREVER_CREDITS.some((re) => re.test(ok)), `a pattern cries wolf on: ${ok}`);
  }
});

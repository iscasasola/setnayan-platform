/**
 * The `do-not-auto-merge` label must be a CONTROL, not a convention.
 *
 * ── WHAT WENT WRONG (measured 2026-08-07) ──────────────────────────────────
 * `auto-merge.yml` arms auto-merge on every non-draft PR. A hold was added the
 * same morning — a label, a title string, and draft. But the label was only ever
 * consulted at `opened`, and NOTHING undid an arming afterwards:
 *
 *   label `do-not-auto-merge` created ....... 04:17:20Z
 *   #4186 opened ............................ 2026-08-06 11:46:40Z  (16h EARLIER)
 *   #4209 opened ............................ 04:02:57Z             (14m EARLIER)
 *   both labelled ........................... 04:17
 *   both MERGED ............................. 04:28:43 / 04:28:46
 *
 * Neither PR could have been opened carrying a label that did not exist yet.
 * Both were armed at open, wore the hold label for eleven minutes, and merged
 * anyway — one of them the public privacy notice published in the owner's name
 * as DPO, the very document the hold was invented to protect.
 *
 * 🔑 THE FIX'S OWN LESSON, ONE LEVEL DOWN. That PR's thesis was "a convention
 * that lives in someone's head is not a control" — and then it documented the
 * recovery step, `gh pr merge --disable-auto`, in a COMMENT. A comment is a
 * convention. `--disable-auto` appeared in the file exactly once, inside prose.
 *
 * ── WHAT THIS PINS ─────────────────────────────────────────────────────────
 * Not the wording — the wiring. Three things must all stay true, and each one
 * alone is enough to make the hold fake again.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WORKFLOW = join(HERE, '../../../.github/workflows/auto-merge.yml');
const src = readFileSync(WORKFLOW, 'utf8');

/** The `if:` block of a named job, up to the next top-level key. */
function jobCondition(job: string): string {
  const at = src.indexOf(`${job}:`);
  assert.ok(at > -1, `job \`${job}\` is missing from auto-merge.yml`);
  const after = src.slice(at);
  const ifAt = after.indexOf('if:');
  assert.ok(ifAt > -1 && ifAt < 1200, `job \`${job}\` has no \`if:\` guard`);
  return after.slice(ifAt, after.indexOf('runs-on:', ifAt));
}

test('the workflow listens for `labeled` at all', () => {
  const types = src.match(/types:\s*\[([^\]]*)\]/);
  assert.ok(types, 'auto-merge.yml declares no pull_request types');
  assert.match(
    types[1]!,
    /labeled/,
    'Without `labeled` in the trigger list, applying the hold label fires nothing ' +
      'and an already-armed PR stays armed — exactly how #4186 and #4209 merged.',
  );
});

test('a disarm job exists and actually runs --disable-auto', () => {
  assert.match(
    src,
    /disarm-on-hold-label:/,
    'the disarm job is gone — the label is decoration again',
  );
  // The whole point: --disable-auto must appear as a COMMAND, not only in prose.
  const runLines = src
    .split('\n')
    .filter((l) => !l.trim().startsWith('#'))
    .join('\n');
  assert.match(
    runLines,
    /--disable-auto/,
    'A recovery step that exists only in a comment is a convention, not a control. ' +
      'That is the precise mistake this job was written to correct.',
  );
});

test('the disarm job fires on the hold label, and only on it', () => {
  const cond = jobCondition('disarm-on-hold-label');
  assert.match(cond, /github\.event\.action\s*==\s*'labeled'/, 'disarm must be scoped to the labeled event');
  assert.match(
    cond,
    /github\.event\.label\.name\s*==\s*'do-not-auto-merge'/,
    'disarm must fire for the hold label specifically — disarming on ANY label ' +
      'would silently stop ordinary PRs from merging, and a guard that fires on ' +
      'the wrong thing teaches its reader to ignore it.',
  );
});

test('LABELLING A PR CAN NEVER BE WHAT ARMS IT', () => {
  const cond = jobCondition('enable-automerge');
  assert.match(
    cond,
    /github\.event\.action\s*!=\s*'labeled'/,
    'The arming job must exclude the labeled event. `labeled` is in the trigger ' +
      'list for the disarm job; if arming does not opt out, adding the hold label ' +
      'would ARM the very PR it was meant to stop — strictly worse than before.',
  );
});

test('the three documented holds are all still wired', () => {
  const cond = jobCondition('enable-automerge');
  assert.match(cond, /draft\s*==\s*false/, 'draft hold lost');
  assert.match(cond, /do-not-auto-merge/, 'label hold lost from the arming condition');
  assert.match(cond, /DO NOT AUTO-MERGE/, 'title hold lost');
});

/* ── THE RACE (2026-12-29, PR #9648) ─────────────────────────────────────────
 * `gh pr create --label` fires `opened` (whose payload may not carry the label
 * yet) and `labeled` together. The disarm job found nothing to disarm, and the
 * arming job armed in the same second. These tests RUN the shipped arming script
 * against a fake `gh`, so they hold the outcome, not the wording.
 */

/** The arming step's `run: |` script, dedented. */
function armingScript(): string {
  const job = src.slice(src.indexOf('\n  enable-automerge:'));
  const lines = job.slice(job.indexOf('run: |\n') + 'run: |\n'.length).split('\n');
  const end = lines.findIndex((l) => l.trim() !== '' && !l.startsWith(' '.repeat(10)));
  return (end === -1 ? lines : lines.slice(0, end)).map((l) => l.slice(10)).join('\n');
}

type Reply = 'clear' | 'held' | 'fail';

/** Run the script; each read of the PR takes the next reply (the last one repeats). */
function arm(replies: Reply[], { disarmFails = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'hold-label-'));
  try {
    writeFileSync(join(dir, 'replies'), replies.join('\n') + '\n');
    writeFileSync(join(dir, 'log'), '');
    writeFileSync(
      join(dir, 'gh'),
      `#!/bin/bash
case "$*" in
  api*) n=$(grep -c read "$DIR/log"); echo read >> "$DIR/log"
        r=$(sed -n "$((n + 1))p" "$DIR/replies"); [ -n "$r" ] || r=$(tail -1 "$DIR/replies")
        [ "$r" = fail ] && exit 1; echo "$r" ;;
  *--disable-auto*) echo disarm >> "$DIR/log"; exit ${disarmFails ? 1 : 0} ;;
  *--auto*) echo arm >> "$DIR/log" ;;
esac
`,
      { mode: 0o755 },
    );
    writeFileSync(join(dir, 'sleep'), '#!/bin/bash\n', { mode: 0o755 });
    const run = spawnSync('bash', ['-e', '-c', armingScript()], {
      env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}`, DIR: dir, PR: '1', REPO: 'o/r' },
      encoding: 'utf8',
    });
    const did = readFileSync(join(dir, 'log'), 'utf8').split('\n').filter((l) => l && l !== 'read');
    return { did, status: run.status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('an ordinary PR is armed and stays armed', () => {
  assert.deepEqual(arm(['clear', 'clear']), { did: ['arm'], status: 0 });
});

test('a label missing from the event payload but live on the PR stops the arming', () => {
  assert.deepEqual(arm(['held']), { did: [], status: 0 });
});

test('a label that lands WHILE arming is caught by the second read and disarmed', () => {
  assert.deepEqual(arm(['clear', 'held']), { did: ['arm', 'disarm'], status: 0 });
});

test('a PR whose labels cannot be read is never left armed', () => {
  assert.deepEqual(arm(['fail']), { did: [], status: 1 });
  assert.deepEqual(arm(['clear', 'fail']), { did: ['arm', 'disarm'], status: 0 });
});

test('one failed read is retried, not taken as an answer', () => {
  assert.deepEqual(arm(['fail', 'clear', 'clear']), { did: ['arm'], status: 0 });
});

test('a disarm that fails is loud', () => {
  const { did, status } = arm(['clear', 'held'], { disarmFails: true });
  assert.deepEqual(did, ['arm', 'disarm', 'disarm', 'disarm']);
  assert.equal(status, 1);
});

test('the live read checks all three holds', () => {
  const script = armingScript();
  assert.match(script, /\.draft\b/, 'draft hold lost from the live read');
  assert.match(script, /\.labels\[\]\.name; ascii_downcase == "do-not-auto-merge"/, 'label hold lost from the live read');
  assert.match(script, /\.title \| ascii_upcase \| contains\("DO NOT AUTO-MERGE"\)/, 'title hold lost from the live read');
});

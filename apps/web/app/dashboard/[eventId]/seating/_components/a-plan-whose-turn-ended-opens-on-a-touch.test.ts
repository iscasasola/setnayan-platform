/**
 * a-plan-whose-turn-ended-opens-on-a-touch.test.ts — the seat plan never sits read-only with no way out.
 *
 * ── Why ─────────────────────────────────────────────────────────────────────
 * Owner, 15 Dec 2026, on the Mac app (a WKWebView of setnayan.com) three days before the first real wedding: *"again. i
 * cannot drag the tables"* — and every press on the plan said "✓ The seat plan could not be opened for editing — try again
 * in a moment", for ever. The way in:
 *
 *   1. The window held the lock and editing worked. Then it went quiet past the server's 90 s line — the app hidden, the
 *      laptop asleep, the phone locked (timers stop) — or this person's other window let the lock go.
 *   2. The next heartbeat answered `lost` (or a write was refused for the lock → `notifyLost`). The hook set
 *      `why: 'held'`, `holderLabel: null`, `holderHeartbeatAt: null` — "a peer holds it" with no peer named and no beat.
 *   3. With no heartbeat known, the stale poll never offered Take over; `lockTakeable` asked again only from `idle`,
 *      stale, `failed` or `elsewhere`; and `sayEditFirst`, with nobody named, said the generic line — as a ✓ notice.
 *      Nothing asked the server again, so nothing ever changed. Only a reload got out.
 *
 * ── What holds it ───────────────────────────────────────────────────────────
 *  1. A turn that ended with nobody known is `lost`, and a touch asks again (`touchAsksAgain`) — the server hands it
 *     straight back to this person (`refreshed`), takes it from a holder gone quiet (`took_over`) or names who has it.
 *  2. Someone else live: their name, never the generic line; quiet past 90 s: a touch takes it (Edit reads Take over).
 *  3. A failed acquire: the next touch asks again, and the answer is said as a REFUSAL, never with a ✓.
 *  4. An acquire that never answers gives up (`ACQUIRE_GIVES_UP_MS`) instead of wedging every later ask.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { seatLockWords, SEAT_PLAN_NOT_OPENED } from '@/lib/seat-plan-steps';
import { ACQUIRE_GIVES_UP_MS, touchAsksAgain, type SeatingLockStatus, type SeatingViewOnlyWhy } from './use-seating-lock';

const HOOK = stripComments(readFileSync(join(__dirname, 'use-seating-lock.ts'), 'utf8'));
const ED = stripComments(readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8'));

test('1 · the dead end: a window whose turn ended with nobody named is opened by a touch', () => {
  // What the hook leaves behind after the heartbeat's `lost` and after `notifyLost`.
  const beat = HOOK.slice(HOOK.indexOf("if (env?.status === 'lost') {"), HOOK.indexOf('} else if (env?.last_heartbeat_at) {'));
  assert.ok(beat.length > 0, 'the heartbeat’s lost branch moved — point this guard at its new home');
  assert.match(beat, /setWhy\('lost'\);/, 'a heartbeat `lost` still calls an unknown holder "held" — no name, no beat, no way out');
  assert.match(beat, /setHolderHeartbeatAt\(null\);/);
  const lost = HOOK.slice(HOOK.indexOf('const notifyLost = useCallback('), HOOK.indexOf('const release = useCallback('));
  assert.match(lost, /setWhy\('lost'\);/, 'a refused write still calls an unknown holder "held"');

  // …and a touch in that state asks again.
  assert.equal(touchAsksAgain('view_only', 'lost', false), true, 'a window whose turn ended stays read-only for ever');
  assert.equal(touchAsksAgain('view_only', 'lost', true), true, 'presence may be stale: the server is asked, and it names the holder');
  assert.equal(touchAsksAgain('view_only', 'held', false), true, 'a "held" nobody is named on is waited for for ever');
});

test('2 · every state answers a touch: it asks again, or it names why not', () => {
  const asks: Array<[SeatingLockStatus, SeatingViewOnlyWhy, boolean, boolean]> = [
    ['idle', null, false, true],
    ['stale_takeover_available', 'held', true, true], // the holder went quiet past 90 s: Take over
    ['view_only', 'failed', false, true], // the lock could not be reached
    ['view_only', 'elsewhere', false, true], // this person, in another window: the newest claim keeps the edit
    ['view_only', 'lost', false, true],
    ['view_only', 'held', false, true],
    ['view_only', 'held', true, false], // a named, live co-planner: their name is the answer
    ['view_only', 'denied', false, false], // this account may only view
    ['acquiring', null, false, false], // already asking
    ['editing', null, false, false], // already editing
  ];
  for (const [status, why, named, want] of asks) {
    assert.equal(touchAsksAgain(status, why, named), want, `${status} · ${why} · named ${named}`);
  }
  // The editor's one gate uses it, after the shipped cases.
  assert.match(
    ED,
    /const lockTakeable = \(\): boolean =>\s*stepsOn && \(lock\.status === 'idle'[^;]*touchAsksAgain\(lock\.status, lock\.why, Boolean\(roomHolder\)\)[^;]*\);/,
    'a touch does not ask again for a lock whose holder is unknown',
  );
});

test('3 · the words: never "try again in a moment" with nothing to try, and a refusal never wears a ✓', () => {
  assert.equal(seatLockWords('lost', null), ' · editing paused — tap the plan to go on');
  assert.equal(seatLockWords('lost', 'Ana'), ' · Ana is editing · their changes show here after Done');
  assert.match(SEAT_PLAN_NOT_OPENED, /tap the plan again/);
  // Someone else went quiet past 90 s: their name and the way to take over (the Edit button reads Take over too).
  assert.equal(seatLockWords('held', 'Ana', true), ' · Ana stopped editing — tap the plan to take over');
  assert.doesNotMatch(ED, /could not be opened for editing — try again in a moment/, 'the dead-end line is back');

  const say = ED.slice(ED.indexOf('const sayEditFirst = () => {'), ED.indexOf('const lockAskedRef = useRef(false);'));
  assert.ok(say.length > 0, 'sayEditFirst moved — point this guard at its new home');
  assert.match(say, /: SEAT_PLAN_NOT_OPENED/, 'a failed open says the old line');
  assert.match(say, /\$\{roomHolder\} is editing the seat plan/, 'someone else holding it is not named');
  assert.match(say, /sayRefused\(words\);/, 'a refused press is said with a ✓ (setNotice), not as a refusal');
  assert.doesNotMatch(say, /setNotice\(\s*editingElsewhere/, 'the refusal lines went back into the ✓ notice');

  // A touch that asked says "Editing." at once; when the server says no, that line gives way to the real answer.
  const answered = ED.slice(ED.indexOf('const lockAskedRef = useRef(false);'), ED.indexOf('const stepsOn ='));
  assert.match(answered, /if \(notice === SEAT_EDITING_STARTED\) lockAskedRef\.current = true;/);
  assert.match(answered, /if \(asked && notice === SEAT_EDITING_STARTED\) sayEditFirst\(\);/, '"Editing." stands over a plan that did not open');
  assert.match(answered, /setNotice\(SEAT_EDITING_STARTED\)/, 'a refusal stands over a plan that opened after all');

  // A write refused for the lock is said as what it most often is — this window was away — with the way on.
  assert.doesNotMatch(ED, /Editing was taken over by another co-host/);
  assert.equal((ED.match(/sayRefused\(turnEndedWords\(/g) ?? []).length, 3);
});

test('4 · an acquire that never answers gives up, so the next touch can ask', () => {
  assert.ok(ACQUIRE_GIVES_UP_MS >= 10_000 && ACQUIRE_GIVES_UP_MS <= 30_000);
  const acquire = HOOK.slice(HOOK.indexOf('const acquire = useCallback('), HOOK.indexOf('const acquireRef = useRef(acquire);'));
  assert.match(acquire, /const giveUp = setTimeout\(\(\) => answer\(\{ data: null, error: 'timeout' \}\), ACQUIRE_GIVES_UP_MS\);/);
  assert.match(acquire, /if \(answered\) return;\s*answered = true;\s*acquiringRef\.current = false;/, 'a late answer after giving up changes the state again');
  assert.match(acquire, /\(err: unknown\) => \(\{ data: null, error: err \?\? 'error' \}\)/, 'a request that throws leaves the lock asking for ever');
});

test('5 · the view row’s Edit reads Take over once the holder went quiet', () => {
  assert.match(ED, /label=\{lock\.status === 'acquiring' \? 'Opening…' : lock\.status === 'stale_takeover_available' \? 'Take over' : 'Edit'\}\s*waiting=\{lock\.status === 'acquiring'\}\s*onClick=\{startEdit\}/);
});

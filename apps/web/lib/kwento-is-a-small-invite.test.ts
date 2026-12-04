/**
 * 💌 THE KWENTO MOMENT IS A SMALL INVITE, NEVER A BOX THAT COVERS THE CAMERA (owner, 1 Dec 2026).
 *
 * Walkthrough 4: after every guest photo a "⚡ One line. What just happened?" prompt opened by itself (5 s countdown,
 * keyboard up), then a "✍️ Tell them more?" story box — "that's disturbing if the app is working fine". The owner's
 * reframe: "a kwento moment for the people to share the host/couple/celebrant". Variant A, drawing
 * `kwento-variant-a-2026-12-01.html`, approved "1a 2a 3 ok": the true read-first line, the consent tick kept, the re-show
 * rule as proposed.
 *
 * Properties:
 *   1 · the re-show rule: first photo · every 5 shots and 3 min · a dismiss waits 10 shots and 10 min · two end it ·
 *       three ignored are a dismiss · a sent story waits 5 · never while recording, tagging, in a burst, out of credits;
 *   2 · the words name the celebrant and say the truth (they read it first; they may share it with your name);
 *   3 · the camera never opens the composer by itself: a shot can only raise the invite, and only a tap opens the sheet;
 *   4 · the consent tick still gates Send (RA 10173, the server's `consent_required`), and the old prompts are gone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  KWENTO_INVITE_START,
  kwentoCelebrant,
  kwentoInviteDismissed,
  kwentoInviteIgnored,
  kwentoInviteOnShot,
  kwentoInviteOpened,
  kwentoStorySent,
  kwentoWords,
  type KwentoInviteMemory,
} from './kwento-invite';

const FREE = { recording: false, tagging: false, outOfCredits: false };
const MIN = 60_000;

/** Shoot `n` photos `gapMs` apart from `t`; returns the shots that showed the invite (1-based) and the memory. */
function shoot(m: KwentoInviteMemory, t: number, n: number, gapMs: number) {
  const shown: number[] = [];
  for (let i = 1; i <= n; i++) {
    const r = kwentoInviteOnShot(m, t + (i - 1) * gapMs, FREE);
    m = r.memory;
    if (r.show) shown.push(i);
  }
  return { shown, m, t: t + (n - 1) * gapMs };
}

test('1 · the re-show rule the owner approved', () => {
  // First photo shows it; then every 5 shots, and never inside 3 minutes.
  assert.deepEqual(shoot(KWENTO_INVITE_START, 0, 11, MIN).shown, [1, 6, 11], 'one a minute: every 5th shot');
  assert.deepEqual(shoot(KWENTO_INVITE_START, 0, 12, 10_000).shown, [1], '10 s apart: 3 minutes not yet passed');

  // A burst (a shot within 2 s of the last) never carries it — not even the first.
  let m = kwentoInviteOnShot(KWENTO_INVITE_START, 0, FREE).memory;
  for (let i = 0; i < 10; i++) m = kwentoInviteOnShot(m, 3 * MIN + i * 500, FREE).memory;
  assert.equal(kwentoInviteOnShot(m, 3 * MIN + 10 * 500, FREE).show, false, 'still in the burst');

  // Never while recording, tagging, or out of credits.
  for (const b of [{ ...FREE, recording: true }, { ...FREE, tagging: true }, { ...FREE, outOfCredits: true }]) {
    assert.equal(kwentoInviteOnShot(KWENTO_INVITE_START, 0, b).show, false, JSON.stringify(b));
  }

  // A dismiss waits 10 shots AND 10 minutes.
  const first = kwentoInviteOnShot(KWENTO_INVITE_START, 0, FREE).memory;
  const d1 = kwentoInviteDismissed(first, 0);
  assert.deepEqual(shoot(d1, MIN, 10, MIN).shown, [], '10 shots over 10 minutes: none');
  assert.deepEqual(shoot(d1, MIN, 11, MIN).shown, [11], 'the 11th, 11 minutes on');
  assert.deepEqual(shoot(d1, MIN, 15, 10_000).shown, [], '15 quick shots: 10 minutes not yet passed');

  // A second dismiss ends the invites for the visit.
  const d2 = kwentoInviteDismissed(d1, 0);
  assert.deepEqual(shoot(d2, MIN, 60, MIN).shown, [], 'the visit is over for invites');

  // Three ignored in a row are one dismiss; a tap ends the streak.
  let ig = kwentoInviteIgnored(kwentoInviteIgnored(first, 0), 0);
  assert.equal(ig.dismissals, 0);
  assert.equal(kwentoInviteIgnored(ig, 0).dismissals, 1, 'the third ignore counts as a dismiss');
  ig = kwentoInviteIgnored(kwentoInviteOpened(ig), 0);
  assert.equal(ig.dismissals, 0, 'a tap in between resets the streak');

  // A sent story: no invite for the next 5 shots.
  const sent = kwentoStorySent(first);
  assert.deepEqual(shoot(sent, 10 * MIN, 6, MIN).shown, [6]);
});

test('2 · the words name the celebrant and tell the truth', () => {
  assert.equal(kwentoCelebrant('Ana & Miguel'), 'Ana & Miguel');
  assert.equal(kwentoCelebrant('this event'), 'the hosts', 'the page’s fallback name is never spoken to');
  assert.equal(kwentoCelebrant(null), 'the hosts');
  const w = kwentoWords('Ana & Miguel');
  assert.equal(w.invite, 'Tell Ana & Miguel the story?');
  assert.equal(w.readFirst, 'Ana & Miguel read it first. They may share it with your name.', 'owner 1a');
  assert.equal(w.consent, 'OK to share with my name', 'owner 2a');
  assert.doesNotMatch(Object.values(w).join(' '), /\bonly\b/i, '"only they will read it" is not true today');
});

const CAMERA = readFileSync(join(__dirname, '../app/papic/guest/_components/papic-guest-capture.tsx'), 'utf8');

function body(src: string, from: string, to: string): string {
  const a = src.indexOf(from);
  assert.ok(a >= 0, `missing: ${from}`);
  const b = src.indexOf(to, a + from.length);
  assert.ok(b > a, `missing: ${to}`);
  return src.slice(a, b);
}

test('3 · a shot only raises the small invite; only a tap opens the story sheet', () => {
  const onShot = body(CAMERA, 'const onSavedCapture = useCallback(', '}, [canKwento]);');
  assert.match(onShot, /kwentoInviteOnShot\(/, 'the shot asks the approved rule');
  assert.match(onShot, /setKwentoPhase\('invite'\)/);
  assert.doesNotMatch(onShot, /setKwentoPhase\('(?!invite')/, 'a shot opens nothing but the invite');
  // Nothing on a timer opens the composer: the invite's life ends in idle.
  const life = body(CAMERA, "if (kwentoPhase !== 'invite') return;", '}, [kwentoPhase, kwentoCaptureId]);');
  assert.match(life, /kwentoInviteIgnored\(/);
  assert.doesNotMatch(life, /'story'/, 'the invite turned itself into the story box');
  // The one way in: the invite's tap.
  const opens = CAMERA.match(/setKwentoPhase\('story'\)/g) ?? [];
  const inSend = (body(CAMERA, 'const sendStory = async () => {', 'const deleteKwento').match(/setKwentoPhase\('story'\)/g) ?? []).length;
  const inOpen = (body(CAMERA, 'const openKwento = useCallback(', '}, []);').match(/setKwentoPhase\('story'\)/g) ?? []).length;
  assert.equal(inOpen, 1);
  assert.equal(opens.length, inOpen + inSend, 'something else opens the story sheet');
  // The composer is the shared half sheet, and the invite renders only in its own phase.
  assert.match(CAMERA, /<Sheet\s+open=\{kwentoPhase === 'story' \|\| kwentoPhase === 'story_sending'\}/);
  assert.match(CAMERA, /kwentoPhase === 'invite' \? \(\s*<div data-kwento-invite=""/);
  assert.doesNotMatch(CAMERA, /autoFocus/, 'no keyboard the guest did not ask for');
});

test('4 · the consent tick gates Send; the old self-opening prompts are gone', () => {
  assert.match(CAMERA, /disabled=\{kwentoStoryText\.trim\(\)\.length === 0 \|\| !kwentoConsent\}/);
  assert.match(CAMERA, /if \(text\.length < 1 \|\| !kwentoConsent\) return;/);
  for (const gone of [/What just happened/, /Tell them more/, /flashCountdown/, /'flash'/, /voiceDepth: 'flash'/]) {
    assert.doesNotMatch(CAMERA, gone, `${gone} is back`);
  }
});

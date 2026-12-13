/**
 * FACE REGISTRATION: THE CAMERA IS ASKED FOR ONLY AFTER "I'M 18+ AND AGREE" IS TICKED.
 *
 * A guest's walk, 2026-10-11 (fault N17): opening Face tagging asked the phone for the camera before the consent
 * tick. That was the screen as approved on 2026-09-30 ("Camera first", frame A of
 * `prototypes/face_registration_2026-09-30_fable.html`). Owner, 2026-10-11 ("ok all", relayed by the controller):
 * the same one screen, but the camera starts only when the box is ticked; until then the camera area is still.
 *
 * ⚖ AMENDED 13 Dec 2026 (owner, after a real bridal shower: "Too many buttons to press. Too many texts."): the tick and
 * "Take selfie" are ONE button. Before the yes it reads "I'm 18+ · Start camera" and pressing it IS the yes (it sets
 * the same `agreed` the tick set); once agreed it becomes "Take selfie". The rule below is unchanged: no yes, no camera.
 *
 * WHAT IS HELD:
 *   (1) THE RULE: no tick, no camera.
 *   (2) THE ONE PLACE THE CAMERA IS ASKED FOR is behind that rule: the file asks for it once, inside an effect whose
 *       first act is to leave unless the rule says yes, that re-runs when the tick changes, and whose cleanup stops
 *       the stream (so UNTICKING releases the camera, and so does leaving).
 *   (3) AS DRAWN BEFORE ANY TICK (the real component, rendered): the box is not ticked, "Take selfie" is disabled
 *       with its reason, nothing is "starting" (no spinner), and neither attestation is in the form.
 *   (4) "Take selfie" waits for the camera to answer — a press in the second it takes to start is not told the
 *       camera is blocked.
 *
 * NOT PROVEN HERE: a real phone's permission prompt (Safari, the in-app browsers). A real Chromium run with a fake
 * camera is in the builder's evidence folder, not in CI.
 *
 * SABOTAGE RUN 2026-10-11 (committed first, put back by `git checkout`): `cameraMayStart` made to answer true
 * always → (1) red; the effect's guard line removed → (2) red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}

const CODE = stripComments(readFileSync(join(__dirname, 'selfie-capture.tsx'), 'utf8'));

test('(1) no tick, no camera', async () => {
  const { cameraMayStart } = await import('./selfie-capture');
  assert.equal(cameraMayStart(false), false, 'the camera may start before the guest has agreed');
  assert.equal(cameraMayStart(true), true, 'a guest who agreed can never take the selfie');
});

test('(2) the one place the camera is asked for is behind the rule, follows the tick, and lets go', () => {
  assert.equal((CODE.match(/getUserMedia\(/g) ?? []).length, 1, 'the camera is asked for in more than one place');
  const ask = CODE.indexOf('getUserMedia(');
  const effect = CODE.lastIndexOf('useEffect(() => {', ask);
  assert.ok(effect > 0, 'the camera is not asked for inside an effect');
  const body = CODE.slice(effect, CODE.indexOf('}, [', ask) + 60);
  assert.match(body, /^useEffect\(\(\) => \{\s*if \(!cameraMayStart\(agreed\)\) return;/, 'the effect asks for the camera without asking the rule first');
  // `revival` (2026-10-19, the camera comes back) re-runs the SAME effect, so a
  // reopen still passes through the cameraMayStart(agreed) gate above.
  assert.match(body, /\}, \[agreed, onFail, stopStream(?:, revival)?\]\);/, 'the camera does not follow the tick');
  assert.match(body, /return \(\) => \{\s*cancelled = true;\s*stopStream\(\);\s*\};/, 'unticking (or leaving) does not release the camera');
  // `agreed` is the yes itself, never pre-set; only the "I'm 18+ · Start camera" press sets it.
  assert.match(CODE, /const \[agreed, setAgreed\] = useState\(false\);/, 'the yes starts given');
  assert.equal((CODE.match(/setAgreed\(/g) ?? []).length, 1, 'something other than the yes button sets the consent');
  const yes = CODE.slice(CODE.lastIndexOf('<button', CODE.indexOf('{FACE_STEP_START}')), CODE.indexOf('{FACE_STEP_START}'));
  assert.match(yes, /onClick=\{\(\) => \{[\s\S]*setAgreed\(true\);/, 'the "I’m 18+ · Start camera" press is not the yes');
});

test('(3) as drawn before the yes: one "I’m 18+ · Start camera" button, no "Take selfie", nothing is starting', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SelfieCapture } = await import('./selfie-capture');
  const html = renderToStaticMarkup(
    React.createElement(SelfieCapture, { faceMode: 'mode_a', onShot: () => {}, onFail: () => {}, onClose: () => {} }),
  );
  const yes = html.match(/<button[^>]*name="face_step_agree"[^>]*>([^<]*)<\/button>/);
  assert.ok(yes, 'the consent button was not drawn');
  assert.equal(yes[1], 'I’m 18+ · Start camera', 'the consent button does not say what it agrees to');
  assert.doesNotMatch(yes[0], /\bdisabled/, 'the yes cannot be given');
  assert.doesNotMatch(html, /Take selfie/, '"Take selfie" is offered before the yes');
  assert.doesNotMatch(html, /type="checkbox"/, 'the tick is back beside the button');
  assert.doesNotMatch(html, /animate-spin/, 'the screen shows something starting before the guest agreed');
  assert.doesNotMatch(html, /name="biometric_consent"|name="age_affirmation"/, 'an attestation is in the form before the tick');
  // The still camera area: the element is there (nothing to move when it starts), with no source.
  assert.match(html, /<video\b(?![^>]*\bsrc=)/);
});

test('(4) "Take selfie" waits for the camera to answer', () => {
  assert.match(CODE, /const ready = agreed && !working && \(live \|\| blocked\);/);
  assert.match(CODE, /\{agreed && !live && !blocked \? \(/, 'the "starting" mark shows before the tick, or never');
});

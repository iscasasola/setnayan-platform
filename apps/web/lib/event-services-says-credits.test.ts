/**
 * 📌 EVENT SERVICES AND THE CAMERA DRAWING SAY "CREDITS" (walkthrough 27 Nov, C3 · DECISION_LOG 22 Sep "ONE WORD IS
 * 'CREDITS'" · owner 29 Nov: the 22 Sep ruling wins over the 23 Nov Event services drawing's "photos").
 *
 * Event services said "guest photos left" and "After this: N photos", and the Maker's camera drawing hand-typed
 * "150 credits left". These pin the word on the three, and that the camera's count is handed in, never typed.
 * The rest of Papic (shots · points · pts) is held by `papic-unit-is-credits.test.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { creditsLabel, eventServicesTodayLine } from './event-services';
import { PAPIC_UNIT } from './papic-glance';
import { cameraCreditsChip } from '../app/dashboard/[eventId]/launch/_components/stage-panel/camera-face';

const WEB = join(__dirname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('C3 · the one word is credits', () => {
  assert.equal(PAPIC_UNIT, 'credits');
});

test('C3 · Today’s Event services line counts credits', () => {
  assert.equal(eventServicesTodayLine({ key: 'free', name: 'Free Event' }, 1240), 'Free Event · 1,240 credits left');
  assert.equal(eventServicesTodayLine({ key: 'pro', name: 'Event Pro' }, 1), 'Event Pro · 1 credit left');
  assert.equal(eventServicesTodayLine(null, null), 'Plan: couldn’t read · credits left: couldn’t read');
  assert.equal(creditsLabel(3000), '3,000 credits');
});

test('C3 · the camera drawing reads its count; it never types one', () => {
  assert.equal(cameraCreditsChip(1240), '1,240 credits left');
  assert.equal(cameraCreditsChip(1), '1 credit left');
  assert.equal(cameraCreditsChip(null), 'Credits left', 'no count → the word alone, never a made-up number');
  const face = code('app/dashboard/[eventId]/launch/_components/stage-panel/camera-face.tsx');
  assert.doesNotMatch(face, /\d[\d,]*\s+credits? left/, 'a hand-typed count is back on the camera drawing');
  assert.match(face, /\{cameraCreditsChip\(creditsLeft \?\? null\)\}/);
});

test('C3 · Event services says no "photos" for the Papic unit', () => {
  const view = code('app/dashboard/[eventId]/studio/website-pro/_components/event-services-view.tsx');
  assert.doesNotMatch(view, /'guest photos?'|photos left|Photos left|\} photos<|\} photos`|\} photos,/i, 'the Papic unit is credits, not photos');
  const lib = code('lib/event-services.ts');
  assert.doesNotMatch(lib, /countNoun\([^)]*'photos?'|'more photos?'|photos left/, 'the Papic unit is credits, not photos');
});

test('C3 · the Maker hands the camera the event’s own credits (one reader, Event services’ rule)', () => {
  const page = code('app/dashboard/[eventId]/launch/page.tsx');
  assert.match(page, /readEventPoolStatus\(createAdminClient\(\), eventId\)/, 'the Maker reads the pool through the one reader');
  assert.match(
    page,
    /papicCreditsLeft: papicPool\.ok \? \(papicPool\.status\.applies \? papicPool\.status\.remainingPoints : 0\) : null/,
    'a failed read must be null (no number), never 0 — the same rule as Event services',
  );
  const late = code('lib/maker-late.ts');
  assert.match(late, /papicCreditsLeft: null,/, 'the unread panels carry no count');
  const shell = code('app/dashboard/[eventId]/launch/_components/maker-shell.tsx');
  assert.match(shell, /lateValue \? lateValue\.papicCreditsLeft : null/);
  const camera = code('app/dashboard/[eventId]/launch/_components/stage-panel/camera-page.tsx');
  assert.match(camera, /maker\?\.papicCreditsLeft \?\? null/);
  assert.match(camera, /creditsLeft=\{creditsLeft\}/);
  assert.doesNotMatch(camera, /creditsLeft=\{null\}/, 'the camera is handed a typed null again');
});

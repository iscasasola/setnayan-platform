/**
 * "LOOKING DIFFERENT TODAY?" — the event-day selfie update (owner 13 Dec 2026, "Build the Update your selfie prompt").
 *
 * Holds the show/hide rule (Manila days, early-enrolled only, answered once, fail toward silence), the slot a selfie
 * fills, and the wiring that makes a Retake replace only its own slot.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  faceReferenceSlot,
  isFirstEventDay,
  selfieUpdatePromptShows,
  SELFIE_UPDATE_PROMPT,
  SELFIE_UPDATE_KEEPS_BOTH,
} from './face-selfie-update';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(HERE, '..', rel), 'utf8');

// The wedding the brief names: 18 Dec 2026, Manila (UTC+8).
const EVENT = '2026-12-18';
const at = (iso: string) => Date.parse(iso);
const DAY_START_MANILA = at('2026-12-17T16:00:00Z'); // 18 Dec 00:00 Manila
const EVE_LATE_MANILA = at('2026-12-17T15:59:00Z'); // 17 Dec 23:59 Manila — still the day before
const DAY_EVENING = at('2026-12-18T12:00:00Z'); // 18 Dec 20:00 Manila
const NEXT_DAY = at('2026-12-18T16:30:00Z'); // 19 Dec 00:30 Manila

const SHOWS = {
  askable: true,
  faceStepOpen: true,
  eventDate: EVENT,
  nowMs: DAY_EVENING,
  liveSlots: ['early'] as const,
  answered: false,
  wish: true,
};

test('the first event day is counted on the Manila clock, not UTC', () => {
  assert.equal(isFirstEventDay(EVENT, DAY_START_MANILA), true, '00:00 in Manila is the event day');
  assert.equal(isFirstEventDay(EVENT, EVE_LATE_MANILA), false, '23:59 the night before is not');
  assert.equal(isFirstEventDay(EVENT, DAY_EVENING), true);
  assert.equal(isFirstEventDay(EVENT, NEXT_DAY), false, 'the day after is not the first day');
  assert.equal(isFirstEventDay(null, DAY_EVENING), false, 'no date: never');
  assert.equal(isFirstEventDay('2026-12-18T00:00:00+00:00', DAY_EVENING), true, 'a timestamptz-shaped date reads its day');
});

test('it shows once, on the first event day, to a guest with an early selfie and none from today', () => {
  assert.equal(selfieUpdatePromptShows(SHOWS), true);
});

test('it never shows before or after the first event day', () => {
  assert.equal(selfieUpdatePromptShows({ ...SHOWS, nowMs: EVE_LATE_MANILA }), false);
  assert.equal(selfieUpdatePromptShows({ ...SHOWS, nowMs: NEXT_DAY }), false, 'multi-day events: the first day only');
  assert.equal(selfieUpdatePromptShows({ ...SHOWS, eventDate: null }), false);
});

test('only a guest enrolled EARLY is asked; a guest who already has today’s selfie is not', () => {
  assert.equal(selfieUpdatePromptShows({ ...SHOWS, liveSlots: [] }), false, 'no selfie: the day-of catch asks, not this');
  assert.equal(selfieUpdatePromptShows({ ...SHOWS, liveSlots: ['event_day'] }), false, 'enrolled today: nothing to update');
  assert.equal(selfieUpdatePromptShows({ ...SHOWS, liveSlots: ['early', 'event_day'] }), false, 'already updated');
});

test('an answer — Update selfie or Not now — ends it for good', () => {
  assert.equal(selfieUpdatePromptShows({ ...SHOWS, answered: true }), false);
});

test('a failed read never asks (fail toward silence)', () => {
  assert.equal(selfieUpdatePromptShows({ ...SHOWS, liveSlots: null }), false, 'the selfie read failed');
  assert.equal(selfieUpdatePromptShows({ ...SHOWS, answered: null }), false, 'the answer read failed');
});

test('it follows the face-tagging gates: not askable, camera shut, or "No thanks" → no', () => {
  assert.equal(selfieUpdatePromptShows({ ...SHOWS, askable: false }), false);
  assert.equal(selfieUpdatePromptShows({ ...SHOWS, faceStepOpen: false }), false);
  assert.equal(selfieUpdatePromptShows({ ...SHOWS, wish: false }), false);
});

test('a selfie taken on any event day fills the event-day slot; before it, the early slot', () => {
  assert.equal(faceReferenceSlot({ eventDate: EVENT, eventEndDate: null, nowMs: EVE_LATE_MANILA }), 'early');
  assert.equal(faceReferenceSlot({ eventDate: EVENT, eventEndDate: null, nowMs: DAY_START_MANILA }), 'event_day');
  assert.equal(faceReferenceSlot({ eventDate: EVENT, eventEndDate: '2026-12-19', nowMs: NEXT_DAY }), 'event_day', 'day two of two');
  assert.equal(faceReferenceSlot({ eventDate: EVENT, eventEndDate: null, nowMs: NEXT_DAY }), 'early', 'after a one-day event');
  assert.equal(faceReferenceSlot({ eventDate: null, eventEndDate: null, nowMs: DAY_EVENING }), 'early', 'no date: today’s single reference');
});

test('the words are the owner’s, and say both selfies are kept until the photos close', () => {
  assert.equal(SELFIE_UPDATE_PROMPT, 'Looking different today? Update your selfie for better photo matches.');
  assert.match(SELFIE_UPDATE_KEEPS_BOTH, /both selfies/);
  assert.match(SELFIE_UPDATE_KEEPS_BOTH, /erase/);
  assert.doesNotMatch(SELFIE_UPDATE_KEEPS_BOTH, /\bvendor\b|\bwebsite\b/i);
});

test('the enrol action retires only the live row of the selfie’s OWN slot, and writes the slot', () => {
  const src = read('app/papic/face-enroll-actions.ts');
  assert.match(
    src,
    /\.update\(\{ revoked_at: new Date\(\)\.toISOString\(\) \}\)\s*\.eq\('event_id', eventId\)\s*\.eq\('guest_id', guestId\)\s*\.eq\('slot', slot\)\s*\.is\('revoked_at', null\)/,
    'a Retake on the event day would erase the early selfie',
  );
  assert.match(src, /asset_url: s\.ref,\s*slot,/, 'the new row does not say which reference it is');
  assert.match(src, /const slot = dayErr\s*\?\s*'early'/, 'an unreadable event date must fall back to the single early reference');
});

test('the prompt’s answer is stored by the existing action (no new server action), and both buttons store it', () => {
  const action = read('app/papic/face-enroll-actions.ts');
  assert.match(action, /face_selfie_update_answered_at: new Date\(\)\.toISOString\(\)/);
  const row = read('app/[slug]/_components/face-tagging-row.tsx');
  assert.match(row, /recordFaceTaggingWish\(true, true\)/);
  assert.match(row, /answerPrompt\(true\)/, 'Update selfie is not wired');
  assert.match(row, /answerPrompt\(false\)/, 'Not now is not wired');
});

test('readers of live selfies tolerate two rows (a `.maybeSingle()` alone reads two as an error)', () => {
  const loader = read('app/[slug]/_lib/loaders.ts');
  const block = loader.slice(loader.indexOf("const { data: liveRows, error: enrollError }"), loader.indexOf('const liveEnrollment ='));
  assert.ok(block.length > 0, 'the loader’s live-selfie read moved');
  assert.doesNotMatch(block, /maybeSingle/);
  const camera = read('app/papic/guest/page.tsx');
  assert.match(camera, /\.is\('revoked_at', null\)[\s\S]{0,300}\.limit\(1\)\s*\.maybeSingle\(\)/);
});

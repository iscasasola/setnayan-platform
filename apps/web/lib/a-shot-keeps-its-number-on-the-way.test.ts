/**
 * 📸 A PHOTO KEEPS ITS SHOT'S NUMBER FROM THE SHUTTER TO THE RECORD (Photobooth / Photoman P2, 27 Dec 2026), its refusals
 * keep it on the phone, and the supplier's camera is never counted as the couple's.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { landedOpBody, stagePayload } from './papic-upload/background-send';
import { recordBody, shotFields } from './papic-upload/lanes';
import { classifyAnswer, type QueuedShot } from './papic-upload/schedule';
import { seatRefusal } from './papic-seat-lane';
import { shotScanRefOf } from './supplier-shot-photos';
import { tallyWords } from './supplier-scan';

const shot = { id: 's', lane: 'seat', eventId: 'e', media: 'photo', capturedAtMs: 1, ownerTag: 'tok', scan: { coverageId: 7, number: 107 } } as unknown as QueuedShot;

test('the shot’s number rides every op, the background send included', () => {
  assert.deepEqual(shotScanRefOf(shotFields(shot).scan), { coverageId: 7, number: 107 });
  assert.deepEqual(shotScanRefOf(recordBody(shot).scan), { coverageId: 7, number: 107 });
  assert.deepEqual(shotScanRefOf(landedOpBody(stagePayload(recordBody(shot)), 'record', []).scan), { coverageId: 7, number: 107 });
  assert.equal('scan' in shotFields({ ...shot, lane: 'guest' }), false, 'a guest’s photo names no shot');
  assert.equal('scan' in shotFields({ ...shot, scan: null }), false);
});

test('a made-up reference is no reference', () => {
  for (const raw of [null, 'x', {}, { coverageId: 7 }, { coverageId: '7', number: 1 }, { coverageId: 7, number: 0 }, { coverageId: 1.5, number: 1 }]) {
    assert.equal(shotScanRefOf(raw), null);
  }
});

test('no credits in the shop’s wallet, no such number, tool not held: KEPT on the phone, never dropped', () => {
  for (const code of ['shop_credits_out', 'no_shot', 'not_owned', 'not_your_seat']) {
    const r = seatRefusal(code);
    assert.deepEqual(classifyAnswer(r.status, { error: r.error }), { verdict: 'kept', error: code });
  }
});

test('the count says Sent · Seen only where the shop takes photos', () => {
  const t = { claimed: 9, total: 118, ready: 4, sessions: 12, photos: { sent: 30, seen: 21 } };
  assert.equal(tallyWords('roaming', t), 'Shots 12 · Sent 30 · Seen 21');
  assert.equal(tallyWords('roaming', { ...t, photos: null }), 'Shots 12 · Ready 4 · Claimed 9');
});

test('every place that lists or counts the couple’s cameras leaves a supplier’s out', () => {
  for (const [file, times] of [
    ['lib/papic-home-tile.ts', 1],
    ['lib/papic-seats.ts', 2],
    ['lib/papic-standings.ts', 1],
    ['app/dashboard/[eventId]/people/page.tsx', 1],
  ] as const) {
    assert.equal(readFileSync(file, 'utf8').split(".gte('seat_index', 0)").length - 1, times, file);
  }
});

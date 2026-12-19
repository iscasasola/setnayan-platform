/**
 * 📅 EVERY PHOTO CARRIES THE DATE IT WAS TAKEN (owner 13 Dec 2026: *"Can we still detect the dates, so they are albumed
 * together?"*). The rules for a hand-added file (`lib/photo-taken-at.ts`), read against a REAL JPEG fixture written
 * with an EXIF DateTimeOriginal (`lib/fixtures/photo-taken-at.fixture.jpg`, 13 Jun 2026 09:41:07 +08:00), not a
 * hand-assembled byte array only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { exifTakenWall, takenAtFromExif } from './papic-phone-uploads';
import {
  LAST_MODIFIED_IS_NOW_MS,
  judgedTakenAtClaim,
  takenAtClaim,
  takenAtFromOriginalBytes,
} from './photo-taken-at';

const FIXTURE = new Uint8Array(readFileSync(join(process.cwd(), 'lib/fixtures/photo-taken-at.fixture.jpg')));
const NOW = Date.parse('2026-12-13T20:00:00+08:00');
const TAKEN = Date.parse('2026-06-13T09:41:07+08:00');

test('the fixture: its EXIF DateTimeOriginal is read through the ONE shared parser', () => {
  const wall = exifTakenWall(FIXTURE);
  assert.deepEqual(wall, { wall: '2026-06-13T09:41:07', offset: '+08:00' });
  assert.equal(takenAtFromExif(wall!)?.atMs, TAKEN);
  assert.equal(takenAtFromExif(wall!)?.day, '2026-06-13');
});

test('the server fallback reads the stored original the same way', () => {
  assert.deepEqual(takenAtFromOriginalBytes(FIXTURE, NOW), { atMs: TAKEN, source: 'exif' });
  // A file with no EXIF (a PNG header) says nothing — the row keeps the upload minute.
  assert.equal(takenAtFromOriginalBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]), NOW), null);
});

test('the phone claim: EXIF first, then lastModified, then nothing', () => {
  const exif = takenAtFromExif(exifTakenWall(FIXTURE)!);
  assert.deepEqual(takenAtClaim(exif, NOW - 5 * 86_400_000, NOW), { atMs: TAKEN, source: 'exif' });
  const lastWeek = NOW - 7 * 86_400_000;
  assert.deepEqual(takenAtClaim(null, lastWeek, NOW), { atMs: lastWeek, source: 'file_modified' });
  // A picker's fresh copy is stamped "now": that says nothing about when it was taken.
  assert.equal(takenAtClaim(null, NOW - LAST_MODIFIED_IS_NOW_MS + 1000, NOW), null);
  assert.equal(takenAtClaim(null, undefined, NOW), null);
});

test('impossible dates are never believed — an unset camera clock, the future', () => {
  assert.equal(takenAtClaim({ atMs: 0, day: '1970-01-01' }, null, NOW), null);
  assert.equal(takenAtClaim({ atMs: NOW + 86_400_000, day: '2026-12-14' }, null, NOW), null);
});

test('the server judges what a browser sent: shape, source and range', () => {
  assert.deepEqual(judgedTakenAtClaim({ atMs: TAKEN, source: 'exif' }, NOW), { atMs: TAKEN, source: 'exif' });
  assert.deepEqual(judgedTakenAtClaim({ atMs: TAKEN, source: 'file_modified' }, NOW), { atMs: TAKEN, source: 'file_modified' });
  assert.equal(judgedTakenAtClaim({ atMs: TAKEN, source: 'shutter' }, NOW), null, 'a browser cannot claim a shutter');
  assert.equal(judgedTakenAtClaim({ atMs: String(TAKEN), source: 'exif' }, NOW), null);
  assert.equal(judgedTakenAtClaim({ atMs: NOW + 10 * 60_000, source: 'exif' }, NOW), null);
  assert.equal(judgedTakenAtClaim(null, NOW), null);
  assert.equal(judgedTakenAtClaim('2026-06-13', NOW), null);
});

test('wiring: Add photos reads the date before it sends, and the record step writes it for a hand-added file only', () => {
  const picker = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/studio/papic/_components/add-to-library.tsx'), 'utf8');
  assert.match(picker, /takenAtClaim\(await readTakenAt\(r\.file\), r\.file\.lastModified, Date\.now\(\)\)/);
  assert.match(picker, /recordSeatCapture\([^)]*true, taken \?\? undefined\)/);
  const actions = readFileSync(join(process.cwd(), 'app/papic/actions.ts'), 'utf8');
  assert.match(actions, /const takenClaim = handAdded \? judgedTakenAtClaim\(takenAt, Date\.now\(\)\) : null;/);
  assert.match(actions, /if \(handAdded && insertedPhotoId\) await writeHandAddedTakenAt\(writer, insertedPhotoId, takenClaim\);/);
  // The server fallback runs FIRST in the background step — before the fidelity step can re-encode the original.
  const bg = actions.slice(actions.indexOf('after(async () => {', actions.indexOf('writeHandAddedTakenAt(writer, insertedPhotoId, takenClaim)')));
  assert.ok(bg.indexOf('takenAtFromStoredOriginal(cleanKey)') >= 0, 'the server fallback is gone');
  assert.ok(bg.indexOf('takenAtFromStoredOriginal(cleanKey)') < bg.indexOf('applyEventFidelityToOriginal'), 'the EXIF is read after the original may have been re-encoded');
});

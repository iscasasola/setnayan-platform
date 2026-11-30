/**
 * memories-says-one-camera-line.test.ts — walkthrough 29 Nov (2c3128b), N5: `E/memories` said both "Guests’ cameras
 * open Sat 12 Dec" (the Papic block, from `guestCaptureGate` — the gate the upload route refuses by) and "cameras open
 * now" (the gallery's foot line, from the raw capture window, which starts earlier for the prep), and the second line
 * sat under the floating search row. ONE true line: the gate's, in the Papic block — nothing at the grid's foot.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const code = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

test('the page hands the gallery no second camera line', () => {
  const page = code('app/dashboard/[eventId]/memories/page.tsx');
  assert.doesNotMatch(page, /footLine=/, 'the gallery is handed a foot line again');
  assert.doesNotMatch(page, /memoriesCameraWords/, 'a second reader of the camera window is back on the page');
  // The one line: the gate's, for every position the head can say.
  assert.match(page, /papicGuestCamerasLines\(head, head\.dates, Date\.now\(\)\)/, 'the Papic block lost its camera line');
  assert.match(page, /lineFor: cameras\?\.byHead \?\? null/);
});

test('the gallery draws nothing about the cameras under its grid — nothing sits under the search row', () => {
  const gallery = code('app/_components/memories/event-memories-gallery.tsx');
  assert.doesNotMatch(gallery, /footLine/, 'the gallery can draw a foot line again');
  assert.doesNotMatch(gallery, /data-memories-foot/);
  assert.doesNotMatch(gallery, /cameras open|opens in|cameras closed/i, 'the gallery says where the cameras are');
});

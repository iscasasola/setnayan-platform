/**
 * ⏱ A STOP PRESSED BEFORE 3 s SAYS IT IS FINISHING (lib/papic-snippet-take.ts MIN_CLIP_MS; live, Admin › Problems,
 * Dec 2026: "Stop recording button on /papic/seat/… — no answer"). The clip records on to its 3 s floor; until now the
 * only sign was a thin arc and a dimmed square — and reduced motion draws no arc. The timer tag now reads "Finishing…",
 * the timer and the shutter are named "Finishing the snippet", and the shutter is `aria-busy` (it has answered).
 * Sabotage: drop `finishing` from the tag's words → red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const CAM = stripComments(readFileSync(join(process.cwd(), 'app/papic/guest/_components/papic-guest-capture.tsx'), 'utf8'));

test('finishing = recording with an early stop asked (after the recorder started, or before)', () => {
  assert.match(CAM, /const finishing = recording && \(clipFloor === 'stopping' \|\| clipFloor === 'asked'\);/);
});

test('the timer tag says "Finishing…" in place of the running time, and names it', () => {
  assert.match(CAM, /const tagWords = recording\s*\?\s*finishing\s*\?\s*'Finishing…'/);
  assert.match(CAM, /finishing \? 'Finishing the snippet' : recording \? `Recording, \$\{recLeftS\} seconds left`/);
});

test('the shutter and the keyboard stop read as working while it finishes', () => {
  assert.match(CAM, /aria-busy=\{busy \|\| finishing \|\| undefined\}/);
  assert.match(CAM, /aria-busy=\{finishing \|\| undefined\}/);
  assert.match(CAM, /\{finishing \? 'Finishing the snippet' : recording \? 'Stop recording'/);
});

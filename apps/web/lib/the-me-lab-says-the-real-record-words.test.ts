/**
 * Walkthrough round 12 (30 Dec 2026): the Me lab drew the record notice from a copied sentence that said "at this
 * wedding" — the real notice says "at this event" (`scanTrailLines`, owner 2026-10-24). The lab now reads the real words.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

test('the Me lab reads scanTrailLines, never its own copy', () => {
  const lab = readFileSync(join(__dirname, '..', 'app/dev/me-lab/me-stage-lab.tsx'), 'utf8');
  assert.match(lab, /scanTrailLines\(false\)/);
  assert.doesNotMatch(lab, /scan your code at this wedding/);
});

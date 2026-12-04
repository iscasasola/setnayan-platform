/**
 * ✕ WALKTHROUGH 4 (1 Dec 2026): SKIPPING A TOUR CLOSES IT — NO "You’re set 🎉 · Done".
 *
 * Memories' tour: Skip led to the finale card that congratulates a finished tour. Skip (and Escape) now record the
 * tour exactly as before and close it. The tick-box finale ("shows until ticked", owner 12 Nov) still opens on Skip,
 * because it is the only place that tour can be ticked away.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { skipEnds } from './spotlight-geometry';

test('1 · Skip closes; only the tick-box finale is still shown', () => {
  assert.equal(skipEnds(false), 'close');
  assert.equal(skipEnds(true), 'card');
});

test('2 · Skip and Escape go through skip(), which closes without the finale', () => {
  const s = readFileSync(join(__dirname, '../app/_components/spotlight-tour.tsx'), 'utf8');
  assert.match(s, /className="sn-spot-skip" onClick=\{skip\}/, 'Skip shows the finale card again');
  assert.match(s, /\(done \? closeDone : skip\)\(\)/, 'Escape shows the finale card again');
  const body = s.slice(s.indexOf('const skip = useCallback('), s.indexOf('/** The last card'));
  assert.match(body, /if \(skipEnds\(untilTicked\) === 'card'\) \{\s*finish\(\);\s*return;\s*\}/);
  assert.match(body, /if \(record\) completeAction\(tourKey\)/, 'a skipped tour is no longer recorded');
  assert.match(body, /onClose\(\);/);
  assert.doesNotMatch(body, /setDone\(true\)/);
});

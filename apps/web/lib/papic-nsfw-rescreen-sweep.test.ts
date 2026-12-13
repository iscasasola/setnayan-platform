/**
 * GUARD: the stuck-screen heal rides on the camera too, not only on /admin.
 *
 * A guest shot whose first NSFW screen dropped (the classifier timed out on bad signal) stays `unscreened`, and every
 * guest-facing and couple-facing reader hides `unscreened`. The only global heal, `maybeRunPapicNsfwRescreen`, was
 * fired from `app/admin/layout.tsx` alone, so on a wedding day with no one in the admin console a dropped screen kept a
 * safe photo dark on the live wall and in the couple's Memories. Each lane's record step now fires it as well; the
 * ~20-minute DB claim inside `runClaimedJob` keeps it to one run per window however many guests are shooting.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

test('each capture lane fires the stuck-screen heal from its record step', () => {
  for (const lane of ['lib/papic-upload/guest-lane.server.ts', 'lib/papic-upload/vendor-lane.server.ts']) {
    const src = stripComments(readFileSync(join(process.cwd(), lane), 'utf8'));
    assert.match(src, /import \{ maybeRunPapicNsfwRescreen \} from '@\/lib\/papic-nsfw-rescreen-sweep';/, `${lane} imports the heal`);
    assert.match(src, /after\(\(\) => maybeRunPapicNsfwRescreen\(\)\.catch\(\(\) => \{\}\)\)/, `${lane} does not fire the heal in after()`);
    // Beside the upload sweep, i.e. on the record step, not on some rarely-taken branch.
    assert.match(
      src.replace(/\s+/g, ' '),
      /after\(\(\) => maybeRunPapicUploadSweep\(\)\); after\(\(\) => maybeRunPapicNsfwRescreen\(\)/,
      `${lane}: the heal sits right beside the upload sweep`,
    );
  }
});

test('the heal stays claim-gated, so a busy wedding runs it once per window', () => {
  const src = readFileSync(join(process.cwd(), 'lib/papic-nsfw-rescreen-sweep.ts'), 'utf8');
  assert.match(src, /runClaimedJob\('papic-nsfw-rescreen', RESCREEN_SWEEP_GAP_MS,/);
  assert.match(src, /const RESCREEN_SWEEP_GAP_MS = 20 \* 60 \* 1000;/);
});

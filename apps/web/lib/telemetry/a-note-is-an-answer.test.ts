/**
 * 💬 A NOTE IS AN ANSWER (the sweeps of 28 and 29 Dec 2026).
 *
 * "Why Done is off" answered with the app's toast, which rises in its own row far from the button. The fault watcher never
 * looked there and logged "nothing happened": a false entry beside the real ones on Admin › Problems.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '../strip-comments';

const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

test('the tap watch listens to the toast row, and the row is really there to listen to', () => {
  const src = read('lib/telemetry/fault-observer.ts');
  const tap = src.slice(src.indexOf('const before = {'));
  assert.match(tap, /const toasts = doc\.querySelector\('\[data-toasts\]'\);\s*if \(toasts\) bodyMo\.observe\(toasts, \{ childList: true \}\);/);
  const row = read('app/_components/toast/toast-provider.tsx');
  assert.match(row, /data-toasts=""[\s\S]{0,300}\{toasts\.map\(/, 'each toast is a direct child of the row');
});

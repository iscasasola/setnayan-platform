/**
 * 📤 THE PHONE'S SHARE SHEET IS AN ANSWER (live, Admin › Problems, Dec 2026: "Send … their invite button on the
 * couple's suppliers — tap did nothing", 3 times). The press opens `navigator.share`, a sheet the phone draws over the
 * page; iOS fires no blur or visibilitychange for it, so the tap looked unanswered. The observer notes the sheet's
 * opening as it notes the photo picker's.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '../strip-comments';

const src = () => stripComments(readFileSync(join(process.cwd(), 'lib/telemetry/fault-observer.ts'), 'utf8'));

test('the observer notes every share sheet it is asked to open', () => {
  assert.match(src(), /Object\.defineProperty\(nav, 'share', \{[\s\S]{0,160}value: \(data\?: ShareData\) => \{\s*lastSheetAt = Date\.now\(\);\s*return origShare\(data\);/);
});

test('a share sheet opened by the tap answers it', () => {
  assert.match(src(), /if \(lastPickerAt >= tapAt \|\| lastSheetAt >= tapAt\) s\.leftPage = true;/);
});

test('the supplier invite press goes through navigator.share', () => {
  const root = process.cwd();
  assert.match(readFileSync(join(root, 'app/dashboard/[eventId]/_components/supplier-share-button.tsx'), 'utf8'), /shareInvite\(/);
  assert.match(readFileSync(join(root, 'app/dashboard/[eventId]/guests/_components/send-invite.tsx'), 'utf8'), /await nav\.share\(/);
});

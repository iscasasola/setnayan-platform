/**
 * "Refresh photo marks" (owner 2026-12-04, "build button"). The claims held here:
 *   · the press asks first (the house confirm box) and the action runs only after a yes;
 *   · the action checks the admin BEFORE it touches anything;
 *   · the Suppliers tab shows the dry-run count, and says so when that count could not be read;
 *   · the job re-marks through the one re-mark path (`pendingRemarks` / `remarkOne`), never a second painter.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..', '..');
const read = (p: string) => stripComments(readFileSync(p, 'utf8'));

test('the press asks first, then runs the action once', () => {
  const src = read(join(HERE, 'photo-marks-button.tsx'));
  assert.match(src, /const \{ confirm, dialog \} = useConfirm\(\)/);
  assert.match(src, /\{dialog\}/);
  const at = src.indexOf('async function run()');
  const body = src.slice(at, src.indexOf('\n  }\n', at));
  const asked = body.indexOf('await confirm(');
  const stop = body.indexOf('if (!ok) return;');
  const ran = body.indexOf('refreshPhotoMarksAction()');
  assert.ok(asked >= 0 && stop > asked && ran > stop, 'runs only after the confirm says yes');
  assert.equal(src.split('refreshPhotoMarksAction()').length - 1, 1, 'called once, inside run');
  assert.match(src, /onClick=\{run\}/);
});

test('the action checks the admin before the job', () => {
  const src = read(join(HERE, 'photo-marks-actions.ts'));
  const gate = src.indexOf('await requireAdminAction()');
  const job = src.indexOf('runPendingRemarks(');
  assert.ok(gate >= 0 && job > gate, 'requireAdminAction runs first');
});

test('the Suppliers tab shows the count, or says it could not read it', () => {
  const src = read(join(HERE, 'vendors-surface.tsx'));
  assert.match(src, /countPendingRemarks\(admin\)/);
  assert.match(src, /photoMarks\.ok \? <PhotoMarksButton pending=\{photoMarks\.pending\} \/> : <ReadFailed/);
});

test('the job uses the one re-mark path and the shared per-press number', () => {
  const src = read(join(WEB, 'lib', 'supplier-photo-remark-run.server.ts'));
  assert.match(src, /pendingRemarks\(/);
  assert.match(src, /remarkOne\(/);
  assert.match(src, /import \{ REMARKS_PER_PRESS \} from '\.\/supplier-photo-remark-count'/);
  assert.doesNotMatch(src, /markPhotoBytes/, 'paints only through the publish door\'s painter');
});

/**
 * the-library-wall-only-saves.test.ts — 🔒 THE ACCOUNT'S MEMORIES WALL SAVES AND DOES NOTHING ELSE (owner 3 Dec 2026,
 * long-press select answer 3). The wall manages nothing today, so its bar is `wallBulkPlan` — Save, alone — and the wall
 * reaches no tag, chapter, hide or delete action.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { wallBulkPlan } from '@/lib/memories-select';

const ROOT = process.cwd();
const WALL = stripComments(readFileSync(join(ROOT, 'app/dashboard/(account)/library/_components/memories-wall-viewer.tsx'), 'utf8'));

test('the plan: one button, Save', () => {
  const plan = wallBulkPlan([
    { key: 'papic_photos:1', url: '/a', isClip: false, capturedAt: null, eventId: 'e', eventName: 'E', role: 'couple', withMe: false },
  ]);
  assert.deepEqual(plan.actions.map((a) => a.key), ['save']);
});

test('the wall draws its bar from wallBulkPlan and reaches no other action', () => {
  assert.match(WALL, /const plan = select\.on \? wallBulkPlan\(picked\) : null;/, 'the wall bar is not the Save-only plan');
  assert.match(WALL, /actions=\{plan\.actions\.map\(/, 'the wall bar draws buttons from somewhere else');
  for (const banned of [/setCaptureHidden|setSeatPhotoHidden|deletePhotoForever/, /memoriesPhotoTags|BulkTagSheet|BulkChapterSheet|BulkDeleteSheet/, /memoriesBulkPlan/, /Trash2|EyeOff|\bTag\b|FolderPlus/]) {
    assert.doesNotMatch(WALL, banned, `the wall reaches ${banned}`);
  }
});

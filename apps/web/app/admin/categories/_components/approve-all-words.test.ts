/**
 * APPROVE ALL (owner 3 Dec 2026, "add the approve all button") — above Admin › Categories › Words waiting.
 *
 * Pins: it approves exactly the waiting words the list SHOWS (a search narrows it), only words still waiting
 * (a word somebody else decided is never re-stamped), as the signed-in admin; it is never drawn over a failed read;
 * and the ids it takes are whole numbers, each once, capped.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { APPROVE_ALL_MAX, approveAllIds } from './model';

const DIR = join(process.cwd(), 'app', 'admin', 'categories');
const src = (...p: string[]) => stripComments(readFileSync(join(DIR, ...p), 'utf8'));

test('the ids: whole positive numbers, each once, never guessed, capped', () => {
  assert.deepEqual(approveAllIds('3,1,3, 2 ,x,0,-4,1.5,'), [3, 1, 2]);
  assert.deepEqual(approveAllIds(''), []);
  const many = Array.from({ length: APPROVE_ALL_MAX + 20 }, (_, i) => i + 1).join(',');
  assert.equal(approveAllIds(many).length, APPROVE_ALL_MAX);
});

test('the write: only the shown ids, only words still waiting, as the signed-in admin', () => {
  const actions = src('four-level-actions.ts');
  const i = actions.indexOf("if (kind === 'word-approve-all') {");
  assert.ok(i > -1, 'the Approve all door is gone');
  const body = actions.slice(i, actions.indexOf("if (kind === 'availability') {", i));
  assert.match(body, /const ids = approveAllIds\(str\(formData\.get\('ids'\)\)\);/, 'the ids are not the ones the list showed');
  assert.match(body, /return asAdmin\(async \(actor\) =>/, 'Approve all runs without the admin gate');
  assert.match(body, /\.update\(\{ reviewed_at: now, reviewed_by: actor, updated_at: now \}\)/, 'the reviewer is not on record');
  assert.match(body, /\.in\('id', ids\)/, 'Approve all is not limited to the shown words');
  assert.match(body, /\.is\('reviewed_at', null\)/, 'Approve all re-stamps a word somebody already decided');
  assert.match(body, /if \(error\) return \{ ok: false,/, 'a refused write reads as approved');
});

test('the button: above Words waiting, the shown ids, never over a failed read; it posts the one door', () => {
  const page = src('page.tsx');
  assert.match(
    page,
    /\{state\.show === 'words' && !waitingFailed \? <ApproveAllWords ids=\{waitingRows\.map\(\(\{ word \}\) => word\.id\)\} \/> : null\}/,
    'Approve all is not mounted above the shown waiting words',
  );
  assert.match(page, /waiting=\{waitingRows\}/, 'the button and the list read different words');
  const kit = src('_components', 'drawer-kit.tsx');
  assert.match(kit, /postForm\('word-approve-all', \{ ids: ids\.join\(','\) \}\)/, 'the button posts somewhere else');
  assert.match(kit, /<ActionButton\s+tone="ok"/, 'Approve all is not the house button');
});

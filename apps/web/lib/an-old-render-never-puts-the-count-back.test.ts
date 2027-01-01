/** ✓ Done's count is the newest READ, not the newest arrival (the rehearsal, 31 Dec 2026: "1 waiting" stayed beside a
 *  change that was live, because a render that read before Done came back after it). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderReadAfterSave } from './hub-draft';

const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

test('whatever order the answers come back in, the count is the one read last', () => {
  const done = { at: 100, count: 0 };
  const before = { readAt: 90, count: 1 };
  const after = { readAt: 110, count: 0 };
  for (const order of [[before], [before, after], [after, before]]) {
    const shown = order[order.length - 1]!;
    assert.equal(renderReadAfterSave(shown.readAt, done.at) ? shown.count : done.count, 0);
  }
  // …and a later change by the other host is not hidden by an old save.
  assert.equal(renderReadAfterSave(200, done.at), true);
});

test('both sides say when they read, and the bar compares them', () => {
  const store = src('lib/hub-draft-store.ts');
  const load = store.slice(store.indexOf('export const loadHubDraftBarData'), store.indexOf('export async function hubDraftBarAfterSave'));
  assert.ok(load.indexOf('const readAt = Date.now();') < load.indexOf('readHubDraft(supabase, eventId)'), 'the time is taken before the draft is read');
  assert.match(load, /return \{\s+eventId,\s+readAt,/);
  const action = src('app/dashboard/[eventId]/website/hub-draft-actions.ts');
  assert.equal(action.match(/bar\.at = Date\.now\(\);/g)?.length, 2, 'a save’s bar is stamped after its write');
  const bar = src('app/dashboard/[eventId]/website/_components/hub-draft-bar.tsx');
  assert.match(bar, /const fromSave = savedBar && !renderReadAfterSave\(readAt, savedBar\.at\) \? savedBar : null;/);
});

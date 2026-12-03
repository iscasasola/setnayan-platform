/**
 * a-back-during-a-seat-save-reads-again.test.ts — walkthrough of PR #8695 (3 Dec 2026), reproduced 4 Dec: after Seat here
 * the List showed the OLD seating once the table sheet closed. The sheet closes through `history.back()`; Next drops the
 * refreshed page a server action returns when a Back lands while it is out, so the plan fell back to its pre-save data
 * (the seat WAS saved). Measured on a no-database repro (RiseScreen + useOptimistic + a slow action): stale for the whole
 * watch without this; correct throughout with it. Every seat-plan write goes through `runGated`, so the rule lives there.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const ED = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8'));

test('a Back while a save is out is remembered, and the page is read again once every save has answered', () => {
  assert.match(ED, /window\.addEventListener\('popstate', onPop\)/);
  assert.match(ED, /const onPop = \(\) => \{\s*if \(writesOut\.current > 0\) backDuringWrite\.current = true;/);
  const run = ED.slice(ED.indexOf('const runGated = '), ED.indexOf('const runGated = ') + 900);
  assert.match(run, /try \{\s*writesOut\.current \+= 1;/); // inside the one try, so the gate still never rejects (a-seat-plan-is-never-arranged-from-an-unread-list 4)
  assert.match(run, /finally \{\s*writesOut\.current -= 1;\s*if \(writesOut\.current === 0 && backDuringWrite\.current\) \{\s*backDuringWrite\.current = false;\s*routerForWrites\.refresh\(\);/);
});

test('the seat writes go through runGated (the place the rule lives)', () => {
  for (const call of ['assignGuest(fd)', 'setTableSeat(fd)', 'deleteTable(fd)']) {
    assert.match(ED, new RegExp(`runGated\\(\\(\\) => ${call.replace(/[()]/g, '\\$&')}\\)`), call);
  }
});

/**
 * a-host-screen-line-fits-every-type.test.ts — walkthrough round 5, 30 Dec 2026 (the owner's loop: "continuously build do
 * walkthroughs and fix"). Three host-side lines named a wedding for every type:
 *   · Budget, shared with nobody else: "ask the couple" (a debut's helper, a wake's family);
 *   · an empty Schedule: "start with the ceremony, then layer cocktails, reception…" (a birthday, a wake);
 *   · Guests › Sort's tip: "the couple first, then the entourage".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const code = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));

test('a refused Budget points at the hosts', () => {
  const src = code('app/dashboard/[eventId]/budget/page.tsx');
  assert.match(src, /askPerson="the hosts"/);
  assert.doesNotMatch(src, /the couple/);
});

test('an empty Schedule says "the ceremony … reception" only where the program has a reception (a wedding, a christening)', () => {
  const src = code('app/dashboard/[eventId]/schedule/page.tsx');
  const i = src.indexOf('start with the ceremony');
  assert.ok(i > 0);
  assert.match(src.slice(i - 120, i), /eventType && RECEPTION_IN_PROGRAM\.includes\(eventType\)\s*\?\s*'Add your first one above — $/);
  assert.match(src, /start with the main part of the day, then add what comes before and after it\./);
});

test('the Sort tip names no couple', () => {
  const src = code('app/dashboard/[eventId]/guests/_components/guests-filter-panel.tsx');
  assert.match(src, /the hosts first, then the people with a part to play/);
  assert.doesNotMatch(src, /the couple/);
});

/**
 * 🪑 AUTO ARRANGE SHOWS A PREVIEW FIRST, AND ONLY ACCEPT SAVES (seat plan § 4.6 · D; owner "Seat plan ok to all 4",
 * 28 Nov 2026; drawing corpus `prototypes/seating_later_2026-11-27/` frames "⋯ › Auto arrange: the same two buttons as
 * today, each opens the preview", "While it works: Ghost rows", "The preview: count, not met, a reason and a lock per
 * table · one Accept").
 *
 *   1 · the words the preview says (pure);
 *   2 · the ask sheet's two buttons open the preview, and opening it writes NOTHING (no `autoArrange` save, no moved
 *       table or booth) — the engine is asked through `previewArrange`;
 *   3 · a 🔒 asks again with that table kept; a failure closes it with "Couldn't make a plan. Nothing changed." + Try again;
 *   4 · Accept, Take, Fix and Fix all are ONE save path — `acceptArrange` — with one Undo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { arrangingWords, previewWhoWords, repairButtonWords } from '@/app/dashboard/[eventId]/seating/_components/seat-arrange-preview';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
const SEATING = 'app/dashboard/[eventId]/seating';
const ED = read(`${SEATING}/_components/seating-editor.tsx`);
const UI = read(`${SEATING}/_components/seat-arrange-preview.tsx`);

test('1 · the preview’s words', () => {
  assert.equal(arrangingWords(8), 'Arranging 8 guests…');
  assert.equal(arrangingWords(1), 'Arranging 1 guest…');
  assert.equal(previewWhoWords(['Paolo V.', 'Marvin L.']), 'Paolo V. · Marvin L.');
  assert.equal(previewWhoWords(['A', 'B', 'C', 'D', 'E']), 'A · B · C +2');
  assert.equal(previewWhoWords(['A', '', 'B']), 'A · B', 'an unnamed guest leaves a gap');
  assert.equal(repairButtonWords({ kind: 'add_seats', tableId: 't', seats: 1, guestIds: [], need: 3, gap: 2 }), 'Add a seat');
  assert.equal(repairButtonWords({ kind: 'add_tables', tables: 2, coming: 212, chairs: 200 }), 'Add 2 tables');
});

test('2 · the ask opens the preview, and opening it writes nothing', () => {
  assert.match(ED, /onClick=\{\(\) => openArrangePreview\('unseated'\)\} data-seat-arrange-scope="unseated"/);
  assert.match(ED, /onClick=\{\(\) => openArrangePreview\('all'\)\} data-seat-arrange-scope="all"/);
  assert.match(ED, /if \(seatedNow === 0\) return openArrangePreview\('unseated'\);/, 'with nobody seated it still saves without a preview');
  const open = ED.slice(ED.indexOf('const openArrangePreview = ('), ED.indexOf('const askPreview = '));
  assert.doesNotMatch(open, /autoArrange\(|setPositions\(|setBooths\(|startTransition\(/, 'opening the preview saved or moved something');
  assert.match(open, /askPreview\(\{ scope, layout, before, note: overflowNote, locked: keep \}\);/);
  assert.match(open, /if \(!rect \|\| rect\.width === 0 \|\| rect\.height === 0\) return askPreview\(\{ scope, layout: \{\}, before: \{\}, note: '', locked: keep \}\);/, 'Seats › List (no floor drawn) never opens the preview');
  const ask = ED.slice(ED.indexOf('const askPreview = '), ED.indexOf('const closePreview = '));
  // 10 Dec 2026: planned on the plan AS DRAWN (the waiting seat changes, `seats`) — the preview still writes nothing.
  assert.match(ask, /\(arrangeCalls\?\.preview \?\? previewArrange\)\(eventId, \{\s*scope: ask\.scope === 'all' \? 'everyone' : 'unseated',\s*lockedTableIds: \[\.\.\.ask\.locked\],\s*positions: ask\.layout,[\s\S]{0,120}?seats: waitingRef\.current\.length > 0 \? overlaySeats\(guests\) : null,\s*\}\)/);
  assert.match(ask, /if \(n !== previewRun\.current\) return;/, 'an older answer can replace a newer preview');
  // The screen: the shipped RiseScreen, "Nothing is saved yet", Ghost rows while it works, one main Accept.
  assert.match(UI, /<RiseScreen\s+kind="stack"\s+data="seat-arrange-preview"\s+title="Preview"/);
  assert.match(UI, /line=\{state\.status === 'working' \? arrangingWords\(state\.arranging\) : 'Nothing is saved yet'\}/);
  assert.match(UI, /<Ghost /, 'the working state is not the Ghost');
  assert.equal((UI.match(/^\s+main$/gm) ?? []).length, 1, 'more than one main verb on the preview');
  assert.doesNotMatch(UI, /animate-pulse|Spinner|Loader2/);
});

test('3 · a lock asks again; a failure says nothing changed, with Try again', () => {
  const lock = ED.slice(ED.indexOf('const togglePreviewLock = '), ED.indexOf('const repairPreview = '));
  assert.match(lock, /askPreview\(\{ \.\.\.cur\.ask, locked \}\);/, 'a lock does not run the preview again');
  assert.match(UI, /onClick=\{\(\) => onLock\(c\.tableId\)\}/);
  assert.match(ED, /const ARRANGE_FAILED_WORDS = 'Couldn’t make a plan\. Nothing changed\.';/);
  assert.match(ED, /\{ text: ARRANGE_FAILED_WORDS, onUndo: \(\) => askPreview\(arrangeFailed\), actionLabel: 'Try again', bad: true,/, 'a failure has no Try again, or wears the success tick');
  assert.match(read(`${SEATING}/_components/seat-plan-phone.tsx`), /label: toast\.actionLabel \?\? 'Undo'/);
});

test('4 · Accept, Take, Fix and Fix all share ONE save path: acceptArrange, sent on Done (no Undo since 10 Dec 2026)', () => {
  const accept = ED.slice(ED.indexOf('const acceptPlan = ('), ED.indexOf('const acceptPreview = '));
  // The plan waits in the list as ONE change; Done sends it through acceptArrange, re-taking the fingerprint (`rebase`).
  assert.match(accept, /queueSeat\(\{\s*label: 'Auto arrange',\s*detail: said,\s*calls: \[\{ call: 'acceptArrange', fd \}\],/);
  assert.match(ED.slice(ED.indexOf('const sendWaiting = ')), /call\.call === 'acceptArrange'\s*\? await \(arrangeCalls\?\.accept \?\? acceptArrange\)\(eventId, String\(fd\.get\('plan_id'\) \?\? ''\), \{ lockId: lock\.lockId, rebase: true \}\)/);
  assert.match(ED.slice(ED.indexOf('const acceptPreview = ')), /acceptPlan\(\s*planId,/);
  assert.match(ED.slice(ED.indexOf('const takePlan = '), ED.indexOf('const takeSuggestion = ')), /acceptPlan\(planId, words, \{/);
  assert.match(ED.slice(ED.indexOf('const takeSuggestion = '), ED.indexOf('const fixProblem = ')), /takePlan\(sug\.planId,/);
  assert.match(ED.slice(ED.indexOf('const fixProblem = '), ED.indexOf('const fixAllProblems = ')), /takePlan\(p\.fix\.planId,/);
  assert.match(ED.slice(ED.indexOf('const fixAllProblems = '), ED.indexOf('const cardSuggestion = ')), /takePlan\(checkRunData\.fixAllPlanId,/);
  // No autoArrange write is made at a press any more: Clear all seats waits in the list too — never a second seat save.
  const calls = ED.match(/runGated\(\(\) => autoArrange\(fd\)\)/g) ?? [];
  assert.equal(calls.length, 0, 'a second way to save auto arrange came back');
  assert.match(read('lib/seat-check.ts'), /planId: s\.planId \}\)\),\s*fixAllPlanId: view\.fixAllPlanId,/, 'the engine’s plans do not reach the screen');
});

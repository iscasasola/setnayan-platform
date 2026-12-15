/**
 * a-view-only-plan-says-why.test.ts — the seat plan never sits read-only in silence.
 *
 * ── Why ─────────────────────────────────────────────────────────────────────
 * Walkthrough on setnayan.com, 4 Dec 2026 (Guests › Seats, steps on): the plan opened with no Done, no "editing", and the
 * People step's table sheet had no "Add people". Nothing on screen said why, and nothing got out of it but a reload.
 * Three holes made that: the lock hook could fail (or be refused) and settle on `view_only` with no reason; the steps'
 * status line added nothing unless editing or opening; and after a FAILED open a touch only said "try again in a moment"
 * (`touchTakes` asked again only from `idle` / stale), while a People-step table tap never asked at all.
 *
 * ── What holds it ───────────────────────────────────────────────────────────
 *  1. The hook says WHY it is view-only: `held` (a peer), `failed` (the lock could not be reached), `denied` (view only).
 *  2. The status line says it (`seatLockWords`).
 *  3. A touch after a failure asks for the lock again; a People-step table tap is a touch.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { seatLockWords, SEAT_PLAN_VIEW_ONLY_DENIED } from '@/lib/seat-plan-steps';

const HOOK = stripComments(readFileSync(join(__dirname, 'use-seating-lock.ts'), 'utf8'));
const ED = stripComments(readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8'));

test('1 · the status line says why the plan is not editable', () => {
  assert.equal(seatLockWords('held', 'Ana'), ' · Ana is editing · their changes show here after Done');
  assert.equal(seatLockWords('held', null), ' · Someone else is editing · their changes show here after Done');
  assert.match(seatLockWords('failed', null), /couldn’t open for editing — tap the plan to try again/);
  assert.equal(seatLockWords('denied', null), ' · view only');
  assert.equal(seatLockWords(null, 'Ana'), '', 'editing / idle / opening say nothing more');
  assert.match(SEAT_PLAN_VIEW_ONLY_DENIED, /edit access/);
  // 📐 F (owner 12 Dec 2026, "Approve F"): one `lockLine`, said on every row of the Plan — view, Edit and People — after
  // that row's own status, whenever this person cannot edit.
  assert.match(
    ED,
    /const lockLine = canEdit \? '' : lock\.status === 'acquiring' \? ' · opening…' : seatLockWords\(lock\.why, roomHolder, lock\.status === 'stale_takeover_available'\);/,
    'the steps status line no longer says why the plan is read-only',
  );
  const strip = ED.slice(ED.indexOf('const stepsStrip ='), ED.indexOf('const planCorners ='));
  assert.equal((strip.match(/statusLine\(`\$\{(?:viewStatus|stepStatus)\}\$\{lockLine\}`\)/g) ?? []).length, 3, 'a Plan row does not say why it is read-only');
});

test('2 · the hook names the reason on every way into view-only', () => {
  const acquire = HOOK.slice(HOOK.indexOf('const acquire = useCallback('), HOOK.indexOf('const acquireRef = useRef(acquire);'));
  assert.match(acquire, /if \(error \|\| !data\) \{[\s\S]*?setWhy\([^)]*'failed'\)/, 'a lock that cannot be reached is not called failed');
  assert.match(acquire, /case 'held_by_other':[\s\S]*?setWhy\('held'\);[\s\S]*?break;/, 'a peer holding it is not called held');
  assert.match(acquire, /setWhy\(env\.status === 'not_authorized' \? 'denied' : 'failed'\);/, 'a refusal is not told apart from a failure');
  assert.match(acquire, /case 'took_over':[\s\S]*?setWhy\(null\);[\s\S]*?setStatus\('editing'\);/, 'editing still carries an old reason');
  assert.match(HOOK, /return \{[^}]*\bwhy\b[^}]*\};\s*\}\s*$/, 'the hook does not hand the reason out');
});

test('3 · a touch after a failed open asks for the lock again', () => {
  const touch = ED.slice(ED.indexOf('const touchTakes = (): boolean => {'), ED.indexOf('const [showAddTable, setShowAddTable]'));
  assert.match(touch, /lock\.status === 'view_only' && lock\.why === 'failed'/, 'a failed open stays stuck until a reload');
  assert.match(touch, /lock\.acquire\(\);/);
});

test('4 · People left the 2D plan (owner 10 Dec 2026): no table tap opens a People sheet there', () => {
  // People is the List now (the one switch); the plan's table tap only picks. 🔒 people-is-the-list.test.ts
  assert.doesNotMatch(ED, /if \(stepsOn && seatStep === 'people' && tap\.kind === 'table'\)/);
});

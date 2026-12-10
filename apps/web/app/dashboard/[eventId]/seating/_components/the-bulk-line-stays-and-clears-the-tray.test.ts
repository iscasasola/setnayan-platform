/**
 * the-bulk-line-stays-and-clears-the-tray.test.ts — THE SEAT PLAN'S BULK LINE, AND THE TOAST THAT NEVER SITS ON THE
 * "TO SEAT" TRAY (owner 5 Dec 2026, *"Yes, fix it"*; moved 10 Dec 2026 when seat changes began to wait for Done and the
 * seat plan's Undo was removed — was `the-bulk-undo-stays-and-clears-the-tray.test.ts`).
 *
 *   1 · LIFE — a toast WITH an action (Done's "Try again", a kept draft's "Discard") that is `lasting` stays
 *       `PEEK_TOAST_LASTING_MS` (≥ 10 s), and while a finger or focus is on its action it does not leave at all.
 *   2 · THE BULK LINE — Clear all seats · Clear this table · an accepted Auto arrange land in `autoRun`, whose ONE toast
 *       object (`autoRunToast`) carries NO Undo (the change waits for Done; Discard changes drops it) and says
 *       "not saved yet". Done's failure line is the lasting one, with Try again.
 *   3 · PLACE — the toast stands on the higher of `--sn-thumb-clear` and `--sn-thumb-room` (what the tray and the row
 *       measure and publish, lib/thumb-room.ts) — one rule, PeekToast's own `PEEK_TOAST_BOTTOM`.
 *
 * Sabotage (each goes red): give `autoRunToast` an Undo again · drop "not saved yet" from Clear all seats or Auto
 * arrange · drop `lasting` from Done's Try again · lower `PEEK_TOAST_LASTING_MS` under 10 000 · put `PEEK_TOAST_BOTTOM`
 * back on `--sn-thumb-clear` alone · drop the tray's `useThumbRoom`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { PEEK_TOAST_ACTION_MS, PEEK_TOAST_BOTTOM, PEEK_TOAST_LASTING_MS, PEEK_TOAST_PLACE } from '@/app/_components/toast/peek-toast';

const WEB = process.cwd();
const HERE = join(WEB, 'app', 'dashboard', '[eventId]', 'seating', '_components');
const code = (f: string) => stripComments(readFileSync(f, 'utf8'));
const ED = code(join(HERE, 'seating-editor.tsx'));
const PHONE = code(join(HERE, 'seat-plan-phone.tsx'));
const TOAST = code(join(WEB, 'app', '_components', 'toast', 'peek-toast.tsx'));

/** The chosen floor for an Undo that puts back every seat. */
const BULK_UNDO_FLOOR_MS = 10_000;

test('1 · a lasting action lives at least the floor, and longer than a one-seat action', () => {
  assert.ok(PEEK_TOAST_LASTING_MS >= BULK_UNDO_FLOOR_MS, `a bulk Undo leaves after ${PEEK_TOAST_LASTING_MS} ms`);
  assert.ok(PEEK_TOAST_LASTING_MS > PEEK_TOAST_ACTION_MS, 'a bulk Undo is no longer than a one-seat Undo');
  assert.match(TOAST, /const life = hasAction \? \(lasting \? PEEK_TOAST_LASTING_MS : PEEK_TOAST_ACTION_MS\) : PEEK_TOAST_MS\[tone\];/);
  // Held while the pointer / a finger / focus is on the Undo — and only for a lasting toast (the 6-s ones are windows).
  assert.match(TOAST, /if \(held\) return setLeaving\(false\);/, 'the toast leaves while a finger is on its Undo');
  assert.match(TOAST, /const hold = !lasting \? \{\} : \{ onPointerEnter: \(\) => setHeld\(true\), onPointerDown: \(\) => setHeld\(true\), onPointerLeave: \(\) => setHeld\(false\)/);
  assert.match(TOAST, /onClick=\{action\.onPress\} \{\.\.\.hold\} data-peek-toast-action=""/, 'the hold is not on the Undo button');
});

test('2 · every bulk seat change draws ONE line, with no Undo, at every place it is drawn', () => {
  assert.match(
    ED,
    /const autoRunToast: SeatToastSay \| null = autoRun \? \{ text: autoRun\.text, onUndo: null, lasting: true, onDismiss: \(\) => setAutoRun\(null\) \} : null;/,
    'the bulk line carries an Undo again',
  );
  assert.equal(ED.match(/toast=\{autoRunToast\}/g)?.length, 2, 'a phone / studio head draws its own autoRun toast');
  assert.match(ED, /: autoRunToast;/, 'the thumb row’s toast draws its own autoRun toast');
  assert.doesNotMatch(ED, /undoAutoRun/, 'the bulk Undo is back');
  // Clear all seats and Auto arrange both land in autoRun, saying the change waits (anti-vacuity).
  assert.match(ED, /const runClearAll = \(\) => \{[\s\S]*?setAutoRun\(\{ text: `\$\{words\} · not saved yet` \}\);/);
  assert.match(ED, /const acceptPlan = [\s\S]*?setAutoRun\(\{ text: `\$\{said\} · not saved yet` \}\);/);
  // Done's failure is the lasting line, with Try again.
  assert.match(ED, /onUndo: again, actionLabel: 'Try again', bad: true, lasting: true/);
  // The seat plan's toast hands `lasting` on — only with an action.
  assert.match(PHONE, /lasting=\{Boolean\(toast\.lasting && toast\.onUndo\)\}/, 'SeatToast drops `lasting`');
});

test('3 · the toast stands above the tray and the row — on the measured room, one rule, out of globals.css', () => {
  assert.equal(
    PEEK_TOAST_BOTTOM,
    'bottom-[max(var(--sn-thumb-clear),var(--sn-thumb-room,0px))] lg:bottom-[max(calc(1.5rem+env(safe-area-inset-bottom)),var(--sn-thumb-room,0px))]',
    'the toast sits on the tray again',
  );
  assert.ok(PEEK_TOAST_PLACE.startsWith(`${PEEK_TOAST_BOTTOM} `), 'the toast’s place does not use its own bottom');
  assert.doesNotMatch(PEEK_TOAST_PLACE, /sn-m-toast-place/, 'the global place (thumb row only) would fight the toast’s own bottom');
  // The tray publishes its room (the token the toast stands on), and the toast is not nudged per screen.
  const tray = code(join(HERE, 'seat-face-tray.tsx'));
  assert.match(tray, /useThumbRoom\(trayRef\);/, 'the tray no longer publishes what it covers');
  assert.doesNotMatch(PHONE.slice(PHONE.indexOf('export function SeatToast'), PHONE.indexOf('function AutoArrange')), /bottom|style=|translate/, 'the seat toast is nudged on its own');
});

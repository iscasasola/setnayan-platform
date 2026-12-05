/**
 * the-bulk-undo-stays-and-clears-the-tray.test.ts — THE SEAT PLAN'S BULK UNDO STAYS LONG ENOUGH TO USE, AND NEVER SITS
 * ON THE "TO SEAT" TRAY (owner 5 Dec 2026, *"Yes, fix it"*, for two faults seen on the live seat plan at 390 px:
 * People step → Arrange ▾ → Clear all seats).
 *
 *   1 · LIFE — "Cleared N seats · Undo" was gone in ~5 s (the 6-s life of every action toast, less its rise); the Undo
 *       for a change to every seat could not be reached. Every bulk change (Clear all seats · Seat everyone again · an
 *       accepted Auto arrange) lands in `autoRun`, and its one toast object (`autoRunToast`) is `lasting`: PeekToast
 *       then keeps it `PEEK_TOAST_LASTING_MS` (≥ 10 s) — and while the pointer, a finger or focus is on its Undo it
 *       does not leave at all. One-seat moves keep the 6-s window.
 *   2 · PLACE — the toast stood on `--sn-thumb-clear` (the thumb row's own fixed height), so it covered the tray drawn
 *       over the row (two guest faces). It now stands on the higher of that and `--sn-thumb-room` — the height the
 *       tray, the row and every card over the row MEASURE and publish (lib/thumb-room.ts) — one rule, PeekToast's own
 *       `PEEK_TOAST_BOTTOM` (not globals.css: its byte ceiling).
 *
 * Sabotage (each goes red): drop `lasting: true` from `autoRunToast` · put an inline autoRun toast back at any of its
 * three places · lower `PEEK_TOAST_LASTING_MS` under 10 000 · drop `lasting` from SeatToast's PeekToast · drop the hold
 * from the Undo button · put `PEEK_TOAST_BOTTOM` back on `--sn-thumb-clear` alone · drop the tray's `useThumbRoom`.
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

test('1 · the bulk Undo lives at least the floor, and longer than a one-seat Undo', () => {
  assert.ok(PEEK_TOAST_LASTING_MS >= BULK_UNDO_FLOOR_MS, `a bulk Undo leaves after ${PEEK_TOAST_LASTING_MS} ms`);
  assert.ok(PEEK_TOAST_LASTING_MS > PEEK_TOAST_ACTION_MS, 'a bulk Undo is no longer than a one-seat Undo');
  assert.match(TOAST, /const life = hasAction \? \(lasting \? PEEK_TOAST_LASTING_MS : PEEK_TOAST_ACTION_MS\) : PEEK_TOAST_MS\[tone\];/);
  // Held while the pointer / a finger / focus is on the Undo — and only for a lasting toast (the 6-s ones are windows).
  assert.match(TOAST, /if \(held\) return setLeaving\(false\);/, 'the toast leaves while a finger is on its Undo');
  assert.match(TOAST, /const hold = !lasting \? \{\} : \{ onPointerEnter: \(\) => setHeld\(true\), onPointerDown: \(\) => setHeld\(true\), onPointerLeave: \(\) => setHeld\(false\)/);
  assert.match(TOAST, /onClick=\{action\.onPress\} \{\.\.\.hold\} data-peek-toast-action=""/, 'the hold is not on the Undo button');
});

test('2 · every bulk seat change draws ONE lasting toast, at every place it is drawn', () => {
  assert.match(
    ED,
    /const autoRunToast: SeatToastSay \| null = autoRun \? \{ text: autoRun\.text, onUndo: autoRun\.undo \? undoAutoRun : null, lasting: true, onDismiss: \(\) => setAutoRun\(null\) \} : null;/,
    'the bulk Undo is not lasting',
  );
  assert.equal(ED.match(/toast=\{autoRunToast\}/g)?.length, 2, 'a phone / studio head draws its own autoRun toast');
  assert.match(ED, /: autoRunToast;/, 'the thumb row’s toast draws its own autoRun toast');
  assert.doesNotMatch(ED, /\{ text: autoRun\.text, onUndo: autoRun\.undo \? undoAutoRun : null, onDismiss/, 'an inline, short-lived autoRun toast is back');
  // Clear all seats and Auto arrange both land in autoRun (anti-vacuity: the toast is for these actions).
  assert.match(ED, /const runClearAll = \(\) => \{[\s\S]*?setAutoRun\(\{\s*text: n > 0 \? `Cleared/);
  assert.match(ED, /const acceptPlan = [\s\S]*?setAutoRun\(\{\s*text: words\(res\)/);
  // The seat plan's toast hands `lasting` on — only with an Undo.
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

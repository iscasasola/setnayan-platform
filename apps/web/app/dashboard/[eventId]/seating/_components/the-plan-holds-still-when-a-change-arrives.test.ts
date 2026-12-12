/**
 * the-plan-holds-still-when-a-change-arrives.test.ts — owner, 10 Dec 2026 (the 22 px jump): on a phone the plan jumped
 * down when the first change arrived mid-gesture. Two things grew the block above the floor at that moment:
 *
 *   · the changes chip arrived on the Seats row, widening it, so its counts wrapped to a second line
 *     (`countsNeedOwnLine` → `data-counts-wrap`, the pinned block's `--gs-stick-h`);
 *   · the step line gained " · editing" and could wrap to a second line.
 *
 * Now the chip's seat is held from the first touch (a fixed-width slot, filled when a change arrives), and the step line
 * is ONE line, cut with an ellipsis, never wrapped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const here = join(process.cwd(), 'app/dashboard/[eventId]/seating/_components');
const ED = stripComments(readFileSync(join(here, 'seating-editor.tsx'), 'utf8'));
const STEPS = stripComments(readFileSync(join(here, 'seat-plan-steps.tsx'), 'utf8'));

test('the chip’s seat is held while editing — a change only fills it', () => {
  const rounds = ED.slice(ED.indexOf('const seatToolRounds ='), ED.indexOf('const partsOnFloor ='));
  assert.match(
    rounds,
    /<span data-seat-changes-seat="" className="inline-flex min-w-28 shrink-0 justify-end">\s*\{saveState !== 'saved' \? changesChip : null\}\s*<\/span>/,
    'the chip arrives as a new box (the row widens mid-gesture)',
  );
  // The seat is inside the editing block (drawn from the first touch), not gated on the change.
  const seat = rounds.indexOf('data-seat-changes-seat');
  assert.ok(rounds.lastIndexOf('canEdit && !isVenue', seat) > 0, 'the seat is not drawn from the first touch');
  assert.doesNotMatch(rounds, /\{saveState !== 'saved' \? changesChip : null\}\s*<ActionButton/, 'the chip is drawn bare again');
});

test('the step line is one line, never wrapped', () => {
  assert.match(STEPS, /<p data-seat-plan-step-status="" className="min-w-0 truncate whitespace-nowrap text-sn-sm leading-snug text-ink\/70">/);
  assert.doesNotMatch(STEPS, /overflow-wrap:anywhere/, 'the step line wraps again');
});

/**
 * the-lock-bar-sits-under-the-pinned-row.test.ts — "CLAIRE IS EDITING GUESTS." SITS UNDER THE PINNED ROW, AND THE ROW
 * STAYS PRESSABLE.
 *
 * Owner's phone, 6 Dec 2026 ("Notification issue again"): the editing bar was drawn by `PartEditGate` ABOVE the Guests
 * screen — but Guests pins its top row FIXED under the shell bar from the first paint, keeping its height in the flow
 * with a holder. The row drew over the bar (and its Take over), and the holder was an empty gap under them. The same
 * shape as the reply notice of 2 Dec (`guests-notices-sit-under-the-pinned-row.test.ts`). And the row itself sat inside
 * the inert, faded body, so Guests ▾ · ⓘ · ⚙ were dead while Claire held the list.
 *
 *   1 · Guests gives the bar its own seat AFTER the pinned block's holder; the gate portals the bar into it;
 *   2 · the pinned row and the seat are free (`data-part-edit-free`); the gate no longer makes its whole body inert;
 *   3 · `readOnlyTargets` marks every branch around the free pieces — never a free piece, never one of its ancestors —
 *       and the whole body when nothing is free (Schedule, Mood Board: as before).
 *
 * SABOTAGE (each seen red, then restored): moved the bar seat above `data-guests-stick-hold` (1 red) · dropped
 * `data-part-edit-free` from the holder (2 red) · `walk` pushed the free child too (3 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { readOnlyTargets } from './read-only-around';

const HERE = join(process.cwd(), 'app', '_components', 'part-edit');
const GATE = stripComments(readFileSync(join(HERE, 'part-edit-gate.tsx'), 'utf8'));
const SCREEN = stripComments(
  readFileSync(join(process.cwd(), 'app', 'dashboard', '[eventId]', 'guests', '_components', 'guests-screen.tsx'), 'utf8'),
);

test('1 · the bar has its seat under the pinned row, and the gate draws it there', () => {
  const hold = SCREEN.indexOf('data-guests-stick-hold');
  const seat = SCREEN.indexOf('data-part-edit-bar-slot');
  assert.ok(hold > 0 && seat > 0, 'both markers are present — this guard is blind otherwise');
  assert.ok(seat > hold, 'the seat is in the flow under the pinned row, never above it');
  assert.match(GATE, /querySelector\(BAR_SLOT\)/, 'the gate looks for the part’s own seat');
  assert.match(GATE, /createPortal\(bar, slot\)/, 'and draws the bar into it');
});

test('2 · the pinned row and the seat stay free; the body is not inert as a whole', () => {
  assert.match(SCREEN, /data-guests-stick-hold=""\s+data-part-edit-free=""/, 'the pinned row’s holder is free');
  assert.match(SCREEN, /data-part-edit-bar-slot=""\s+data-part-edit-free=""/, 'the bar’s seat is free (Take over)');
  assert.doesNotMatch(GATE, /inert=\{/, 'an inert body would kill the free row under it');
  assert.match(GATE, /holdReadOnly\(body, readOnly\)/, 'read-only goes through read-only-around');
});

/** The smallest element `readOnlyTargets` walks: children, `matches` and `querySelector` for the free marker. */
type Fake = { name: string; free: boolean; children: Fake[]; matches(s: string): boolean; querySelector(s: string): Fake | null };
const el = (name: string, children: Fake[] = [], free = false): Fake => {
  const n: Fake = {
    name,
    free,
    children,
    matches: () => n.free,
    querySelector: () => {
      const find = (k: Fake[]): Fake | null => {
        for (const c of k) {
          if (c.free) return c;
          const d = find(c.children);
          if (d) return d;
        }
        return null;
      };
      return find(n.children);
    },
  };
  return n;
};
const names = (body: Fake) => readOnlyTargets(body as unknown as Element).map((e) => (e as unknown as Fake).name);

test('3 · read-only goes around the free pieces, and over the whole body when none is free', () => {
  // body > section > [masthead, screen > [holder(free) > row, seat(free), summary, list, thumbs]]
  const body = el('body', [
    el('section', [el('masthead'), el('screen', [el('holder', [el('row')], true), el('seat', [], true), el('summary'), el('list'), el('thumbs')])]),
  ]);
  assert.deepEqual(names(body), ['masthead', 'summary', 'list', 'thumbs']);
  assert.deepEqual(names(el('body', [el('schedule'), el('more')])), ['body'], 'nothing free: the body, as before');
});

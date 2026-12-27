/**
 * 🔎 LARGE TEXT (27 Dec 2026): at twice the usual text size nothing on the guest's pages is wider than the phone, and the
 * words of the bottom bar stand whole. Seen in a browser; here the sums that make it so.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(import.meta.dirname, '..', p), 'utf8');

test('the bar’s words grow to what a fifth of the phone holds, and are the usual size at the usual setting', () => {
  const m = /'text-\[min\(0\.75rem,([\d.]+)vw\)\]/.exec(read('_components/site-menu-bar.tsx'));
  const vw = Number(m?.[1]);
  for (const phone of [320, 360, 390, 430]) {
    const cap = (vw / 100) * phone;
    assert.ok(cap >= 12, `${phone}: the usual 12 px is made smaller`);
    // "Memories" in the bar's face at this weight is 4.4 of its own size; a slot has 0.125rem of padding a side (4 px at 2×).
    assert.ok(cap * 4.4 <= (phone - 16) / 5 - 8 + 0.1, `${phone}: "Memories" is cut at ${cap}px`);
  }
});

test('two things side by side may stand one under the other, by the reader’s own text size', () => {
  const schedule = read('_components/schedule-widget.tsx');
  assert.match(schedule, /flex flex-wrap items-start justify-between gap-4">\s*<div className="min-w-0 flex-\[1_1_10rem\]/);
  assert.match(schedule, /`flex flex-wrap gap-x-4 gap-y-2 border-b/);
  assert.match(schedule, /<div className="min-w-0 flex-\[1_1_8rem\]">/);
  assert.match(read('_components/save-to-account.tsx'), /flex flex-wrap items-center gap-3\.5 text-left" data-save-heading/);
});

test('beside each other at the usual size on the smallest phone', () => {
  const rem = 16;
  const inner = 320 - 3 * rem; // the page's gutters
  assert.ok(4.75 * rem + rem + 8 * rem + 12 + 2 <= inner, 'a moment’s words drop under its time');
  assert.ok(10 * rem + rem + 54 <= inner, 'the ring drops under the heading');
});

test('Find my seat: the table’s name is never wider than the phone, and whose seat it is may take two lines', () => {
  const seat = read('find-seat/_components/your-seat.tsx');
  assert.equal((seat.match(/text-\[min\(4\.875rem,24vw\)\]/g) ?? []).length, 2);
  assert.doesNotMatch(seat, /text-\[4\.875rem\]/);
  assert.match(read('find-seat/_components/seat-frame.tsx'), /line-clamp-2 break-words/);
});

test('the tables on the seat map keep their size, so large text never lays one over another', () => {
  const map = readFileSync(join(import.meta.dirname, '../../_components/wayfinding-map.tsx'), 'utf8');
  const sizes = map.split('const dimensions = sized')[1]!.split('if (themed)')[0]!;
  assert.equal((sizes.match(/'h-\[\d+px\] w-\[\d+px\]/g) ?? []).length, 6);
  assert.doesNotMatch(sizes, /\b[hw]-\d/);
  assert.match(map, /MARK_TEXT = 'text-\[min\(0\.75rem,14px\)\]'/);
});

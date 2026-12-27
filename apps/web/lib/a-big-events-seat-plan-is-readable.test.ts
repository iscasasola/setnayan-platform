/**
 * 🪑 "WHERE EVERYONE SAT" AT A BIG EVENT (guest walk after the event, 27 Dec 2026): a hundred tables lay on each other and
 * each said "T". No circle lies on another in the smallest box the plan is drawn in, each says its own number, the
 * reader's own table stays readable, and an ordinary event is drawn as it always was.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PLAN_BOX, TILTED_BOX, planTables, tableMark } from './story-seat-plan';
import type { RoomTable, StoryRoom } from './story-room';

(globalThis as { React?: unknown }).React = React;

const hall = (n: number, cols: number): RoomTable[] => {
  const rows = Math.ceil(n / cols);
  return Array.from({ length: n }, (_, i) => ({
    id: `t${i + 1}`, label: `Table ${i + 1}`, shape: 'round' as const,
    xPct: 6 + ((i % cols) * 88) / Math.max(1, cols - 1), yPct: 14 + (Math.floor(i / cols) * 80) / Math.max(1, rows - 1),
  }));
};

test('a table wears its number, a short name whole, else its first letter', () => {
  assert.deepEqual(['Table 12', 'Table 101', 'Ninang 6B', 'Aisle C', '7', 'VIP', 'Sampaguita', 'Long table'].map(tableMark), ['12', '101', '6B', 'C', '7', 'VIP', 'S', 'L']);
});

test('a big event: no table lies on another, and each wears its number while it fits', () => {
  for (const [n, cols] of [[24, 5], [60, 8], [101, 10]] as const)
    for (const box of [PLAN_BOX, TILTED_BOX]) {
      const own = `t${n}`;
      const plan = planTables(hall(n, cols), own, box);
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const a = plan[i]!;
          const b = plan[j]!;
          if (a.id === own || b.id === own) continue;
          const apart = Math.hypot(((a.xPct - b.xPct) / 100) * box.w, ((a.yPct - b.yPct) / 100) * box.h);
          assert.ok(apart + 0.2 >= (a.w + b.w) / 2, `${n} tables: ${a.label} lies on ${b.label}`);
        }
      const mine = plan.at(-1)!;
      assert.ok(mine.marked && mine.w >= mine.mark.length * 6.5 && mine.w <= 48, 'their own table is never a dot');
      for (const t of plan.slice(0, -1)) {
        const apart = Math.hypot(((t.xPct - mine.xPct) / 100) * box.w, ((t.yPct - mine.yPct) / 100) * box.h);
        if (t.marked) assert.ok(apart >= mine.w / 2 + t.mark.length * 3.25, `${n} tables: their own covers the number of ${t.label}`);
      }
    }
  assert.ok(planTables(hall(60, 8), null, PLAN_BOX).every((t) => t.marked), 'sixty tables all wear their number on a phone');
});

test('up to fourteen tables the plan is drawn as it always was', () => {
  const few = [...hall(13, 4), { id: 'l', label: 'Long table', shape: 'long_banquet' as const, xPct: 50, yPct: 50 }];
  const plan = planTables(few, null, PLAN_BOX);
  assert.ok(plan.slice(0, 13).every((t) => t.w === 48 && t.h === 48 && t.marked));
  assert.deepEqual([plan[13]!.w, plan[13]!.h, plan[13]!.shapeClass], [96, 40, 'rounded-full']);
});

test('the story draws it: every number once, and the reader’s own table named', async () => {
  const { SeatingScene } = await import('../app/[slug]/_components/editorial/post-event-scene-views-3');
  const room = { tables: hall(24, 5), stage: null, dance: null } as unknown as StoryRoom;
  for (const style of ['floor-plan', 'room-3d'] as const) {
    const html = renderToStaticMarkup(createElement(SeatingScene, { style, room, ownTable: 'Table 7', words: {} } as never));
    for (let i = 1; i <= 24; i++) assert.match(html, new RegExp(`title="Table ${i}"[^>]*>${i}<`), `${style}: Table ${i}`);
    assert.equal(html.match(/You sat here/g)!.length, 1);
  }
});

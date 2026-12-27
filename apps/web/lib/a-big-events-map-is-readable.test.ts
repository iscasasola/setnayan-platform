/**
 * 🔴 A BIG EVENT'S MAP IS READABLE (27 Dec 2026: 101 tables on a phone were rings lying on rings). In both of the map's
 * pictures — the plain 4:3 one and the hall in its real shape:
 *  1. no table lies on another (the guest's own stands on top), and each can still be seen;
 *  2. a name is written only where it fits; the guest's own table and the entrance always are;
 *  3. up to 14 tables the plain picture is drawn exactly as before (a hall in its real shape: up to 30);
 *  4. from 15 to 30 the plain picture's tables stand clear of each other and every one keeps its name.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { wayfindingDefaultGrid } from '@/lib/indoor-blueprint';
import { WAY_SCALE, wayNameLines, wayShrink, type WayDrawn } from '@/lib/wayfinding-room';

(globalThis as unknown as { React: unknown }).React = React;

const PX = 340; // the server's first paint: a phone
const grid = (n: number, type = 'round_10') =>
  Array.from({ length: n }, (_, i) => {
    const { x, y } = wayfindingDefaultGrid(i, n);
    return { table_id: `t${i + 1}`, public_id: `p${i + 1}`, event_id: 'e', table_label: `Table ${i + 1}`, table_type: type, capacity: 10, sort_order: i, x_pos: x, y_pos: y };
  });

type Mark = { id: string; x: number; y: number; w: number; h: number; name: string };
async function draw(n: number, target: string, extra: Record<string, unknown> = {}) {
  const { WayfindingMap } = await import('@/app/_components/wayfinding-map');
  const html = renderToStaticMarkup(React.createElement(WayfindingMap, { tables: grid(n), entrance: { x: 50, y: 96 }, targetTableId: target, look: 'theme', ...extra } as never));
  const tall = extra.room ? (PX * (extra.room as { d: number }).d) / (extra.room as { w: number }).w : PX * 0.75;
  const marks: Mark[] = [...html.matchAll(/data-way-table="([^"]+)"[^>]*style="left:([\d.]+)%;top:([\d.]+)%(?:;width:([\d.]+)%;height:([\d.]+)%)?"(.*?)(?=data-way-table=|$)/gs)].map((m) => ({
    id: m[1]!, x: (+m[2]! / 100) * PX, y: (+m[3]! / 100) * tall, w: m[4] ? (+m[4] / 100) * PX : 64, h: m[5] ? (+m[5] / 100) * tall : 64, name: /Table \d+/.exec(m[6]!.replace(/<[^>]*>/g, ''))?.[0] ?? '',
  }));
  assert.equal(marks.length, n);
  return { html, marks };
}
const TIGHT = { w: 14, d: 10, stage: { xPct: 50, yPct: 6, wPct: 20, hPct: 8 } };
const HALL = { w: 30, d: 22, stage: { xPct: 50, yPct: 6, wPct: 20, hPct: 8 } };

for (const [name, extra] of [['the plain picture', {}], ['the hall in its real shape', { room: HALL }], ['a hall too small for them', { room: TIGHT }]] as const) {
  test(`1 and 2 · 101 tables in ${name}: none lies on another, names only where they fit`, async () => {
    const { html, marks } = await draw(101, 't77', extra);
    const others = marks.filter((m) => m.id !== 't77');
    for (let i = 0; i < others.length; i++)
      for (let j = i + 1; j < others.length; j++) {
        const [a, b] = [others[i]!, others[j]!];
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= (a.w + b.w) / 2 - 1e-6, `${a.id} lies on ${b.id}`);
      }
    for (const m of others) {
      assert.ok(Math.min(m.w, m.h) >= WAY_SCALE.leastPx - 1e-6, `${m.id} is too small to see`);
      if (m.w < WAY_SCALE.labelPx) assert.equal(m.name, '', `${m.id} wears a name that does not fit`);
    }
    const own = marks.find((m) => m.id === 't77')!;
    assert.ok(own.w >= WAY_SCALE.targetPx - 1e-6);
    assert.equal(own.name, 'Table 77');
    assert.match(html, /data-you-pin/);
    assert.match(html, /Entrance/);
    if (name !== 'the hall in its real shape') assert.match(html, /data-allow-zoom/, 'the reader may bring a crowded map closer');
  });
}

for (const look of ['theme', 'plain']) {
  test(`4 · 15, 20 and 30 tables on the plain picture (${look}): none lies on another, every one keeps its name`, async () => {
    for (const n of [15, 20, 30]) {
      const { html, marks } = await draw(n, 't8', { look });
      const others = marks.filter((m) => m.id !== 't8');
      for (let i = 0; i < others.length; i++)
        for (let j = i + 1; j < others.length; j++) {
          const [a, b] = [others[i]!, others[j]!];
          assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= (a.w + b.w) / 2 - 1e-6, `${n}: ${a.id} lies on ${b.id}`);
        }
      for (const m of others) assert.ok(m.w >= WAY_SCALE.plainLabelPx, `${n}: ${m.id} is ${m.w} px`);
      assert.ok(marks.every((m) => m.name === `Table ${m.id.slice(1)}`), `${n}: a table lost its name`);
      const own = marks.find((m) => m.id === 't8')!;
      // The plain look writes "You're here" inside the guest's own table, so that one keeps its size.
      assert.ok(look === 'plain' ? own.w === 64 : own.w >= WAY_SCALE.targetPx - 1e-6);
      assert.doesNotMatch(html, /data-allow-zoom/);
    }
  });
}

test('4 · a name that does not fit keeps its number whole on the second line, and no word is broken', () => {
  const kin = [6, 12, 18].map((n) => wayNameLines(`Ninong & Ninang ${n}`, 37).lines);
  assert.deepEqual(kin, [['Ninong & Ninang', '6'], ['Ninong & Ninang', '12'], ['Ninong & Ninang', '18']]);
  assert.deepEqual(wayNameLines('Officemates B', 46), { lines: ['Officemates', 'B'], small: true, tag: 'B' });
  assert.deepEqual(wayNameLines('Barkada 8', 46), { lines: ['Barkada', '8'], small: false, tag: '8' }, 'it fits in the usual type');
  assert.deepEqual(wayNameLines('Bride’s family 13', 48), { lines: ['Bride’s', 'family 13'], small: true, tag: '13' }, 'one size smaller, and whole');
  assert.deepEqual(wayNameLines('Officemates', 37).lines, ['Officemates'], 'cut by the page, never broken in two');
  assert.equal(wayNameLines('Barkada', 46).lines.length, 1);
  for (const label of ['Ninong & Ninang 6', 'Mga Kaibigan ni Dante 21', 'Table 30', 'Pamilya'])
    for (const px of [34, 37, 46, 50, 90]) assert.equal(wayNameLines(label, px).lines.join(' '), label, 'nothing is dropped or split');
  const code = readFileSync(join(__dirname, '..', 'app/_components/wayfinding-map.tsx'), 'utf8');
  assert.match(code, /<span className="shrink-0 whitespace-pre"> \{laid\.tag\}<\/span>/, 'a number beside a word is never cut');
  assert.match(code, /<span className="block w-full truncate">\{line\}<\/span>/, 'each line is cut with "…" on its own');
});

test('4 · only the tables that lie on each other are drawn smaller', () => {
  const at = (id: string, x: number): WayDrawn => ({ id, x, z: 0, w: 64, d: 64, round: true, name: id });
  const plain = { ordinary: WAY_SCALE.plainOrdinary, gap: WAY_SCALE.plainGap };
  const thirteen = Array.from({ length: 13 }, (_, i) => at(`far${i}`, 1000 + i * 100));
  assert.deepEqual([...wayShrink([at('a', 0), at('b', 40), ...thirteen], null, plain).keys()], ['a', 'b']);
  assert.equal(wayShrink([at('a', 0), at('b', 40), ...thirteen.slice(1)], null, plain).size, 0, 'fourteen: as before');
});

test('3 · an ordinary event is drawn exactly as before: nothing is sized, every table wears its name', async () => {
  for (const n of [1, 10, 14]) {
    const { html, marks } = await draw(n, 't1');
    assert.ok(marks.every((m) => m.w === 64 && m.name !== ''), `${n} tables`);
    assert.doesNotMatch(html, /data-allow-zoom|bg-cream\/90/);
  }
});

test('only the tables that lie on each other are drawn smaller; two on one spot can still be seen; one set may touch', () => {
  const at = (id: string, x: number, name = id): WayDrawn => ({ id, x, z: 0, w: 64, d: 64, round: true, name });
  // Thirty tables far from everybody: a big event.
  const apart = Array.from({ length: 30 }, (_, i) => at(`far${i}`, 1000 + i * 100));
  const shrink = (...near: WayDrawn[]) => wayShrink([...near, ...apart], null);
  const two = shrink(at('a', 0), at('b', 40));
  assert.deepEqual([...two.keys()], ['a', 'b']);
  assert.ok(64 * two.get('a')! < 40);
  assert.equal(64 * shrink(at('a', 0), at('b', 0)).get('a')!, WAY_SCALE.leastPx);
  assert.equal(shrink(at('a', 0, 'Friends'), at('b', 40, 'Friends')).size, 0);
  assert.equal(shrink(at('a', 0), at('b', 64)).size, 0, 'touching is not lying on each other');
  assert.equal(wayShrink([at('a', 0), at('b', 40)], null).size, 0, 'an ordinary event is not touched');
});

test('the sizes the rule reads are the sizes the map draws', async () => {
  const { WAY_MARK_PX } = await import('@/app/_components/wayfinding-map');
  const code = readFileSync(join(__dirname, '..', 'app/_components/wayfinding-map.tsx'), 'utf8');
  const classes = [...code.matchAll(/'h-\[(\d+)px\] w-\[(\d+)px\] rounded/g)].map((m) => `${m[2]}x${m[1]}`).sort();
  assert.deepEqual(classes, Object.values(WAY_MARK_PX).map(([w, h]) => `${w}x${h}`).sort());
});

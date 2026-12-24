/**
 * 📱 The owner runs the business from an iPhone (admin walk, 24 Dec 2026). At 390 px the shared admin table kept its
 * 48–72rem floor, so a dispute read as a code and nothing said its description, its status and "Resolve" were to the
 * right. Below `sm` each row is a card: every column, beside its own name. From `sm` up it is the table it always was.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { ConsoleTable, type ConsoleColumn } from './console-table';

(globalThis as unknown as { React: unknown }).React = React;
const h = React.createElement;

type Row = { id: string; note: string };
const columns: ConsoleColumn<Row>[] = [
  { header: 'Dispute', cell: (r) => r.id },
  { header: 'Description', hideBelow: 'lg', cell: (r) => r.note },
  { header: 'Amount', align: 'right', cell: () => '₱1' },
];

const out = renderToStaticMarkup(
  h(ConsoleTable<Row>, {
    rows: [{ id: 'D-1', note: 'Late by three hours' }],
    columns,
    rowKey: (r: Row) => r.id,
    label: 'Disputes',
    minWidth: '72rem',
    readPermitted: true,
    empty: { Icon: (() => null) as never, title: 'none', blurb: 'none' },
  }),
);

test('no column is dropped on a phone, not even one a tablet drops', () => {
  const cells = out.match(/<td\b[^>]*>/g) ?? [];
  assert.equal(cells.length, 3);
  for (const c of cells) {
    assert.match(c, /max-sm:grid/, `this cell does not stack: ${c}`);
    assert.doesNotMatch(c, /[" ]hidden/, `this cell is gone on a phone: ${c}`);
  }
  assert.match(cells[1] ?? '', /sm:hidden lg:table-cell/);
});

test('each stacked cell carries its column name, for the phone only', () => {
  for (const { header } of columns) {
    assert.match(out, new RegExp(`<td[^>]*><span class="[^"]*sm:hidden">${header}</span>`));
  }
  assert.match(out, /<thead class="max-sm:hidden/);
});

test('the wide floor starts at sm, and the row is still a table row to a screen reader', () => {
  assert.doesNotMatch(out, /style="min-width/);
  assert.match(out, /sm:min-w-\[var\(--console-table-min\)\]/);
  assert.match(out, /--console-table-min:72rem/);
  for (const role of ['table', 'rowgroup', 'row', 'cell']) assert.match(out, new RegExp(`role="${role}"`));
});

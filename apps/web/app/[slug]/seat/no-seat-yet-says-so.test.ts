/** 🪑 A guest who is not seated yet is not told "You're at your table" above "Your seat is being arranged". */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { ArrivalBloom } from './_components/arrival-bloom';

(globalThis as unknown as { React: unknown }).React = React;

const draw = (tableLabel: string | null, arrived: boolean, solemn = false) =>
  renderToStaticMarkup(
    createElement(ArrivalBloom, { firstName: 'Ana', tableLabel, arrived, solemn, monogramText: 'A & B', monogramColor: '#000', hasAnimatedMonogram: false, hasPakanta: false } as Parameters<typeof ArrivalBloom>[0]),
  );

test('no table yet: no seat is named and none is offered to show', () => {
  assert.doesNotMatch(draw(null, false), /You’re at|below|Show my seat|null/);
  assert.match(draw(null, true), /You’re checked in\.</);
  assert.doesNotMatch(draw(null, true), /Your seat is at|Show my seat|null/);
});

test('with a table both say where', () => {
  assert.match(draw('Table 2', false), /You’re at Table 2\. Find your seat below\.[\s\S]*Show my seat/);
  assert.match(draw('Table 2', true), /You’re checked in\. Your seat is at Table 2 — find it below\./);
  assert.doesNotMatch(draw('Table 2', false, true), /Show my seat/);
});

/** A new name for a place keeps its pin, and one line says where the map still points. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import React, { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mapStillPointsLine } from './manual-venue-address';

const M = Module as unknown as { _load: (r: string, ...rest: unknown[]) => unknown };
const load = M._load;
(globalThis as { React?: unknown }).React = React;
M._load = (r, ...rest) => (r === 'server-only' ? {} : load(r, ...rest));

test('said for a new name only, by the address, else by the name it was pinned under', () => {
  assert.equal(mapStillPointsLine('Lake House', 'Orchid Hall', '12 Mango Road, Lipa'), 'The map still points to 12 Mango Road, Lipa.');
  assert.equal(mapStillPointsLine('Lake House', 'Orchid Hall', ' '), 'The map still points to Lake House.');
  for (const [was, now] of [['Lake House', 'lake house '], ['Lake House', ''], ['', 'Orchid Hall']] as const) assert.equal(mapStillPointsLine(was, now, 'x'), null);
});

test('every box where the hosts type a place hands its name to the map field', () => {
  const E = 'app/dashboard/[eventId]/';
  for (const [f, name] of [['vendors/_components/fact-sheets.tsx', 'slot.typed'], ['launch/_components/details-your-event.tsx', 'v.name'], ['launch/_components/studio-venues.tsx', 'v.name']] as const)
    assert.ok(readFileSync(E + f, 'utf8').includes(`placeName={${name}}`), f);
});

test('the field says nothing when it opens, and a new address or pin makes the line go', async () => {
  const { AddressPinField } = await import('@/app/dashboard/[eventId]/_components/address-pin-field');
  const html = renderToStaticMarkup(h(AddressPinField, { placeName: 'Lake House', initialAddress: '12 Mango Road', initialPin: { lat: 14, lng: 121 }, hideHints: true }));
  assert.doesNotMatch(html, /still points/);
  const src = readFileSync('app/dashboard/[eventId]/_components/address-pin-field.tsx', 'utf8');
  assert.equal(src.match(/setNamePinned\(placeName \?\? ''\);/g)?.length, 2);
});

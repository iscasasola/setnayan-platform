/**
 * The package booking page in each state it can be in: booked, asked for, let go.
 *
 * Run from apps/web: npx tsx "app/dashboard/[eventId]/vendors/packages/[bookingId]/_components/package-booking-pill.test.ts"
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PackageBookingPill } from './package-booking-pill';

(globalThis as { React?: typeof React }).React = React;

for (const [status, words] of [
  ['locked', 'Booked'],
  ['considering', 'Considering'],
  ['released', 'Released'],
] as const) {
  test(`a ${status} booking is drawn, and says ${words}`, () => {
    const html = renderToStaticMarkup(React.createElement(PackageBookingPill, { status }));
    assert.equal(html.replace(/<[^>]+>/g, ''), words);
  });
}

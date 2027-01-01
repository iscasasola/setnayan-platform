import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ScheduleDay } from './_components/day-rail';
import { StudioDay } from './_components/studio-day';
import type { DayActions, DayMoment } from './_components/day-types';

/** With only a month known, the Schedule says the month: no day is drawn or offered as if somebody had chosen it. */
(globalThis as unknown as { React: unknown }).React = React;
const actions = new Proxy({}, { get: () => async () => undefined }) as unknown as DayActions;
const JUNE = { key: '2027-06-01', words: 'June 2027' };
const at = (day: string): DayMoment => ({
  block_id: day, label: 'Ceremony', block_type: 'ceremony', start_at: `${day}T14:00:00.000Z`, end_at: `${day}T15:00:00.000Z`, location: null, notes: null,
  is_public: true, parent_block_id: null, run_state: 'upcoming', staged: false, responsible_party: null, responsible_vendor_ids: [], audience: null,
});
const day = (over: { eventDateKey: string | null; notADay?: typeof JUNE | null; moments?: DayMoment[] }) =>
  renderToStaticMarkup(
    React.createElement(ScheduleDay, {
      actions, eventId: 'e', eventType: 'wedding', moments: [], requests: [], suppliers: [], role: 'host' as never, canStage: false, rosEnabled: false, templates: [], isEventDay: false, emcee: null, hostPanel: null,
      ...over,
    }),
  );

test('no moment yet: the month stands above the add, and no hour grid of a day is drawn', () => {
  const html = day({ eventDateKey: null, notADay: JUNE });
  assert.match(html, /June 2027/);
  assert.match(html, /Add the first moment/);
  assert.doesNotMatch(html, /1 June|Tuesday/);
  assert.match(day({ eventDateKey: '2027-06-19' }), /Saturday 19 June/, 'a chosen day is drawn as before');
});

test('moments on the stand-in read under the month; one on another day keeps its own', () => {
  const html = day({ eventDateKey: null, notADay: JUNE, moments: [at('2027-06-01'), at('2027-06-19')] });
  assert.match(html, /June 2027/);
  assert.doesNotMatch(html, /Tuesday 1 June/);
  assert.match(html, /Saturday 19 June/);
});

test('the Maker’s day line says the month too', () => {
  const line = (dateKey: string | null, notADay: typeof JUNE | null) =>
    renderToStaticMarkup(React.createElement(StudioDay, { eventId: 'e', dateKey, notADay, moments: [], canEdit: true, onPatch: () => {}, onAdd: () => {}, onMore: () => {}, notice: null }));
  assert.match(line(null, JUNE), /June 2027/);
  assert.match(line('2027-06-01', JUNE), /June 2027/);
  assert.doesNotMatch(line('2027-06-01', JUNE), /Tuesday/);
  assert.match(line('2027-06-19', JUNE), /Saturday 19 June 2027/);
  assert.match(line(null, null), /No date yet/);
});

test('the page hands on a chosen day only', () => {
  const page = readFileSync(join(import.meta.dirname, 'page.tsx'), 'utf8');
  assert.match(page, /eventDateKey=\{knownDay\}/);
  assert.match(page, /notADay=\{!knownDay && eventDate && dateWords \?/);
});

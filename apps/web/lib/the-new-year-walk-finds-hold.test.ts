/**
 * What a walk on New Year's Day found (1 Jan 2027): a footer a year behind, a guest told "Up next · in 169 days" on the
 * day, a birthday's Look sample speaking of two families, and a tour naming tabs that moved.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CopyrightYear, copyrightYear } from '@/app/_components/copyright-year';
import { DayNowNext } from '@/app/[slug]/_components/day-now-next';
import { dayMomentOf, dayNowNext, programLeftFrom } from './day-moment';
import { GUESTS_TOP_LABEL } from './guests-views';
import { lookSampleWords } from './hub-part-words';
import type { ScheduleBlockRow } from './schedule';
import { TOURS } from './tours';

/* The components are compiled with the classic JSX runtime under tsx. */
(globalThis as { React?: typeof React }).React = React;

const TZ = 'Asia/Manila';
const manila = (d: number, h: number, m = 0) => Date.UTC(2027, 0, d, h - 8, m);
const row = (id: string, start_at: string, end_at: string | null = null) =>
  ({ block_id: id, label: id, start_at, end_at, location: null, is_public: true, block_type: 'custom', parent_block_id: null, sort_order: 0, run_state: 'upcoming' }) as unknown as ScheduleBlockRow;
/** One day, 1 Jan: The Day closes 06:00 on the 2nd. */
const CLOSES = manila(2, 6);
const DINNER = row('Dinner', '2027-01-01T18:00:00Z', '2027-01-01T20:00:00Z');
const FAR = row('Far', '2027-06-19T18:00:00Z');
const read = (blocks: ScheduleBlockRow[], nowMs: number, closesMs: number | null) => dayNowNext({ blocks, eventTz: TZ, nowMs, nowTrigger: false, closesMs });

test('1 · the year is Manila’s, and every footer asks the one source', () => {
  assert.equal(copyrightYear(new Date('2026-12-31T15:59:00Z')), '2026');
  assert.equal(copyrightYear(new Date('2026-12-31T16:00:00Z')), '2027', 'midnight in Manila');
  assert.match(renderToStaticMarkup(React.createElement(CopyrightYear)), /^<span>20\d\d<\/span>$/);
  for (const f of ['frontdoor/front-door-shell.tsx', 'frontdoor/front-door-landing.tsx', 'marketing/reskin-footer.tsx']) {
    const s = readFileSync(`app/_components/${f}`, 'utf8');
    assert.match(s, /(?:©|&copy;) <CopyrightYear \/> Setnayan/, f);
    assert.doesNotMatch(s, /(?:©|&copy;) ?20\d\d/, `${f} types a year`);
  }
});

test('2 · a row after The Day closes is never next, and never stretches the day’s last moment', () => {
  const after = read([DINNER, FAR], manila(1, 21), CLOSES);
  assert.equal(after.upNextIndex, -1);
  assert.equal(dayMomentOf(after), 'after');
  assert.equal(programLeftFrom(after), 2, 'nothing is left of the day');
  // Without the limit this is the fault itself — so the rule is what fixes it.
  assert.equal(dayMomentOf(read([DINNER, FAR], manila(1, 21), null)), 'between');
  // A last moment with no end, then the far row: it ends with its own day, not months later.
  const open = read([row('Dancing', '2027-01-01T21:00:00Z'), FAR], manila(2, 1), CLOSES);
  assert.equal(open.currentIndex, -1);
  // A program that is ALL elsewhere: no moment to count down to, and Live says nothing.
  const html = (blocks: ScheduleBlockRow[], now: number) =>
    renderToStaticMarkup(React.createElement(DayNowNext, { blocks, eventTz: TZ, nowTrigger: false, renderedAtMs: now, closesMs: CLOSES, thanks: 'Thank you for coming', photosHref: null }));
  assert.equal(html([FAR], manila(1, 12)), '');
  assert.match(html([DINNER, FAR], manila(1, 21)), /Thank you for coming/);
  assert.doesNotMatch(html([DINNER, FAR], manila(1, 19)), /Far/, 'not named while dinner is on either');
});

test('2b · the next day of a multi-day event is still next', () => {
  const nn = read([DINNER, row('Brunch', '2027-01-02T10:00:00Z')], manila(1, 21), manila(3, 6));
  assert.equal(dayMomentOf(nn), 'between');
  assert.equal(nn.ordered[nn.upNextIndex]!.block_id, 'Brunch');
});

test('3 · the Look’s sample lines are the event’s own; a wedding’s are unchanged', () => {
  assert.deepEqual(lookSampleWords({ solemn: false, twoPeople: true }), { eyebrow: 'Together with their families', heading: 'Our day', body: 'The ceremony begins at four' });
  assert.deepEqual(lookSampleWords({ solemn: false, twoPeople: false }), { eyebrow: 'You are invited', heading: 'The day', body: 'The program begins at four' });
  assert.equal(lookSampleWords({ solemn: true, twoPeople: false }).eyebrow, null, 'a wake’s cover has no line on top');
  const page = readFileSync('app/dashboard/[eventId]/website/editor/page.tsx', 'utf8');
  assert.equal(page.match(/sampleWords(?:=\{|: )sampleWordsNow/g)?.length, 3, 'the cover tile, the font rows and the sample screen');
});

test('5 · the Guests tour names the two buttons on the top row', () => {
  const step = TOURS.customer_guest_list_v2.spotlight!.steps.find((s) => s.anchor === 'guests-views')!;
  assert.ok(step.title.startsWith(`${GUESTS_TOP_LABEL.guests}, ${GUESTS_TOP_LABEL.plan}`), step.title);
});

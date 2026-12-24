/**
 * a-refresh-keeps-your-place.test.ts — two things an onboarding walk found (24 Dec 2026, invented data):
 *
 *   1  Refreshing midway through a birthday (and every other type on /onboarding/[type]) kept the answers and went back
 *      to the first screen. It returns to the same screen, as the wedding flow does.
 *   2  The calendar said one day more than Home for the same date ("27 days" beside "26 days to go"). It prints Home's
 *      count, `daysToGoCount` (lib/countdown-target.ts); so does the wedding flow's little date chip.
 *
 * SABOTAGE: `screen: draftScreen,` dropped from the draft → 1 red · `daysBetween(today, sorted[0]!)` back → 2 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import { daysToGoCount } from '@/lib/countdown-target';
import { manilaDayKey } from '@/lib/manila-clock';

(globalThis as unknown as { React: unknown }).React = React;
// The calendar brings its own stylesheet; Node has none to load.
require('node:module')._extensions['.css'] = () => {};
const read = (f: string) => stripComments(readFileSync(join(import.meta.dirname, f), 'utf8'));
const FLOW = read('[type]/_components/generic-onboarding.tsx');

test('1 · the draft remembers the screen by name, and the flow goes back to it', () => {
  assert.match(FLOW, /startedAt: Date\.now\(\), screen: draftScreen, momentForSelf,/);
  assert.match(FLOW, /left = \{ screen: resume \? 'congrats' : d\.screen \?\? null, forSelf: d\.momentForSelf === true \};/);
  // Looked up in the list the RESTORED answers build, never by a saved number.
  assert.match(FLOW, /const at = screens\.indexOf\(returnTo\);\s*if \(at > 0\) setStep\(at\);/);
  // Nothing is written over the draft until the place has been found.
  assert.match(FLOW, /if \(!hydrated \|\| returnTo !== null\) return;/);
});

test('1b · an event started afresh from the grid or a Year row begins at the first screen', () => {
  // No draft is read on a new start, so there is no place to go back to (who it is for, and the Year row).
  assert.match(FLOW, /carried !== null \|\| moment !== null\);/);
  assert.match(FLOW, /const d = newStart \? null : draft\.read\(resume\);/);
  assert.match(FLOW, /if \(arrival === null\) left = /, '“Change who it’s for” opens the first screen too');
});

test('1c · Papic picks are never kept, so a person who had some comes back to that screen', () => {
  assert.match(FLOW, /pickedServices && servicesAt >= 0 && draftAt > servicesAt \? servicesAt : draftAt/);
  assert.doesNotMatch(FLOW, /const d: Draft = \{[^}]*servicesSelection/);
});

test('2 · the calendar prints Home’s count', async () => {
  const { DateCalendar } = await import('./_shared/date-calendar');
  const iso = manilaDayKey(new Date(Date.now() + 40 * 86_400_000));
  const html = renderToStaticMarkup(
    React.createElement(DateCalendar, {
      mode: 'specific', candidates: [iso], chrome: 'bare', windowStart: null, windowEnd: null, onChange: () => {}, dateExempt: true,
    } as never),
  ).replace(/<[^>]+>/g, '');
  const home = daysToGoCount(iso, null, Date.now());
  assert.ok(html.includes(` · ${home} days `), `the calendar does not say Home’s ${home} days`);
  assert.match(read('wedding/_components/onboarding-shell.tsx'), /const n = daysToGoCount\(earliestDateISO\.slice\(0, 10\), null, Date\.now\(\)\);/);
});

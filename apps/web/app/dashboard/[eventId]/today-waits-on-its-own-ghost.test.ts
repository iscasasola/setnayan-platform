/**
 * 👻 THE EVENT'S TODAY WAITS ON ITS OWN GHOST (Phase 8 · Host 3, board
 * `build-sessions/phase8-layouts-2026-12-08/layout-home-dashboard.html`, "Event Today · Loading": "the cover band and
 * list rows. Today it draws tiles and boards the page no longer has." Note: "The real cover band, then grey list rows.
 * No tiles, no boards.")
 *
 *   1. `[eventId]/loading.tsx` draws the cover band (through `HomeLoadingScreen`), "Needs you today" on Today's own
 *      path only, and grey rows on the list's row frame. None of the retired parts come back.
 *   2. Rendered on Today's path: the names, the head and the rows, no stat tiles. Rendered on a child route: no Today
 *      words at all.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { createElement } from 'react';
// The components' JSX compiles to React.createElement under tsx (as in opening-an-event-shows-its-name-at-once).
(globalThis as unknown as { React: unknown }).React = React;
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(__dirname, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const LOADING = 'app/dashboard/[eventId]/loading.tsx';

test('1 · the loading file is Today’s shape: cover band, the head on Today only, list rows; no tiles or boards', () => {
  const src = read(LOADING);
  assert.match(src, /<HomeLoadingScreen/);
  assert.match(src, /homeHead=\{/, 'the head must ride the Today-only slot, never the shared children');
  assert.match(src, /<span className="hc-k2-name">Needs you today<\/span>/);
  assert.match(src, /<TodayRowsGhost \/>/);
  assert.match(src, /min-h-16[^"]*items-center gap-3/, 'the rows sit on the list’s own row frame');
  // The retired parts: briefing strip, 2×2 bento, journey pips, decisions board, "around your event" tiles.
  assert.doesNotMatch(src, /grid-cols-2|md:grid-cols-4|flex-1 rounded-full|h-24 rounded|h-28 rounded|h-14 rounded-2xl/);
  assert.doesNotMatch(src, /animate-pulse|animate-spin|Loader2|<(a|button|Link)\b|onClick/);
  const screen = read('app/dashboard/[eventId]/_components/home-loading-cover.tsx');
  assert.match(screen, /<div data-home-first-screen="" className="mx-auto flex w-full max-w-3xl flex-col gap-3">\s*<HomeCoverBand cover=\{cover!\.words\} ghost \/>\s*<div className="flex w-full flex-col" data-home-loading-list="">\s*\{homeHead\}\s*\{children\}/, 'the loading column is not Today’s column and look');
  assert.doesNotMatch(screen, /<section data-home-first-screen/, 'the rehearsal waits on Today’s <section>: the loading screen must not be one');
  // The band's panel while it reads: the five words known, the figures grey, nothing pressable, no pinned facts.
  const band = read('app/dashboard/[eventId]/_components/home-cover-band.tsx');
  // Only the labels that never change show; the days' and the schedule's name themselves from the read, so are grey.
  assert.match(band, /const GLANCE_GHOST_WORDS: readonly \(readonly \(string \| null\)\[\]\)\[\] = \[\[null, 'coming', 'to pay'\], \[null, 'your plan'\]\];/);
  assert.match(band, /\{real \? <HomeGlancePanel top=\{numbers \?\? \[\]\} more=\{facts \?\? \[\]\} \/> : ghost \? <HomeGlanceGhost \/> : null\}/);
  const ghostFn = band.slice(band.indexOf('function HomeGlanceGhost'), band.indexOf('const GLANCE_ICON'));
  assert.doesNotMatch(ghostFn, /<Link|href=|onClick/);
  // Off Today's path the head is never drawn.
  const offHome = screen.slice(screen.indexOf('if (!onHome)'), screen.indexOf('return (\n    <section'));
  assert.doesNotMatch(offHome, /homeHead/);
});

async function renderLoading(path: string): Promise<string> {
  const { PathnameContext } = await import('next/dist/shared/lib/hooks-client-context.shared-runtime');
  const { HomeCoverWordsProvider, HomeLoadingScreen } = await import('./_components/home-loading-cover');
  return renderToStaticMarkup(
    createElement(
      PathnameContext.Provider,
      { value: path },
      createElement(
        HomeCoverWordsProvider,
        { eventId: 'e1', words: { eyebrow: 'Wedding · December 18, 2026', name: 'Carmina & Paolo' } } as never,
        createElement(
          HomeLoadingScreen,
          {
            label: 'Loading your event',
            hero: createElement('i', { 'data-sk-hero': '' }),
            homeHead: createElement('p', { 'data-today-ghost-head': '' }, 'Needs you today'),
          } as never,
          createElement('ul', { 'data-today-ghost-rows': '' }),
        ),
      ),
    ),
  );
}

test('2 · rendered: Today’s path draws names, head and rows; a child route draws no Today words', async () => {
  const home = await renderLoading('/dashboard/e1');
  assert.match(home, /Carmina &amp; Paolo/);
  assert.match(home, /Needs you today/);
  assert.match(home, /data-today-ghost-rows/);
  assert.doesNotMatch(home, /data-sk-hero/);
  const child = await renderLoading('/dashboard/e1/budget');
  assert.doesNotMatch(child, /Needs you today/, 'a child route inherited Today’s head');
  assert.doesNotMatch(child, /Carmina/);
  assert.doesNotMatch(child, /data-home-glance-ghost/);
  assert.match(child, /data-sk-hero/);
  assert.match(child, /data-today-ghost-rows/);
});

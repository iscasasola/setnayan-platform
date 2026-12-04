/**
 * home-render.harness.ts — draws the REAL Home (`HomeFirstScreen`) to static markup for the control-row guards, on the
 * prototype's own sample (`lib/home-control-fixture.ts`, the lab's fixture too).
 *
 * The repo's render harness: `"jsx": "preserve"` compiles to the classic runtime, so `React` must be global BEFORE the
 * component is (dynamically) imported; and a `server-only` shim, because the Papic buy sheet reaches server actions.
 */
import React from 'react';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { aiStatus, homeServices, papicStatus } from '@/lib/home-first-screen';
import { fixtureControl } from '@/lib/home-control-fixture';
import type { HomeFirstScreenProps } from './_components/home-first-screen';

(globalThis as unknown as { React: unknown }).React = React;
type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const CjsModule = (createRequire(import.meta.url)('node:module') as { Module: CjsModuleCtor }).Module;
const STUB = join(process.cwd(), '__server_only_stub_home_render_harness__.js');
{
  const stub = new CjsModule(STUB);
  stub.filename = STUB;
  stub.loaded = true;
  stub.exports = {};
  stub.paths = [];
  CjsModule._cache[STUB] = stub;
  const original = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return STUB;
    return original.call(this, request, ...rest);
  };
}

let Screen: typeof import('./_components/home-first-screen').HomeFirstScreen | null = null;
type BoardParts = {
  Services: typeof import('./_components/home-first-screen').YourServices;
  Column: typeof import('./_components/home-control-row').HomeControlBoardColumn;
  Prints: typeof import('./_components/home-prints-line').HomePrintsLine;
  Memories: typeof import('./_components/home-todo-list').HomeMemoriesLine;
};
let Board: BoardParts | null = null;

/** Import the real component once the shims are in place. Call from `test.before`. */
export async function loadHome(): Promise<void> {
  Screen = (await import('./_components/home-first-screen')).HomeFirstScreen;
  Board = {
    Services: (await import('./_components/home-first-screen')).YourServices,
    Column: (await import('./_components/home-control-row')).HomeControlBoardColumn,
    Prints: (await import('./_components/home-prints-line')).HomePrintsLine,
    Memories: (await import('./_components/home-todo-list')).HomeMemoriesLine,
  };
}

/** Home as the page draws it on the fixture; `over` replaces any prop. */
export function drawHome(over: Partial<HomeFirstScreenProps> = {}): string {
  const control = over.control ?? fixtureControl('e1');
  const props: HomeFirstScreenProps = {
    eventId: 'e1',
    cover: { eyebrow: 'Wedding · December 12, 2026', name: 'Ana & Miguel' },
    next: control.next,
    control,
    services: homeServices({
      next: control.next.kind,
      storeShell: false,
      papic: papicStatus({ permitted: true, tile: { photosGathered: 0, preCapture: true } }),
      ai: aiStatus(false),
    }),
    ...over,
  };
  return renderToStaticMarkup(React.createElement(Screen!, props));
}

/** The markup of one part, from its opening tag's marker to the next sibling marker of the same kind. */
export function slice(html: string, marker: string, until: string[]): string {
  const at = html.indexOf(marker);
  if (at < 0) return '';
  const ends = until.map((m) => html.indexOf(m, at + marker.length)).filter((i) => i > at);
  return html.slice(at, ends.length ? Math.min(...ends) : undefined);
}

export const count = (html: string, needle: string) => html.split(needle).length - 1;

/**
 * 🚚 THE BOARD THAT LEFT TODAY (owner 1 Dec 2026, simpler event dashboard — drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/` T2 "Removes (the whole board below the list)"). Today no longer
 * draws Guests · Budget · Schedule · Suppliers · Event Hub, Who's here, Prints, Your services or the Memories line; their
 * parts are NOT deleted (the Hub's Tools mount the services, Prints and Event services). The guards that hold those
 * PARTS draw them here, in the order Today used to draw them, so each part stays held wherever it is mounted —
 * and `drawHome` holds that Today draws none of them.
 */
export type HomeBoardProps = {
  control?: HomeFirstScreenProps['control'];
  services?: HomeFirstScreenProps['services'];
  whosHere?: React.ReactNode;
  prints?: boolean;
  memories?: string | null;
  papicInMemories?: boolean;
  serviceCards?: boolean;
  eventServices?: string | null;
  papicLeft?: number | null;
  papicSizes?: Parameters<BoardParts['Services']>[0]['papicSizes'];
  apple?: Parameters<BoardParts['Services']>[0]['apple'];
  hubPick?: Parameters<BoardParts['Column']>[0]['hubPick'];
};

export function drawBoard(over: HomeBoardProps = {}): string {
  const control = over.control ?? fixtureControl('e1');
  const services =
    over.services ??
    homeServices({
      next: control.next.kind,
      storeShell: false,
      papic: papicStatus({ permitted: true, tile: { photosGathered: 0, preCapture: true } }),
      ai: aiStatus(false),
    });
  const b = Board!;
  const e = control.eventId;
  return renderToStaticMarkup(
    React.createElement(
      'section',
      { 'data-home-board-parts': '' },
      React.createElement(b.Column, { input: control, side: 'middle', hubPick: over.hubPick ?? null }),
      React.createElement(b.Column, { input: control, side: 'right', hubPick: over.hubPick ?? null }),
      over.whosHere ?? null,
      over.prints ? React.createElement('div', { className: 'hc-ruled' }, React.createElement(b.Prints, { eventId: e })) : null,
      React.createElement(b.Services, {
        eventId: e,
        services: services.filter((s) => s.key !== 'hub' && !(over.papicInMemories && s.key === 'papic')),
        apple: over.apple ?? null,
        papicLeft: over.papicLeft ?? null,
        papicSizes: over.papicSizes ?? null,
        cards: over.serviceCards ?? false,
        eventServices: over.eventServices ?? null,
      }),
      over.memories ? React.createElement(b.Memories, { eventId: e, line: over.memories }) : null,
    ),
  );
}

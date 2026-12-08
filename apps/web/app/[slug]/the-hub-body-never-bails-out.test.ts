/**
 * ⚡🔒 THE HUB'S BODY IS IN ITS HTML — and so is the offline seal (walk fault B3, 9 Dec 2026).
 *
 * Walked on production (fff5aad, a test event on its live day): every guest page said "Couldn't save for offline", and
 * the worker answered `{ ok: false, unsealed: true }`. The cause was not the worker. A guest who holds only a pass is
 * answered from the CACHED Event Hub (`app/[slug]/cached/[key]`, `revalidate = 60`), which Next renders STATICALLY;
 * there `useSearchParams()` throws BAILOUT_TO_CLIENT_SIDE_RENDERING up to the nearest `<Suspense>`. The guest's bar
 * (`SiteMenuBar`) and the tab frame (`HubShell`) read it with no boundary of their own, so the nearest was the page
 * body's: the HTML carried only the loading skeleton, the whole hub (the seal `data-sn-copy-viewer` with it) was drawn
 * in the browser, and the copy the worker fetched had no seal. (Measured on production 9 Dec: `/ana-ben-2`'s HTML is
 * the skeleton plus a BAILOUT template where the body belongs.) Every guest also waited for the browser to draw the
 * page, the speed walk's 1–1.8 s.
 *
 * This renders the REAL pieces — `SiteMenuBar`, `HubShell`, `HubSavedMark`, `CopySeal` — through React's real server
 * renderer INSIDE Next's own static-render store (`prerender-legacy`, what an ISR page renders in), so Next's real
 * `useSearchParams` bails out exactly as it does on the cached hub. A probe that reads the address bare proves the
 * bailout is reproduced; with the hub's pieces the body (and the seal) must stay in the HTML. Then a guard: every file the
 * hub's routes import that reads the address reads it only inside its own `<Suspense>`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;
// Next's request stores are AsyncLocalStorage, which Next's server runtime puts on the global before its modules load.
(globalThis as unknown as { AsyncLocalStorage: unknown }).AsyncLocalStorage = AsyncLocalStorage;

const WEB = join(__dirname, '..', '..');
const VIEWER = 'g-0e0e0e0e-0000-4000-8000-0000000000aa';
const h = React.createElement;

/** Renders `body` inside the page body's Suspense, as Next renders the cached hub (a static render). */
async function staticHtml(body: React.ReactNode): Promise<string> {
  const { renderToString } = await import('react-dom/server');
  const { workUnitAsyncStorage } = (await import('next/dist/server/app-render/work-unit-async-storage.external')) as unknown as {
    workUnitAsyncStorage: { run<T>(store: unknown, fn: () => T): T };
  };
  const page = h(React.Suspense, { fallback: h('p', { id: 'skeleton' }, 'Opening') }, h('main', { id: 'hub-body' }, body));
  return workUnitAsyncStorage.run({ type: 'prerender-legacy' }, () => renderToString(page));
}

test('the harness reproduces Next: a bare address read empties the body into the skeleton', async () => {
  const { useSearchParams } = await import('next/navigation');
  function BareRead() {
    useSearchParams();
    return h('nav', null, 'bar');
  }
  const html = await staticHtml(h(BareRead));
  assert.ok(html.includes('id="skeleton"') && !html.includes('id="hub-body"'), `the static render did not bail out — this test proves nothing:\n${html}`);
});

test('B3 · on the cached hub the body and the offline seal are in the HTML; only the bar waits for the browser', async () => {
  const { SiteMenuBar } = await import('./_components/site-menu-bar');
  const { HubShell } = await import('./_components/hub/hub-shell');
  const { HubSavedMark } = await import('@/app/_components/offline-ready/hub-saved-mark');
  const { CopySeal } = await import('@/app/_components/offline-ready/copy-seal');
  const slots = [
    { key: 'live', label: 'Live', state: 'live', href: '?tab=live' },
    { key: 'details', label: 'Details', state: 'live', href: '?tab=details' },
    { key: 'me', label: 'Me', state: 'live', href: '?tab=me' },
  ] as const;
  const html = await staticHtml(
    h(
      React.Fragment,
      null,
      h(CopySeal, { viewer: VIEWER }),
      h(HubSavedMark, { viewer: VIEWER, base: '/ana-ben', eventDate: '2026-12-12' }),
      h('section', { id: 'the-day' }, 'The day'),
      h(SiteMenuBar, { slots }),
      h(HubShell, { frame: 'page', slots }),
    ),
  );
  assert.ok(html.includes('id="hub-body"') && !html.includes('id="skeleton"'), `the hub's body bailed out to the browser:\n${html}`);
  assert.ok(html.includes('id="the-day"'), 'the page content is not in the HTML');
  // The worker's own reading of the seal (lib/offline-copies.ts `copyViewerIn`, copied in public/sw.js).
  const { copyViewerIn } = await import('@/lib/offline-copies');
  assert.equal(copyViewerIn(html), VIEWER, 'the HTML the worker saves carries no seal — the save would answer unsealed');
  assert.match(html, /data-sn-copy-seal=""[^>]*data-sn-copy-viewer="/, 'the server-drawn seal (CopySeal) is missing');
  // On the static render the bar waits for the browser (its own boundary, drawn on hydration) — the body does not.
  assert.doesNotMatch(html.split('id="hub-body"')[0]!, /BAILOUT|<!--\$!-->/, 'the body\'s own boundary bailed out');
});

// ── The guard: who reads the address, in everything the hub's routes import ──────────────────────────────────────
const ROUTES = ['app/[slug]/page.tsx', 'app/[slug]/layout.tsx', 'app/[slug]/cached/[key]/page.tsx'];

function resolveImport(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? join(WEB, spec.slice(2)) : spec.startsWith('.') ? resolve(dirname(from), spec) : null;
  if (!base) return null;
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const ext of ['.tsx', '.ts', '/index.tsx', '/index.ts']) if (existsSync(base + ext)) return base + ext;
  return null;
}

/** Every source file the hub's routes import statically (`next/dynamic` and `import()` carry their own boundary). */
function hubImportGraph(): string[] {
  const seen = new Set<string>();
  const queue = ROUTES.map((r) => join(WEB, r));
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file) || !/\.tsx?$/.test(file)) continue;
    seen.add(file);
    const src = stripComments(readFileSync(file, 'utf8'));
    for (const m of src.matchAll(/(?:^|\n)\s*(import|export)\s+(type\s+)?(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g)) {
      if (m[2]) continue; // a type import draws nothing
      const next = resolveImport(file, m[3]!);
      if (next) queue.push(next);
    }
  }
  return [...seen];
}

test('every address read in the hub\'s routes sits inside its own Suspense — never the page body\'s', () => {
  const files = hubImportGraph();
  assert.ok(files.length > 300, `only ${files.length} files reached from the hub's routes — the import walk went blind`);
  const readers: string[] = [];
  const unguarded: string[] = [];
  for (const file of files) {
    if (/\.test\.tsx?$/.test(file)) continue;
    const src = stripComments(readFileSync(file, 'utf8'));
    if (!/\buseSearchParams\s*\(/.test(src)) continue;
    readers.push(relative(WEB, file));
    // Each function that reads the address must be private to its file, and the file must draw a <Suspense>: its
    // exported component wraps the reader (SiteMenuBar → SiteMenuBarFromAddress, HubShell → HubPageFrame).
    const fns = [...src.matchAll(/(?:^|\n)(export\s+)?(?:default\s+)?function\s+(\w+)\s*\([^]*?\n}/g)];
    const callers = fns.filter((f) => /\buseSearchParams\s*\(/.test(f[0]));
    const bad = callers.filter((f) => f[1]).map((f) => f[2]);
    if (callers.length === 0 || bad.length > 0 || !/<Suspense\b/.test(src)) {
      unguarded.push(`${relative(WEB, file)}${bad.length ? ` (exported: ${bad.join(', ')})` : ''}`);
    }
  }
  assert.deepEqual(
    unguarded,
    [],
    'These read the address with no Suspense of their own. On the cached Event Hub (a static render) that throws the ' +
      'whole page body to the browser — the guest gets a skeleton, and their offline copy no seal (walk fault B3).',
  );
  assert.ok(readers.includes('app/[slug]/_components/site-menu-bar.tsx'), `the bar no longer reads the address? readers: ${readers.join(', ')}`);
});

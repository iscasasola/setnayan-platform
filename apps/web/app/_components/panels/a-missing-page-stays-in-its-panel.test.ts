/**
 * GUARD — A PAGE THAT IS NOT THERE SAYS SO INSIDE ITS PANEL, NEVER OVER THE TAB (walk of #8833, 8 Dec 2026).
 *
 * Measured on the preview: Nikah opened on a wedding without that rite replaced the WHOLE Today tab with "This page
 * doesn't exist on Setnayan", and after Back the not-found stayed on Today's address until a reload. The page's
 * `notFound()` was thrown inside the `@panel` slot, so Next drew the nearest not-found boundary — the root one, above
 * the tab. Tea ceremony (any wedding that is not Chinese) and every other panel whose page calls `notFound()` did the
 * same.
 *
 *   1. `pageOrMissing` turns a page's `notFound()` (Next's own error, thrown here for real) into the panel's own
 *      "not part of this event" state, and lets every other throw through: a redirect still forwards, a real failure
 *      still fails, a 403 / 401 is not mistaken for a missing page.
 *   2. Every panel runs its page through it: the panels opened by query (`PanelPage`) and the five that keep an
 *      intercept folder (`staysInPanel`). No panel draws the page as a bare `<Page />`, which is what let the throw out.
 *   3. The missing state is drawn inside the panel with the house's empty piece, so ✕ closes to the tab, intact.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { notFound, redirect } from 'next/navigation';
import { HTTP_ERROR_FALLBACK_ERROR_CODE } from 'next/dist/client/components/http-access-fallback/http-access-fallback';
import { stripComments } from '@/lib/strip-comments';
import { EVENT_PANELS, type EventPanel, type EventPanelKey } from '@/lib/event-panels';

const HERE = dirname(fileURLToPath(import.meta.url));
const web = join(HERE, '..', '..', '..');
const SLOT = join(web, 'app/dashboard/[eventId]/@panel');
const src = (abs: string) => stripComments(readFileSync(abs, 'utf8'));
const MISSING_FILE = join(HERE, 'page-or-missing.ts');

async function load() {
  assert.ok(existsSync(MISSING_FILE), 'app/_components/panels/page-or-missing.ts is missing: a panel page’s notFound() takes over the tab');
  return import('./page-or-missing');
}

test('1 · a page’s notFound() becomes the panel’s own state; every other throw goes through', async () => {
  const { pageOrMissing } = await load();
  const missing = () => 'missing';
  assert.equal(await pageOrMissing(() => notFound(), missing), 'missing', 'notFound() escaped the panel');
  assert.equal(
    await pageOrMissing(async () => {
      await Promise.resolve();
      notFound();
    }, missing),
    'missing',
    'an async page’s notFound() escaped the panel',
  );
  assert.equal(await pageOrMissing(() => 'page', missing), 'page', 'a page that is there was not drawn');
  await assert.rejects(pageOrMissing(() => redirect('/somewhere'), missing), (e: unknown) => String((e as { digest?: string }).digest).startsWith('NEXT_REDIRECT'), 'a page’s own forward was swallowed');
  // What `forbidden()` throws once `authInterrupts` is on (off here, where it throws a plain Error, also not a 404).
  const forbidden403 = Object.assign(new Error('forbidden'), { digest: `${HTTP_ERROR_FALLBACK_ERROR_CODE};403` });
  await assert.rejects(
    pageOrMissing(() => {
      throw forbidden403;
    }, missing),
    (e: unknown) => e === forbidden403,
    'a 403 was drawn as a missing page',
  );
  await assert.rejects(
    pageOrMissing(() => {
      throw new Error('read refused');
    }, missing),
    /read refused/,
    'a real failure was drawn as a missing page',
  );
});

test('2 · every panel runs its page through it, never as a bare <Page />', () => {
  const panelPage = src(join(HERE, 'panel-page.tsx'));
  assert.doesNotMatch(panelPage, /<Page\b/, 'PanelPage draws the page bare: its notFound() reaches the root boundary');
  assert.match(panelPage, /pageOrMissing(<[^>]*>)?\(/, 'PanelPage does not catch a missing page');
  assert.match(panelPage, /export function staysInPanel\(/, 'no wrapper for the intercepted panels');

  const keys = Object.keys(EVENT_PANELS) as EventPanelKey[];
  const byAddress = keys.filter((k) => (EVENT_PANELS[k] as EventPanel).via === 'address');
  assert.ok(byAddress.length > 0);
  for (const key of byAddress) {
    const page = src(join(SLOT, key.startsWith('(...)') ? key : `(.)${key}`, 'page.tsx'));
    assert.match(page, /export default staysInPanel\(Page\);/, `${key}: its intercept draws the page bare`);
  }
  // No other page under the slot draws a page module bare.
  const pages: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const a = join(d, n);
      if (statSync(a).isDirectory()) walk(a);
      else if (n === 'page.tsx') pages.push(a);
    }
  };
  walk(SLOT);
  for (const p of pages) assert.doesNotMatch(src(p), /^export \{ default\b/m, `@panel/${relative(SLOT, p)}: re-exports a page bare`);
});

test('3 · the missing state is drawn inside the panel, with the house’s empty piece', () => {
  const missing = src(join(HERE, 'panel-missing.tsx'));
  assert.match(missing, /from '@\/app\/_components\/states\/empty-state'/, 'not the house empty piece');
  assert.match(missing, /data-panel-missing/, 'the missing state is not marked');
  assert.doesNotMatch(missing, /<main\b|min-h-screen/, 'the missing state takes the whole screen');
  assert.match(src(join(HERE, 'panel-page.tsx')), /<PanelMissing \/>/, 'PanelPage does not draw the panel’s own missing state');
});

/**
 * a-tap-on-where-you-are-stays.test.ts — 🏠 HOME, TAPPED ON HOME, STAYS (owner 5 Dec 2026, drawing "Taps to where you
 * are" § 1). Home's address is `/dashboard?hub=1`; the "tab you are on" check was an exact string, so on `/dashboard` a
 * re-tap reloaded the same list and Admin › Problems logged it as RAGE_TAP.
 *
 *   1 · the rule: with `firstScreenAnyQuery`, any `/dashboard` address is Home's first screen; without it a query is
 *       still a deeper view (`/guests?view=table` opens the first screen).
 *   2 · Home carries it; People and Memories do not (their re-tap already stays).
 *   3 · the bar AND the rail answer in place (`retapToTop`: close a sheet, then the top), never a navigation.
 *   4 · the tab you are on opts out of the tap watcher through its EXISTING opt-out (`data-tap-ok`), on the bar and the
 *       rail — it always answers, so a repeat is not a fault.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { reselectInPlace } from './tab-memory';
import { accountBarItems } from '@/lib/account-bar-items';
import { HOME_HREF } from '@/lib/home-segments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · any /dashboard address is Home; a query elsewhere is still a deeper view', () => {
  for (const here of ['/dashboard', '/dashboard?hub=1', '/dashboard?show=past', '/dashboard?sort=date&q=kasal']) {
    assert.equal(reselectInPlace(here, HOME_HREF, true), true, `${here} reloaded Home on Home`);
  }
  assert.equal(reselectInPlace('/dashboard/create-event', HOME_HREF, true), false, 'the create flow is not Home’s first screen');
  assert.equal(reselectInPlace('/dashboard', HOME_HREF), false, 'without the flag the match must stay exact');
  assert.equal(reselectInPlace('/dashboard/E/guests?view=table', '/dashboard/E/guests'), false);
});

test('2 · Home carries the rule; People and Memories do not', () => {
  const items = accountBarItems(['home', 'people', 'memories', 'discover'], {});
  assert.equal(items.find((i) => i.key === 'home')?.firstScreenAnyQuery, true, 'Home lost “any /dashboard is Home”');
  for (const k of ['people', 'memories', 'discover']) {
    assert.ok(!items.find((i) => i.key === k)?.firstScreenAnyQuery, `${k} must keep the exact match`);
  }
});

test('3 · the bar and the rail answer in place: close a sheet, then the top', () => {
  const memory = src('app/_components/nav/tab-memory.ts');
  assert.match(memory, /export function retapToTop\(\)[\s\S]*?aria-modal="true"[\s\S]*?key: 'Escape'[\s\S]*?scrollY <= 0\) return;[\s\S]*?scrollTo\(\{ top: 0/);
  const bar = src('app/_components/nav/bottom-nav.tsx');
  assert.match(bar, /if \(reselectInPlace\(here\(\), it\.href, it\.firstScreenAnyQuery\)\) \{\s*e\.preventDefault\(\);\s*retapToTop\(\);/);
  const rail = src('app/_components/frontdoor/account-rail-tabs.tsx');
  assert.match(rail, /on && item\.firstScreenAnyQuery[\s\S]*?reselectInPlace\(window\.location\.pathname \+ window\.location\.search, item\.href, true\)[\s\S]*?e\.preventDefault\(\);\s*retapToTop\(\);/);
});

test('4 · the tab you are on uses the watcher’s existing opt-out', () => {
  assert.match(src('app/_components/nav/bottom-nav.tsx'), /aria-current=\{active \? 'page' : undefined\}\s*data-tap-ok=\{active \? '' : undefined\}/);
  assert.match(src('app/_components/frontdoor/account-rail-tabs.tsx'), /aria-current=\{on \? 'page' : undefined\}\s*data-tap-ok=\{on \? '' : undefined\}/);
  assert.match(src('lib/telemetry/fault-observer.ts'), /\[data-tap-ok\]/, 'the watcher no longer honours data-tap-ok');
});

/**
 * ⏳ WALKTHROUGH 4 (1 Dec 2026): AN ERROR FLAG WAITS FOR ITS PAGE BEFORE A GENERIC TOAST.
 *
 * Admin › Facebook ads › Turn ads on, refused by Meta: the page's red reason AND "Something went wrong — please try
 * again." The bridge judged the page while its loading screen was still drawn. It now waits for a loading page
 * (capped), then decides with the page's own `role="alert"` in view.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PAGE_ARRIVES_MS, PAGE_SETTLE_MS, waitForPage } from './param-toast';

test('1 · wait while the page is loading, a short while when it is not, and never past the cap', () => {
  assert.equal(waitForPage(true, 0), true);
  assert.equal(waitForPage(true, PAGE_SETTLE_MS - 1), true);
  assert.equal(waitForPage(true, PAGE_SETTLE_MS), false, 'a page that never settles still gets its toast');
  assert.equal(waitForPage(false, 0), true, 'the page’s own line may arrive just after the address');
  assert.equal(waitForPage(false, PAGE_ARRIVES_MS), false, 'a page that says nothing gets its toast');
});

test('2 · the bridge asks the rule before deciding an error, and re-decides after an interrupted wait', () => {
  const s = readFileSync(join(__dirname, 'toast-from-params.tsx'), 'utf8');
  assert.match(s, /if \(!shows && flags\.get\('error'\) !== null && waitForPage\(pageIsLoading\(\), Date\.now\(\) - started\)\) \{/);
  assert.match(s, /const plan = planParamToast\(flags, shows\)!;/);
  assert.match(s, /if \(!fired && handled\.current === key\) handled\.current = null;/, 'a StrictMode re-run would never decide');
});

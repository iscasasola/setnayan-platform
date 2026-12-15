/**
 * ⏳ A PAGE STILL LOADING IS NOT A MISSING SECTION (live, Admin › Problems, Dec 2026: "A link to
 * /dashboard/…/vendors/…/workspace#deposit on the couple's suppliers — led to a section that is not on the page").
 * "Amount to pay" is a soft navigation into the supplier workspace; 1.8 s after the tap the Suppliers route's loading
 * screen (`vendors/loading.tsx`) was still up, so `#deposit` was judged missing before the workspace had drawn it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '../strip-comments';
import { LANDING_WAIT_MS, LOADING_SCREEN, judgeLanding, waitForSection } from './fault-observer';

test('a section not drawn yet under a loading screen is asked for again, not filed', () => {
  assert.equal(waitForSection({ hash: true, sectionFound: false, loading: true, sinceTapMs: 1_800 }), true);
  assert.equal(waitForSection({ hash: true, sectionFound: false, loading: true, sinceTapMs: LANDING_WAIT_MS - 1 }), true);
});

test('a loaded page without the section, or a page that never finishes, is still judged', () => {
  assert.equal(waitForSection({ hash: true, sectionFound: false, loading: false, sinceTapMs: 1_800 }), false);
  assert.equal(waitForSection({ hash: true, sectionFound: false, loading: true, sinceTapMs: LANDING_WAIT_MS }), false);
  assert.equal(waitForSection({ hash: true, sectionFound: true, loading: true, sinceTapMs: 1_800 }), false);
  assert.equal(waitForSection({ hash: false, sectionFound: null, loading: true, sinceTapMs: 1_800 }), false);
  // …and the verdict it then reaches is the one it always was.
  assert.deepEqual(
    judgeLanding({ tappedPath: '/w', tappedHash: '#deposit', fromPath: '/v', landedPath: '/w', notFoundShown: false, sectionFound: false }),
    { reason: 'missing_section', to: '/w#deposit' },
  );
});

test('the loading screens it waits for are the ones the app draws', () => {
  assert.match(LOADING_SCREEN, /\[aria-busy="true"\]/);
  assert.match(LOADING_SCREEN, /\[data-last-seen-view\]/);
  const root = process.cwd();
  assert.match(readFileSync(join(root, 'components/skeletons/index.tsx'), 'utf8'), /<section aria-busy="true"/);
  assert.match(readFileSync(join(root, 'app/_components/last-seen/last-seen-fallback.tsx'), 'utf8'), /data-last-seen-view=\{phase\}/);
  assert.match(readFileSync(join(root, 'app/dashboard/[eventId]/vendors/loading.tsx'), 'utf8'), /<LastSeenFallback[\s\S]*<Screen /);
});

test('the observer waits before it judges, and judges again after', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'lib/telemetry/fault-observer.ts'), 'utf8'));
  assert.match(src, /waitForSection\(\{[\s\S]{0,200}loading: Boolean\(doc\.querySelector\(LOADING_SCREEN\)\)[\s\S]{0,120}\}\)\s*\)\s*\{\s*win\.setTimeout\(judge, 600\);\s*return;\s*\}\s*pending = null;\s*const verdict = judgeLanding/);
});

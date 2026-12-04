/**
 * 📣 WALKTHROUGH 4 (1 Dec 2026): EVERY STUDIO TAB NAMES ITSELF IN THE HEADER.
 *
 * Admin › Studio › Facebook ads read "Studio · Website": the tab had no view, so its address fell to the bare
 * `/admin/studio` match. Every wired tab of the Studio rail now resolves to its own view.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { adminShellPlaceFor } from './admin-pages';

test('Facebook ads, Social queue and Website each name their own view', () => {
  for (const [tab, label] of [
    ['facebook-ads', 'Facebook ads'],
    ['social-queue', 'Social queue'],
    ['website', 'Website'],
  ] as const) {
    const place = adminShellPlaceFor('/admin/studio', new URLSearchParams({ tab })) as { view?: { label?: string } } | null;
    assert.equal(place?.view?.label, label, `?tab=${tab}`);
  }
});

/**
 * A SAVE UNDER A PERSON'S OWN SESSION ASKS FOR ITS ROWS BACK (1 Jan 2027). A change or a removal of a row that isn't this
 * person's to change answers without an error and reaches nothing, so "saved" needs a row. The database side is run in
 * tests/db/a-teams-save-says-what-it-changed.db.test.ts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { notLanded, REACHED_NO_ROW, refusedFor } from '@/lib/shop-refusal';

const WEB = join(import.meta.dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const body = (rel: string, name: string) => {
  const src = read(rel);
  const from = src.search(new RegExp(`async function ${name}\\(`));
  assert.ok(from >= 0, `${name} is not in ${rel}`);
  const next = src.slice(from + 10).search(/\n(?:export )?(?:async )?function /);
  return next < 0 ? src.slice(from) : src.slice(from, from + 10 + next);
};

test('one row back is saved; none, an unread answer and an error are not', () => {
  assert.equal(notLanded('t', { data: [{}], error: null }), null);
  assert.equal(notLanded('t', { data: [], error: null }), REACHED_NO_ROW);
  assert.equal(notLanded('t', { data: null, error: null }), REACHED_NO_ROW);
  assert.equal(notLanded('t', { data: null, error: { message: 'connection lost' } }), 'That did not save. Please try again.');
});

test('a refusal by the row’s own rule names who can; the database’s words never reach the page', () => {
  const said = refusedFor('t', { code: '42501', message: 'new row violates row-level security policy for table "vendor_coverages"' });
  assert.match(said, /owner or a Shop Manager/);
  assert.doesNotMatch(said, /row-level|vendor_/);
  assert.equal(refusedFor('t', { code: '42501', message: 'permission denied for table x' }), 'That did not save. Please try again.');
});

test('every one of these saves goes through it', () => {
  for (const [rel, name, times] of [
    ['app/vendor-dashboard/on-the-day/actions.ts', 'setEventAccessGrant', 1],
    ['app/vendor-dashboard/services/coverage-actions.ts', 'writeCoverageServes', 1],
    ['app/vendor-dashboard/services/coverage-actions.ts', 'deleteCoverage', 1],
    ['app/vendor-dashboard/services/actions.ts', 'toggleVendorServiceActive', 1],
    ['app/vendor-dashboard/services/actions.ts', 'deleteOrRetireOwnService', 2],
    ['app/vendor-dashboard/packages/actions.ts', 'setPackageActive', 1],
    ['app/vendor-dashboard/packages/actions.ts', 'deletePackage', 1],
    ['app/vendor-dashboard/website/actions.ts', 'removeVendorDomain', 1],
    ['app/vendor-dashboard/shop/suggested-coverage-actions.ts', 'applySuggestedCoverage', 1],
  ] as const) {
    const src = body(rel, name);
    assert.equal(src.match(/notLanded\(/g)?.length ?? 0, times, `${name}: a write doesn’t ask what it changed`);
    assert.equal(src.match(/\.(?:update\(\{[^}]*\}|delete\()/g)?.length, times, `${name}: a write beside the ones that ask`);
  }
});

test('the shop’s listing follows a coverage by the server’s hand, after the person’s own write', () => {
  const src = read('app/vendor-dashboard/services/coverage-actions.ts');
  assert.doesNotMatch(src, /syncProfileFromCoverages\(supabase/);
  assert.equal(src.match(/syncProfileFromCoverages\(createAdminClient\(\), profile\.vendor_profile_id\)/g)?.length, 2);
  for (const name of ['writeCoverageServes', 'deleteCoverage']) {
    const one = body('app/vendor-dashboard/services/coverage-actions.ts', name);
    assert.ok(one.indexOf('if (no)') < one.indexOf('syncProfileFromCoverages('), `${name}: the listing moves before the coverage stands`);
  }
});

test('what the shop takes on comes back with its row too', () => {
  assert.match(body('lib/shop-page-edit.server.ts', 'writeShopWork'), /\.update\(patch\)[\s\S]*\.select\('vendor_profile_id'\)/);
});

test('a web address is let go by the host only after the shop’s row is gone', () => {
  const src = body('app/vendor-dashboard/website/actions.ts', 'removeVendorDomain');
  assert.ok(src.indexOf('if (no)') < src.indexOf('removeProjectDomain('));
});

test('the other saves that answer a press ask for their rows back too', () => {
  for (const [rel, name, refuse] of [
    ['app/vendor-dashboard/shop/radius-actions.ts', 'updateServiceRadius', /if \(!saved\?\.length\) return \{ ok: false, error: REACHED_NO_ROW \};/],
    ['app/vendor-dashboard/shop/venue-match-actions.ts', 'updateVenueMatching', /if \(!saved\?\.length\) return \{ ok: false, error: REACHED_NO_ROW \};/],
    ['app/vendor-dashboard/shop/venue-type-actions.ts', 'updateVenueType', /if \(!saved\?\.length\) return \{ ok: false, error: REACHED_NO_ROW \};/],
    ['app/vendor-dashboard/shop/visibility-actions.ts', 'updateVisibilityPreferences', /if \(!saved\?\.length\) return \{ ok: false, error: REACHED_NO_ROW \};/],
    ['app/vendor-dashboard/offers/actions.ts', 'removeOffer', /if \(no\) return \{ ok: false, message: no \};/],
    ['app/vendor-dashboard/proposals/actions.ts', 'deleteTemplate', /if \(no\) return \{ ok: false, error: no \};/],
    ['app/vendor-dashboard/proposals/actions.ts', 'deleteDraftProposal', /back\(no \? 'save_failed' : undefined\)/],
    ['app/vendor-dashboard/repertoire/actions.ts', 'removeRepertoireSong', /if \(no\) return \{ ok: false, error: no \};/],
    ['app/vendor-dashboard/attributes/actions.ts', 'removeVendorServiceAttribute', /if \(no\) return redirect\(/],
    ['app/vendor-dashboard/bookings/actions.ts', 'vendorDeletePreparationItem', /if \(no\) throw new Error\(no\);/],
    ['app/vendor-dashboard/clients/[eventId]/actions.ts', 'toggleClientNoteDone', /error \?\? noNote\(data\)/],
    ['app/vendor-dashboard/clients/[eventId]/actions.ts', 'deleteClientNote', /error \?\? noNote\(data\)/],
    ['app/vendor-dashboard/clients/[eventId]/production-sheet/actions.ts', 'deletePortionRule', /no \? `\$\{back\}\?rule=error` : back/],
  ] as const) {
    const src = body(rel, name);
    assert.match(src, /\.(?:update|delete)\([\s\S]*?\.select\('\w+'\)|await writeShopWork\(supabase, editor, \{/, `${name}: the write doesn’t ask what it changed`);
    assert.match(src, refuse, `${name}: nothing changed isn’t said`);
  }
});

/**
 * GUARD — A PARTNER THAT IS NOT LIVE YET IS STILL NAMED (dec18 walk, 13 Dec 2026; the controller's added journey:
 * "Invite a supplier").
 *
 * Walked: Rehearsal Photographer Co. shows its invite QR; a brand-new person opens `/i/<slug>` and makes "Lights by
 * Nonoy". The partnership is right (accepted, origin `invited`, `brought_new_shop`), but on Shop › Partnerships the new
 * partner read "Couldn't read this shop's name": a new shop is hidden until verified, and `vendor_profiles` RLS hides it
 * from every other shop's session.
 *
 * The fix asks the NAME ONLY, service-side, and only for partner ids the page's own session-read partnership rows name.
 * Held here: the scope (ids come from `otherIds`, only those the session read did not name), the one column, and that a
 * refused session read is not papered over.
 *
 * Sabotage (13 Dec, each reverted, each red): the fallback removed · its select widened to `*` · `unnamed` built from
 * anything but `otherIds`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(join(__dirname, '..', 'app', 'vendor-dashboard', 'partnerships', 'page.tsx'), 'utf8');
const block = src.slice(src.indexOf('A PARTNER THAT IS NOT LIVE YET IS STILL NAMED'), src.indexOf('const otherName ='));

test('the fallback names only the partners this shop already reads, by name only', () => {
  assert.ok(block.length > 0, 'the fallback moved — re-read this guard');
  assert.match(block, /const unnamed = othersError \? \[\] : otherIds\.filter\(\(id\) => !nameMap\.has\(id\)\);/);
  assert.match(block, /createAdminClient\(\)\s*\.from\('vendor_profiles'\)\s*\.select\('vendor_profile_id, business_name'\)\s*\.in\('vendor_profile_id', unnamed\)/);
});

test('a shop with no readable name still says so — never a raw id', () => {
  assert.match(src, /return nameMap\.get\(id\) \?\? 'Couldn\\u2019t read this shop\\u2019s name';/);
});

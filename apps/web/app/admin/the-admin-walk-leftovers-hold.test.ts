/** The last of the admin phone walk (24 Dec 2026): each test names what an admin saw. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { discountComplaints } from '@/lib/onboarding-family-discount';

const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

test('Hide listing asks first; the other buttons of the same form do not', () => {
  const page = read('app/admin/integrity-watch/page.tsx');
  assert.match(page, /<ConfirmForm\s+action=\{resolveIntegrityFlag\}\s+askOnValue="hide_listing"/);
  assert.doesNotMatch(page, /<form\s+action=\{resolveIntegrityFlag\}/);
  const form = read('app/_components/confirm-form.tsx');
  assert.match(form, /if \(askOnValue !== undefined && pressed\?\.value !== askOnValue\) return;/);
  // requestSubmit() alone drops the pressed button, and with it the `action` the server reads.
  assert.match(form, /requestSubmit\(askOnValue !== undefined && pressed\?\.isConnected \? pressed : undefined\)/);
});

test('a ghost listing is taken down by the one Pause door, and a refused pause leaves the flag open', () => {
  const src = read('app/admin/integrity-watch/actions.ts');
  const hide = src.slice(src.indexOf("action === 'hide_listing' && transitioned"), src.indexOf("from('admin_audit_log')"));
  assert.match(hide, /applyShopStatus\(\{\s*vendorProfileId: vendorId,\s*status: 'paused'/);
  assert.match(hide, /if \(!paused\.ok\) \{[\s\S]*status: 'open'[\s\S]*redirect\(/);
  // `is_published` hides nothing: no public read asks it.
  assert.doesNotMatch(src, /is_published/);
  assert.match(read('app/admin/integrity-watch/page.tsx'), /value="hide_listing"[^\n]*label="Pause shop"/);
});

test('Look up › Shops shows the shops before the invite form, with a way down to it', () => {
  const src = read('app/admin/accounts/_surfaces/vendors-surface.tsx');
  const list = src.indexOf('Claimed suppliers ·');
  const invite = src.indexOf('id="invite-a-supplier"');
  assert.ok(list > 0 && invite > list, 'the invite form is above the results again');
  assert.ok(src.indexOf('<InviteVendorForm') > invite);
  assert.ok(src.indexOf('href="#invite-a-supplier"') > 0 && src.indexOf('href="#invite-a-supplier"') < list);
});

test('the Journal and award forms pick a supplier by name', () => {
  for (const f of ['journal-spotlights-surface', 'spotlight-awards-surface']) {
    const src = read(`app/admin/studio/_surfaces/${f}.tsx`);
    assert.match(src, /<SupplierFieldPick result=\{suppliers\} \/>/, f);
    assert.doesNotMatch(src, /name="vendor_profile_id"\s+required\s+placeholder=/, `${f} asks for a raw ID`);
  }
  const pick = read('app/admin/_components/supplier-field-pick.tsx');
  assert.match(pick, /name="vendor_profile_id"/);
  assert.match(pick, /result\.error \|\| result\.options === null/, 'a refused read is said');
  assert.match(pick, /result\.truncated/, 'a cut list is said');
});

test('the Secrets alarm counts; the list below names', () => {
  const src = read('app/admin/secrets/page.tsx');
  const at = src.indexOf('data-secrets-alarm');
  const alarm = src.slice(at, src.indexOf('</div>', at));
  assert.match(alarm, /formatCount\(alarming\.length\)/);
  assert.doesNotMatch(alarm, /alarming\.map|def\.label/);
});

test('the sign-up discount hint does not speak of a save nobody pressed', () => {
  const said = discountComplaints('papic', 1).map((c) => c.message).join(' ');
  assert.match(said, /cannot be saved/);
  assert.doesNotMatch(said, /was not saved/);
});

test('the business identity names keep room on a phone', () => {
  const src = read('app/admin/business/_components/business-identity-form.tsx');
  assert.doesNotMatch(src, /<FormRows width="wide"/);
  assert.match(src, /<FormRows width="narrow" data="business-identity-numbers">\s*<TypedRow\s+name="Default VAT rate/);
});

test('one colour editor per picture, told only when its map changes', () => {
  for (const f of ['app/admin/moodboard-library/_components/library-editor.tsx', 'app/vendor-dashboard/moodboard-library/_components/stylist-library-editor.tsx']) {
    assert.match(read(f), /<ColorRangeManipulator\s+key=\{selected\.asset_id\}/, `${f}: the last picture's samples follow you to the next one`);
  }
  assert.match(read('app/admin/moodboard-library/_components/color-range-manipulator.tsx'), /onChangeRef\.current\?\.\(map\);\s*\}, \[map\]\);/);
});

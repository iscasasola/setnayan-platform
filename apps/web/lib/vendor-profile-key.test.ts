/**
 * Live fault: `DB READ REFUSED · GET vendor_profiles` — "invalid input syntax for type uuid". A non-uuid reached
 * `.eq('vendor_profile_id', …)`. The reader and every caller fixed for it are held here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { vendorProfileKey } from './vendor-profile-key';

const code = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

test('a shop reference names its column, or nothing', () => {
  assert.deepEqual(vendorProfileKey('11111111-2222-3333-4444-55555555AAAA'), { column: 'vendor_profile_id', value: '11111111-2222-3333-4444-55555555aaaa' });
  assert.deepEqual(vendorProfileKey('S89V-0123456789'), { column: 'public_id', value: 'S89V-0123456789' });
  assert.deepEqual(vendorProfileKey('mara-flowers'), { column: 'business_slug', value: 'mara-flowers' });
  for (const bad of ['', '  ', 'undefined', 'null', 'NaN', undefined, null, 42, 'Mara Flowers', '../x', '%E0%A4%A']) {
    assert.equal(vendorProfileKey(bad), null, String(bad));
  }
});

test('the admin shop pages read the reference before they query', () => {
  for (const p of ['edit', 'plan', 'team']) {
    const src = code(`app/admin/vendors/[vendorProfileId]/${p}/page.tsx`);
    assert.match(src, /const key = vendorProfileKey\(rawId\);\s*if \(!key\) notFound\(\);/, p);
    assert.match(src, /\.eq\(key\.column, key\.value\)/, p);
    assert.ok(src.indexOf('vendorProfileKey(rawId)') < src.indexOf(".from('vendor_profiles')"), `${p}: checked before the read`);
  }
});

test('the other callers never send a non-uuid to vendor_profile_id', () => {
  assert.match(code('app/admin/gifts/page.tsx'), /sp\.grant_vendor && isUuid\(sp\.grant_vendor\)/);
  const offer = code('app/dashboard/(account)/creator/offer-actions.ts');
  assert.doesNotMatch(offer, /vendor_id \?\? ''/);
  assert.match(offer, /isUuid\(result\.vendor_id\)/);
  assert.match(code('app/(shell)/explore/actions.ts'), /if \(!isUuid\(vendorProfileId\)\)/);
});

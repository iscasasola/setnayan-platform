/**
 * two-steps.test.ts — THE SUPPLIER SIGN-UP IS TWO STEPS (owner, 1 Dec 2026, verbatim: *"we want to make it simpler"* ·
 * *"we have 5 steps. but we want to keep it as simple as possible. input the shop information they need. and link it to
 * a user account"* · *"and the role of that account"* · *"we don't need to see the different categories of the taxonomy.
 * just search or search manually"* · *"make the rows simple. no need for photos"* · *"yes, pin after opening. build it"*
 * · *"we want logo and cover photo"* · *"also user account creation. make it simple but complete"*). Approved prototype:
 * specs `prototypes/open_shop_two_steps_2026-12-01.html`.
 *
 * What is EXECUTED: the step rule (`refusalStep`), the plain A–Z list (`servicesAToZ`), the picker as it renders (its
 * plain mode beside the default, so the other surfaces are proven unchanged), the role's title (`shopRoleOf` /
 * `shopRoleTitle`) and the door's location rule (`openShopLocationError`). What is READ: the wiring a refactor could
 * quietly undo — two panels, no map on the door, the role posted as `contact_position`, the cover photo after opening.
 *
 * SABOTAGE (run once each before commit, the counts in the hand-over): the plain picker drawing the category tiles ·
 * `shopRoleTitle` ignoring Other's words · `openShopLocationError` demanding a pin · the cover uploader removed from the
 * logo screen → each RED.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { OPEN_SHOP_FIELD_STEP, OPEN_SHOP_STEP_COUNT, refusalStep } from '@/lib/open-shop-error-field';
import { openShopLocationError } from '@/lib/open-shop-location-gate';
import { OPEN_SHOP_ERRORS } from '@/lib/open-shop-validation';
import { OPEN_YOUR_SHOP_FREE_LINE, SHOP_ROLES, SHOP_ROLE_HINT, shopRoleOf, shopRoleTitle } from '@/lib/supplier-onboarding';
import type { PickerParentView } from '@/app/_components/service-picker';

(globalThis as unknown as { React: unknown }).React = React;

const WEB = join(__dirname, '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const WIZARD = read('app/open-shop/_components/open-shop-wizard.tsx');
const ACTIONS = read('app/open-shop/actions.ts');
const PICKER = read('app/_components/service-picker.tsx');
const LOGO = read('app/open-shop/logo/_components/add-your-logo.tsx');
const LOGO_PAGE = read('app/open-shop/logo/page.tsx') + read('app/open-shop/logo/gate.ts');
const PORTFOLIO_FORM = read('app/vendor-dashboard/shop/_components/portfolio-form.tsx');

/** A tree with group and category words no service carries, and one service filed under two categories. */
const TREE: PickerParentView[] = [
  {
    folderId: 'g1',
    label: 'GROUPHEAD Flowers',
    branches: [
      {
        tileId: 'c1',
        label: 'CATWORD Blooms',
        photoUrl: 'https://example.test/blooms.jpg',
        leaves: [
          { canonicalService: 'florist', label: 'Florist', tileId: 'c1' },
          { canonicalService: 'bridal_car', label: 'bridal Car', tileId: 'c1' },
        ],
      },
    ],
  },
  {
    folderId: 'g2',
    label: 'GROUPHEAD Food',
    branches: [
      { tileId: 'c2', label: 'CATWORD Feast', leaves: [{ canonicalService: 'catering', label: 'Catering', tileId: 'c2' }] },
      { tileId: 'c3', label: 'CATWORD Again', leaves: [{ canonicalService: 'florist', label: 'Florist', tileId: 'c3' }] },
    ],
  },
];

test('1 · exactly two steps — Your shop, then Your account; any older ?step= lands on one of them', () => {
  assert.equal(OPEN_SHOP_STEP_COUNT, 2);
  assert.deepEqual([...new Set(Object.values(OPEN_SHOP_FIELD_STEP))].sort(), [1, 2]);
  for (const f of ['shop_name', 'service', 'location', 'contact_phone', 'in_business_since_year', 'venue_size', 'events'] as const)
    assert.equal(OPEN_SHOP_FIELD_STEP[f], 1, `${f} is not on Your shop`);
  for (const f of ['contact_name', 'contact_email', 'password', 'terms', 'way'] as const)
    assert.equal(OPEN_SHOP_FIELD_STEP[f], 2, `${f} is not on Your account`);
  for (const n of [3, 4, 5]) assert.equal(refusalStep(null, n), 2);
  assert.match(WIZARD, /\(\[1, 2\] as Step\[\]\)\.map\(/, 'the step bar is not two segments');
  assert.equal((WIZARD.match(/data-open-shop-page="(?:shop|account)"/g) ?? []).length, 2, 'not exactly two panels');
  assert.doesNotMatch(WIZARD, /CHECK_STEP|CARD_STEP|TOTAL_STEPS/, 'a third screen is back');
  // One submit, on the account step: "Open my shop".
  assert.equal((WIZARD.match(/<SubmitButton\b/g) ?? []).length, 1);
  assert.match(WIZARD, />\s*Open my shop\s*<\/SubmitButton>/);
});

test('2 · the door’s picker: search, or ONE plain A–Z list — no group headings, no category tiles, no photos', async () => {
  const { ServicePicker, servicesAToZ } = await import('@/app/_components/service-picker');
  const { renderToStaticMarkup } = await import('react-dom/server');
  // The plain list: every service once, A–Z, case-blind.
  assert.deepEqual(servicesAToZ(TREE).map((l) => l.canonicalService), ['bridal_car', 'catering', 'florist']);
  const plain = renderToStaticMarkup(React.createElement(ServicePicker, { tree: TREE, plainList: true, onPick: () => {} }));
  assert.match(plain, /aria-label="Search services"/, 'the plain picker lost its search');
  assert.match(plain, /Or pick from the full list \(3\)/, 'the full-list door does not count every service once');
  for (const gone of [/data-open-shop-categories/, /data-open-shop-category-tile/, /GROUPHEAD/, /CATWORD/, /<img\b/])
    assert.doesNotMatch(plain, gone, `the plain picker draws ${gone}`);
  // The other surfaces keep their picker exactly: the default still draws the group headings and the photo tiles.
  const shared = renderToStaticMarkup(React.createElement(ServicePicker, { tree: TREE, onPick: () => {} }));
  assert.match(shared, /data-open-shop-categories=""/, 'the default picker lost its category tiles');
  assert.match(shared, /GROUPHEAD Flowers/);
  assert.match(shared, /<img\b/);
  // Its rows are plain text: no path under a row, no heading, no tiles in the plain branch.
  const at = PICKER.indexOf('if (plainList) {');
  const plainBlock = PICKER.slice(at, PICKER.indexOf('\n  }\n', at));
  assert.ok(at > 0 && plainBlock.length > 600, 'the plain branch could not be found');
  assert.match(plainBlock, /<li key=\{l\.canonicalService\}>\{row\(l\)\}<\/li>/, 'a plain row carries a path');
  assert.doesNotMatch(plainBlock, /\{tiles\}|heading\(|<CategoryTiles\b/, 'the plain list draws a heading or a tile');
  // The wizard asks for it; no other surface does.
  assert.match(WIZARD, /<ServicePicker\s+tree=\{serviceTree\}\s+plainList\b/);
  for (const f of ['app/vendor-dashboard/services/new/_components/add-service-picker.tsx', 'app/open-shop/_components/claim-door.tsx', 'app/open-shop/_components/service-cards.tsx'])
    assert.doesNotMatch(read(f), /plainList/, `${f} changed how its picker looks`);
});

// 🔁 8 Dec 2026 (DECISION_LOG 2026-12-08, “WHERE ARE YOU LOCATED?” — owner: "Where are you located instead of based"): step 1's location is the shipped CityPin
// confirm flow again, for this one field, worldwide. Retargeted from the 1 Dec "no map and no pin on the door".
test('3 · "Where are you located?" — a confirmed CityPin place, never the free-text "based" box', () => {
  assert.match(WIZARD, /label\('Where are you located\?', 'open-shop-hq_address'\)/);
  assert.match(WIZARD, /<CityPin\s+key=\{restoredPlace \?\? 'typed'\}\s+located\b/, 'step 1 is no longer the located CityPin');
  assert.match(WIZARD, /onLocationChange=\{/);
  for (const f of ['app/open-shop/_components/open-shop-wizard.tsx', 'app/open-shop/_components/city-pin.tsx']) {
    assert.doesNotMatch(read(f), /Where are you based/, `${f}: "Where are you based?" is back`);
  }
  // The wizard posts none of the place's fields itself: CityPin does, only once the place is confirmed.
  assert.doesNotMatch(WIZARD, /name="(?:location_city|hq_address|hq_latitude|hq_longitude|hq_region|location_confirmed)"/);
  assert.match(WIZARD, /openShopLocationError\(\{ hasPin: located\.hasPin, confirmed: located\.confirmed, city \}\)/);
});

test('4 · "Your role in the shop": Owner · Manager · Other, Owner first — posted as contact_position', () => {
  assert.deepEqual([...SHOP_ROLES], ['Owner', 'Manager', 'Other']);
  assert.deepEqual(shopRoleOf(''), { role: 'Owner', other: '' }, 'Owner is not the default');
  assert.deepEqual(shopRoleOf('manager'), { role: 'Manager', other: '' });
  assert.deepEqual(shopRoleOf('Head florist'), { role: 'Other', other: 'Head florist' });
  assert.equal(shopRoleTitle('Owner', 'ignored'), 'Owner');
  assert.equal(shopRoleTitle('Other', '  Head florist '), 'Head florist');
  assert.equal(shopRoleTitle('Other', ''), '');
  // "hosts", as the line under it says ("…when a host books you") — walkthrough round 6, 30 Dec 2026.
  assert.equal(SHOP_ROLE_HINT, 'You own the shop either way. This is the title hosts see next to your name.');
  // The chips are the house PillSelector; the title is posted as the shipped field; Other opens one short box.
  assert.match(WIZARD, /<PillSelector<ShopRole>[\s\S]{0,200}options=\{SHOP_ROLES\.map\(/);
  assert.match(WIZARD, /<input type="hidden" name="contact_position" value=\{shopRoleTitle\(role, roleOther\)\} \/>/);
  assert.match(WIZARD, /\{role === 'Other' \? \(\s*<input/);
  // On the account step, signed in or out.
  const account = WIZARD.slice(WIZARD.indexOf('data-open-shop-page="account"'), WIZARD.indexOf('data-open-shop-bar=""'));
  assert.match(account, /data-open-shop-role=""/);
  // The server writes it to the shipped column — ownership is never decided by it (the founding seat is 'admin').
  assert.match(ACTIONS, /const contactPosition = clean\(formData\.get\('contact_position'\), 64\);/);
  assert.match(ACTIONS, /if \(contactPosition\) patch\.business_owner_position = contactPosition;/);
  assert.match(ACTIONS, /role: 'admin' \}/);
});

test('5 · the server opens a shop with a city and no pin — and still refuses no city, or a pin nobody confirmed', () => {
  assert.equal(openShopLocationError({ hasPin: false, confirmed: false, city: 'Quezon City' }), null);
  assert.equal(openShopLocationError({ hasPin: false, confirmed: false, city: '' }), OPEN_SHOP_ERRORS.locationCity);
  assert.equal(openShopLocationError({ hasPin: true, confirmed: false, city: 'Quezon City' }), OPEN_SHOP_ERRORS.locationConfirm);
  assert.match(ACTIONS, /const locationError = openShopLocationError\(\{/);
  assert.doesNotMatch(ACTIONS, /locationStepError\(/, 'the server demands a pin at the door again');
  // A pin, when one IS posted, is still parsed and written; none is never written as 0,0.
  assert.match(ACTIONS, /const pin = parseCoordPair\(formData\.get\('hq_latitude'\), formData\.get\('hq_longitude'\)\);\s*if \(pin\) \{/);
});

test('6 · right after opening: "Add your logo and cover photo" — the cover through the shipped Portfolio uploader', () => {
  // The cover is the first Portfolio photo: the shipped picker + uploader, the same door as Shop › Cover › Upload photo.
  assert.match(LOGO, /import \{ PhotoPickLabel, PortfolioUploadBody \} from '@\/app\/vendor-dashboard\/_components\/portfolio-upload';/);
  assert.match(LOGO, /<PhotoPickLabel\b[\s\S]{0,400}data="open-shop-cover-pick"/);
  assert.match(LOGO, /<PortfolioUploadBody\b[\s\S]{0,200}facts=\{cover\}/);
  assert.match(LOGO, /data-open-shop-cover=""/);
  // The logo stays exactly as built: round preview, the shared framer, the shop's own logo save.
  assert.match(LOGO, /<PictureFrameControl\b/);
  assert.match(LOGO, /roundPreview/);
  assert.match(LOGO, /form\.set\('field', 'logo'\)/);
  // Both optional: Skip until one is in, then Continue — both go on to where the door was going.
  assert.match(LOGO, /\) : anythingIn \? \(/);
  // "Changes save on their own": the cover is saved as it lands, and Continue waits for a photo on its way.
  assert.match(LOGO, /<PortfolioUploadBody\b[\s\S]{0,300}saveWhenUploaded\s+onBusy=\{setCoverBusy\}/);
  assert.match(LOGO, /const onItsWay = logoUploading \|\| queued \|\| saving \|\| coverBusy;/);
  assert.match(LOGO, /\{onItsWay \|\| goingOn \? \(\s*<ActionButton\b[^>]*onClick=\{\(\) => setGoingOn\(true\)\}/);
  assert.match(LOGO, /if \(!notIn\) return router\.push\(doneHref\);\s*setGoingOn\(false\);/);
  // The picked photo's progress and any words about it come into view (they sit under the button).
  assert.equal((LOGO.match(/if \(coverFiles\) coverPart\.current\?\.scrollIntoView\(\{ block: 'start' \}\);/g) ?? []).length, 2);
  assert.match(PORTFOLIO_FORM, /if \(!waitingToSend \|\| uploading \|\| saving\) return;\s*setSentList\(list\);\s*formRef\.current\?\.requestSubmit\(\);/);
  assert.match(LOGO, /label="Skip for now" href=\{doneHref\}/);
  // The page hands the screen the shop and its stored Portfolio list — no new column, no new write path.
  assert.match(LOGO_PAGE, /cover=\{\{ vendorProfileId: row\.vendor_profile_id, storedRefs: \(row\.portfolio_r2_keys \?\? \[\]\)\.filter\(Boolean\) \}\}/);
  assert.match(LOGO_PAGE, /logo_zoom, portfolio_r2_keys'/);
});

test('the wizard names its customers one way: hosts (walkthrough rounds 6–7, 30 Dec 2026)', () => {
  assert.equal(OPEN_YOUR_SHOP_FREE_LINE, 'Free gives you the tools. Hosts find verified shops.');
  for (const line of [OPEN_YOUR_SHOP_FREE_LINE, SHOP_ROLE_HINT]) assert.doesNotMatch(line, /couple/i);
});

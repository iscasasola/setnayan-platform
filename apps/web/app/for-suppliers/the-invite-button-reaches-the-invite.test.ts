/**
 * "Get your invite link" on /for-suppliers reaches the invite link.
 *
 * Until 2026-11-05 the button was a bare `/open-shop` for everybody: a
 * registered supplier landed on Today, never on /vendor-dashboard/invite, and a
 * new one was never carried there after opening a shop.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shopConsolePath } from '@/lib/shop-console-path';
import { OPEN_SHOP_CTA, frontDoor } from './_components/supplier-front-data';

/*
 * The invite page itself. Until 2026-11-06 this file also pinned `inviteLinkHref` / `INVITE_LINK_PATH`, which lived in
 * `_components/vendor-grow-sections.tsx` — the old page's "Get your invite link" button. The approved page replaced that
 * section and the file was deleted with it (it had no importer left), so the button half of the promise no longer
 * exists on the page; the second test below holds that it does not come back unwired. What still exists is /open-shop
 * carrying a supplier on to the invite page when it is asked to, and that is kept.
 */
const INVITE_PAGE = '/vendor-dashboard/shop/promote';

test('/open-shop still carries a supplier on to the invite page when asked to', () => {
  const href = `/open-shop?next=${encodeURIComponent(INVITE_PAGE)}`;
  assert.equal(href, '/open-shop?next=%2Fvendor-dashboard%2Fshop%2Fpromote');
  const next = new URL(href, 'https://x.invalid').searchParams.get('next');
  assert.equal(shopConsolePath(next), INVITE_PAGE);
});

/*
 * 2026-11-06: the owner-approved page (`prototypes/for_suppliers_2026-11-06`) has NO "Get your invite link" button —
 * the Shortlist code is shown as a sample in "One QR for every moment", and every action is "Create your shop free".
 * The old assertion read `app/for-suppliers/page.tsx`, a file that has not existed since the page moved into the shell
 * (2026-11-04). What is checked now is what the page draws: no invite button that could lead nowhere, and every CTA
 * goes to /open-shop (which sends a supplier who already has a shop on to their console).
 */
test('the approved page draws no invite button, and every CTA opens a shop', () => {
  const page = readFileSync('app/(shell)/for-suppliers/page.tsx', 'utf8');
  assert.doesNotMatch(page, /<VendorGrowAI\b/, 'the old invite section is mounted again');
  assert.match(page, /<SupplierFrontPage\b/, 'anti-vacuity: the page no longer draws the approved page');
  const front = readFileSync('app/for-suppliers/_components/supplier-front-page.tsx', 'utf8');
  assert.doesNotMatch(front, /Get your invite link/);
  assert.match(front, /const OPEN_SHOP = onSiteHref\(doorOpenShopHref\('supplier'\), SITE\);/);
  // 2026-11-20 (approved drawing `prototypes/for_suppliers_2026-11-20/`): the CTA's words moved to "Open your shop
  // free" — moved, not loosened: still one constant, still at least three doors to /open-shop.
  // 23 Nov redesign (v4.3.1, owner-APPROVED): the drawing's words are "Open your shop" — moved, not loosened.
  // 8 Dec 2026 (owner: an owner was pitched "Open your shop"): the words and the door moved into `frontDoor`, which
  // gives a visitor with no shop exactly this CTA and /open-shop — moved, not loosened. An owner's door is held by
  // `app/(shell)/for-suppliers/an-owner-is-sent-to-their-shop.test.ts`.
  assert.equal(OPEN_SHOP_CTA, 'Open your shop');
  assert.deepEqual(frontDoor(false, { openShop: 'OPEN', console: 'CONSOLE' }).cta, OPEN_SHOP_CTA);
  assert.equal(frontDoor(false, { openShop: 'OPEN', console: 'CONSOLE' }).href, 'OPEN');
  assert.match(front, /const door = frontDoor\(hasShop, \{ openShop: OPEN_SHOP, console: SHOP_CONSOLE \}\);/);
  // The hero, the close and the following pill each carry the CTA; the Free and Verified plan cards open a shop.
  // 24 Nov 2026 re-walk: Verified's door carries its choice (`/open-shop?plan=verified`), moved, not loosened.
  assert.ok((front.match(/href=\{door\.href\}/g) ?? []).length >= 3, 'the hero, the close and the following pill each carry the CTA');
  assert.match(front, /cta: t === 'free' \? door\.cta : 'Get verified', href: t === 'free' \? door\.href : onSiteHref\(OPEN_SHOP_VERIFIED_HREF, SITE\)/, 'the Free and Verified plan cards no longer open a shop');
});

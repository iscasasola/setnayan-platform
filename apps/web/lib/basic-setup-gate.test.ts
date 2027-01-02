/**
 * 🧰 BASIC SETUP FIRST — owner, verbatim, 2026-10-29: *"we want them to complete the basic setup of their shop. Which
 * is a must before they can do anything."* — and the exceptions he named the same night: a coordinator must still run
 * the event ("fully access the event hub. Create schedules. Check guestlist, fix seat plan"), and nothing is a dead end.
 *
 * Properties:
 *   1 · ONE rule (`pageIsHeld` over `basicSetupHoldOf`): the shop pages are held while the shipped
 *       `businessProfileChecklist` is incomplete; Today, Your details, documents, Events you run, chat, the account and
 *       the page where a missing step is DONE stay open; the event itself (`/dashboard/<id>`) is never held;
 *   2 · who: an unverified shop's owner/admin only — a helper, a verified shop, an unread row are never held;
 *   3 · ONE place: the supplier layout decides once from the row it already read, wraps ONLY the page body (the top
 *       bar with sign-out and the bottom bar stay), and no page carries its own copy.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { BASIC_SETUP_HOME, OPEN_WHILE_SETTING_UP, basicSetupHoldOf, basicSetupLine, pageIsHeld, shopSetupHold } from './basic-setup-gate';
import { businessProfileChecklist, type VendorProfileRow } from './vendor-profile';

const WEB = join(import.meta.dirname, '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const shop = (over: Partial<VendorProfileRow> = {}): VendorProfileRow =>
  ({
    vendor_profile_id: 'v1',
    business_name: 'Glam by Ana',
    logo_url: 'r2://logo.png',
    business_owner_name: 'Ana Cruz',
    hq_address: '12 Mabini St, Quezon City',
    contact_phone: '+639171234567',
    contact_email: 'ana@example.com',
    in_business_since_year: 2019,
    services: ['hair_makeup'],
    ...over,
  }) as VendorProfileRow;

const holdFor = (row: VendorProfileRow, over: Partial<Parameters<typeof basicSetupHoldOf>[0]> = {}) =>
  basicSetupHoldOf({ measured: true, canManage: true, verified: false, checklist: businessProfileChecklist(row), ...over });

const NO_ADDRESS = holdFor(shop({ hq_address: null, logo_url: null }));

test('1 · an incomplete shop is held on the shop pages — services, the shop tools, money', () => {
  assert.ok(NO_ADDRESS, 'an incomplete shop is not held');
  assert.deepEqual(NO_ADDRESS!.missing, ['maps_pin'], 'the logo is counted — it gates going live, not the shop pages');
  for (const p of [
    '/vendor-dashboard/shop/promote',
    '/vendor-dashboard/shop/store',
    '/vendor-dashboard/services/abc',
    '/vendor-dashboard/website',
    '/vendor-dashboard/payday',
    '/vendor-dashboard/earnings',
    '/vendor-dashboard/calendar',
    '/vendor-dashboard/on-the-day',
    '/vendor-dashboard/clients',
    '/vendor-dashboard/on-the-day/live',
    '/vendor-dashboard/services/new',
    '/vendor-dashboard/shop/badges',
  ]) {
    assert.equal(pageIsHeld(p, NO_ADDRESS), true, `${p} is not held`);
  }
  assert.equal(pageIsHeld('/vendor-dashboard/customers', NO_ADDRESS, 'money'), true, 'Money is not held');
  assert.equal(basicSetupLine(NO_ADDRESS!), 'Left: Company address.');
});

test('1 · 🖼 the logo never holds the shop pages — owner 2026-11-06 (and, since 2026-11-14, it no longer gates going live either)', () => {
  // Only the logo missing → NOT held anywhere: a brand-new shop reaches Shop and makes its first service card.
  const onlyLogo = shop({ logo_url: null });
  assert.equal(businessProfileChecklist(onlyLogo).complete, false, 'the checklist still counts the logo');
  assert.equal(holdFor(onlyLogo), null, 'a shop missing only its logo is held');
  for (const p of ['/vendor-dashboard/shop', '/vendor-dashboard/services/new', '/vendor-dashboard/website']) {
    assert.equal(pageIsHeld(p, holdFor(onlyLogo)), false, `${p} is held over the logo alone`);
  }
  // Another item missing (with or without the logo) → held exactly as before, and the line never names the logo.
  const noPhone = holdFor(shop({ logo_url: null, contact_phone: null }));
  assert.ok(noPhone, 'a shop missing its contact number is not held');
  assert.deepEqual(noPhone!.missing, ['contact_phone']);
  assert.equal(pageIsHeld('/vendor-dashboard/services/new', noPhone), true);
  assert.equal(basicSetupLine(noPhone!), 'Left: Contact number.');
});

// SUPERSEDED 2026-11-14 — owner, DECISION_LOG "VERIFICATION IS THREE PAPERS AND ONE SUBMIT": *"submit the 3 documents
// and press submit. that's it. no other steps needed."* and, on the profile gate, *"Yes, remove it"* — neither Submit nor
// the admin's approval may be blocked by the shop profile. The 2026-11-06 "logo gates live" coupling to verification is
// therefore gone; the logo stays on the checklist (and on Today) as a profile item, never as a verification gate.
test('1 · 🖼 going live no longer reads the profile — verification asks for the three papers only (2026-11-14)', () => {
  const verification = src('lib/vendor-verification.ts');
  assert.doesNotMatch(verification, /input\.profileComplete|Finish your business profile|'Add your logo'/, 'the submit gate reads the business profile again');
  const firstSteps = src('lib/vendor-first-steps.server.ts');
  assert.doesNotMatch(firstSteps, /profileComplete: profileChecklist\.complete,/, 'Today feeds the profile into the submit gate again');
  assert.match(src('lib/vendor-profile.ts'), /\{ key: 'logo', label: L\.logo, surface: 'profile', ok: !!profile\?\.logo_url\?\.trim\(\) \}/);
});

test('1 · 🔑 the exceptions stay open — the setup itself, the events she runs, chat, the account', () => {
  const open = [
    BASIC_SETUP_HOME, // Today — the six steps
    `${BASIC_SETUP_HOME}/`,
    '/vendor-dashboard/profile', // Your details
    '/vendor-dashboard/verify', // documents
    '/vendor-dashboard/events', // Events you run
    '/vendor-dashboard/clients/e-1', // a client's own event (owner 2 Jan 2027)
    '/vendor-dashboard/clients/e-1/seat-plan',
    '/vendor-dashboard/on-the-day/live/e-1', // that event's page for the day
    '/vendor-dashboard/messages',
    '/vendor-dashboard/messages/t-1',
    '/vendor-dashboard/notifications',
    '/vendor-dashboard/settings',
    '/vendor-dashboard/settings/account',
    '/vendor-dashboard/help',
    '/vendor-dashboard/team',
    '/vendor-dashboard/subscription',
    '/vendor-dashboard/switch-shop',
    '/dashboard/e-1', // the event she runs — outside the supplier tree, never held
    '/dashboard/e-1/schedule',
    '/dashboard/e-1/guests',
  ];
  for (const p of open) assert.equal(pageIsHeld(p, NO_ADDRESS), false, `${p} is held — a dead end`);
  // Customers › Events lists every event's chat (each row opens it); Chats is its own page since 2026-11-06.
  assert.equal(pageIsHeld('/vendor-dashboard/customers', NO_ADDRESS, null), false);
  assert.equal(pageIsHeld('/vendor-dashboard/customers', NO_ADDRESS, 'people'), false);
  // A prefix is a path segment, never a string prefix.
  assert.equal(pageIsHeld('/vendor-dashboard/eventsx', NO_ADDRESS), true);
});

test('1 · 🔓 the Shop tab always opens — only going public waits (owner 1 Dec 2026, DECISION_LOG 080ed37c)', () => {
  assert.equal(pageIsHeld('/vendor-dashboard/shop', NO_ADDRESS), false, 'a new shop cannot open its own Shop face to fill it in');
  assert.equal(pageIsHeld('/vendor-dashboard/shop/', NO_ADDRESS), false);
  assert.equal(pageIsHeld('/vendor-dashboard/shop/promote', NO_ADDRESS), true, 'the exact face opened, not every page under it');
  // Going public: an unapproved shop rests hidden, and only `verified` is public — so a held shop is never public.
  assert.match(src('lib/vendor-visibility.ts'), /PUBLIC_SURFACE_VISIBILITIES: ReadonlyArray<VendorPublicVisibility> = \[\s*'verified',\s*\]/);
});

test('1 · the page where a missing step is done stays open — services are set on the shop’s Coverage', () => {
  const noServices = holdFor(shop({ services: [] }));
  assert.ok(noServices);
  assert.equal(pageIsHeld('/vendor-dashboard/shop', noServices), false, 'services missing, but Coverage is held');
  assert.equal(pageIsHeld('/vendor-dashboard/services', noServices), false);
  assert.equal(pageIsHeld('/vendor-dashboard/website', noServices), true);
});

test('2 · who is held: an unverified shop’s owner/admin — never a helper, a verified shop, or an unread row', () => {
  assert.equal(holdFor(shop()), null, 'a complete shop is held');
  const incomplete = shop({ hq_address: null });
  assert.ok(holdFor(incomplete));
  assert.equal(holdFor(incomplete, { canManage: false }), null, 'a helper cannot fill it in — holding them is a dead end');
  assert.equal(holdFor(incomplete, { verified: true }), null, 'a verified shop has no setup steps to go back to');
  assert.equal(holdFor(incomplete, { measured: false }), null, 'a read that did not happen locks nobody out');
  assert.equal(basicSetupHoldOf({ measured: true, canManage: true, verified: false, checklist: null }), null);
  assert.equal(pageIsHeld('/vendor-dashboard/shop', null), false, 'no hold → every page as it was');
});

test('3 · ONE place decides: the layout, from the row it already read, around the page body only', () => {
  const layout = src('app/vendor-dashboard/layout.tsx');
  assert.match(layout, /const setupHold = shopSetupHold\(\{/);
  assert.match(layout, /measured: !!vendorProfile && !vendorProfile\.legacy_read && tierProbe\.dealFacts !== null,/);
  assert.match(layout, /canManage: canManageVendor\(vendorRole\),/);
  assert.match(layout, /checklist: vendorProfile \? businessProfileChecklist\(vendorProfile\) : null,/);
  assert.match(layout, /verificationState: tierProbe\.dealFacts\?\.verification_state,/);
  // Today and the let-in supplier's notice ask the same function, Today for the person's real role.
  assert.match(src('app/vendor-dashboard/page.tsx'), /const setupHold = shopSetupHold\(\{[\s\S]{0,120}canManage: canManageVendor\(vendorRole\),/);
  assert.match(src('lib/claim-access-wait.server.ts'), /return shopSetupHold\(\{/);
  const asked = { measured: true, canManage: true, checklist: businessProfileChecklist(null) };
  assert.ok(shopSetupHold({ ...asked, verificationState: null, publicVisibility: 'hidden' }));
  assert.equal(shopSetupHold({ ...asked, canManage: false, verificationState: null, publicVisibility: null }), null, 'a teammate who may not change the details is told to add them');
  assert.equal(shopSetupHold({ ...asked, verificationState: 'verified', publicVisibility: null }), null);
  assert.equal(shopSetupHold({ ...asked, verificationState: null, publicVisibility: 'verified' }), null);
  assert.equal([...layout.matchAll(/<BasicSetupHold\b/g)].length, 1);
  assert.match(layout, /<BasicSetupHold hold=\{setupHold\} fields=\{[^}]*\}>\{children\}<\/BasicSetupHold>/, 'the hold must wrap the page body only');
  // The top bar (sign-out under the avatar) and the bottom bar are outside it.
  const holdAt = layout.indexOf('<BasicSetupHold');
  assert.ok(layout.indexOf('<AccountSwitcher') < holdAt, 'the avatar (sign-out) moved inside the hold');
  assert.ok(layout.indexOf('<VendorBottomNav') > layout.indexOf('</BasicSetupHold>'), 'the bottom bar moved inside the hold');
  // The component only draws the rule; no page has its own copy.
  const hold = src('app/vendor-dashboard/_components/basic-setup-hold.tsx');
  assert.match(hold, /if \(!pageIsHeld\(pathname, hold, seg\) \|\| !hold\) return <>\{children\}<\/>;/);
  assert.match(hold, /href=\{BASIC_SETUP_HOME\}/, 'the one button does not go back to the setup');
  assert.ok(OPEN_WHILE_SETTING_UP.includes('/vendor-dashboard/events'));
});

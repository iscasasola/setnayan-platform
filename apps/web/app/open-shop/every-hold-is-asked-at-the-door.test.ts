/**
 * GUARD — EVERY STEP THAT HOLDS A PAGE IS ASKED AT THE DOOR (owner 1 Dec 2026, "Ask it in signup" — specs DECISION_LOG
 * 48fb86cf; research: specs `SUPPLIER_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § Step 0).
 *
 * THE FAULT THIS HOLDS: `lib/basic-setup-gate.ts` keeps an unverified shop out of Shop, /services/new, Promote and more
 * until the shipped `businessProfileChecklist` is complete. "In business since" is on that checklist, but from 6 Nov
 * the open-shop door no longer asked it — so EVERY new shop opened already held, locked out of its own Shop page. The
 * two real outside shops on prod both stalled on day 1 with 0 service cards and the year NULL.
 *
 * THE PROPERTY (not a phrasing): take every checklist key that HOLDS a page (not in `NOT_A_HOLD`), for any shop —
 * a venue's extra row included. Each one is ASKED by the door: a box the wizard mounts posts it (`name="<field>"` in
 * the file that draws it), and `becomeVendor` reads that field and writes the key's column. NO EXCEPTIONS (controller,
 * 1 Dec 2026: a venue's "Room size & capacity" was the same lock-out, and is asked at the door too). A new checklist key
 * that holds a page and is not asked fails here, by name.
 *
 * 🔁 ONE EXCEPTION, BY THE OWNER'S OWN LATER RULING (1 Dec 2026, the two-step sign-up — verbatim: *"yes, pin after
 * opening. build it"*; prototype `open_shop_two_steps_2026-12-01.html`): the exact address and its map pin (`maps_pin`)
 * left the door. It is the ONE hold asked right after opening, and this guard now holds the conditions that make that
 * safe instead of a lock-out: the door asks the CITY, Today's "Your details" fold carries the pin as a setup step done in
 * place, and Your details (`/vendor-dashboard/profile`) stays open while it is the only thing missing.
 *
 * EXECUTED too: a shop whose ONLY missing step is the year (the two prod shops, and anyone who opened before this
 * fix) is held, and the way out is open — Today (the setup steps) and Your details (where the year is typed); Shop and
 * a new service card stay held until it is in.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { businessProfileChecklist, type VendorProfileRow } from '@/lib/vendor-profile';
import { NOT_A_HOLD, basicSetupHoldOf, pageIsHeld } from '@/lib/basic-setup-gate';
import { VENUE_SIZE_ERRORS, parseVenueSize, venueServiceKeys } from '@/lib/venue-size';
import { OPEN_SHOP_ERRORS } from '@/lib/open-shop-validation';
import { setupChecklistKeys } from '@/lib/supplier-setup';
import { openShopErrorField } from '@/lib/open-shop-error-field';

const WEB = join(__dirname, '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const WIZARD_FILE = 'app/open-shop/_components/open-shop-wizard.tsx';
const WIZARD = read(WIZARD_FILE);
const ACTIONS = read('app/open-shop/actions.ts');

/** Checklist key → the box that asks it at the door: the file that draws it, the component the wizard mounts (null =
 *  the wizard's own box), the posted field, and the `vendor_profiles` column `becomeVendor` writes. */
const ASKED_AT_THE_DOOR: Readonly<Record<string, { file: string; mount: string | null; field: string; column: string }>> = {
  business_name: { file: WIZARD_FILE, mount: null, field: 'shop_name', column: 'business_name' },
  services: { file: WIZARD_FILE, mount: null, field: 'primary_service', column: 'services' },
  business_owner_name: { file: WIZARD_FILE, mount: null, field: 'contact_name', column: 'business_owner_name' },
  contact_email: { file: WIZARD_FILE, mount: null, field: 'contact_email', column: 'contact_email' },
  contact_phone: { file: 'app/open-shop/_components/phone-field.tsx', mount: 'PhoneField', field: 'contact_phone', column: 'contact_phone' },
  in_business_since_year: {
    file: 'app/_components/in-business-since-input.tsx',
    mount: 'InBusinessSinceInput',
    field: 'in_business_since_year',
    column: 'in_business_since_year',
  },
  // 📏 A venue's room: the four boxes are posted as `name={name}` from `box('venue_width_m', …)`, and read through the
  // ONE parse Your details uses (`parseVenueSize`) — checked in its own test below.
  venue_size: {
    file: 'app/_components/venue-size-fields.tsx',
    mount: 'VenueSizeFields',
    field: 'venue_width_m',
    column: 'venue_width_m',
  },
};
const VIA_PARSE: ReadonlySet<string> = new Set(['venue_size']);
/** 🔁 The holds asked RIGHT AFTER the shop opens, each by an owner ruling — never a silent gap (see the header). */
const ASKED_RIGHT_AFTER_OPENING: Readonly<Record<string, string>> = {
  maps_pin: 'owner 2026-12-01, the two-step sign-up: "yes, pin after opening. build it"',
};

/** Every checklist key that exists for SOME shop: a plain shop's, plus the venue's extra row. */
function everyChecklistKey(): string[] {
  const plain = businessProfileChecklist(null).items.map((i) => i.key);
  const venue = businessProfileChecklist({ services: ['venue'] } as unknown as VendorProfileRow).items.map((i) => i.key);
  return Array.from(new Set([...plain, ...venue]));
}

test('every checklist key that holds a page is asked at the door — no exceptions', () => {
  const holds = everyChecklistKey().filter((k) => !NOT_A_HOLD.has(k));
  assert.ok(holds.length >= 8, `anti-vacuity: only ${holds.length} holding keys found`);
  assert.ok(holds.includes('in_business_since_year') && holds.includes('venue_size'), 'a known hold vanished — re-read this guard');
  for (const key of holds) {
    if (ASKED_RIGHT_AFTER_OPENING[key]) continue; // held by its own test below
    assert.ok(
      ASKED_AT_THE_DOOR[key],
      `"${key}" holds a supplier's pages (lib/basic-setup-gate.ts) but the open-shop door never asks it — every new shop opens locked out. Ask it at the door.`,
    );
  }
});

test('each asked step is a real box the wizard mounts, and becomeVendor reads it and writes its column', () => {
  for (const [key, ask] of Object.entries(ASKED_AT_THE_DOOR)) {
    const src = read(ask.file);
    if (ask.mount) assert.match(WIZARD, new RegExp(`<${ask.mount}\\b`), `${key}: the wizard no longer mounts <${ask.mount}>`);
    if (VIA_PARSE.has(key)) continue; // checked in its own test below
    assert.match(src, new RegExp(`name="${ask.field}"`), `${key}: ${ask.file} posts no ${ask.field}`);
    assert.match(ACTIONS, new RegExp(`formData\\.get\\('${ask.field}'\\)`), `${key}: becomeVendor never reads ${ask.field}`);
    assert.match(ACTIONS, new RegExp(`\\b${ask.column}\\b\\s*[:=,]|patch\\.${ask.column}\\s*=`), `${key}: becomeVendor never writes ${ask.column}`);
  }
  // The year is REQUIRED at the door, not merely offered: the browser holds Continue and the server refuses without it.
  // 🔁 2026-12-01: step 1's own gate (the two-step door has no per-fact sheets).
  assert.match(WIZARD, /if \(!parseInBusinessSince\(readBox\('in_business_since_year'\)[\s\S]{0,80}OPEN_SHOP_ERRORS\.inBusinessSince/);
  assert.match(ACTIONS, /if \(!parseInBusinessSince\(formData\.get\('in_business_since_year'\)[\s\S]{0,120}OPEN_SHOP_ERRORS\.inBusinessSince/);
});

test('a shop that opened before this fix — only the year missing — is held, and Today + Your details are its way out', () => {
  const missing = new Set(['in_business_since_year', 'logo']);
  const items = businessProfileChecklist(null).items.map((i) => ({ ...i, ok: !missing.has(i.key) }));
  const hold = basicSetupHoldOf({ measured: true, canManage: true, verified: false, checklist: { items, complete: false } });
  assert.ok(hold, 'a shop missing the year is not held — the hold rule moved; re-read this guard');
  assert.deepEqual(hold.missing, ['in_business_since_year'], 'the logo is a go-live step, never a hold');
  assert.equal(pageIsHeld('/vendor-dashboard', hold), false, 'Today (the setup steps) is held — a dead end');
  assert.equal(pageIsHeld('/vendor-dashboard/profile', hold), false, 'Your details, where the year is typed, is held — a dead end');
  assert.equal(pageIsHeld('/vendor-dashboard/shop/store', hold), true) // the Shop face itself always opens (080ed37c);
  assert.equal(pageIsHeld('/vendor-dashboard/services/new', hold), true);
  // With the year in, nothing holds (the logo never does).
  const done = businessProfileChecklist(null).items.map((i) => ({ ...i, ok: i.key !== 'logo' }));
  assert.equal(basicSetupHoldOf({ measured: true, canManage: true, verified: false, checklist: { items: done, complete: false } }), null);
  // Your details draws the year with the same box the door uses.
  assert.match(read('app/vendor-dashboard/shop/_components/editable-row.tsx'), /case 'in_business_since_year':[\s\S]{0,400}<InBusinessSinceInput\b/);
});

test('a venue is asked its room at the door, with Your details’ own boxes and parse — required there', () => {
  const fields = read('app/_components/venue-size-fields.tsx');
  const lib = read('lib/venue-size.ts');
  assert.match(fields, /name=\{name\}/);
  for (const f of ['venue_width_m', 'venue_length_m', 'capacity_min', 'capacity_max']) {
    assert.match(fields, new RegExp(`box\\('${f}'`), `the room boxes post no ${f}`);
    assert.match(lib, new RegExp(`get\\('${f}'\\)|${f}: `), `parseVenueSize never reads ${f}`);
  }
  // The door: a venue (its services lead with 'venue') must give the pair; the parse is the shared one; the patch writes it.
  assert.match(ACTIONS, /const isVenue = coarseService === 'venue';/);
  assert.match(ACTIONS, /parseVenueSize\(\(k\) => formData\.get\(k\)\)/);
  assert.match(ACTIONS, /OPEN_SHOP_ERRORS\.venueSize/);
  assert.match(ACTIONS, /if \(room\?\.ok\) \{\s*for \(const \[col, v\] of Object\.entries\(room\.value\)\) if \(v !== null\) patch\[col\] = v;/);
  // Your details saves through the same parse.
  assert.match(read('app/vendor-dashboard/actions.ts'), /case 'venue_size': \{[\s\S]{0,400}parseVenueSize\(/);
  assert.match(read('app/vendor-dashboard/shop/_components/editable-row.tsx'), /case 'venue_size':[\s\S]{0,400}<VenueSizeFields\b/);
  // The browser: the room row is asked of venues only, and holds Continue until the pair is in.
  // 🔁 2026-12-01: step 1's own gate (the two-step door has no per-fact sheets).
  assert.match(WIZARD, /if \(isVenue\) \{[\s\S]{0,300}parseVenueSize\([\s\S]{0,200}OPEN_SHOP_ERRORS\.venueSize/);
  // The page tells the wizard which main services are venues by the server's own derivation.
  assert.match(read('app/open-shop/page.tsx'), /venueServices=\{venueServices\}/);
});

test('the room parse: the pair or nothing, sizes up to 500 m, whole guest counts, smallest first', () => {
  const get = (o: Record<string, string>) => (k: string) => o[k] ?? null;
  assert.deepEqual(parseVenueSize(get({ venue_width_m: '20', venue_length_m: '30.5', capacity_max: '300' })), {
    ok: true,
    value: { venue_width_m: 20, venue_length_m: 30.5, capacity_min: null, capacity_max: 300 },
  });
  assert.equal(parseVenueSize(get({})).ok, true, 'Your details may clear the room — the door adds the requirement');
  assert.deepEqual(parseVenueSize(get({ venue_width_m: '20' })), { ok: false, error: VENUE_SIZE_ERRORS.pair });
  assert.deepEqual(parseVenueSize(get({ venue_width_m: '501', venue_length_m: '2' })), { ok: false, error: VENUE_SIZE_ERRORS.size });
  assert.deepEqual(parseVenueSize(get({ venue_width_m: '2', venue_length_m: '2', capacity_min: '1.5' })), { ok: false, error: VENUE_SIZE_ERRORS.guests });
  assert.deepEqual(parseVenueSize(get({ venue_width_m: '2', venue_length_m: '2', capacity_min: '9', capacity_max: '3' })), { ok: false, error: VENUE_SIZE_ERRORS.order });
  // Every refusal the door can send about the room is drawn under the room boxes, on Check your shop.
  for (const e of [...Object.values(VENUE_SIZE_ERRORS), OPEN_SHOP_ERRORS.venueSize]) assert.equal(openShopErrorField(e), 'venue_size', e);
  // The venue keys: 'venue' itself, and a leaf the code map calls a venue — by the server's own derivation.
  const keys = venueServiceKeys([{ branches: [{ leaves: [{ canonicalService: 'function_hall', tileId: 'x' }, { canonicalService: 'florist', tileId: 'y' }] }] }], { tileCoarseCategory: {} });
  assert.ok(keys.includes('venue') && keys.includes('function_hall') && !keys.includes('florist'), keys.join(','));
});

test('a venue opened before this fix — only its room missing — is held, and Your details is its way out', () => {
  const venue = businessProfileChecklist({ services: ['venue'] } as unknown as VendorProfileRow);
  const items = venue.items.map((i) => ({ ...i, ok: i.key !== 'venue_size' && i.key !== 'logo' }));
  const hold = basicSetupHoldOf({ measured: true, canManage: true, verified: false, checklist: { items, complete: false } });
  assert.deepEqual(hold?.missing, ['venue_size']);
  assert.equal(pageIsHeld('/vendor-dashboard/profile', hold), false);
  assert.equal(pageIsHeld('/vendor-dashboard/shop/store', hold), true) // the Shop face itself always opens (080ed37c);
});

/* ── 🔁 THE PIN, ASKED RIGHT AFTER OPENING (owner 2026-12-01: "yes, pin after opening. build it") ───────────────────── */

test('the pin left the door — and a shop opened without it is never a dead end', () => {
  // The door: the city is asked and written; the pin is not asked, and no address is made up from the city.
  // 🔁 8 Dec 2026 (DECISION_LOG 2026-12-08, “WHERE ARE YOU LOCATED?”): the located CityPin asks the place at the door; the wizard posts none of its fields itself,
  // and CityPin posts the city only once confirmed — and an address only for an address or a pin, never an area's words.
  assert.match(WIZARD, /<CityPin\s+key=\{restoredPlace \?\? 'typed'\}\s+located\b/, 'the door no longer asks the place');
  assert.doesNotMatch(WIZARD, /name="(?:location_city|hq_address|hq_latitude)"/, 'the wizard posts a place field of its own');
  assert.match(read('app/open-shop/_components/city-pin.tsx'), /located && confirmed && !areaAsk && address\.trim\(\) \? <input type="hidden" name="hq_address"/);
  assert.match(ACTIONS, /formData\.get\('location_city'\)/);
  assert.match(ACTIONS, /if \(locationCity\) patch\.location_city = locationCity;/);
  assert.doesNotMatch(ACTIONS, /hq_address[^;]*locationCity|locationCity[^;]*hq_address/, 'an address is made up from the city');
  // Today: the pin is a setup step done in place — "Your details" counts it.
  assert.ok(setupChecklistKeys('details').includes('maps_pin'), "Today's Your details no longer asks the address");
  // The hold: with only the address missing, Today, Your details and the Shop tab stay open.
  const items = businessProfileChecklist(null).items.map((i) => ({ ...i, ok: i.key !== 'maps_pin' && i.key !== 'logo' }));
  const hold = basicSetupHoldOf({ measured: true, canManage: true, verified: false, checklist: { items, complete: false } });
  assert.deepEqual(hold?.missing, ['maps_pin']);
  assert.equal(pageIsHeld('/vendor-dashboard', hold), false, 'Today is held while the pin is missing — a dead end');
  assert.equal(pageIsHeld('/vendor-dashboard/profile', hold), false, 'Your details, where the address is set, is held');
  // The Shop tab always opens (DECISION_LOG 080ed37c — only going public waits), so a pinless shop can still make its card.
  assert.equal(pageIsHeld('/vendor-dashboard/shop', hold), false);
  // Your details sets it with the map (the shipped address + pin editor).
  assert.match(read('app/vendor-dashboard/shop/_components/editable-row.tsx'), /case 'maps_pin':/);
});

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
 * a venue's extra row included. Each one is either
 *   · ASKED by the door: a box the wizard mounts posts it (`name="<field>"` in the file that draws it), and
 *     `becomeVendor` reads that field and writes the key's column; or
 *   · on `NOT_ASKED_YET` with its reason — a list that may only SHRINK, so a new hold with no question can't be added.
 * A new checklist key that holds a page and is neither fails here, by name.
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
  maps_pin: { file: 'app/open-shop/_components/city-pin.tsx', mount: 'CityPin', field: 'hq_address', column: 'hq_address' },
  contact_phone: { file: 'app/open-shop/_components/phone-field.tsx', mount: 'PhoneField', field: 'contact_phone', column: 'contact_phone' },
  in_business_since_year: {
    file: 'app/_components/in-business-since-input.tsx',
    mount: 'InBusinessSinceInput',
    field: 'in_business_since_year',
    column: 'in_business_since_year',
  },
};

/**
 * Holds the door does not ask yet — each with its reason. ONLY SHRINKS: remove a key the day the door asks it (or the
 * day it stops holding a page). Adding one here is not a fix; asking it at the door is.
 */
const NOT_ASKED_YET: Readonly<Record<string, string>> = {
  // Only a venue's shop has this row. A venue opened at the door is held until its room size is set on Your details.
  // Raised to the controller with this PR (asking room size at signup is not ruled) — not part of "Ask it in signup".
  venue_size: 'venue-only room size — asking it at signup awaits a ruling',
};

/** Every checklist key that exists for SOME shop: a plain shop's, plus the venue's extra row. */
function everyChecklistKey(): string[] {
  const plain = businessProfileChecklist(null).items.map((i) => i.key);
  const venue = businessProfileChecklist({ services: ['venue'] } as unknown as VendorProfileRow).items.map((i) => i.key);
  return Array.from(new Set([...plain, ...venue]));
}

test('every checklist key that holds a page is asked at the door (or named on the shrinking list)', () => {
  const holds = everyChecklistKey().filter((k) => !NOT_A_HOLD.has(k));
  assert.ok(holds.length >= 7, `anti-vacuity: only ${holds.length} holding keys found`);
  assert.ok(holds.includes('in_business_since_year'), 'the year no longer holds — re-read this guard');
  for (const key of holds) {
    assert.ok(
      ASKED_AT_THE_DOOR[key] || NOT_ASKED_YET[key],
      `"${key}" holds a supplier's pages (lib/basic-setup-gate.ts) but the open-shop door never asks it — every new shop opens locked out. Ask it at the door.`,
    );
  }
  for (const key of Object.keys(NOT_ASKED_YET)) {
    assert.ok(holds.includes(key), `"${key}" no longer holds a page — take it off NOT_ASKED_YET`);
    assert.ok(!ASKED_AT_THE_DOOR[key], `"${key}" is asked now — take it off NOT_ASKED_YET`);
  }
  assert.ok(Object.keys(NOT_ASKED_YET).length <= 1, 'NOT_ASKED_YET only shrinks');
});

test('each asked step is a real box the wizard mounts, and becomeVendor reads it and writes its column', () => {
  for (const [key, ask] of Object.entries(ASKED_AT_THE_DOOR)) {
    const src = read(ask.file);
    assert.match(src, new RegExp(`name="${ask.field}"`), `${key}: ${ask.file} posts no ${ask.field}`);
    if (ask.mount) assert.match(WIZARD, new RegExp(`<${ask.mount}\\b`), `${key}: the wizard no longer mounts <${ask.mount}>`);
    assert.match(ACTIONS, new RegExp(`formData\\.get\\('${ask.field}'\\)`), `${key}: becomeVendor never reads ${ask.field}`);
    assert.match(ACTIONS, new RegExp(`\\b${ask.column}\\b\\s*[:=,]|patch\\.${ask.column}\\s*=`), `${key}: becomeVendor never writes ${ask.column}`);
  }
  // The year is REQUIRED at the door, not merely offered: the browser holds Continue and the server refuses without it.
  assert.match(WIZARD, /if \(fact === 'since'\)[\s\S]{0,200}parseInBusinessSince\(readBox\('in_business_since_year'\)/);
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
  assert.equal(pageIsHeld('/vendor-dashboard/shop', hold), true);
  assert.equal(pageIsHeld('/vendor-dashboard/services/new', hold), true);
  // With the year in, nothing holds (the logo never does).
  const done = businessProfileChecklist(null).items.map((i) => ({ ...i, ok: i.key !== 'logo' }));
  assert.equal(basicSetupHoldOf({ measured: true, canManage: true, verified: false, checklist: { items: done, complete: false } }), null);
  // Your details draws the year with the same box the door uses.
  assert.match(read('app/vendor-dashboard/shop/_components/editable-row.tsx'), /case 'in_business_since_year':[\s\S]{0,400}<InBusinessSinceInput\b/);
});

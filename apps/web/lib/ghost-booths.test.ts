/**
 * Unit suite for the ghost-booth selection core (lib/ghost-booths). The 3D
 * render can't run in CI, so the selection/filter logic is proven here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GHOST_BOOTH_CATEGORIES,
  unbookedGhostCategories,
  ghostBoothExploreHref,
  ghostBoothSlots,
  placeGhostBooths,
  ghostBoothChoice,
  isGhostBoothCategory,
  type GhostBoothCategory,
} from './ghost-booths';

/** Selection then placement — the room's own path (`seating-room.tsx`: `ghostBoothChoice` → `placeGhostBooths`). */
const placedGhostBooths = (i: Parameters<typeof unbookedGhostCategories>[0] & { occupied: { xPct: number; yPct: number }[] }) =>
  placeGhostBooths(unbookedGhostCategories(i), i.occupied);

const cats = (r: GhostBoothCategory[]) => r.map((g) => g.category);

test('master toggle off → no ghost booths, whatever else is passed', () => {
  assert.deepEqual(
    unbookedGhostCategories({ bookedCategories: [], dismissed: [], enabled: false }),
    [],
  );
});

test('nothing booked/dismissed → the whole domain, in domain order', () => {
  const r = unbookedGhostCategories({ bookedCategories: [], dismissed: [], enabled: true });
  assert.deepEqual(cats(r), [...GHOST_BOOTH_CATEGORIES]);
});

test('booked categories are excluded', () => {
  const r = unbookedGhostCategories({
    bookedCategories: ['catering', 'photographer'],
    dismissed: [],
    enabled: true,
  });
  assert.ok(!cats(r).includes('catering'));
  assert.ok(!cats(r).includes('photographer'));
  assert.ok(cats(r).includes('florist'), 'an unbooked domain category still shows');
});

test('dismissed categories are excluded (per-booth dismiss)', () => {
  const r = unbookedGhostCategories({
    bookedCategories: [],
    dismissed: ['mobile_bar', 'photobooth'],
    enabled: true,
  });
  assert.ok(!cats(r).includes('mobile_bar'));
  assert.ok(!cats(r).includes('photobooth'));
});

test('booked ∪ dismissed both removed; the rest keep domain order', () => {
  const r = unbookedGhostCategories({
    bookedCategories: ['catering'],
    dismissed: ['videographer'],
    enabled: true,
  });
  const c = cats(r);
  assert.ok(!c.includes('catering'));
  assert.ok(!c.includes('videographer'));
  // order preserved relative to the domain
  const domainOrder = GHOST_BOOTH_CATEGORIES.filter((x) => x !== 'catering' && x !== 'videographer');
  assert.deepEqual(c, [...domainOrder]);
});

test('categories OUTSIDE the domain never appear (e.g. venue, officiant, rings)', () => {
  const r = unbookedGhostCategories({ bookedCategories: [], dismissed: [], enabled: true });
  const c = new Set(cats(r));
  for (const excluded of ['venue', 'religious_venue', 'officiant', 'rings', 'accommodation', 'misc'] as const) {
    assert.ok(!c.has(excluded), `${excluded} must never be a ghost booth`);
  }
});

test('every returned ghost booth has a non-empty label and a tappable tile slug', () => {
  const r = unbookedGhostCategories({ bookedCategories: [], dismissed: [], enabled: true });
  // The whole domain must resolve — a domain category with no marketplace tile
  // would silently vanish, which we do NOT want (catches a taxonomy regression).
  assert.equal(r.length, GHOST_BOOTH_CATEGORIES.length, 'no domain category dropped for a missing tile');
  for (const g of r) {
    assert.ok(g.label.length > 0, `${g.category} has a label`);
    assert.ok(g.tileSlug.length > 0, `${g.category} has a tile slug`);
  }
});

test('ghostBoothExploreHref builds the marketplace deep-link', () => {
  assert.equal(ghostBoothExploreHref('catering'), '/explore?tile=catering');
  assert.equal(ghostBoothExploreHref('photo booth'), '/explore?tile=photo%20booth');
});

// ── placement ────────────────────────────────────────────────────────────────

test('ghostBoothSlots: assigns up to count distinct perimeter slots', () => {
  const slots = ghostBoothSlots(4, []);
  assert.equal(slots.length, 4);
  // all distinct
  const keys = new Set(slots.map((s) => `${s.xPct},${s.yPct}`));
  assert.equal(keys.size, 4);
  // no two placed slots are within tolerance of each other
  for (let i = 0; i < slots.length; i++)
    for (let j = i + 1; j < slots.length; j++)
      assert.ok(Math.hypot(slots[i]!.xPct - slots[j]!.xPct, slots[i]!.yPct - slots[j]!.yPct) > 11);
});

test('ghostBoothSlots: never lands within tolerance of an occupied point', () => {
  // occupy the whole top wall → those candidates are skipped, later ones used
  const occupied = [
    { xPct: 22, yPct: 9 }, { xPct: 39, yPct: 9 }, { xPct: 56, yPct: 9 }, { xPct: 73, yPct: 9 },
  ];
  const slots = ghostBoothSlots(3, occupied);
  for (const s of slots)
    for (const o of occupied)
      assert.ok(Math.hypot(s.xPct - o.xPct, s.yPct - o.yPct) > 11, 'clears every occupied point');
  assert.ok(slots.length >= 1, 'still finds side/bottom slots');
});

test('ghostBoothSlots: returns fewer than requested when the perimeter is full', () => {
  // occupy near every candidate → nothing free
  const occupied = [
    { xPct: 22, yPct: 9 }, { xPct: 39, yPct: 9 }, { xPct: 56, yPct: 9 }, { xPct: 73, yPct: 9 },
    { xPct: 9, yPct: 32 }, { xPct: 91, yPct: 32 }, { xPct: 9, yPct: 52 }, { xPct: 91, yPct: 52 },
    { xPct: 9, yPct: 72 }, { xPct: 91, yPct: 72 }, { xPct: 22, yPct: 91 }, { xPct: 78, yPct: 91 },
  ];
  assert.equal(ghostBoothSlots(12, occupied).length, 0);
});

test('ghostBoothSlots: deterministic (same input → same slots)', () => {
  const occ = [{ xPct: 50, yPct: 50 }];
  assert.deepEqual(ghostBoothSlots(5, occ), ghostBoothSlots(5, occ));
});

// ── placed (composed) ────────────────────────────────────────────────────────

test('placedGhostBooths: composes selection + placement; each carries a slot', () => {
  const r = placedGhostBooths({
    bookedCategories: ['catering', 'photographer'],
    dismissed: ['florist'],
    enabled: true,
    occupied: [],
  });
  // catering + photographer booked, florist dismissed → excluded
  const cats = r.map((g) => g.category);
  assert.ok(!cats.includes('catering') && !cats.includes('photographer') && !cats.includes('florist'));
  // every placed ghost has a slot + label + slug
  for (const g of r) {
    assert.ok(typeof g.xPct === 'number' && typeof g.yPct === 'number');
    assert.ok(g.label.length > 0 && g.tileSlug.length > 0);
  }
});

test('placedGhostBooths: off toggle → none; crowded perimeter → capped by free slots', () => {
  assert.deepEqual(
    placedGhostBooths({ bookedCategories: [], dismissed: [], enabled: false, occupied: [] }),
    [],
  );
  // fill every candidate slot → no ghost booth can place even though many unbooked
  const occupied = [
    { xPct: 22, yPct: 9 }, { xPct: 39, yPct: 9 }, { xPct: 56, yPct: 9 }, { xPct: 73, yPct: 9 },
    { xPct: 9, yPct: 32 }, { xPct: 91, yPct: 32 }, { xPct: 9, yPct: 52 }, { xPct: 91, yPct: 52 },
    { xPct: 9, yPct: 72 }, { xPct: 91, yPct: 72 }, { xPct: 22, yPct: 91 }, { xPct: 78, yPct: 91 },
  ];
  assert.equal(placedGhostBooths({ bookedCategories: [], dismissed: [], enabled: true, occupied }).length, 0);
});

// ── 🔌 a read that failed advertises nothing (U13, 7 Dec 2026) ──────────────────────────────────────────────────

const READ_OK = { error: null };
const REFUSED = { message: 'permission denied for table event_vendors', code: '42501' };
/**
 * Cale-Ice's real supplier list, read from production 7 Dec 2026 — every row counts as taken, whatever its status: venue,
 * florist and reception decor are 'contracted'; photographer, emcee, band, makeup, photobooth, bar and misc are
 * 'considering' (being weighed, not booked — but on the list, so a booth telling them to go and find one is still wrong).
 */
const CALE_ICE_BOOKED = ['venue', 'photographer', 'florist', 'host_emcee', 'band_dj', 'makeup_artist', 'photobooth', 'mobile_bar', 'reception_decor', 'misc']
  .map((category) => ({ category }));

test('a REFUSED booking read suggests nothing — never every category as "STILL NEED"', () => {
  const c = ghostBoothChoice({
    bookings: { rows: null, error: REFUSED },
    prefs: { row: { ghost_booths_enabled: true, ghost_booths_dismissed: [] }, ...READ_OK },
    viewerReadsBookings: true,
  });
  assert.equal(c.suggest, null, 'an unread booking list is not an empty one');
  assert.equal(c.restorable, null, 'nor can it say which hidden ones would come back');
  assert.equal(c.enabled, true, 'the switch was read, so it is still said');
});

test('rows that came back WITH an error are still not a measurement', () => {
  const c = ghostBoothChoice({
    bookings: { rows: [], error: REFUSED },
    prefs: { row: null, ...READ_OK },
    viewerReadsBookings: true,
  });
  assert.equal(c.suggest, null);
});

test('a viewer who cannot read every booking (RLS filters, it does not refuse) is suggested nothing', () => {
  const c = ghostBoothChoice({
    bookings: { rows: [], ...READ_OK },
    prefs: { row: null, ...READ_OK },
    viewerReadsBookings: false,
  });
  assert.equal(c.suggest, null, 'a delegate without Suppliers reads [] with no error — that is not "nothing booked"');
});

test('a REFUSED prefs read: no switch state, no hidden list, and no suggestions (they would bring back the hidden ones)', () => {
  const c = ghostBoothChoice({
    bookings: { rows: [], ...READ_OK },
    prefs: { row: null, error: REFUSED },
    viewerReadsBookings: true,
  });
  assert.deepEqual(c, { enabled: null, dismissed: null, suggest: null, restorable: null });
});

test('both read, nothing booked, no row yet → on, nothing hidden, the whole domain', () => {
  const c = ghostBoothChoice({ bookings: { rows: [], ...READ_OK }, prefs: { row: null, ...READ_OK }, viewerReadsBookings: true });
  assert.equal(c.enabled, true);
  assert.deepEqual(c.dismissed, []);
  assert.deepEqual(c.suggest!.map((g) => g.category), [...GHOST_BOOTH_CATEGORIES]);
});

test('measured: booked and "Not needed" both drop out; the switch is reported, not applied', () => {
  const c = ghostBoothChoice({
    bookings: { rows: CALE_ICE_BOOKED, ...READ_OK },
    prefs: { row: { ghost_booths_enabled: false, ghost_booths_dismissed: ['florist', 'catering', 'not-a-category'] }, ...READ_OK },
    viewerReadsBookings: true,
  });
  assert.equal(c.enabled, false);
  assert.deepEqual(c.dismissed, ['florist', 'catering'], 'only real ghost categories count as hidden');
  const suggested: string[] = c.suggest!.map((g) => g.category);
  for (const booked of ['photographer', 'florist', 'host_emcee', 'band_dj', 'makeup_artist', 'photobooth', 'mobile_bar', 'reception_decor']) {
    assert.ok(!suggested.includes(booked), `${booked} is booked — it must never be advertised`);
  }
  assert.ok(!suggested.includes('catering'), 'catering was marked Not needed');
  assert.deepEqual(suggested, ['videographer', 'cake_maker', 'hair_stylist']);
  assert.deepEqual(c.restorable!.map((g) => g.category), ['catering'], 'Show again brings back catering, not the booked florist');
});

test('Cale-Ice as read: Florist hidden and since booked → nothing to "Show again" (the link would change nothing)', () => {
  const c = ghostBoothChoice({
    bookings: { rows: CALE_ICE_BOOKED, ...READ_OK },
    prefs: { row: { ghost_booths_enabled: false, ghost_booths_dismissed: ['florist'] }, ...READ_OK },
    viewerReadsBookings: true,
  });
  assert.deepEqual(c.dismissed, ['florist'], 'the hidden list is still reported as stored');
  assert.deepEqual(c.restorable, [], 'a hidden category the couple booked since never returns as a booth');
  assert.deepEqual(c.suggest!.map((g) => g.category), ['catering', 'videographer', 'cake_maker', 'hair_stylist']);
});

test('isGhostBoothCategory: only the domain passes (the "Not needed" write takes nothing else)', () => {
  assert.equal(isGhostBoothCategory('catering'), true);
  assert.equal(isGhostBoothCategory('venue'), false);
  assert.equal(isGhostBoothCategory(''), false);
  assert.equal(isGhostBoothCategory(null), false);
});

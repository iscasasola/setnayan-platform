/**
 * lib/ghost-booths — PURE logic for "3D Booth Ads · Part A" (slice 9, owner-locked
 * 2026-07-08): dashed "ghost booths" for the vendor categories a couple hasn't
 * booked yet, rendered ONLY in the couple's own 3D planning lab (never on a
 * guest page). Tapping a ghost booth deep-links to that category's marketplace
 * grid (`/explore?tile=<slug>`, where Boosted/Pro vendors already rank first) —
 * a native, in-room "you still need a caterer → here are caterers" ad.
 *
 * This file is deliberately React/DOM-free so the selection logic is 100%
 * unit-testable; the 3D render + tap wiring live in the lab component, and the
 * master switch + each booth's "Not needed" persist on `event_floor_plan`
 * (`ghost_booths_enabled` · `ghost_booths_dismissed`), switched from the seat
 * settings (`seating-editor.tsx`) since the room became view-only (owner 2026-10-30).
 *
 * Locked rules honoured here:
 *  · ON by default (no `event_floor_plan` row yet = on).
 *  · per-booth dismissible (a dismissed category never returns).
 *  · couple-room ONLY (the guest venue walk never imports this).
 *  · 🔌 a read that failed advertises NOTHING (`ghostBoothChoice`, 7 Dec 2026).
 */

import { type VendorCategory, VENDOR_CATEGORY_LABEL } from './vendors';
import { primaryTileForVendorCategory } from './vendor-category-taxonomy';
import { WEDDING_TILE_SLUG } from './taxonomy';
import { envFlagEnabled } from '@/lib/env-flag';

/** Build-time flag (Next.js inlines NEXT_PUBLIC_*). Default OFF → the couple lab
 *  never computes or renders ghost booths, byte-identical to today. */
export const PLAN3D_BOOTH_ADS_ENABLED = envFlagEnabled(process.env.NEXT_PUBLIC_PLAN3D_BOOTH_ADS);

/**
 * The DOMAIN of ghost booths — the core reception-floor vendor categories that
 * (a) read as a physical BOOTH at a wedding, (b) are prime ad inventory, and
 * (c) have a booth template. Ordered by typical prominence (the render places
 * the earliest ones first). Deliberately EXCLUDES non-booth categories — venue /
 * religious_venue (they ARE the room), officiant / church_fees / choir
 * (ceremony), rings / invitations / gifts / accommodation / transportation /
 * security / crew_meals / misc (no floor presence), and the attire boutiques
 * (gown/suit designers are shops, not reception booths).
 *
 * ⚠ OWNER-TWEAKABLE: which categories get a ghost booth is a product/ad-inventory
 * decision — adjust this one array to add/remove/reorder. Surfaced for sign-off.
 */
export const GHOST_BOOTH_CATEGORIES: readonly VendorCategory[] = [
  'catering',
  'photographer',
  'videographer',
  'band_dj',
  'florist',
  'cake_maker',
  'photobooth',
  'mobile_bar',
  'makeup_artist',
  'hair_stylist',
  'host_emcee',
  'reception_decor',
];

/** One ghost booth to render: the empty-slot category + its display label +
 *  the marketplace deep-link target. */
export type GhostBoothCategory = {
  category: VendorCategory;
  /** e.g. "Caterer" — the UI frames it as "No Caterer yet". */
  label: string;
  /** The marketplace tile slug → `/explore?tile=<slug>`. */
  tileSlug: string;
};

/**
 * The ghost booths to show for one event: every DOMAIN category the couple has
 * NOT booked and has NOT dismissed — in domain order, with its label + tile
 * slug resolved. Empty when the master toggle is off. Pure: the caller passes
 * the booked categories (from `event_vendors.category`), the dismissed set, and
 * the toggle.
 *
 * A category whose taxonomy bridge yields no marketplace tile is skipped (it
 * has no `/explore` target to sell), so the result is always tappable.
 */
export function unbookedGhostCategories(input: {
  bookedCategories: readonly VendorCategory[];
  dismissed: readonly VendorCategory[];
  enabled: boolean;
}): GhostBoothCategory[] {
  if (!input.enabled) return [];
  const booked = new Set(input.bookedCategories);
  const dismissed = new Set(input.dismissed);
  const out: GhostBoothCategory[] = [];
  for (const category of GHOST_BOOTH_CATEGORIES) {
    if (booked.has(category) || dismissed.has(category)) continue;
    const tile = primaryTileForVendorCategory(category);
    if (!tile) continue; // no marketplace target → nothing to sell
    out.push({ category, label: VENDOR_CATEGORY_LABEL[category], tileSlug: WEDDING_TILE_SLUG[tile] });
  }
  return out;
}

/** The `/explore` deep-link for a ghost booth (Boosted/Pro ranked first there). */
export function ghostBoothExploreHref(tileSlug: string): string {
  return `/explore?tile=${encodeURIComponent(tileSlug)}`;
}

/** A perimeter slot in room %-space (0–100). */
export type GhostSlot = { xPct: number; yPct: number };

// Wall-hugging candidate ring, in priority order (top wall first, then sides,
// then bottom corners — the bottom-CENTRE is left clear for the entrance). Ghost
// booths fill EMPTY wall space, so they never crowd the seated floor.
const GHOST_CANDIDATE_SLOTS: readonly GhostSlot[] = [
  { xPct: 22, yPct: 9 }, { xPct: 39, yPct: 9 }, { xPct: 56, yPct: 9 }, { xPct: 73, yPct: 9 },
  { xPct: 9, yPct: 32 }, { xPct: 91, yPct: 32 },
  { xPct: 9, yPct: 52 }, { xPct: 91, yPct: 52 },
  { xPct: 9, yPct: 72 }, { xPct: 91, yPct: 72 },
  { xPct: 22, yPct: 91 }, { xPct: 78, yPct: 91 },
];

/**
 * Assign up to `count` ghost booths to perimeter slots, greedily skipping any
 * candidate too near an already-occupied point (a real booth or a table) OR a
 * ghost booth already placed this pass. Pure %-space (room-independent) and
 * deterministic. Returns fewer than `count` if the perimeter is full — a ghost
 * booth with no free wall simply doesn't show (never overlaps the floor).
 */
export function ghostBoothSlots(
  count: number,
  occupied: readonly GhostSlot[],
  tolerancePct = 11,
): GhostSlot[] {
  const placed: GhostSlot[] = [];
  const taken: GhostSlot[] = [...occupied];
  const clear = (s: GhostSlot) => taken.every((o) => Math.hypot(s.xPct - o.xPct, s.yPct - o.yPct) > tolerancePct);
  for (const c of GHOST_CANDIDATE_SLOTS) {
    if (placed.length >= count) break;
    if (clear(c)) {
      placed.push(c);
      taken.push(c);
    }
  }
  return placed;
}

/** A ghost booth with its assigned floor slot — ready to render. */
export type GhostBooth3D = GhostBoothCategory & { xPct: number; yPct: number };

/** Each chosen category on a free perimeter slot; a category with no free wall drops out. Pure. */
export function placeGhostBooths(cats: readonly GhostBoothCategory[], occupied: readonly GhostSlot[]): GhostBooth3D[] {
  const slots = ghostBoothSlots(cats.length, occupied);
  return cats.slice(0, slots.length).map((c, i) => ({ ...c, xPct: slots[i]!.xPct, yPct: slots[i]!.yPct }));
}

/**
 * 🔌 WHAT THE GHOST BOOTHS MAY SAY — FROM TWO READS, OR NOTHING (U13, 7 Dec 2026).
 *
 * A ghost booth is a claim: "STILL NEED · Photographer". It is true only when the booking list was READ and holds no
 * photographer. Until 7 Dec 2026 a refused `event_vendors` read was logged and then fed in as `[]` — an empty list, so every
 * category the couple had already booked came back as a dashed booth telling them to go and book it. And a delegate the
 * host has not shared Suppliers with is not refused at all: RLS filters, it does not error, so they read `[]` with
 * nothing to say it was not the truth. The same for the switch and the "Not needed" list: an unread row is not "on,
 * nothing hidden" — it would bring back every booth the couple turned away.
 *
 * So each half is answered on its own, and an unread half is `null` — never a default:
 *  · `enabled`   the master switch as stored (no row yet = on); null when the row was not read.
 *  · `dismissed` the categories marked "Not needed" (only real ghost categories count); null when not read.
 *  · `suggest`   not booked and not "Not needed", in domain order — the switch is NOT applied here, so the settings
 *                can still list them; null unless BOTH reads answered AND this viewer reads every booking.
 *  · `restorable` the "Not needed" ones that "Show again" would bring back — hidden AND not booked since; null exactly
 *                when `suggest` is. A hidden category the couple has since booked never returns as a booth, so counting
 *                it offered a "Show the one you hid again" that changed nothing (Cale-Ice hid Florist, then booked it).
 *
 * A caller draws a ghost booth only from a non-null `suggest` with `enabled === true`.
 */
export type GhostBoothChoice = {
  enabled: boolean | null;
  dismissed: VendorCategory[] | null;
  suggest: GhostBoothCategory[] | null;
  restorable: GhostBoothCategory[] | null;
};

export function ghostBoothChoice(input: {
  /** `event_vendors.category` for the event. `rows: null` or an `error` = not read. */
  bookings: { rows: readonly { category: string | null }[] | null; error: unknown };
  /** `event_floor_plan`'s two ghost columns. `row: null` with no error = no row yet (the defaults). */
  prefs: { row: { ghost_booths_enabled?: unknown; ghost_booths_dismissed?: unknown } | null; error: unknown };
  /** May this viewer read EVERY booking? (`viewerAreaLevel(viewer, 'vendors') !== null` — the RLS rule's twin.) */
  viewerReadsBookings: boolean;
}): GhostBoothChoice {
  const prefsRead = !input.prefs.error;
  const storedOn = input.prefs.row?.ghost_booths_enabled;
  const enabled = prefsRead ? (typeof storedOn === 'boolean' ? storedOn : true) : null;
  const domain = new Set<string>(GHOST_BOOTH_CATEGORIES);
  const stored = input.prefs.row?.ghost_booths_dismissed;
  const dismissed = prefsRead
    ? (Array.isArray(stored) ? stored : []).filter((c): c is VendorCategory => typeof c === 'string' && domain.has(c))
    : null;
  const bookingsRead = !input.bookings.error && input.bookings.rows !== null && input.viewerReadsBookings;
  if (!bookingsRead || dismissed === null) return { enabled, dismissed, suggest: null, restorable: null };
  const booked = (input.bookings.rows ?? [])
    .map((r) => r.category)
    .filter((c): c is VendorCategory => typeof c === 'string' && c.length > 0);
  const hidden = new Set<string>(dismissed);
  const unbooked = unbookedGhostCategories({ bookedCategories: booked, dismissed: [], enabled: true });
  return {
    enabled,
    dismissed,
    suggest: unbooked.filter((c) => !hidden.has(c.category)),
    restorable: unbooked.filter((c) => hidden.has(c.category)),
  };
}

/** Is `value` one of the ghost-booth categories? (The "Not needed" write takes nothing else.) */
export function isGhostBoothCategory(value: unknown): value is VendorCategory {
  return typeof value === 'string' && (GHOST_BOOTH_CATEGORIES as readonly string[]).includes(value);
}

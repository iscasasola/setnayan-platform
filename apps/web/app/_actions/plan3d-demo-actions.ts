'use server';

/**
 * Server actions behind the homepage 3D Plan live demo (owner spec,
 * DECISION_LOG 2026-07-03 — reuses the `demo_sessions` scaffold PR-1 shipped
 * for Papic). Kept in `app/_actions/` (not under `app/dashboard/**`) for the
 * same reason `demo-session-actions.ts` is: homepage-owned plumbing, never
 * part of the real couple-facing seating product.
 *
 * The 3D Plan demo is read-only end to end. It shows the public Maria & Jose
 * sample event's PUBLISHED seat plan — fictional guests, zero privacy surface
 * (DECISION_LOG 2026-07-03 "the lightest demo"). Nothing here ever writes to
 * `event_tables` / `event_seat_assignments` / `event_floor_plan` / `guests`;
 * the only write is the ephemeral `demo_sessions` bookkeeping row minted per
 * guest click, identical in shape to the Papic/Panood mint (PR-1) except it
 * carries ONE token bound to a guest id instead of a synced phone pair.
 */

import { after } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getSampleEvent, getSampleEventId } from '@/app/tour/_lib/sample-event';
import { fetchTables, fetchAssignments, fetchFloorPlan, fetchSceneObjects, fetchBooths, fetchSigns, defaultTablePosition, boothTypeForVendorCategory } from '@/lib/seating';
import { fetchBoothCardItems } from '@/lib/vendor-services';
import {
  selectDemoRotation,
  rotationWindow,
  PLAN3D_DEMO_ADS_ENABLED,
  type RotatableVendor,
} from '@/lib/demo-booth-rotation';
import { resolveVendorCategory } from '@/lib/vendor-packages';
import { VENDOR_CATEGORY_LABEL, type VendorCategory } from '@/lib/vendors';
import {
  PUBLIC_SURFACE_VISIBILITIES,
  isBookable,
  isPubliclyVisible,
  type VendorPublicVisibility,
} from '@/lib/vendor-visibility';
import { guestDisplayName, type GuestRole, type GuestAttire } from '@/lib/guests';
import { guestOutfitOf, seatPlanOutfitOf, type SeatGarment } from '@/lib/guest-outfit';
import { resolveDisplayPalette } from '@/lib/room-palette';
import { displayUrlForStoredAsset, guestPhotoDisplayUrls } from '@/lib/uploads';
import {
  shapeHintFor,
  VENUE_OBJECT_CATALOG,
  type Lab3DTable,
  type Lab3DFloor,
  type Lab3DSceneObject,
  type Lab3DBooth,
  type Lab3DSign,
  type Lab3DCocktail,
  type VenueObjectKind,
} from '@/lib/seating-3d';
import { sanitizeRolePalette, type RolePalette } from '@/lib/mood-board';
import { sanitizeReceptionDesign, type ReceptionDesign } from '@/lib/reception-scene';
import { createDemoSession, purgeExpiredDemoSessions, resolveDemoToken } from '@/lib/demo-sessions';
import { renderUrlQrSvg } from '@/lib/qr';
import { readShownTableNames } from '@/lib/table-auto-name.server';

/** Display-safe seated-guest slice for the 3D demo — name + seat + side only
 *  (never contact info / qr_token / meal), same PII discipline as `/tour/seating`. */
export type Plan3DGuest = {
  id: string;
  name: string;
  tableId: string;
  seatNumber: number | null;
  side: 'bride' | 'groom' | 'both';
  /** Resolved display URL of the guest's own `photo_url` (sanctioned avatar
   *  source — never face-enrollment biometrics). Null → initials/token fallback.
   *  The sample event's guests are fictional, so photos here are privacy-clean. */
  photoUrl?: string | null;
  /** Resolved wardrobe class via the SAME chain the couple lab uses
   *  (resolveGuestAttire: explicit couple-set attire ≻ gendered role ≻
   *  neutral) — added 2026-07-08 after the hash-only derivation dressed
   *  male-named sample guests in gowns. Non-PII: it's clothing, and the cast
   *  is fictional. 'neutral' guests render the unmarked humanoid shell.
   *  👗 2026-10-20: from the sample's dress code for their role (`seatPlanOutfitOf`), as the couple lab is. */
  attire: 'gown' | 'suit' | 'neutral';
  /** The kit garment their role's Wear names (a barong, a Filipiniana…) — null: no Wear said, the class's variety. */
  outfit?: SeatGarment | null;
  /** The guest's role — drives the taxonomy-v2 attire-palette chain (a
   *  specific role palette key wins over the shared wedding_party fallback).
   *  Non-PII on the fictional sample cast, same posture as `attire`. */
  role: GuestRole;
};

export type Plan3DScene = {
  tables: Lab3DTable[];
  floor: Lab3DFloor;
  guests: Plan3DGuest[];
  /** Placed venue fixtures — rendered read-only in the demo (same shared module
   *  as the couple lab + guest walk). Zero PII: room layout only. */
  sceneObjects: Lab3DSceneObject[];
  booths: Lab3DBooth[];
  signs: Lab3DSign[];
  cocktail: Lab3DCocktail;
  brideName: string;
  groomName: string;
  /** The sample couple's saved mood-board palette (events.role_palette),
   *  sanitized. Drives the "Apply mood board" recolour — same field + shape the
   *  couple-facing venue walk (`guest-venue-3d.tsx`) themes from. Empty object
   *  when the event never set one (→ scene falls back to the neutral default). */
  rolePalette: RolePalette;
  /** The couple's saved reception treatments (events.reception_design), sanitized
   *  against the RECEPTION_PARTS vocabulary. Drives the Wave-2b 3D decor (ceiling
   *  chandeliers / draped or floral backdrop / centrepieces …). Empty {} → the
   *  DEFAULT_DESIGN treatments render (via `sel()`). Themed toggle gates it. */
  receptionDesign: ReceptionDesign;
  /** The room ARCHETYPE (events.venue_setting, default 'banquet_hall') — drives
   *  the Wave-2b `VenueShell` swap (garden greenery / chapel windows / barn …). */
  venueSetting: string;
};

function toPlan3DSide(side: string | null): 'bride' | 'groom' | 'both' {
  return side === 'bride' || side === 'groom' ? side : 'both';
}

/**
 * Loads the sample event's published seat plan for the 3D demo. Resolves the
 * event through the ONE trust boundary (`getSampleEvent`) and reads through
 * the service-role admin client, same as `/tour/seating` — this function is
 * called from both the desktop overlay (whole-room view) and the phone guest
 * view (single-guest walk), so it always returns the full scene and the
 * caller narrows to one guest when it needs to.
 */
/**
 * 3D Booth Ads · Part B (slice 9, flag-gated): swap the demo's booths to REAL
 * marketplace vendors on ROTATION — "your booth, inside every demo". Keeps each
 * booth's POSITION; replaces its vendor/kind/label with a rotated eligible
 * vendor (Pro/Enterprise + ad-boost weighted, everyone cycles — see
 * lib/demo-booth-rotation). Fully defensive: the flag off, an empty pool, or ANY
 * query error returns the booths unchanged (the normal sample demo).
 */
async function applyDemoBoothRotation(
  admin: ReturnType<typeof createAdminClient>,
  booths: Lab3DBooth[],
  nowMs: number,
): Promise<Lab3DBooth[]> {
  if (!PLAN3D_DEMO_ADS_ENABLED || booths.length === 0) return booths;
  try {
    // Eligible pool: publicly-visible + verification-gated marketplace vendors,
    // carrying the ad_rank boost (public business info only — no PII).
    const { data: rows } = await admin
      .from('vendor_market_stats')
      .select('vendor_profile_id, business_name, business_slug, logo_url, services, public_visibility, ad_rank')
      .in('public_visibility', PUBLIC_SURFACE_VISIBILITIES)
      .eq('verification_state', 'verified')
      .not('business_name', 'is', null)
      .neq('business_name', '')
      .limit(80);
    if (!rows || rows.length === 0) return booths;

    // tier_state lives on vendor_profiles (not the view) — join it for ranking.
    const idList = rows.map((r) => r.vendor_profile_id as string);
    const { data: tierRows } = await admin
      .from('vendor_profiles')
      .select('vendor_profile_id, tier_state')
      .in('vendor_profile_id', idList);
    const tierById = new Map((tierRows ?? []).map((t) => [t.vendor_profile_id as string, (t.tier_state as string | null) ?? null]));

    const pool: RotatableVendor[] = [];
    for (const r of rows) {
      const services = (r.services as string[] | null) ?? [];
      // Coerce services[] → a bookable VendorCategory; skip 'misc' (no booth).
      let category: VendorCategory = 'misc';
      for (const s of services) {
        const c = resolveVendorCategory(s);
        if (c !== 'misc') {
          category = c;
          break;
        }
      }
      if (category === 'misc') continue;
      const vis = (r.public_visibility as VendorPublicVisibility | null) ?? null;
      pool.push({
        vendorProfileId: r.vendor_profile_id as string,
        name: r.business_name as string,
        slug: isPubliclyVisible(vis) ? ((r.business_slug as string | null) ?? null) : null,
        logoRef: (r.logo_url as string | null) ?? null,
        category,
        tier: tierById.get(r.vendor_profile_id as string) ?? null,
        adRank: (r.ad_rank as number | null) ?? 0,
        bookable: isBookable(vis),
      });
    }
    if (pool.length === 0) return booths;

    const selected = selectDemoRotation(pool, booths.length, rotationWindow(nowMs));
    if (selected.length === 0) return booths;

    // Resolve logos for just the on-air vendors.
    const logoRefs = [...new Set(selected.map((v) => v.logoRef).filter((r): r is string => !!r))];
    const logoEntries = await Promise.all(logoRefs.map(async (ref) => [ref, await displayUrlForStoredAsset(ref)] as const));
    const logoUrls: Record<string, string> = Object.fromEntries(logoEntries.filter((e): e is [string, string] => e[1] !== null));

    // Keep each booth's slot; swap in the rotated vendor (booth kind follows the
    // vendor's category so the look matches). Extra booths beyond the pick set
    // keep their original content.
    return booths.map((b, i) => {
      const v = selected[i];
      if (!v) return b;
      return {
        ...b,
        kind: boothTypeForVendorCategory(v.category),
        label: VENDOR_CATEGORY_LABEL[v.category],
        offerings: null,
        cardItems: null,
        vendor: {
          name: v.name,
          category: v.category,
          logoUrl: v.logoRef ? (logoUrls[v.logoRef] ?? null) : null,
          tier: v.tier,
          slug: v.slug,
          bookable: v.bookable,
          // Demo is an ILLUSTRATIVE showcase, not a real couple's published
          // plan — brand on tier alone (boothIsBranded still needs this true),
          // so the homepage demo renders byte-identical to before the add-on
          // gate. NOT a real entitlement check.
          boothAddonActive: true,
        },
      };
    });
  } catch {
    return booths; // any failure → the normal sample demo, never a broken homepage
  }
}

export async function loadPlan3DDemoScene(): Promise<Plan3DScene> {
  const ev = await getSampleEvent();
  const eventId = ev.event_id;
  const admin = createAdminClient();

  const [tablesRaw, assignments, floorPlan, sceneObjectsRaw, boothsRaw, signsRaw, guestResult] = await Promise.all([
    fetchTables(admin, eventId),
    fetchAssignments(admin, eventId),
    fetchFloorPlan(admin, eventId),
    fetchSceneObjects(admin, eventId),
    fetchBooths(admin, eventId),
    fetchSigns(admin, eventId),
    admin
      .from('guests')
      .select('guest_id,first_name,last_name,name_prefix,display_name,side,photo_url,role,attire,gender')
      .eq('event_id', eventId)
      .is('deleted_at', null),
  ]);
  // 🪑 The name each table SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts); unread → the stored label (a view, no write).
  const shownNames = await readShownTableNames(admin, eventId).catch(() => null);

  // Mirrors the couple-facing 3D lab's un-positioned-table fallback (page.tsx
  // in dashboard/[eventId]/seating/lab) so the demo room matches whatever the
  // sample event's real plan looks like, positioned or not.
  const spread = !(floorPlan.venue_width_m && floorPlan.venue_length_m);
  const tables: Lab3DTable[] = tablesRaw.map((t, i) => {
    const positioned = t.x_pos != null && t.y_pos != null;
    const pos = positioned
      ? { x: Number(t.x_pos), y: Number(t.y_pos) }
      : defaultTablePosition(i, tablesRaw.length, spread);
    return {
      id: t.table_id,
      label: shownNames?.get(t.table_id) ?? t.link_group_label ?? t.table_label,
      type: t.table_type,
      shape: shapeHintFor(t.table_type),
      capacity: t.capacity,
      removedSeats: t.removed_seats ?? [],
      xPct: pos.x,
      yPct: pos.y,
      rotationDeg: t.rotation_deg ?? 0,
      linkGroupId: t.link_group_id ?? null,
      serpentineSides: t.serpentine_sides ?? 'one',
    };
  });

  const seatByGuest = new Map(assignments.map((a) => [a.guest_id, a]));
  const demoBoard = resolveDisplayPalette(sanitizeRolePalette(ev.role_palette ?? {}));
  type GuestNameRow = {
    guest_id: string;
    first_name: string | null;
    last_name: string | null;
    display_name: string | null;
    side: string | null;
    photo_url: string | null;
    role: GuestRole;
    attire: GuestAttire;
    name_prefix: string | null;
    gender: string | null;
  };
  // A7-03: a refused guests read is a failure, never "nobody is seated" — the room says it didn't load and a
  // scanned demo code says it couldn't open, instead of drawing an empty room or calling the code expired.
  if (guestResult.error) throw new Error('plan3d demo: the sample guests could not be read');
  const guestRows = (guestResult.data ?? []) as GuestNameRow[];

  // Resolve each guest's stored `photo_url` (an r2:// ref or raw avatar URL) to
  // a display URL so the 3D avatars wear the guest's actual selfie — mirrors the
  // couple lab's resolver (seating/lab/_components/seating-room.tsx), signed in parallel. The sample
  // event's guests are fictional, so these photos carry zero privacy surface.
  const photoDisplayUrls = await guestPhotoDisplayUrls(guestRows, eventId);

  const guests: Plan3DGuest[] = guestRows
    .map((g): Plan3DGuest | null => {
      const seat = seatByGuest.get(g.guest_id);
      if (!seat) return null; // the demo only clicks guests who actually have a seat
      /* 👗 Their role's dress code (owner 2026-10-20), the same reading the couple lab makes — never `guests.attire` itself. */
      const person = { name_prefix: g.name_prefix ?? null, display_name: g.display_name ?? null, gender: g.gender ?? null, attire: g.attire };
      const dressed = seatPlanOutfitOf(guestOutfitOf({ role: g.role, dressCodeConfig: ev.dress_code_config ?? null, palette: demoBoard, person }), g.role, person);
      return {
        id: g.guest_id,
        name: guestDisplayName({ ...g, first_name: g.first_name ?? '', last_name: g.last_name ?? '' }),
        tableId: seat.table_id,
        seatNumber: seat.seat_number,
        side: toPlan3DSide(g.side),
        photoUrl: g.photo_url ? photoDisplayUrls[g.photo_url] ?? null : null,
        attire: dressed.attire,
        outfit: dressed.said,
        role: g.role,
      };
    })
    .filter((g): g is Plan3DGuest => g !== null);

  const floor: Lab3DFloor = {
    venueWidthM: floorPlan.venue_width_m ?? null,
    venueLengthM: floorPlan.venue_length_m ?? null,
    stage: { xPct: floorPlan.stage_x, yPct: floorPlan.stage_y, wPct: floorPlan.stage_w, hPct: floorPlan.stage_h },
    entrance: {
      enabled: floorPlan.entrance_enabled,
      xPct: floorPlan.entrance_x,
      yPct: floorPlan.entrance_y,
      kind: floorPlan.entrance_kind,
      depthM: floorPlan.entrance_depth_m,
    },
    dance: {
      enabled: floorPlan.dance_enabled,
      xPct: floorPlan.dance_x,
      yPct: floorPlan.dance_y,
      wPct: floorPlan.dance_w,
      hPct: floorPlan.dance_h,
    },
    published: floorPlan.published_at != null,
  };

  // Placed venue fixtures — guard scene-object kinds against the canonical
  // catalog (drop any stray kind), map booths/signs, derive the cocktail room.
  const knownKinds = new Set<string>(VENUE_OBJECT_CATALOG.map((o) => o.kind));
  const sceneObjects: Lab3DSceneObject[] = sceneObjectsRaw
    .filter((o) => knownKinds.has(o.kind))
    .map((o) => ({
      id: o.object_id,
      kind: o.kind as VenueObjectKind,
      label: o.label,
      xPct: o.x_pct,
      yPct: o.y_pct,
      rotationDeg: o.rotation_deg,
    }));
  // Resolve booked-vendor logos (raw stored refs) to display URLs, same as the
  // guest avatars above — booth vendor identity is PUBLIC business info, so no
  // token gate, but an r2:// ref still needs server-side resolution. Card items
  // (the kind-aware Menu / Set list / inclusions lines, booth-kit slice 4) ride
  // along: the booths already came through the getSampleEventId trust boundary,
  // and the fetch is read-only, display-safe fields only (the label —
  // the tour contract).
  const boothLogoRefs = [...new Set(boothsRaw.map((b) => b.vendor?.logo_url).filter((r): r is string => !!r))];
  const [boothLogoUrlEntries, boothCardItems] = await Promise.all([
    Promise.all(boothLogoRefs.map(async (ref) => [ref, await displayUrlForStoredAsset(ref)] as const)),
    fetchBoothCardItems(admin, boothsRaw),
  ]);
  const boothLogoUrls: Record<string, string> = Object.fromEntries(
    boothLogoUrlEntries.filter((e): e is [string, string] => e[1] !== null),
  );
  const baseBooths: Lab3DBooth[] = boothsRaw.map((b) => ({
    id: b.booth_id,
    kind: b.booth_type,
    label: b.label,
    xPct: b.x_pos,
    yPct: b.y_pos,
    offerings: b.offerings,
    cardItems: boothCardItems.get(b.booth_id) ?? null,
    vendor: b.vendor
      ? {
          name: b.vendor.vendor_name,
          category: b.vendor.category,
          logoUrl: b.vendor.logo_url ? boothLogoUrls[b.vendor.logo_url] ?? null : null,
          tier: b.vendor.tier,
          slug: b.vendor.slug,
          bookable: b.vendor.bookable,
          // Demo showcase (illustrative, not a real published plan): brand on
          // tier alone so the sample event renders as before the add-on gate.
          boothAddonActive: true,
        }
      : null,
  }));
  // 3D Booth Ads Part B (flag-gated): rotate real marketplace vendors into the
  // demo's booths. No-op (returns baseBooths) when the flag is off / pool empty /
  // on any error, so the public homepage demo is byte-identical by default.
  const booths = await applyDemoBoothRotation(admin, baseBooths, Date.now());
  const signs: Lab3DSign[] = signsRaw.map((s) => ({
    id: s.sign_id,
    label: s.label,
    xPct: s.x_pos,
    yPct: s.y_pos,
    rotationDeg: s.rotation_deg,
  }));
  const cocktail: Lab3DCocktail = floorPlan.cocktail_enabled
    ? {
        xPct: floorPlan.cocktail_x,
        yPct: floorPlan.cocktail_y,
        wPct: floorPlan.cocktail_w,
        hPct: floorPlan.cocktail_h,
        label: floorPlan.cocktail_label,
      }
    : null;

  return {
    tables,
    floor,
    guests,
    sceneObjects,
    booths,
    signs,
    cocktail,
    brideName: ev.bride_name ?? 'Maria',
    groomName: ev.groom_name ?? 'Jose',
    rolePalette: sanitizeRolePalette(ev.role_palette ?? {}),
    receptionDesign: sanitizeReceptionDesign(ev.reception_design),
    venueSetting: typeof ev.venue_setting === 'string' && ev.venue_setting ? ev.venue_setting : 'banquet_hall',
  };
}

export type Plan3DGuestQr = {
  guestId: string;
  guestName: string;
  qrSvg: string;
  joinUrl: string;
  expiresAt: string;
};

/**
 * Mints a fresh 3D-Plan demo session bound to ONE clicked guest (owner spec:
 * "clicking a seated GUEST figure pops a QR bound to THAT person"). A brand
 * new token every click — never reused, mirroring the Papic/Panood mint rule.
 * Validates the guestId is actually a seated guest of the sample event before
 * minting anything, so a tampered client id can't bind a session to garbage.
 */
export async function mintPlan3DGuestQr(guestId: string, appUrl: string): Promise<Plan3DGuestQr | null> {
  const clean = guestId?.trim();
  if (!clean) return null;

  const eventId = await getSampleEventId();
  const admin = createAdminClient();
  const [{ data: guestRow }, assignments] = await Promise.all([
    admin
      .from('guests')
      .select('guest_id,first_name,last_name,display_name')
      .eq('event_id', eventId)
      .eq('guest_id', clean)
      .is('deleted_at', null)
      .maybeSingle(),
    fetchAssignments(admin, eventId),
  ]);
  if (!guestRow) return null;
  const isSeated = assignments.some((a) => a.guest_id === clean);
  if (!isSeated) return null;

  const session = await createDemoSession('3d_plan', clean);
  const joinUrl = `${appUrl}/3d_plan/demo/${session.tokenA}`;
  const qrSvg = await renderUrlQrSvg(joinUrl, 220);

  after(() => purgeExpiredDemoSessions());

  return {
    guestId: clean,
    guestName: guestDisplayName(guestRow),
    qrSvg,
    joinUrl,
    expiresAt: session.expiresAt,
  };
}

export type Plan3DGuestView = {
  scene: Plan3DScene;
  guest: Plan3DGuest;
};

export type ResolvePlan3DResult =
  | { ok: true; view: Plan3DGuestView }
  | { ok: false; reason: 'expired' | 'read_failed' };

/**
 * Phone-side resolve: turns a scanned token into the bound guest's view of the
 * sample scene. Fails closed the same way `/papic/demo/[token]` does — any
 * mismatch (wrong demo kind, no bound_ref, guest no longer seated) is just
 * "this demo ended," never a crash or a fallthrough to someone else's guest.
 */
export async function resolvePlan3DGuestToken(token: string): Promise<ResolvePlan3DResult> {
  const clean = token?.trim();
  const resolved = clean ? await resolveDemoToken(clean) : null;
  after(() => purgeExpiredDemoSessions());
  if (!resolved || resolved.demoKind !== '3d_plan' || !resolved.boundRef) return { ok: false, reason: 'expired' };

  let scene: Plan3DScene;
  try {
    scene = await loadPlan3DDemoScene();
  } catch {
    return { ok: false, reason: 'read_failed' };
  }
  const guest = scene.guests.find((g) => g.id === resolved.boundRef);
  if (!guest) return { ok: false, reason: 'expired' };

  return { ok: true, view: { scene, guest } };
}

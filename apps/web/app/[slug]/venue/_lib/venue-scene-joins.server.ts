import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchBooths } from '@/lib/seating';
import { joinSerpentineSides, type VenueSceneTable } from '@/lib/seating-3d';

/**
 * A7-01 (final check 25 Nov): THE booth join the venue walk's first scene makes — each booth vendor's public shop slug
 * ("Book this supplier"), `bookable` (verified only) and the paid 3D Booth add-on (`boothAddonActive`, the branding
 * gate). The `public_venue_scene` RPC predates these fields. The page AND the live-refresh route
 * (`/api/venue-scene/[slug]`) call this one function, so a refresh never drops them and never "differs" from the first
 * scene only because one side skipped the join. Fail-soft: no event → the scene unchanged.
 */
export async function withBoothShopFacts<
  S extends { booths?: Array<{ id: string; vendor?: Record<string, unknown> | null }> | null },
>(admin: SupabaseClient, scene: S, eventId: string | null): Promise<S> {
  if (!eventId || !scene.booths || scene.booths.length === 0) return scene;
  const boothRows = await fetchBooths(admin, eventId);
  const profileById = new Map(
    boothRows.map((b) => [
      b.booth_id,
      {
        slug: b.vendor?.slug ?? null,
        bookable: b.vendor?.bookable ?? false,
        boothAddonActive: b.vendor?.boothAddonActive ?? false,
      },
    ]),
  );
  return {
    ...scene,
    booths: scene.booths.map((b) =>
      b.vendor
        ? {
            ...b,
            vendor: {
              ...b.vendor,
              slug: profileById.get(b.id)?.slug ?? null,
              bookable: profileById.get(b.id)?.bookable ?? false,
              boothAddonActive: profileById.get(b.id)?.boothAddonActive ?? false,
            },
          }
        : b,
    ),
  };
}

/**
 * 🪑 THE SERPENTINE'S SIDE, JOINED IN (seat plan follow-up to #8729). `public_venue_scene` predates
 * `event_tables.serpentine_sides`, so — like the booth facts above — the page AND the live-refresh route call this one
 * join: the event's own rows by public id, and only the side reaches the scene, only on serpentine pieces
 * (`joinSerpentineSides`). No new column, RPC or grant. Fail-soft: no event, or a refused read → the scene unchanged
 * (every serpentine keeps one side, the shipped look).
 */
export async function withSerpentineSides<S extends { tables?: ReadonlyArray<VenueSceneTable> | null }>(
  admin: SupabaseClient,
  scene: S,
  eventId: string | null,
): Promise<S> {
  if (!eventId || !scene.tables || !scene.tables.some((t) => t.type.startsWith('serpentine'))) return scene;
  const { data, error } = await admin.from('event_tables').select('public_id,serpentine_sides').eq('event_id', eventId);
  if (error) {
    // Fail-soft, said: every serpentine keeps one side (the shipped look), and the reason is logged.
    console.warn('[venue-scene] serpentine sides unread — drawing one side', { eventId, error: error.message });
    return scene;
  }
  return joinSerpentineSides(scene, (data ?? []) as Array<{ public_id: string | null; serpentine_sides: unknown }>);
}

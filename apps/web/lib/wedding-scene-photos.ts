/**
 * lib/wedding-scene-photos.ts — which category photos show a wedding, so another event type's Find header never wears
 * one (owner 2026-12-27: "fix the wedding-looking photos on non-wedding tiles").
 *
 * NOT a photo source. Find's photos come from ONE place — the taxonomy's `categoryPhotos` (Admin › Categories
 * `sample_photo_r2_key`), held by `find-photo-group-headers.test.ts`. This only names, by path, the seed photos a
 * non-wedding must not be shown; a photo the owner uploads in their place has a new path and is never skipped.
 */
/**
 * 💍 THE SEED CATEGORY PHOTOS THAT SHOW A WEDDING — a bride, a couple, wedding rings, a tiered wedding cake (owner
 * 2026-12-27: "fix the wedding-looking photos on non-wedding tiles"). Looked at one by one on 27 Dec, across the 52
 * seed photos (`sample_photo_r2_key`, as the migrations write it) of categories a non-wedding reaches. Keyed by the
 * PHOTO, not the category: a photo the owner uploads in Admin › Categories has a new path, so it is never skipped.
 */
export const WEDDING_SCENE_CATEGORY_PHOTOS: ReadonlySet<string> = new Set([
  '/onboarding/refinements/ceremony/_main.webp', // ceremony_venue
  '/onboarding/refinements/cake/_main.webp', // cake
  '/onboarding/refinements/dessert/_main.webp', // dessert
  '/taxonomy/tiles/fireworks.webp', // fireworks
  '/taxonomy/tiles/led_wall.webp', // led_wall
  '/onboarding/refinements/photo_video/_main.webp', // photo_video
  '/taxonomy/tiles/editorial.webp', // editorial
  '/onboarding/refinements/livestream/_main.webp', // livestream
  '/onboarding/refinements/women_attire/_main.webp', // womens_attire
  '/onboarding/refinements/arcade/_main.webp', // arcade_games
  '/onboarding/refinements/tarot/_main.webp', // tarot_astrology_palmistry
  '/onboarding/refinements/henna/_main.webp', // henna_tattoo
]);

/**
 * The category photos a Find header may wear for this event type: a wedding (or no type) every one; any other type
 * none that shows a wedding — that header takes the next category's photo, or stays its plain text row.
 */
export function findHeaderPhotosFor(
  eventType: string | null | undefined,
  categoryPhotos: Readonly<Record<string, string | null | undefined>>,
): Readonly<Record<string, string | null | undefined>> {
  if ((eventType ?? 'wedding') === 'wedding') return categoryPhotos;
  return Object.fromEntries(Object.entries(categoryPhotos).filter(([, ref]) => !WEDDING_SCENE_CATEGORY_PHOTOS.has((ref ?? '').trim())));
}


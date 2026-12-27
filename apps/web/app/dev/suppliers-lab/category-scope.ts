/**
 * LAB FIXTURE (`/dev/suppliers-lab`) — which event types each category reaches, as the MIGRATIONS write it, measured
 * 2026-12-27 by replaying all of `supabase/migrations` into PGlite (`tests/db/replay-migrations.ts`) and reading
 * `select id, applicable_event_types from service_categories where tier = 2`. Not production, and not a map the app
 * reads: the app reads that column through `getTaxonomy()` (Admin › Event type › Scope categories). The lab has no
 * database, so without this every type was shown every category — a wake's Find listed Gowns, Bridal Spa and Wedding
 * Singer (owner 2026-12-27: "fix the wedding rows in Find for non-weddings" → "Fix the lab").
 * null = every type (the two hidden tiles). Sorted by id; types sorted. Re-measure the same way after a scope migration.
 */
import { fallbackSnapshot, type TaxonomySnapshot } from '@/lib/taxonomy-snapshot';
import { passesEventTypeFilter } from '@/lib/taxonomy-filters';

export const LAB_CATEGORY_SCOPE: Readonly<Record<string, readonly string[] | null>> = {
  accommodation: ['travel', 'wedding'],
  arcade_games: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  av_production: ['concert', 'corporate', 'debut', 'gala_night', 'grand_opening', 'open_house', 'wedding'],
  bridal_car: ['wedding'],
  brides_attire: ['wedding'],
  cake: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'date', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'hangout', 'open_house', 'reunion', 'simple_event', 'wedding'],
  caricature_calligraphy_painting: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  catering: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'hangout', 'open_house', 'reunion', 'simple_event', 'tournament', 'wake', 'wedding'],
  ceremony_essentials: ['anniversary', 'wedding'],
  ceremony_venue: ['christening', 'wake', 'wedding'],
  chairs_tents: ['anniversary', 'birthday', 'celebration', 'concert', 'corporate', 'debut', 'gala_night', 'graduation', 'grand_opening', 'open_house', 'reunion', 'simple_event', 'wake', 'wedding'],
  choir: ['christening', 'wake', 'wedding'],
  choreographer: ['debut', 'wedding'],
  coffee_espresso: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wake', 'wedding'],
  coordinator: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'graduation', 'grand_opening', 'open_house', 'reunion', 'tournament', 'wake', 'wedding'],
  counseling_seminars: ['christening', 'wedding'],
  cremation: ['wake'],
  crew_meals: ['concert', 'corporate', 'debut', 'gala_night', 'grand_opening', 'open_house', 'tournament', 'wedding'],
  dance_floor: ['anniversary', 'birthday', 'celebration', 'concert', 'corporate', 'debut', 'gala_night', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  date_specialist: ['concert', 'corporate', 'debut', 'gala_night', 'grand_opening', 'open_house', 'wedding'],
  dessert: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'date', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'hangout', 'open_house', 'reunion', 'simple_event', 'wedding'],
  digital_services: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'tournament', 'travel', 'wedding'],
  dj: ['anniversary', 'birthday', 'celebration', 'concert', 'corporate', 'debut', 'gala_night', 'graduation', 'grand_opening', 'hangout', 'open_house', 'reunion', 'simple_event', 'wedding'],
  editorial: ['corporate', 'debut', 'gala_night', 'wedding'],
  engraving_embroidery: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  escort: ['concert', 'corporate', 'debut', 'gala_night', 'grand_opening', 'open_house', 'wedding'],
  event_insurance: ['birthday', 'celebration', 'concert', 'corporate', 'debut', 'gala_night', 'grand_opening', 'open_house', 'tournament', 'travel', 'wedding'],
  event_medic: ['concert', 'corporate', 'gala_night', 'grand_opening', 'open_house', 'tournament', 'wedding'],
  everything_else: null,
  filipiniana_barongs: ['anniversary', 'celebration', 'christening', 'debut', 'gala_night', 'graduation', 'reunion', 'wedding'],
  fireworks: ['anniversary', 'celebration', 'debut', 'gala_night', 'wedding'],
  florist: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'date', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'hangout', 'open_house', 'reunion', 'simple_event', 'wake', 'wedding'],
  food_cart: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'date', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'hangout', 'open_house', 'reunion', 'simple_event', 'wedding'],
  food_truck: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  funeral_home: ['wake'],
  grooming: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  grooms_attire: ['wedding'],
  guest_shuttle: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'graduation', 'grand_opening', 'open_house', 'reunion', 'tournament', 'travel', 'wake', 'wedding'],
  henna_tattoo: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  hmua: ['anniversary', 'birthday', 'celebration', 'christening', 'debut', 'gala_night', 'graduation', 'reunion', 'wedding'],
  host_mc: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'tournament', 'wedding'],
  jewelleries_accessories: ['anniversary', 'date', 'debut', 'graduation', 'wedding'],
  kids_entertainer: ['birthday', 'christening'],
  led_wall: ['birthday', 'concert', 'corporate', 'debut', 'gala_night', 'grand_opening', 'open_house', 'wedding'],
  lights_sound: ['anniversary', 'birthday', 'celebration', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'simple_event', 'tournament', 'wedding'],
  live_band: ['anniversary', 'birthday', 'celebration', 'concert', 'corporate', 'date', 'debut', 'gala_night', 'graduation', 'grand_opening', 'hangout', 'open_house', 'reunion', 'wedding'],
  livestream: null,
  massage_chair: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  memorial_park: ['wake'],
  mens_attire: ['anniversary', 'birthday', 'celebration', 'christening', 'debut', 'gala_night', 'graduation', 'reunion', 'wedding'],
  mini_nail_bar: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  mobile_bar: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'hangout', 'open_house', 'reunion', 'wedding'],
  mocktail: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  officiants: ['christening', 'wedding'],
  orchestra: ['concert', 'corporate', 'debut', 'gala_night', 'grand_opening', 'open_house', 'wedding'],
  outdoor: ['anniversary', 'birthday', 'celebration', 'concert', 'corporate', 'debut', 'gala_night', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  performers: ['anniversary', 'birthday', 'celebration', 'concert', 'corporate', 'date', 'debut', 'gala_night', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  perfume_bar: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  personal_accident_insurance: ['birthday', 'concert', 'corporate', 'gala_night', 'grand_opening', 'open_house', 'tournament', 'travel'],
  photo_booth: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'hangout', 'open_house', 'reunion', 'simple_event', 'wedding'],
  photo_video: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'date', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'hangout', 'open_house', 'reunion', 'simple_event', 'tournament', 'travel', 'wake', 'wedding'],
  printing: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wake', 'wedding'],
  reception: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'hangout', 'open_house', 'reunion', 'simple_event', 'tournament', 'wake', 'wedding'],
  referee_official: ['tournament'],
  restaurant_reservation: ['birthday', 'date', 'hangout', 'simple_event', 'travel'],
  reveal_element: ['gender_reveal'],
  souvenir_giveaways: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'date', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'hangout', 'open_house', 'reunion', 'simple_event', 'tournament', 'wedding'],
  speaker_talent: ['concert', 'corporate', 'debut', 'gala_night', 'grand_opening', 'open_house', 'wedding'],
  stations: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  stylist_decorator: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'simple_event', 'wedding'],
  tarot_astrology_palmistry: ['anniversary', 'birthday', 'celebration', 'christening', 'concert', 'corporate', 'debut', 'gala_night', 'gender_reveal', 'graduation', 'grand_opening', 'open_house', 'reunion', 'wedding'],
  tour_activity: ['travel'],
  tour_guide: ['travel'],
  transfers_rentals: ['travel'],
  travel_honeymoon: ['wedding'],
  travel_insurance: ['travel'],
  trophies_awards: ['concert', 'corporate', 'gala_night', 'graduation', 'grand_opening', 'open_house', 'tournament'],
  wedding_paperwork: ['wedding'],
  wedding_singer: ['wedding'],
  wellness_fitness: ['anniversary', 'debut', 'wedding'],
  womens_attire: ['anniversary', 'birthday', 'celebration', 'christening', 'debut', 'gala_night', 'graduation', 'reunion', 'wedding'],
};

/** The constant taxonomy with the measured scope laid in — what `buildShortlistFolders` filters an event's type by. */
export function labScopedTaxonomy(): TaxonomySnapshot {
  const tileEventTypes: Record<string, string[] | null> = {};
  for (const [tile, types] of Object.entries(LAB_CATEGORY_SCOPE)) tileEventTypes[tile] = types ? [...types] : null;
  return { ...fallbackSnapshot(), tileEventTypes };
}

/** Does this category reach this event type, by the measured scope? (A tile the fixture does not know reaches every type.) */
export function labTileReaches(tile: string, eventType: string): boolean {
  return passesEventTypeFilter(LAB_CATEGORY_SCOPE[tile] ?? null, eventType);
}

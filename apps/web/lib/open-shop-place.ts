/**
 * 📍 "WHERE ARE YOU LOCATED?" — the rules behind step 1's location on `/open-shop` (owner 8 Dec 2026).
 *
 * Owner, 8 Dec 2026, on the live field holding "quezon": *"this must identify cities around the world. states, region.
 * or exact pin of their address."* Then: *"we already have this designed before. on how Where are you located instead
 * of based."* — the 2026-08-10 flow, *"once i place the map, maybe we can ask if they are located in x city and to
 * accept"*, which ships as `CityPin` (`app/open-shop/_components/city-pin.tsx`): type → the pin follows → the card
 * asks → "Yes, that's right".
 *
 * On the door `CityPin` runs `located`: the lookup is worldwide (`locateShopAddress(q, { anywhere: true })` →
 * `lib/geo-world.ts`), and this file decides which match the card asks about, what it is called, and what is posted.
 *
 * Pure: no `window`, no fetch. Every rule here is run by `open-shop-place.test.ts`.
 */

import type { WorldPlace } from './geo-world';
import { regionByPsgc } from './region-source';

/**
 * The kinds of match that are an AREA — a place a person is located in, bigger than a street: the card asks "Are you
 * located in {place}?" and the place's own name is the city saved. Anything else (a street, a house, a shop, a
 * barangay or village) is an ADDRESS: the card asks "Is this your address?" and the address is saved too.
 */
const AREA_TYPES: ReadonlySet<string> = new Set(['city', 'town', 'municipality', 'county', 'state', 'province', 'region', 'country']);

export function isArea(p: Pick<WorldPlace, 'addressType'>): boolean {
  return AREA_TYPES.has(p.addressType);
}

const countryOf = (p: WorldPlace): string => (p.address.country_code ?? '').toUpperCase();

/**
 * The ONE match the card asks about. Philippine places come first when a query fits several (most suppliers are
 * here), but an AREA beats an address: measured 8 Dec 2026, "california" also matches three barangays named
 * California in Bohol, Iloilo and Agusan del Sur, and the person typing it means the US state. So, in order:
 *   1 · a Philippine area   ("quezon" → Quezon City · "QC" → Quezon City, not Québec)
 *   2 · any other area      ("california" → California, United States)
 *   3 · a Philippine address
 *   4 · anything else
 * The geocoder's own ranking is kept inside each group. A wrong guess is caught by the card itself ("Are you located
 * in …?"), and the person types again.
 */
export function bestPlace(found: readonly WorldPlace[]): WorldPlace | null {
  const tier = (p: WorldPlace) => (isArea(p) ? 0 : 2) + (countryOf(p) === 'PH' ? 0 : 1);
  let best: WorldPlace | null = null;
  for (const p of found) if (!best || tier(p) < tier(best)) best = p;
  return best;
}

/**
 * The place in full for the card — "Quezon City, Metro Manila, Philippines", "California, United States": its name,
 * then its province or state, region and country, each once.
 */
export function placeFullName(p: WorldPlace): string {
  const parts = [p.name.trim()];
  const seen = new Set([parts[0]!.toLowerCase()]);
  for (const part of [p.address.state, p.address.region, p.address.country]) {
    const v = part?.trim();
    if (!v || seen.has(v.toLowerCase())) continue;
    seen.add(v.toLowerCase());
    parts.push(v);
  }
  return parts.join(', ');
}

/**
 * ISO 3166-2:PH region codes (what the geocoder returns as `ISO3166-2-lvl3`) → the PSGC codes `hq_region` holds.
 * A fixed international standard, not product data; each code is checked against the canonical region table
 * (`regionByPsgc`) before it is posted, so a code that table does not know is never written.
 */
const ISO_TO_PSGC: Readonly<Record<string, string>> = {
  'PH-00': 'NCR',
  'PH-01': 'I',
  'PH-02': 'II',
  'PH-03': 'III',
  'PH-05': 'V',
  'PH-06': 'VI',
  'PH-07': 'VII',
  'PH-08': 'VIII',
  'PH-09': 'IX',
  'PH-10': 'X',
  'PH-11': 'XI',
  'PH-12': 'XII',
  'PH-13': 'XIII',
  'PH-14': 'BARMM',
  'PH-15': 'CAR',
  'PH-40': 'IV-A',
  'PH-41': 'IV-B',
};

/** The PSGC region of a Philippine match, or null when it cannot be told for certain. */
export function psgcRegionOf(iso: string | null | undefined): string | null {
  const code = iso ? ISO_TO_PSGC[iso.trim().toUpperCase()] : undefined;
  return code && regionByPsgc(code)?.psgc_code === code ? code : null;
}

/** How close the map comes for a match: a country is seen whole, a street close up. */
function zoomFor(addressType: string): number {
  if (addressType === 'country') return 5;
  if (addressType === 'state' || addressType === 'province' || addressType === 'region') return 8;
  if (isArea({ addressType })) return 12;
  return 16;
}

/** What `locateShopAddress(q, { anywhere: true })` answers. `failed` = the lookup itself did not work (≠ no match). */
export type LocatedAnswer = {
  lat: number | null;
  lng: number | null;
  /** The city saved: an area's own name ("Quezon City", "Cebu", "California"), or an address's city. */
  city: string;
  address: string;
  /** ISO-3166 alpha-2, upper case. */
  country: string;
  /** An AREA's full name — the card then asks "Are you located in {area}?". Absent for an address. */
  area?: string;
  /** PSGC region code of a Philippine match (`hq_region`), else null. */
  region?: string | null;
  zoom?: number;
  failed?: boolean;
};

export const LOCATED_MISS: LocatedAnswer = { lat: null, lng: null, city: '', address: '', country: '' };
export const LOCATED_FAILED: LocatedAnswer = { ...LOCATED_MISS, failed: true };

/** The worldwide lookup's answer, from what the geocoder found (`null` = the lookup failed). */
export function locatedFrom(found: readonly WorldPlace[] | null): LocatedAnswer {
  if (found === null) return LOCATED_FAILED;
  const p = bestPlace(found);
  if (!p) return LOCATED_MISS;
  const a = p.address;
  const country = countryOf(p);
  const area = isArea(p);
  // The same city ladder as the PH lookup (`geocodeAddressWithCity`), for an address; an area IS its own city.
  const city = area ? p.name : (a.city ?? a.town ?? a.municipality ?? a.village ?? a.county ?? a.state ?? '');
  return {
    lat: p.latitude,
    lng: p.longitude,
    city: city.trim().slice(0, 64),
    address: p.displayName,
    country: /^[A-Z]{2}$/.test(country) ? country : '',
    ...(area ? { area: placeFullName(p) } : {}),
    region: country === 'PH' ? psgcRegionOf(a['ISO3166-2-lvl3']) : null,
    zoom: zoomFor(p.addressType),
  };
}

/** Said under the box when the lookup itself failed or was refused — never "no such place". */
export const LOOKUP_FAILED_LINE = 'Couldn’t look that up right now. You can go on — we’ll keep what you typed, or tap the map to drop your pin.';

/**
 * 🔒 THE CITY THE DOOR POSTS (`location_city`) — the one rule, run by its test.
 *   · Confirmed ("Yes, that's right"): the confirmed place's city.
 *   · Typed but not confirmed, while the lookup works: NOTHING. "quezon" is never saved as typed; the step asks for
 *     the yes (`openShopLocationError`).
 *   · Only when the lookup itself FAILED, and no pin is down: what they typed, so a third-party outage never blocks a
 *     shop from opening. Nothing else is posted with it — no point, no region, no country.
 */
export function locatedCity(s: { confirmed: boolean; city: string; failed: boolean; hasPin: boolean; typed: string }): string {
  if (s.confirmed) return s.city.trim().slice(0, 64);
  if (s.failed && !s.hasPin) return s.typed.trim().slice(0, 64);
  return '';
}

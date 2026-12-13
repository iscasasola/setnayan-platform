/**
 * 🌏 A LOOKUP ANYWHERE IN THE WORLD — for the `/open-shop` "Where are you located?" field (`CityPin`, `located`).
 *
 * Owner, 8 Dec 2026: *"this must identify cities around the world. states, region. or exact pin of their address."*
 *
 * RULE 0 — the PH lookups in `lib/geo.ts` (`geocodeNominatim`, `geocodeAddressWithCity`) are pinned to
 * `countrycodes=ph`, and their other callers (admin save, corrections, Today's address editor) want exactly that. They
 * are left alone; this is the ONE place the restriction is lifted, and only `/open-shop` calls it
 * (`locateShopAddress(q, { anywhere: true })` in `app/open-shop/city-actions.ts`, behind the same per-IP budget
 * `open_shop_geocode`).
 *
 * The same endpoint and the same 5-second timeout as `lib/geo.ts`. Differences, each on purpose:
 *   · NO `countrycodes`. The Philippines are PREFERRED, never required: `viewbox` around the archipelago with
 *     `bounded=0` is Nominatim's own "boost results in this area", and `bestPlace` (`lib/open-shop-place.ts`) puts a
 *     Philippine place first — an area (city … country) before an address.
 *   · Up to 10 matches, so that choice can be made: a city, a province or state, a region, a country, or an address.
 *   · IT SAYS WHETHER THE LOOKUP WORKED. `{ ok: false }` is an outage, a timeout or a refusal; `{ ok: true, places: [] }`
 *     is a real "nothing matched". They are shown differently, so an outage never reads as "no such place".
 *
 * Nominatim usage policy: no per-keystroke autocomplete (the field searches after a 700 ms pause or on Enter), at most
 * 1 request a second (the per-IP budget sits far below that), and a User-Agent naming the application.
 */

const NOMINATIM_SEARCH = 'https://nominatim.openstreetmap.org/search';

/** Names the application and its site, as Nominatim's usage policy asks. */
const WORLD_USER_AGENT = 'Setnayan/1.0 (+https://www.setnayan.com)';

/** The Philippines' box for `viewbox` (lon,lat,lon,lat): a ranking boost only, never a fence (`bounded=0`). */
const PH_VIEWBOX = '116.9,21.2,126.7,4.5';

export type WorldPlace = {
  /** The place's own name ("Quezon City", "California"). */
  name: string;
  /** Nominatim's word for what it is: city · town · municipality · state · province · region · country · road · … */
  addressType: string;
  latitude: number;
  longitude: number;
  /** The address ladder as Nominatim gave it (`state`, `region`, `country`, `country_code`, `ISO3166-2-lvl3`, …). */
  address: Record<string, string>;
  displayName: string;
};

export type WorldLookup = { ok: true; places: WorldPlace[] } | { ok: false };

/** Read one Nominatim `jsonv2` record; null when it has no usable point or name. Pure — its test feeds it records. */
export function readWorldPlace(raw: unknown): WorldPlace | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { lat?: unknown; lon?: unknown; name?: unknown; addresstype?: unknown; display_name?: unknown; address?: unknown };
  const lat = Number(r.lat);
  const lng = Number(r.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const displayName = typeof r.display_name === 'string' ? r.display_name.trim() : '';
  // A record with no `name` of its own (a bare address) is named by the first part of its display name.
  const name = (typeof r.name === 'string' && r.name.trim()) || displayName.split(',')[0]?.trim() || '';
  if (!name) return null;
  const address: Record<string, string> = {};
  if (r.address && typeof r.address === 'object') {
    for (const [k, v] of Object.entries(r.address as Record<string, unknown>)) if (typeof v === 'string') address[k] = v;
  }
  return {
    name,
    addressType: typeof r.addresstype === 'string' ? r.addresstype : '',
    latitude: lat,
    longitude: lng,
    address,
    displayName: displayName || name,
  };
}

/**
 * Search Nominatim worldwide for a place or an address.
 */
export async function searchWorldNominatim(
  query: string,
  opts: { limit: number },
): Promise<WorldLookup> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return { ok: true, places: [] };

  const url = new URL(NOMINATIM_SEARCH);
  url.searchParams.set('q', trimmed);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', String(opts.limit));
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('viewbox', PH_VIEWBOX);
  url.searchParams.set('bounded', '0');
  // English names, so "United States", whatever the server's default language.
  url.searchParams.set('accept-language', 'en');

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': WORLD_USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { ok: false };
    const json: unknown = await res.json();
    if (!Array.isArray(json)) return { ok: false };
    const places: WorldPlace[] = [];
    for (const raw of json) {
      const p = readWorldPlace(raw);
      if (p) places.push(p);
    }
    return { ok: true, places };
  } catch {
    return { ok: false };
  }
}

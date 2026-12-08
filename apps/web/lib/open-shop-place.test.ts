/**
 * 📍 "WHERE ARE YOU LOCATED?" — the guard (owner 8 Dec 2026; DECISION_LOG 2026-12-08, "WHERE ARE YOU LOCATED?").
 *
 * The free-text "Where are you based?" saved "quezon", "QC" and "Q.C." as three places. Step 1 is now the shipped
 * CityPin confirm flow, worldwide. What is RUN here:
 *   · which match the card asks about (Philippine places first; an area before an address) — on records the geocoder
 *     really returned on 8 Dec 2026 for "quezon", "cebu", "california" and "QC";
 *   · what that match posts (the place's name, its PSGC region, country, point; an area's full name for the card);
 *   · the city the door posts — NOTHING for typed words nobody confirmed while the lookup works; what they typed only
 *     when the lookup FAILED;
 *   · a failed lookup is not a miss, and its line says so.
 * What is READ: the wiring (CityPin posts through `locatedCity`, shows `LOOKUP_FAILED_LINE`, asks the area question).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { readWorldPlace, type WorldPlace } from './geo-world';
import { LOCATED_FAILED, LOCATED_MISS, LOOKUP_FAILED_LINE, bestPlace, locatedCity, locatedFrom, placeFullName, psgcRegionOf } from './open-shop-place';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const CITY_PIN = stripComments(readFileSync(join(WEB, 'app/open-shop/_components/city-pin.tsx'), 'utf8'));
const ACTIONS = stripComments(readFileSync(join(WEB, 'app/open-shop/city-actions.ts'), 'utf8'));

/** A geocoder record, trimmed to the fields read (values as returned on 8 Dec 2026). */
const rec = (addresstype: string, name: string, lat: string, lon: string, address: Record<string, string>, display_name: string): WorldPlace =>
  readWorldPlace({ addresstype, name, lat, lon, address, display_name })!;

const QUEZON = [
  rec('city', 'Quezon City', '14.6510546', '121.0486254', { city: 'Quezon City', state_district: 'Eastern Manila District', region: 'Metro Manila', 'ISO3166-2-lvl3': 'PH-00', country: 'Philippines', country_code: 'ph' }, 'Quezon City, Eastern Manila District, Metro Manila, Philippines'),
  rec('state', 'Quezon', '13.9', '122.0', { state: 'Quezon', region: 'Calabarzon', 'ISO3166-2-lvl3': 'PH-40', country: 'Philippines', country_code: 'ph' }, 'Quezon, Calabarzon, Philippines'),
  rec('town', 'Quezon', '7.7295754', '125.1018275', { town: 'Quezon', state: 'Bukidnon', region: 'Northern Mindanao', 'ISO3166-2-lvl3': 'PH-10', country: 'Philippines', country_code: 'ph' }, 'Quezon, Bukidnon, Northern Mindanao, 8715, Philippines'),
];
const CEBU = [
  rec('state', 'Cebu', '10.3', '123.9', { state: 'Cebu', region: 'Central Visayas', 'ISO3166-2-lvl3': 'PH-07', country: 'Philippines', country_code: 'ph' }, 'Cebu, Central Visayas, Philippines'),
  rec('city', 'Cebu City', '10.29', '123.9', { city: 'Cebu City', region: 'Central Visayas', 'ISO3166-2-lvl3': 'PH-07', country: 'Philippines', country_code: 'ph' }, 'Cebu City, Central Visayas, Philippines'),
];
// "california" — the three Philippine barangays named California come back FIRST (the PH viewbox boost), the state last.
const CALIFORNIA = [
  rec('village', 'California', '9.99', '124.2', { village: 'California', town: 'Ubay', state: 'Bohol', region: 'Central Visayas', country: 'Philippines', country_code: 'ph' }, 'California, Ubay, Bohol, Central Visayas, 6314, Philippines'),
  rec('village', 'California', '11.0', '122.8', { village: 'California', town: 'Barotac Viejo', state: 'Iloilo', region: 'Western Visayas', country: 'Philippines', country_code: 'ph' }, 'California, Barotac Viejo, Iloilo, Western Visayas, 5011, Philippines'),
  rec('hamlet', 'California', '8.0', '126.0', { hamlet: 'California', town: 'Trento', state: 'Agusan del Sur', region: 'Caraga', country: 'Philippines', country_code: 'ph' }, 'California, Trento, Agusan del Sur, Caraga, 8505, Philippines'),
  rec('state', 'California', '36.7014631', '-118.755997', { state: 'California', country: 'United States', country_code: 'us' }, 'California, United States'),
];
// "QC" read with settlements only also matches Québec; the Philippine area still comes first.
const QC = [
  rec('state', 'Québec', '52.4', '-73.5', { state: 'Québec', country: 'Canada', country_code: 'ca' }, 'Québec, Canada'),
  QUEZON[0]!,
];
const STREET = [
  rec('road', 'Banawe Street', '14.62', '121.0', { road: 'Banawe Street', city: 'Quezon City', region: 'Metro Manila', 'ISO3166-2-lvl3': 'PH-00', country: 'Philippines', country_code: 'ph' }, 'Banawe Street, Quezon City, Metro Manila, Philippines'),
];

test('1 · the card asks about the right place — Philippine areas first, an area before an address', () => {
  assert.equal(bestPlace(QUEZON)?.name, 'Quezon City');
  assert.equal(bestPlace(CEBU)?.name, 'Cebu');
  assert.equal(bestPlace(CALIFORNIA)?.address.country_code, 'us', 'a barangay named California beat the US state');
  assert.equal(bestPlace(QC)?.name, 'Quezon City', 'Québec beat Quezon City');
  assert.equal(bestPlace([])?.name, undefined);
});

test('2 · what a match posts — its name, its full name for the card, PSGC region, country, point', () => {
  const q = locatedFrom(QUEZON);
  assert.deepEqual(
    { city: q.city, area: q.area, region: q.region, country: q.country, lat: q.lat },
    { city: 'Quezon City', area: 'Quezon City, Metro Manila, Philippines', region: 'NCR', country: 'PH', lat: 14.6510546 },
  );
  const c = locatedFrom(CEBU);
  assert.deepEqual({ city: c.city, area: c.area, region: c.region }, { city: 'Cebu', area: 'Cebu, Central Visayas, Philippines', region: 'VII' });
  const ca = locatedFrom(CALIFORNIA);
  assert.deepEqual({ city: ca.city, area: ca.area, region: ca.region, country: ca.country }, { city: 'California', area: 'California, United States', region: null, country: 'US' });
  assert.ok((ca.zoom ?? 0) < (q.zoom ?? 0), 'a state is not drawn as close as a city');
  // An ADDRESS: no area question ("Is this your address?"), its city from the ladder.
  const s = locatedFrom(STREET);
  assert.equal(s.area, undefined);
  assert.equal(s.city, 'Quezon City');
  assert.equal(s.region, 'NCR');
  assert.equal(placeFullName(QUEZON[2]!), 'Quezon, Bukidnon, Northern Mindanao, Philippines');
  assert.equal(psgcRegionOf('PH-99'), null, 'an unknown code was posted as a region');
});

test('3 · a failed lookup is not a miss', () => {
  assert.deepEqual(locatedFrom(null), LOCATED_FAILED);
  assert.equal(locatedFrom(null).failed, true);
  assert.deepEqual(locatedFrom([]), LOCATED_MISS);
  assert.equal(LOCATED_MISS.failed, undefined);
  // The server action answers a refused budget or a failed lookup as FAILED, on the worldwide path.
  assert.match(ACTIONS, /if \(!\(await geocodeAllowed\(\)\)\) return LOCATED_FAILED;/);
  assert.match(ACTIONS, /return locatedFrom\(w\.ok \? w\.places : null\);/);
});

test('4 · the city the door posts — never typed words nobody confirmed while the lookup works', () => {
  const typed = 'quezon';
  // Typed, the lookup working (found or not), no yes: NOTHING posts as the city.
  assert.equal(locatedCity({ confirmed: false, city: 'Quezon City', failed: false, hasPin: true, typed }), '');
  assert.equal(locatedCity({ confirmed: false, city: '', failed: false, hasPin: false, typed }), '');
  // Confirmed: the confirmed place's canonical name.
  assert.equal(locatedCity({ confirmed: true, city: 'Quezon City', failed: false, hasPin: true, typed }), 'Quezon City');
  // The lookup FAILED and no pin is down: what they typed, so an outage never blocks the shop.
  assert.equal(locatedCity({ confirmed: false, city: '', failed: true, hasPin: false, typed: ' quezon ' }), 'quezon');
  // …but a pin down after the failure still needs its yes.
  assert.equal(locatedCity({ confirmed: false, city: 'Quezon City', failed: true, hasPin: true, typed }), '');
});

test('5 · CityPin wires it: posts through the rule, says a failure honestly, asks the area question', () => {
  assert.match(CITY_PIN, /const postedCity = locatedCity\(\{ confirmed, city, failed, hasPin: Boolean\(pin\), typed: address \}\);/);
  assert.match(CITY_PIN, /\{located && postedCity \? <input type="hidden" id="open-shop-location_city" name="location_city" autoComplete="address-level2" value=\{postedCity\} \/> : null\}/);
  // The visible boxes post nothing of their own on the door.
  assert.match(CITY_PIN, /name=\{located \? undefined : 'location_city'\}/);
  assert.match(CITY_PIN, /name=\{located \? undefined : 'hq_address'\}/);
  assert.match(CITY_PIN, /located && failed \? \([\s\S]{0,600}\{LOOKUP_FAILED_LINE\}/, 'a failed lookup is no longer said');
  assert.match(CITY_PIN, /\} else if \(located && r\.failed\) \{\s*setFailed\(true\);/);
  assert.match(CITY_PIN, /Are you located in <span data-open-shop-area="">\{areaAsk\}<\/span>\?/);
  assert.match(CITY_PIN, /locateShopAddress\(q, located \? \{ anywhere: true \} : undefined\)/);
  assert.match(LOOKUP_FAILED_LINE, /Couldn’t look that up right now/);
  assert.doesNotMatch(LOOKUP_FAILED_LINE, /no such|not found|doesn.t exist/i, 'the failure line reads as a miss');
});

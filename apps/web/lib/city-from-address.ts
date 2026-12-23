/**
 * 🏙 THE CITY IN A VENUE ADDRESS — one reading, for every page that prints one (the story's cover, Real Stories, the
 * supplier's recaps). Four files each took "the second segment from the end", which on a full Google address is the
 * province line: the first real wedding's cover read "1105 Metro Manila" for a hotel in Quezon City (Dec 2026).
 *
 * In order: a segment that ends in "City"; else, with the country taken off, the segment before the province — unless
 * that is a street or a building number, when the last segment is the town itself. Null when nothing reads as a place.
 * Pure, no imports: safe in a client component and on the server.
 */

/** "Philippines", and the same word cut short by the address field's length limit ("P", "Phil"). */
function isCountry(segment: string): boolean {
  return 'philippines'.startsWith(segment.toLowerCase().replace(/\.$/, ''));
}

const STREET = /\b(st|street|road|rd|ave|avenue|blvd|boulevard|drive|drives|dr|highway|hwy|lane|corner|cor|km|floor|bldg|building|brgy|barangay)\b\.?/i;

/** A postal code is not part of a place's name: "1105 Metro Manila" → "Metro Manila". */
const withoutPostcode = (segment: string) => segment.replace(/^\d{4}\s+|\s+\d{4}$/g, '').trim();

export function cityFromAddress(address: string | null | undefined): string | null {
  const segments = (address ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  while (segments.length > 1 && isCountry(segments[segments.length - 1]!)) segments.pop();
  const places = segments.map(withoutPostcode).filter((s) => s && !/^\d+$/.test(s));
  if (places.length < 2) return null;

  const named = places.filter((s) => /\bcity$/i.test(s));
  if (named.length > 0) return named[named.length - 1]!;

  const beforeProvince = places[places.length - 2]!;
  if (/\d/.test(beforeProvince) || STREET.test(beforeProvince)) return places[places.length - 1]!;
  return beforeProvince;
}

## 2026-12-08 · fix(open-shop): "Where are you located?" finds real places worldwide and asks you to confirm

Owner, 8 Dec 2026, on the live step 1 holding "quezon": *"this must identify cities around the world. states, region. or exact pin of their address."* Then: *"we already have this designed before. on how Where are you located instead of based."* Specs DECISION_LOG 2026-12-08, "WHERE ARE YOU LOCATED?".

- **The field:** "Where are you based?" (free text, saved as typed) became **"Where are you located?"**: the shipped `CityPin` confirm flow (10 Aug), opted in with `located`. Today's address editor (`paper-upload-place.tsx`) is unchanged.
  - Type, then wait 700 ms or press Enter. The lookup finds a city or town, a province or state, a region, a country, or an exact address, anywhere in the world (`locateShopAddress(q, { anywhere: true })` → new `lib/geo-world.ts`, under the same per-IP budget `open_shop_geocode`).
  - Philippine places come first, and an area beats an address (`bestPlace`, `lib/open-shop-place.ts`): "california" is the US state, not the three Philippine barangays with that name.
  - The field is one line until there is a place. Then the map opens under it with the pin. "Use my location" sits inside the box.
  - For an area, the card asks **"Are you located in Quezon City, Metro Manila, Philippines?"**. For an address or a dropped pin it asks "Is this your address?", as before. Then "Yes, that's right".
- **What is saved** (no migration): `location_city` is the confirmed place's name. `hq_region` (PSGC, Philippine places only), `hq_country`, `hq_latitude` and `hq_longitude` come with it. `hq_address` is saved only for an address or a pin. Words nobody confirmed are never posted.
- **Honest states:** a miss says so and opens the map for a pin. A failed or refused lookup says "Couldn't look that up right now", and the typed words are kept so the shop can still open.
- `becomeVendor` now writes `hq_region` beside the pin, checked against the canonical region table.
- Guard: `lib/open-shop-place.test.ts`. The door guards that banned `<CityPin` now pin the located flow for this field.

SPEC IMPACT: DECISION_LOG 2026-12-08 "WHERE ARE YOU LOCATED?" already records it (the controller wrote the row). No further corpus change.

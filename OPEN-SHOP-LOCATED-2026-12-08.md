# CORRECTION from the controller: "Where are you based?" becomes the existing "Where are you located?" design (8 Dec 2026)

For the cloud session "Open your shop: 'Where are you based?' finds real places". This **replaces parts of your first brief**. Read all of it before you go on.

## What the owner said after your brief went out

Verbatim: *"we already have this designed before. on how Where are you located instead of based."*

## The design he means already exists, and it ships

- **The owner's ruling, 2026-08-10:** *"once i place the map, maybe we can ask if they are located in x city and to accept."*
- **The component:** `apps/web/app/open-shop/_components/city-pin.tsx` (`CityPin`). The person types their address, the pin follows on the map, and a card asks **"Is this your address?"** with **"Yes, that's right"**. "Use my location" works, and so does a tap on the map.
- **The drawings:** in the specs corpus, `prototypes/one_door_signin_signup_shop_2026-09-22.html` (the step called "Where you are") and `prototypes/supplier_signup_in_app_2026-11-13_fable.html`.
- **It sat on this door until 1 Dec.** See the "③ Where you are" sheet in `git show 6f6043b4f8^:apps/web/app/open-shop/_components/open-shop-wizard.tsx`.
- **The server still takes everything it posts:** `apps/web/app/open-shop/actions.ts` reads `hq_latitude`, `hq_longitude`, `hq_address`, `location_confirmed` and `hq_country`.

**Build that design. Do not build a new list of matches.**

## Changes to your first brief

1. **The label** becomes **"Where are you located?"**. "Where are you based?" goes.
2. **No match list.** The field is `CityPin`'s own flow: the person types, the pin moves, the card asks, they answer Yes.
   - Extend `CityPin` with opt-in props. Do not fork it: `apps/web/app/vendor-dashboard/shop/_components/paper-upload-place.tsx` uses it too, and must not change.
3. **It searches the whole world.** It finds a city or town, a province or state, a region, a country, or an exact address.
   - Lift `countrycodes=ph` only for these open-shop lookups.
   - When a query fits several places, Philippine ones come first.
   - Nothing is limited to the Philippines.
4. **The card asks a different question for an area than for an address:**
   - **a street address or a dropped pin:** "Is this your address?", as it ships today;
   - **a city, state, region or country:** "Are you located in {place}?" (the owner's own 10 Aug words). Show the place in full, e.g. "Quezon City, Metro Manila, Philippines", then "Yes, that's right".
5. **Step 1 stays short.**
   - Until a place is found, or the person taps "Use my location", the field is one line like the other step-1 rows.
   - Once there is a place, the map opens under the field with the pin on it.
   - At 768 px and wider, the card may use the right-hand column, as the shipped `sideSlot` does.
6. **What is saved.** No migration.
   - `location_city`: the confirmed city, or the state or region name when the place is bigger than a city;
   - `hq_region` and `hq_country`: from the match;
   - `hq_latitude` and `hq_longitude`: the confirmed point;
   - `hq_address`: only for a street address or a dropped pin.
7. **Drop the "QC / Q.C. → Quezon City" requirement.** Nominatim reads "QC" as Québec. The card catches it ("Are you located in Québec, Canada?"), and the person types again.
8. **The guard tests.** These three files forbid `<CityPin` and `hq_*` on the door, from the 1 Dec ruling:
   - `every-hold-is-asked-at-the-door.test.ts`
   - `the-approved-redesign.test.ts`
   - `two-steps.test.ts`

   The owner's 8 Dec ruling brings the located flow back **for this one field**. In those files:
   - replace only those assertions, with ones that pin the new contract: step 1's location is a confirmed `CityPin` place, and the words "Where are you based?" never come back;
   - cite the specs DECISION_LOG row dated 2026-12-08 that says "WHERE ARE YOU LOCATED";
   - keep every other assertion.
9. **Everything else in your first brief stands:**
   - honest states: a miss says so and offers the pin; a failed or rate-limited lookup keeps what the person typed and lets them continue;
   - the Nominatim policy: no lookup per keystroke, only after a pause of about 700 ms or on Enter; server-side; under the per-IP budget; with the existing User-Agent;
   - no new host and no paid service;
   - a changelog fragment;
   - a guard test you break once to watch it go red, then green;
   - the PR, auto-merge armed, and your `STATUS:` comment.

**If you already built the match list,** replace it with the above in the same PR. Say in your `STATUS:` comment that you followed this correction.

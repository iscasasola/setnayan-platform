## 2026-12-01 · fix(open-shop): sign-up asks "In business since", so a new shop is no longer locked out of its own Shop page

Live fault. The basic-setup hold (`lib/basic-setup-gate.ts`) keeps an unverified shop out of Shop, a new service card, Promote and more until `businessProfileChecklist` is complete. That checklist counts "In business since" (`in_business_since_year`), but the open-shop door stopped asking it on 6 Nov. So every new shop opened held. On prod the two real outside shops both have the year empty and 0 service cards. Owner ruling 1 Dec 2026: "Ask it in signup" (specs DECISION_LOG 48fb86cf; research in `SUPPLIER_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § Step 0).

- **The door asks it.** "Check your shop" has a new required row, "In business since", after Number. Its sheet holds the same year box Your details uses. That box is now one shared piece: `app/_components/in-business-since-input.tsx`, with a range from `SINCE_FLOOR` to this year. Your details' box was 1900 to this year; it now starts at 1950, the same as the door's writer.
- **It is required both ways.** The browser holds Continue until the row is filled. `becomeVendor` refuses without it ("Add the year you started.", on step 3, under the box). The writer is unchanged (`parseInBusinessSince`, written once).
- **A venue is asked its room too** (controller, 1 Dec 2026). The same fault hit venues: "Room size & capacity" is on a venue's checklist and was never asked at signup. When the shop's main service is a venue, Check your shop now has a required "Room size" row.
  - Which services count as venues is worked out on the server, the same way `becomeVendor` does it (`venueServiceKeys`), and passed in by the page.
  - Its sheet holds the same four boxes as Your details. They are now one shared piece, `app/_components/venue-size-fields.tsx`, using the house `.input-field` style.
  - Both sides read the boxes through one parse, `lib/venue-size.ts` (`parseVenueSize`). Your details' save calls it too.
  - At signup, width and length are required ("Add your room’s width and length."). On Your details they can still be cleared.
- **Saved drafts keep it.** A reload or a Google or Apple round trip brings the typed year and room back (`lib/open-shop-draft.ts`).
- **A re-run shows it.** The page passes the shop's saved year in as the box's starting value.
- **Shops that opened before this fix** keep their Today "Your details" step, which asks the year. Executed in the new guard: the shop is held, Today and Your details stay open, and once the year is in, nothing holds.
- **Guards:**
  - `the-approved-redesign` and `a-new-shop-is-counted-for-what-it-was-asked` were flipped to require the year, citing the ruling.
  - New: `app/open-shop/every-hold-is-asked-at-the-door.test.ts`. Every checklist key that holds a page must be asked at the door: a box the wizard mounts posts it, and `becomeVendor` reads it and writes its column. There are no exceptions; the venue's room is covered too, and the guard also runs the room's parse.
- `lib/ugat/screens.generated.json` was regenerated with its own generator.
- No migration. No new server action. No email.

SPEC IMPACT: None. It builds the owner's 1 Dec ruling (DECISION_LOG 48fb86cf), which supersedes "In business since leaves the door" from 6 Nov for this one field. The venue room-size row was added at the controller's word, 1 Dec 2026.

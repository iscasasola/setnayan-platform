## 2026-12-08 · fix(pop-ups): the event dashboard's pop-ups label in normal case and tell groups by space (PR 3 of 4)

The owner, 8 Dec: "start with this one. then the rest for users, event dashboard and supplier dashboard". This is the event dashboard part (`app/dashboard/[eventId]/…`). It is stacked on PR 2, which is stacked on PR 1 (#8883).

- **Labels that name a value become the one small normal-case label (`SHEET_LABEL`)**, no longer tracked capitals:
  - Sponsors: add, edit and the invitation message.
  - Guests: add from People, add another way, quick add, a new group, the invitation message.
  - Suppliers: the date and place sheets, the pay sheet's plan, the supplier link panel's heading, the add-your-own matches, the reference code, the pay-them-directly details.
  - Seating: the phone's table card, the seat check, the arrange preview's sections, the room size sheet.
  - Studio: the colour picker's shelves, the share-a-photo sheet, the swatch search, the Mood Board row sheet, the Patiktok tag sheet.
  - Event Hub Maker: the add-a-part groups, the day poster's "From your Memories", the history sheet, the Pro parts, the Our Story moment fields (studio and themed).
  - Schedule: "Asked of suppliers".
  - Shared consts that carried the capitals are gone: `SECTION_HEAD`, `K2` (×2), `sectionHead`, `SHELF`, `CAP`.
- **Groups of 3 or fewer become a 24 px gap** (`SheetGroup`, the name kept for a screen reader):
  - Announce › "Latest".
  - A moment › "Tasks at this moment" (both forms).
  - A table › "This table" and "Add people".
  - Moving a guest › "Also".
  - Venue accents › "In the 3D room" and "For your concept and suppliers".
  - Pay › "How to pay them".
- **Marks drop the capitals:** "Default", "On show", the weekday under a date, the payment provider, the budget sheet's Agreed · Paid · Owed and its sections, the supplier search's distance labels and status line, and the compare table's Best match · Lowest · Top rated.
- **Rule 1:** Papic for many guests: the camera row explains once, through its ⓘ (`FormRowsInSheet`). "Credits each" has no ⓘ and keeps its line.
- **Rule 3:** Announce no longer draws an empty "Latest" with "Nothing announced yet". A refused read still says so.
- Guard: `a-row-in-a-pop-up-explains-once.test.ts` tests 3b and 3c.

SPEC IMPACT: None. These are the controller's look rules from PR 1, applied to more pop-ups. The ⚙ settings screens' cluster heads (`SettingsSection`'s `home-k2`, the guests and suppliers `ClusterHead`) belong to the owner-approved settings shell (13 Nov) and are left for the controller to rule on.

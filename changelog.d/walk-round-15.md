## 2026-12-31 · feat(download all): suppliers' photos are in the zips

- Memories shows the photos and clips a couple's suppliers took, but "Download all" never included them, and nothing said so. Owner, 31 Dec 2026: "Include them". They now come as their own set, "Your suppliers", after Unsorted, in a folder with each supplier's name.
- Only what Memories shows goes in: screened, consented, not hidden, and not from a supplier the couple hid. Location data is removed, as for every photo. If they cannot be read, the page says so instead of listing zips without them.
- The page counts one photo as "1 photo", and its title no longer runs into the ⓘ's name.

SPEC IMPACT: DECISION_LOG row 2026-12-31 (Download all includes suppliers' photos).

## 2027-01-01 · fix(supplier contracts): a contract names its event

- Every contract a supplier opened said "For Unknown event", on the list and on the contract's page: a supplier's own session cannot read an event. The name is now read the way the other supplier pages read it, only for contracts that belong to the shop. The walk checks it.
- Challenge photos, Production sheet, Seat plan and Cocktail hour had the same fault: their top line always said only "Their event". It now names the event, taken from the read that proves the booking.

SPEC IMPACT: None

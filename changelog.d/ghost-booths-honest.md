## 2026-12-07 · fix(seating): the 3D supplier suggestions never advertise what the couple booked, and each one has "Not needed"

The dashed "STILL NEED · Photographer" booths in the couple's 3D room are switched ON in production. Measured 7 Dec 2026 from the public bundle of the served commit (`/api/health` → `35772db`): the webpack runtime on `www.setnayan.com` lists the async chunks. The ghost-booths module is in one of them and compiles to `envFlagEnabled("true")`, so `NEXT_PUBLIC_PLAN3D_BOOTH_ADS` is on.

- **A failed read made a false claim.** The room read the couple's bookings, logged a refusal, and then used `vendorRows ?? []`. A refused read therefore drew a booth for every category the couple had ALREADY BOOKED, telling them to go and book it. With Cale-Ice's real bookings and the switch on, 7 of the 11 categories offered would be ones already booked: Photographer, Band/DJ, Host/Emcee, Photobooth, Mobile bar, Reception decor and Makeup artist. A delegate without Suppliers is worse, because RLS filters and does not refuse: they read `[]` with no error at all. And a refused prefs read reads as "on, nothing hidden", which brings back every booth the couple turned away.
- **Now:** `ghostBoothChoice` (lib/ghost-booths.ts) answers each half separately. An unread half is `null`, never a default. Suggestions exist only when both reads answered AND the viewer reads every booking (`viewerAreaLevel(viewer, 'vendors')`, the twin of the RLS rule). `null` draws no booth. The room and the seat settings ask one shared reader (`lib/ghost-booths.server.ts`, `askedOnce`), so Guests › Seats still sends each read only once.
- **"Per-booth dismissible" is built.** The owner locked it on 2026-07-08: *"ON by default, per-booth dismissible + one master toggle"*. Its two functions had been written but nothing called them. Under the "Show supplier suggestions in 3D" switch in the seat settings, each suggestion is now a chip that means "Not needed", and "Show the N you hid again" brings them back. Both go through the switch's own action (`ghost=dismiss` / `ghost=restore`), so the action budget is unchanged at 1252.
- **Three write fixes:**
  - The switch and "Not needed" now upsert. 3 of the 8 events with tables in production have no `event_floor_plan` row, and an update of no row is not an error. Pressing Off changed nothing: the switch stayed On and the room kept drawing the booths.
  - A refused read in the "Not needed" read-modify-write now stops before the write. Before, it replaced every hidden category with this one.
  - "Show again" asks the Limited Helper gate like the other two.
- **Docblocks:** the stale "Dismiss + master toggle live in the lab's HTML panel" docblock is corrected. The `handles-have-gates` baseline line for `ghost_booths_enabled` is deleted, because a reader in `lib/` now reads it.
- **Guards:**
  - `lib/ghost-booths.test.ts` has 7 new cases, including Cale-Ice's real bookings.
  - `seating/lab/_components/ghost-booths-are-honest.test.ts` is new. Sabotages seen red: the room fed `choice.suggest ?? []` · `viewerReadsBookings: true` hard-coded · the dismiss read's `throw` removed · the `ghost=dismiss` delegation removed.

Cale-Ice itself has the switch Off and Florist hidden (read 7 Dec), so its room looks the same today. Switched on, it would suggest Catering, Videographer, Cake maker and Hair stylist, each with its own "Not needed".

SPEC IMPACT: None. This builds the 2026-07-08 lock as written and changes no rule.

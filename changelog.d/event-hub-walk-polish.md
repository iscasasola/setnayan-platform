### Fixed: Event Hub walk polish before the 12 Dec day (walk #8925)

- **What to wear (L1):** the day's "What to wear" door shows only when the dress-code guide draws something, and every way the guide draws carries the `#site-dress-code` anchor, so the door always lands.
- **3D room on the day (L2):** with no room plan posted, the venue page no longer says "opens on the day" on or after the day. It says there is no 3D room and to ask the welcome desk.
- **Who an announcement is from (M1):** the hosts' own words are labelled "From the hosts", a coordinator's "From the coordinator", and a supplier's one-guest notice "For you".
- **Message the hosts (M2):** when replies are closed, the guest is no longer told to message the hosts unless there is a real way to.
- **Papic chip (M4):** a photo whose record and display copies are saved no longer reads as "Sending 1 of 1". The full-size copy still follows on Wi-Fi. The native background-send code is not touched.
- **Announce (M5):** "Sending…" / "Announcing…" now ends when the row is saved, not when the page finishes re-drawing (about 5 s earlier). Both the day-of card and the schedule sheet.
- **Everyone who will be there (M6):** the guest no longer sees their own name under "Also coming".
- **Not a fault:** M3 (auto-seat placed pending guests). The 22 Jun 2026 ruling gives pending and maybe guests held seats, so auto-seat works as designed. Skipped on the controller's word.

SPEC IMPACT: None. These are fixes to drawn pages; the 22 Jun held-seats ruling is unchanged.

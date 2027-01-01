## 2026-12-30 · fix(guest): a debut's guest pages stop speaking of a wedding

- **One venue:** an event with a single place told its guests "Ceremony & Reception", whatever the event. Only a wedding and a christening have those (`RECEPTION_IN_PROGRAM`); every other type's one venue now reads "Where". Two venues keep "Ceremony" and "Reception".
- **Everyone page:** off a wedding it said "The entourage hasn't been shared yet. Check back closer to the day." Only weddings offer entourage roles, so that list could never come. The page is now simply who is coming.
- **Lab:** `scripts/event-day-lab-stub.mjs --as <file>` walks the guest pages as another event type.

SPEC IMPACT: None.

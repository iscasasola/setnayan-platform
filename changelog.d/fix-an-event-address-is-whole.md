## 2026-12-27 · fix(pages): an address is compared whole

- The address of an event, a shop or a person is compared whole, in any capitals, everywhere it is looked up. An address that names nothing answers as it always did.
- The guests' run of show asks the same door as the event's other live blocks.
- Migration `20271415473118`: the database functions that take an event's address compare it whole too, and the 3D room and the seat search are run by the app's server only.

SPEC IMPACT: None.

### Fixed
- **Guest Event Hub: "Walk the room in 3D" is offered only when the 3D room will open.** A couple who added tables but no room plan (no `event_floor_plan` row) showed guests the door, and `/venue` answered "No 3D room for this event": `public_venue_scene` reads the seat rule through that row, while the doors asked the seat rule alone. `loadDoorwayFacts` now asks the room's second question once (`venueRoomPosted`, read beside the seat rule so the page gains no depth; a failed read offers no door). Both 3D doors need it: the Welcome's line (`resolveGuestDoorways`) and the rooms menu / find-seat link (`resolveRoomLinks`). "Find your seat" is unchanged. No migration; `/venue` itself is unchanged (a default-room fallback would mean changing the RPC).

SPEC IMPACT: None

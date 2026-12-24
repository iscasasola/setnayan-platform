### Fixed: "Hide listing" takes the shop down

- **Admin › Integrity watch › Listings:** "Hide listing" told the shop its listing came down, but wrote a column nothing public reads, so a verified shop stayed listed. It now hides the shop the way the other admin hides do. If the hide fails, the flag stays open to try again.

SPEC IMPACT: None. The button now does what it already said.

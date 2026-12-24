### Fixed: an admin button you may not press is drawn off, with the reason

- A decision outside an admin's areas (payments, refunds, prices, gifts, plans, bans, removals, receiving accounts, ID documents, team) is disabled with one short line: "Payments isn’t one of your areas. Ask the owner." or "Needs Escalated in Payments. You have Basic." Before, it looked pressable and answered only after the press. The server check is untouched and still decides; a guard reads the areas off the actions and holds every form to them.
- Booking fees says the switch "has not been recorded yet" when the database holds no value, and "could not be read just now" only when the read failed.

SPEC IMPACT: None.

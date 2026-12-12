### Fixed
- **Suppliers › My list: a supplier you added yourself opens your record again, with Share at its head**, so you can
  send (or re-send) them their link to join Setnayan and connect to your event. Since 3 Dec (#8693, "Find and My list
  replace the bench") the row went to the workspace, which has no Share, so a self-added supplier who was not booked
  could not be invited again. Guard: `a-self-added-supplier-shares-its-invite.test.ts` now proves the row reaches the
  record card.

SPEC IMPACT: None (restores DECISION_LOG 2026-10-30, "a self-added supplier gets a Share button").

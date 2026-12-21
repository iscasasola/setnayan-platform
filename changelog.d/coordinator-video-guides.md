## 2026-12-21 · feat(account-sheet): Video guides row on the coordinator's event sheet

A supplier inside a couple's event they run as coordinator now sees the same "Video guides" row (→ `/help/index.html`) in the account menu, under Billing & receipts.

- New `videoGuides` prop on `AccountSwitcher` / `SwitcherPanelBody`. The event layout sets it with the dark "Coordinating" line's own check: `coordinatorSeat && switcherData.context.hasVendor`.
- The couple's own sheet and every other event sheet are unchanged. The supplier sheet keeps the row from #9135.
- Dev lab: `/dev/avatar-sheet-lab?who=coordinator`.
- Guards in `the-supplier-sheet-order.test.ts`: the coordinator sheet draws the row; the event layout keeps the seat gate. Each seen red under sabotage, then restored.

SPEC IMPACT: None.

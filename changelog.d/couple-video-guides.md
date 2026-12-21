## 2026-12-21 · feat(account-sheet): Video guides row on every sheet but Setnayan HQ

The "Video guides" row (→ `/help/index.html`) now shows on the couple's account sheet too, so suppliers, coordinators and couples all see it, under Billing & receipts. Setnayan HQ's sheet does not (the team has its own guides).

- The coordinator-only `videoGuides` prop from #9164 is removed: the row is now drawn on `here !== 'admin'`. The event layout no longer passes it, and the dev lab's `coordinator` case is gone (the couple case shows the row).
- Guard in `the-supplier-sheet-order.test.ts`: the row is on the supplier and event sheets, under Billing, and not on HQ. Seen red both ways under sabotage, then restored.

SPEC IMPACT: None.

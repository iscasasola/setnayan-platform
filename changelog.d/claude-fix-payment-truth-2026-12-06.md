## 2026-12-06 · fix(money): one "to pay", and a logged payment waits for the supplier's confirm

Owner rulings, 6 Dec, in the controller session.

- **"To pay" is one number.** The event's Today and its Suppliers tab both read `readEventToPay` (`lib/event-to-pay.server.ts`): `resolveBudgetVisibility`, then `readBudgetLiveSummary` → `resolveEventMoney` → `stillOwed`.
  - The Suppliers tab's line now says "2 quotes in · ₱… to pay", the same figure as Today, formatted by `lib/php.ts`.
  - The second computation is deleted. It counted only the rows whose reservation fee was due.
  - A booking with anything still owed reads "to pay" on its row (`owedVendorIdsOf`). Its press opens the booking's payments.
  - A refused read says "Couldn't read what's to pay", never ₱0. A budget that is not shared shows no figure.
- **A logged payment waits for the supplier's confirm.** `paymentCounts` (`lib/paid-to-vendor.ts`) is the rule the money reader uses for Paid.
  - For a supplier on Setnayan, only a row the supplier confirmed (`vendor_confirmed_at`) counts.
  - For a supplier the host added there is nobody to confirm, so the host's log counts.
  - A refused row never counts.
  - Budget, Home, Today, the Suppliers tab and the booking now say Paid only after the confirm. Until then the host reads "Logged · waiting for <supplier> to confirm".
- **The supplier's confirm and refusal** refresh the host's event pages (`revalidatePath(routes.dashboard.detail(eventId), 'layout')`). The confirm notification's amount goes through `formatPhp`.
- **Tests:**
  - New guards: `lib/to-pay-is-one-number.test.ts` and `lib/a-logged-payment-waits-for-the-confirm.test.ts`.
  - The prod-A parity figure moves from ₱111,500 paid to ₱91,500 paid. Its one deposit to a supplier on Setnayan has no confirm stamp in the capture.

No migration: `vendor_confirmed_at` has existed since `20270202160006`.

SPEC IMPACT: The 3 Dec "SIMPLEST BUDGET" answer 2 said a payment still waiting for the supplier counts as Paid. The 6 Dec ruling replaces that: Paid only after the supplier confirms, for suppliers on Setnayan. DECISION_LOG row and budget spec to be updated by the controller.

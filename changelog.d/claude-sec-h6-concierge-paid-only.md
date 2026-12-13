## 2026-12-11 · fix(security): Setnayan AI is switched on only by a paid order

Setnayan AI activation moves out of a `'use server'` file into server-only code. `app/dashboard/(account)/profile/concierge/actions.ts` (its only export was `activateConcierge`) is deleted. The new `apps/web/lib/concierge-activation.server.ts` (`activateConciergeForPaidOrder`) is called only by the `concierge_complete` hook in `lib/sku-activation.ts`, with the service-role client. It re-reads the order and acts only when that order is paid, fulfilled or admin-waived, is for the same event, and is the `concierge_complete` product.

Migration `20271384778543_events_concierge_columns_service_role_only.sql` removes `authenticated`/`anon` UPDATE and INSERT on every `events.concierge_*` column. It also adds a guard trigger (`guard_events_concierge_columns`) that refuses a change to those columns from those roles even if a later privilege re-grant re-opens them. SELECT is unchanged. Proof: `apps/web/tests/db/setnayan-ai-is-switched-on-only-by-a-paid-order.db.test.ts`.

SPEC IMPACT: None. Access rule only; the paid activation path behaves as before.

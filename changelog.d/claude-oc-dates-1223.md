## 2026-12-23 · fix(dates): the deposit card and the couple promo banner say Manila's day

Owner decision, 23 Dec 2026: "yes to all" (the dates recommendation). Display only.

- **Deposit card** (`app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/deposit-reservation.tsx`): "First payment recorded …", "Confirmed by … on …", "Logged …" and the declined date now use `manilaDay` (`lib/manila-clock.ts`). Before, the formatter had no time zone, so it said the phone's zone, or UTC on the server's first paint.
- **Couple promo banner** (`app/_components/promo-free-window-banner.tsx`): "Free through Dec 31" is formatted in `Asia/Manila`. It was drawn on the server in UTC. The supplier banner already used Manila.
- **Unchanged:** every amount, rule, and when a promo actually ends (`ends_at`).
- **New guard:** `lib/the-deposit-and-promo-dates-are-manilas.test.ts`.
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: DECISION_LOG 2026-12-23 row (owner "yes to all").

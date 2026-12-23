## 2026-12-23 · fix(e-gifts): no "Check back soon" after the event's day

Owner decision, 23 Dec 2026: "yes to all" (the e-gifts empty-state recommendation).

- **Before the day:** unchanged words — "… haven't set up e-gifts yet. Check back soon — or visit their page in the meantime."
- **After the day** (Manila's calendar, `manilaDaysUntil` in `lib/manila-clock.ts`): "… haven't set up e-gifts. Visit their page." No "check back soon": nothing is coming.
- **The link:** on `/[slug]/pabuya`, "visit their page" is now a real link to `/[slug]`. On the Welcome page (which is their page) the words stay plain.
- **How:** `/[slug]/pabuya` reads `event_date`; `loadGiftPage` sets `afterTheDay` through the pure `giftPageAfterTheDay` (`_lib/gift-cards.ts`); `GiftPageBody` picks the words. No date, or an unreadable one, keeps the before-the-day words.
- **New guard:** `app/[slug]/pabuya/no-check-back-soon-after-the-day.test.ts` (renders both states, and the Manila-midnight edge). `lib/the-guest-wish-list-follows-the-drawing.test.ts` now expects the page's `pageHref`.
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: DECISION_LOG 2026-12-23 row (owner "yes to all").

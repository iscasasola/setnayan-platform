## 2026-12-02 · feat(discover): Discover is "everything else", and signed in it follows Appearance

Owner, 2 Dec ("Yes, approve", with all three picks; drawing `prototypes/discover_everything_else_2026-12-02/`). Discover never repeats what My Home shows:

- **No event of yours.** Events you host, help with or are invited to leave both shelves. The ids come from `readYoursEventIds` (`lib/events.ts`), the same cached read as Home's Yours list. The "Your event" card line and the `'you'` relation are retired (this retires the 2026-10-08 "include your own account there" ruling).
- **No shop of yours.** Pick 1: your shops leave the Suppliers shelf, the service cards and the Inspiration photos (`lib/discover-not-yours.ts`; the shops are the switcher list Home reads).
- **Search still finds your own events.** Pick 2: search matches your own command items, not the shelves.
- **"Open your shop" is hidden for shop owners.** Pick 3: they see nothing there, or a plain line when no other supplier has a shop yet.
- **Dark.** Signed-in `/` (only ever Discover) joins the dark-ready list exactly (`/$`); signed out it stays Light. The supplier view's light-only sky, teal, indigo, violet and white classes moved to the `info`, `success`, `mulberry` and `raised` tokens.

Guard: `lib/discover-is-everything-else.test.ts`. `lib/appearance.test.ts`, `lib/discover-events.test.ts` and `the-shop-card-wears-the-shop.test.ts` were updated to the new rule. No migration.

SPEC IMPACT: None. DECISION_LOG rows "DISCOVER IS 'EVERYTHING ELSE'; IT GETS DARK MODE" and "DISCOVER 'EVERYTHING ELSE' DRAWING APPROVED, WITH ALL THREE PICKS" (9d4a6af6) already record it.

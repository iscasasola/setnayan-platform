## 2026-12-23 · fix(guests): opening Guests straight on Seats or March no longer throws the page away

Admin › Problems: a page crash on the guest list, 35 times in 17 days (React #418).

- **Cause:** Seats and March stream in their own Suspense boundary. When one arrived after the Guests screen had mounted, it was handed the screen's seats (thumb row, tools, counts) in its hydration pass and drew portals the server never sent. React threw the server's page away and drew it again.
- **Fix:** `useGuestsLens` hands a maker no seat while its boundary hydrates (`useHydrated`). A maker opened by a tap still gets its seats in its first render.
- **Proof:** the live page, 28 side-by-side loads with only this hook swapped. When the timing happened: 3 of 3 crashed before, 0 of 7 after.
- 🔒 `app/dashboard/[eventId]/guests/a-maker-waits-for-its-seats.test.ts`

SPEC IMPACT: None

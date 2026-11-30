## 2026-12-01 · feat(papic): a guest's purchase is their own credits, and the Add credits sheet is redrawn

Owner, 1 Dec 2026, on the guest camera: *"when they are guests, they can always buy"* · *"but what they buy is only for their own credits."* He approved the Fable drawing ("ok") and answered both open questions: *"yes a, expire with the event."*

- **Their own credits by default.** A guest buys from the one live PAPIC_GUEST ladder. Unless they pick "Everyone here", the pack lands on their own camera, which spends it first; nobody else can spend it.
  - `resolveGuestRung` takes a `buy_for` choice. Only the exact word `everyone` makes a `pool_topup`; anything else is `one_reload`.
  - On approval, `grantPapicPassPoints` checks `papic_guest_orders.purchase_kind`. A `one_reload` order goes to the guest's camera through `papic_grant_camera_points`, not into the shared pool. If that read fails, it grants nothing.
- **(a) Guests may give to everyone.** The sheet's "For" dropdown offers "Just me" or "Everyone here".
- **(b) Unused own credits expire with the event.** This is the existing event-scoped rule, so no code changed.
- **The sheet**, per the approved drawing:
  - the guest's balance on top;
  - three tiles showing credits and price only;
  - one main button;
  - the wait as one line;
  - sign-in folded into the main button. It returns to the camera with the sheet open.
  - states drawn: choosing, pressed, waiting for the check, done (shown once per order on this phone), and error.
- **Removed:** the intro paragraph, the grey wait box, the section headings, the "% off" text and the §7b "give the unused back" button. The release action and its RPC stay; only its UI is gone.
- **Guards updated to the new copy:** urgency, release-UI, buy-ladder and description tests.

SPEC IMPACT: DECISION_LOG row 2026-12-01 "A GUEST'S PAPIC PURCHASE IS THEIR OWN CREDITS" (specs `fc9df6af`). It partly reverses 2026-09-16 "nothing is dedicated", for guest purchases only.

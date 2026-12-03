## 2026-12-03 · feat(gown-maker): the way into the Gown Maker, and a shop's gown design shared as a QR

Built to the owner-approved drawing `prototypes/gown_maker_way_in_2026-12-03/` (3 Dec, "Approve all four"). Until now a bride could not reach the Gown Maker: it mounted only in the admin preview and the dev lab, and `op:'open'` had no caller.

- **Her way in (A).** The Cake Maker's doors, for an attire shop: her ＋ › "Design a gown" tile and the shop's ＋ › For your service › "Ask for a gown design", which posts the "Design your gown with us" card. The Gown Maker rises full screen, reads the shop through `op:'open'` (Ghost while it reads, "Couldn't open the Gown Maker" with Try again on a refusal), measurements first with a one-time "Nothing reaches the shop until you press Send" note, and Send posts one design card with a "Sent to …" toast. Her card gains **Open in Gown Maker** to change and send again.
- **No estimate on the gown card (question 1).** Neither face of the card, nor the message it is drawn from, shows a peso amount; the shop prices the design in the chat with Make a quote (still prefilled). Her read of the design no longer carries the estimate.
- **Share a design (B, questions 2 and 4).** Attire Maker › Looks › Share a design: one of the shop's saved looks, the event, and Shortlist or Booked. Shortlist draws the shop's shipped Shortlist QR with `?look=`; Booked opens the shipped Booked QR form with the look attached, and the code it issues carries it. No `.gown.json` upload, no "price shown", no new table: the look is the shop's own row, re-checked at every read and scan. Supersedes #8387.
- **She scans (C, question 3).** Both landings name the design; the Shortlist landing's event list is now one dropdown, and a signed-out scan of a shared look starts her plan with no account when the account-less start is on (her email is asked at Send). The claim posts the look once in that chat as a "Gown design for you · From the shop" card and lands her there; Open in Gown Maker starts her own copy, measurements first.

Guard: `app/_components/gown-maker/the-gown-maker-has-a-way-in.test.ts`.

SPEC IMPACT: None — the drawing, its four answers and the DECISION_LOG row (2026-12-03) are already in the corpus.

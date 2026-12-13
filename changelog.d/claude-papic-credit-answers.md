## 2026-12-08 · fix(seo): public answers say the host controls Papic credits and what works with no signal

Google's AI Overview listed two "weaknesses" that our own answers caused by leaving things out. First: "one or two guests can burn through hundreds of credits in minutes" (we only ever said "one pot for the whole event"). Second: "venues with poor reception will stall the experience". Copy only; no new page and no product change.

- **`PAPIC_CREDIT_CONTROL_LINE`** (`lib/papic-guest-allotments.ts`): "You decide how the credits are shared. Turn on Credits per guest and each guest can use up to an equal share, or give someone their own number. You can also stop one guest shooting."
  - It says "can use up to", never "gets": the share is a limit, not a reservation, and the switch is off until the host turns it on.
  - It is printed by /help (`how-papic-works`, `share-wedding-photos-with-guests-automatically`), llms.txt's Papic line, and a new AI answer, `papic-credit-share`.
- **`VENUE_NO_SIGNAL_ANSWER`** (`lib/offline-copies.ts`): the /help no-signal answer now also says the check-in desk keeps the list on the phone and sends scans later.
  - That is the shipped EV3 queue (`lib/offline/checkin-queue.ts`) and the same fact as /help/check-in-without-signal. The old note "deliberately not claimed: door check-in works offline" had gone stale.
  - The same string is the new AI answer `venue-no-signal`, so it reaches llms.txt. It is not on the /features FAQ, which already answers the photo half.
- **Guard:** `lib/public-help-says-what-is-true.test.ts` checks that /help, the AI answers and llms.txt print both lines. It also pins each clause to its code: the "Credits per guest" switch, "Stop … shooting" in Memories, and the desk's offline queue. Seen red against main's copy.

SPEC IMPACT: None. These are answers about controls that are already live.

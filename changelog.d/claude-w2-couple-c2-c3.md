## 2026-11-29 · fix(couple): one booked set, each count names its unit, and Papic says credits (C2 · C3)

**C2: booked is one set.** The eight copies the 27 Nov walkthrough named now read `lib/booked-status.ts`
(`BOOKED_EVENT_VENDOR_STATUSES` · `isBookedStatus`):
- `coordinator-trade` `BOOKED_EVENT_VENDOR_STATUSES` / `isBookedEventVendorStatus`
- `booked-by-payment` `BOOKED`
- `vendors` `BOOKED_VENDOR_STATUSES`
- `event-deletion-gate` `BOOKED_VENDOR_STATUSES`
- `vendor-activity` `FINALIZED_STATUSES`
- `answers-desk` `BOOKED_FOR_COMPLETION`
- `events` `CONFIRMED_VENDOR_STATUSES`
- `suppliers-build` `buildMoneyOf` `LOCKED`

Their old names stay as re-exports, so no caller changes. The owner ruled to keep both counts and name the unit.
Home now says "N of M categories booked" (`bookedCategoryTally`), and the schedule tile keeps "N suppliers without a
time" (`oweTimes`). The old dashboard badge's non-wedding line said "vendors booked" and now says "suppliers booked".
The new guard `lib/booked-is-one-set.test.ts` fails on any new hand-typed copy of the four statuses. It holds the 35
copies outside this scope in a list that can only shrink.

**C3: the Papic unit is "credits".** Event services now says "N credits left", "After this: N credits", "3,000 more
credits" and "Credits left: couldn't read". So does Today's Event services line (`eventServicesTodayLine`). The
Maker's camera drawing no longer hand-types "150 credits left": `CameraFace` takes the count as `creditsLeft`. The
Maker reads no Papic pool yet, so the chip says "Credits left" with no number. The word is held by
`lib/event-services-says-credits.test.ts`.

SPEC IMPACT: None. The owner ruled C2 (name the unit) and C3 (the 22 Sep "credits" ruling wins over the 23 Nov Event
services drawing) on 29 Nov. The controller writes those DECISION_LOG rows (list §2). Fable should update the
Event services drawing from "photos" to "credits".

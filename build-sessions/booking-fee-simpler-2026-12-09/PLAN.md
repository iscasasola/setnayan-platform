# A simpler booking fee: drawing and plan

> Fable, 9 Dec 2026. A drawing and a plan. No product code, no price change, no migration.
> The drawing is [`index.html`](index.html) (three views: Proposed · Now · Notes and questions; script-free).
> Code was read from a worktree of `origin/main` at `55ca68554b`. Rulings were read from the specs corpus
> `DECISION_LOG.md` at its `origin/main`.
> **No amount or rate is typed in this folder** (house rule). Where a figure matters, the file names its home.
>
> **APPROVED.** Owner, 9 Dec 2026 ~22:35 PH, verbatim: *"Approve all nine"*: every recommendation in § 5 stands as written
> (rate kept; the minimum becomes an admin setting; the supplier pays; the fee is created at the yes; Maya first and the yes lands
> on the pay page with "Pay later"; a paid fee on a booking that falls through carries to the shop's next fee; a verified shop's own
> booking is always free; bookings lift the card first, then trust; recent and coming bookings over an admin-set window).
> Specs DECISION_LOG `cb0e43d2`. Then, ~22:40, verbatim: *"Yes, both"*: (a) the fee is due **7 days after the couple's first
> payment is confirmed**; (b) **while any fee is overdue, the shop cannot say yes to a new booking** until it is paid, refused
> server-side in the yes path (existing bookings unchanged). Specs DECISION_LOG `d6c0c64f`. Build PRs: #8951, #8955, #8956, #8957 (open).

The owner asked: is our booking fee the simplest it can be, and is it worth enough to a supplier that they book
inside Setnayan instead of outside? What does a supplier unlock by paying it?

## 0 · The short answer

| Question | Answer |
|---|---|
| Is it the simplest it can be? | **No.** Five presses on four of our screens before a payment page opens (Maya on). The bill page still explains the backup route. The rule has two schedules and eight ways to be free. |
| Is it worth it to a supplier? | **The real parts are never shown where they decide.** Paying opens the full event, the day-of screen, the crew's passes, the Papic camera and the event's album; the booking brings a review that moves the stars. All live. At the yes the fee reads only as a cost; on a locked event it reads as a toll. |
| The weak point | **Timing, not the rate.** The fee is due at the supplier's yes, before the couple has paid them anything, and the couple is told nothing until it is paid. Two owner rulings disagree on this (owner question 4). |
| Evidence so far | Production holds **no paid fee**: two charges, both free. Nothing yet says the rate is wrong or right. |

## 1 · What exists (RULE 0)

**Exists:** the whole fee system, shipped and on. **Missing:** a statement of what the booking gets the supplier,
at the moment they decide. **Delta:** shorten the path to the pay page, cut the words, add one panel. No new
table, no new page, no new primitive.

Open PRs checked (`gh pr list --state open`): none touches the booking fee. PR 8900 touches supplier payment
settings only.

| Part | What it is today | Home (greppable) |
|---|---|---|
| Rate | Verified shop: a head rate on a first band, a lower rate above, a minimum, a most-it-can-be. Unverified shop: the head rate on the whole booking, same minimum and top. Four numbers are admin settings (`/admin/pricing`); the minimum is fixed in code. | `bookingFeePhp`, `unverifiedBookingFeePhp`, `bookingFeePhpFor`, `BOOKING_FEE` in `apps/web/lib/booking-fee.ts`; `getBookingFeeSchedule` in `lib/booking-fee-settings.server.ts`; SQL twins `booking_fee_centavos`, `booking_fee_flat_centavos`; version `BOOKING_FEE_SCHEDULE_VERSION` |
| When it is made | At the supplier's yes. Four more doors make it: a claimed Locked QR, the first payment confirmed, a catch-up sweep, the couple's approve of a supplier they added. One live charge per booking. | `mintBookingFeeForBooking`, `BookingFeeMintDoor` in `lib/booking-fee-mint.server.ts`; caller `vendorAgreeToLock` in `app/vendor-dashboard/clients/[eventId]/actions.ts`; collector `collectBookingFeeAtLock`; held by `lib/booking-fee-single-trigger.test.ts` |
| Whether it is free | Eight reasons, tried in order: test run · a client the supplier brought · a launch place already held · a place frozen free before 20 Nov · a zero total · a free-fee window · Setnayan's every-Nth fee · a free booking fee ticket. All but the two already-granted ones need a "For you" event. | `decideLockFee`, `LockFeeReason` in `lib/booking-fee-lock.ts`; SQL `booking_fee_open_lock_charge`; who brought whom: `booking_fee_attribution_for`, `bookingFeeAttributionFromFacts`, `SOURCED_INQUIRY_SOURCES` in `lib/booking-fee-gate.ts` |
| Test-run waiver | Every couple on the event and the shop's owner are test accounts (or the owner's own account). Free at the yes. One real account and it bills. | `isTestRunBooking` in `lib/booking-fee-test-run.ts`; SQL `booking_fee_is_test_run`; cases `TEST_RUN_CASES` |
| How it is paid | On the one pay page. Maya Checkout when the switch is on: Maya answers, nobody approves by hand. Maya off: a QR that carries the amount, a screenshot, an admin's Approve. | `app/pay/[reference]/page.tsx` (`mayaOpen`), `MayaPayStage`, `PayPanel`, `PAY_STAGES` in `lib/pay-stages.ts`; switch `platform_settings.maya_checkout_enabled`; settle: the `vendor_booking_fee__` arm in `lib/sku-activation.ts`, `settleBookingFeeCharge` |
| The fee gate | Three stages for one shop on one event: `quoting` · `booked_fee_due` · `unlocked`. Paid or free both unlock. A failed read unlocks. Chat, the booking's money page and the fee screen are always open. | `resolveEventFeeGate`, `resolveFeeEnforcement`, `eventFeeBlocksAction` in `lib/vendor-event-fee-access.server.ts`; `resolveEventAccessStage`, `STAGE_THREE_ONLY_BRIEF_FIELDS`, `ALWAYS_OPEN_SURFACES` in `lib/event-access-stage.ts`; SQL `vendor_event_fee_gate_stage`; switch `platform_settings.fee_unlocks_event_enforced` |
| The words | Before the yes, on the bill, due and overdue, free. | `bookingFeeForecast`, `feeDueCopy`, `waivedFeeCopy`, `bookingFeeNoticeCopy` in `lib/booking-fee-disclosure.ts`; `lib/booking-fee-who-words.ts`; after the yes: `AGREE.ok` in `lib/lock-answer-notice.ts`; the lock: `feeLockCopy` |
| A price rise | A top-up, held until the event day, then due. | `lib/booking-fee-top-up.ts`, charge kind `TOP_UP_CHARGE_KIND` |
| A dispute | Unpaid fees only; the first is accepted on the spot. | `lib/booking-fee-dispute.ts`, `bookingFeeDispute` |

### Every place the fee is seen

| Who | Where | Piece |
|---|---|---|
| Supplier | Quote builder, chat quote card | `BookingFeeNotice` in `ProposalMaker`, `SendProposalCard` |
| Supplier | The yes (chat and customer's card) | `LockAnswerForms`, `BookingAskPanel`, `agree-gift-picker.tsx` |
| Supplier | Today, the customer's page, Customers › Money | `BookingFeeBills`, `BookingFeeBillRow`, `WaivedFeeRows` |
| Supplier | Booking fees (the list) and one bill | `booking-fees-body.tsx`, `BookingFeeBody` |
| Supplier | A locked event | `EventLockedByFee`, `EventLockedPage` |
| Supplier | A price rise, the chat pin, account billing | `top-up-settle-sheet.tsx`, `lib/chat-pin-facts.ts`, `supplier-billing-sections.tsx` |
| Supplier | Email and notices | `order_quoted`, `booking_fee_waived`, `fee_dispute_opened`, `fee_dispute_answered` |
| Host | Nowhere. An unpaid fee shows only as "Your supplier has not finished confirming this booking yet". | `COUPLE_MONEY_NOT_YET`; `lib/the-couple-sees-booked-when-settled.test.ts`; fee orders hidden by `COUPLE_ORDERS_HIDE_VENDOR_FILTER` |
| Public | For Suppliers, the terms, the plan sheet when opening a shop | `supplier-front-page.tsx`, `BookingFeeLine`, `FEE_FREE_CHIP` |
| Admin | Fees owed, the payments desk, Pricing, the launch offer, disputes, switches | `app/admin/booking-fees`, `admin/payments`, `booking-fee-form.tsx`, `admin/switches` |

## 2 · What a supplier booked here gets that an outside booking does not

From the code, not from docs. "Fee" means it waits for the fee to be paid or free; "booked" means the booking
alone opens it. The fee lock is on in production, so "fee" rows are enforced today.

| What | Opens on | State | Where |
|---|---|---|---|
| The couple is told "confirmed" | fee | Shipped | `tellCoupleTheBookingIsConfirmed`; held back while `feeBilledUnpaid` |
| Exact venue and address, day-of timeline, seat plan, meal counts, monogram | fee | Shipped | `STAGE_THREE_ONLY_BRIEF_FIELDS`; SQL inside `get_vendor_event_brief` |
| Floor plan, caterer's production sheet, crew meals, who to count | fee, by trade | Shipped | `get_vendor_seat_plan`, `get_vendor_catering_metrics`, `get_vendor_crew_meals`, `readVendorHeadcountRule` |
| Mood board, cocktail area, song desk, the schedule file | fee, some by trade | Shipped | `clients/[eventId]/mood-board`, `cocktail`, `showSongs`, `calendar.ics` |
| Ask the host for access, suggest changes | fee | Shipped | `eventFeeBlocksAction` in `app/_actions/change-request-actions.ts` |
| The day-of screen | fee | Shipped | `app/vendor-dashboard/on-the-day/live/[eventId]` |
| The date held on the calendar | fee | Shipped | `vendor_hold_date_on_fee_settled` |
| "Your booking" card, the other booked suppliers, forms to the couple, schedule-change notices | booked | Shipped | `YourBookingCard`, `vendor_roster`, `lib/vendor-forms-on-booking.server.ts` |
| Mark complete, then the couple's review | booked | Shipped | `VendorCompletionCard`, `shop-review-door.ts` |
| The review moves the stars; events done; medals | booked, found on Setnayan | Shipped | `fetchTrustedReviewStats`, `vendor_event_proof_route`, `service_card_records` |
| "Trusted by" with the event's other suppliers | both booked here, completed | Shipped | `vendor_served_together_rows` |
| A lift in Find | same | Shipped; `trust_search_step` is set in production | `compareTrust` in `lib/trust-rank.ts` |
| The coordinator's seat on the host's side | booked, coordinators | Shipped | `openTheCoordinatorsSeatForBooking` |
| The supplier's own Papic camera on the day | fee, then the plan | **Live.** Privacy control `vendor_papic_capture` active in production since 23 Oct; PR 8930 keeps it open to the end of the day | `isVendorPapicCaptureEnabled`, `on-the-day/live/[eventId]/papic/page.tsx`, `eventCaptureRule` in `TIER_CAPS` |
| Crew passes: the team joins by QR and sees this event only | fee (the shop's) | Live; a crew phone signs in first (`crewPassAnonEnabled` is a switch still off) | `app/join/crew/[token]/page.tsx`, `CREW_STATUS_WORDS.locked` |
| The couple's answers to the shop's forms; the event's files | fee | Live | `answersOpen={ctx.feeUnlocked}` in `_pages/forms.tsx`; `event-files-board.tsx` |
| The event's private album in the portfolio ("All your events") | fee; adding needs credits from a **paid** fee | Live for a paid fee. Ruled free 24 Nov; not built | `PortfolioAlbumSection`, `api/vendor/papic-portfolio-import`, `lib/portfolio-groups.ts`, `lib/vendor-papic-portfolio-album.ts` |
| An album photo on the public shop page | the album, then the guests' notice | Live | `putAlbumPhotoOnMyPage`, `supplier_page_photo_notices`, `SUPPLIER_PAGE_NOTICE_DAYS` |
| The album shared into the couple's story | the album, then the plan (Plus, Pro, Ultra) | Live | `AlbumShareSwitch`, `vendor_event_album_shares`, `readUltraAlbums` (`isPaidSize`, checked at read time) |
| Named and linked in the couple's story; a fuller card | the couple's supplier list; the card by plan. **Not the fee** | Live | `readStorySupplierCards`, `storySupplierTap` in `lib/story-suppliers.ts`, `story-suppliers.tsx` |
| The shop's media in the couple's editorial | fee, first pick, job confirmed | Live | `clients/[eventId]/editorial-media`, `getEditorialEligibility` |
| Photo challenges | fee, a sponsorship | Not confirmed on | `NEXT_PUBLIC_PAPIC_GAMES_V1`: the repo says kept off; the Vercel setting was not read |
| Booth Studio | booked | Not confirmed on | `NEXT_PUBLIC_BOOTH_STUDIO_ENABLED`: not set on 18 Sep by the changelog; not read again |
| Credits from a paid fee | fee paid | Still written in code; they meter the album. Retired by the 24 Nov ruling; not built. Production holds no grant | `grantVendorPapicCreditsForBookingFee`, `fetchVendorPapicPortfolioCredits` |
| While a price rise is unpaid past the event day | | Live: that event's album is greyed, and its photos and review stay off the public shop page | `unlisted` in `lib/portfolio-groups.ts`; `readOverdueTopUpEventIds` in `app/v/[slug]/page.tsx` |

**Read honestly:**

- Hosts pay suppliers directly, so "booking inside" is one press: the supplier's yes. Everything above hangs on it.
- Much of what the fee opens is information the couple could also tell the supplier in chat, which stays open at
  every stage. The parts a supplier cannot get any other way are the review that counts, the record, "Trusted by",
  the lift in Find, the live numbers, the day-of screen and the couple's own "confirmed".
- A booking a supplier brings is free and keeps every tool. It gives up the star-moving review unless the event had
  enough real guests (`proof_real_guests_min`).
- Beside the fee, every booking needs at least one gift for the couple, bought by the supplier (ruled 20 Nov). A
  supplier with no gift in stock is refused at the yes and sent to the gift store first (`lib/agree-gifts.server.ts`).

## 3 · The flow today, counted

Maya on, as in production. Read from code, not walked.

| # | Screen | Press | Piece |
|---|---|---|---|
| before | Chat | Send quote (the fee is first shown here) | `ProposalMaker`, `BookingFeeNotice` |
| 1 | Customer's card or chat | **Agree to this booking** | `LockAnswerForms`, `BookingAskPanel` |
| 2 | Same card, a note | **Pay the booking fee** (opens the list) | `AGREE.ok`, `PAY_THE_FEE_HREF` |
| 3 | Booking fees (list) | **the Due row** | `booking-fees-body.tsx` |
| 4 | One bill | **Send your payment** | `BookingFeeBody` |
| 5 | Pay page | **Pay** (opens Maya) | `MayaPayStage` |
| Maya | Maya's page | theirs | |
| done | Pay page, paid | | settle arm in `lib/sku-activation.ts` |

**5 presses, 4 Setnayan screens, 0 typed fields.** Maya off: presses 1 to 4, then Continue, Upload Payment
Receipt, the screenshot, I've sent the payment: **8 presses**, then an admin's Approve, up to 24 hours.

The words at press 1 are one paragraph from `bookingFeeForecast`: the amount, the share, where the booking stands
in the shop's count, the whole rule, the total, and the route ("by QR or transfer", which is the backup route).

## 4 · The simpler flow

| # | Screen | Press |
|---|---|---|
| 1 | Customer's card (drawing A) | **Agree to this booking** |
| 2 | Pay page, reached from the yes (drawing C) | **Pay** (opens Maya) |
| Maya | Maya's page | theirs |
| done | Pay page, paid (drawing D) | one door: Open the event |

**2 presses, 2 Setnayan screens, 0 typed fields.** Maya off: Agree, Continue, Upload Payment Receipt, the
screenshot, I've sent the payment: 5 presses (the three steps ruled 20 Sep stay).

| | |
|---|---|
| Changes | The yes lands on the pay page (owner question 5). |
| Changes | Every "Pay" for one fee opens that fee's pay page, not the list. |
| Changes | The fee line at the yes is one sentence: the amount, when, who never pays. The rule moves behind ⓘ. |
| Changes | Words follow the route that is on. With Maya on, nothing says transfer note, screenshot or 24 hours. |
| Changes | The locked event says what is left and lists what opens (drawing E), not "Pay to unlock". |
| Adds | One panel, "What booking here gets you" (drawing B), on the owner's seven points: a row on the card that opens the shared `Sheet`; open beside the card on a computer. |
| Removes | The stop at the list and the bill page on the way to paying. Both stay as the record, reached from Money and the receipt. |
| Removes | "Payment instructions" on the bill page while Maya is on. |
| Keeps | The rate, the minimum, who pays, all eight free reasons, the top-up, the dispute, the lock, the admin desk, the backup route. The host still never sees the fee. |

### The panel: the owner's seven points, only what is live

Third pass, 9 Dec. The owner's ruling of 20 Sep is kept word for word at the top of `apps/web/lib/event-access-stage.ts`:
"when they pay the booking fee, that is when we unlock the rest of the controls for that event", then seven points.
The panel is those seven points, in his order and words. Under each title it says what opens today, traced from the
callers of `resolveEventFeeGate`, `eventFeeBlocksAction` and the SQL twin `vendor_event_fee_gate_stage`. The lock is
on in production. A free fee opens what a paid one does, with one exception under point 5.

| His point | What opens today (live) | Where it lives |
|---|---|---|
| 1 · "the access to full details and actual updates of the event" | Exact venue and address, the day's timeline, dietary notes, the seat plan, the monogram. The trade's pages: floor plan, production sheet and crew meals, mood board, cocktail area. Guest numbers as they change. On the customer's page: files, schedule and its calendar file, script, song list, role names, the report. | `STAGE_THREE_ONLY_BRIEF_FIELDS`, sealed in `get_vendor_event_brief`; `clients/[eventId]/seat-plan`, `production-sheet`, `mood-board`, `cocktail` (each returns `EventLockedPage`); `readVendorHeadcountRule` |
| 2 · "the request to access features" | Ask the host to open parts of their event (the areas in `DELEGATE_AREAS`). Suggest changes. Needs a verified shop. | `askHostForAccess` in `floor-command/access-actions.ts` (`eventFeeBlocksAction`, `shopPlusGate`); `app/_actions/change-request-actions.ts` |
| 3 · "their papic service for that event" | The supplier's own Papic camera on the day and the look-back. The plan sets how many photos and whether video. Privacy control `vendor_papic_capture` active in production since 23 Oct; PR 8930 keeps it open to the end of the day. | `on-the-day/live/[eventId]/papic/page.tsx` ("Gated WHOLE"); `eventCaptureRule` in `TIER_CAPS` |
| 4 · "the event hub access" | The day-of screen: run of show, headcount, the trade's tools (song desk, stage script, floor command, shot list and more), every button on it, and the crew's QR passes. Opens on the event's clock. A crew phone signs in first. | `on-the-day/live/[eventId]/page.tsx`; `lib/vendor-dayof-modules.ts`; `specialization-registry.tsx`; `on-the-day/actions.ts`; `shot-list-actions.ts`; `app/join/crew/[token]/page.tsx` |
| 5 · "the portfolio for that event" | The event's photos are listed in the portfolio (before: "Unlisted until your booking fee is settled"). The private album: add finished photos and videos. An album photo on the public shop page after a notice to the guests. | `event-files-board.tsx` (`data-hub-fee-hold`); `PortfolioAlbumSection`; `api/vendor/papic-portfolio-import`; `lib/portfolio-groups.ts`; `putAlbumPhotoOnMyPage` |
| 6 · "the being part of the story for that event" | Share the album into the couple's story (Plus, Pro, Ultra). Add the shop's media to the couple's editorial (their first pick, once the job is confirmed). | `AlbumShareSwitch`, `readUltraAlbums`; `clients/[eventId]/editorial-media`, `getEditorialEligibility` |
| 7 · "whatever functions should only work after the booking fee" | The couple is told the booking is confirmed. The date is held. The couple's answers to the shop's forms open. The completion card. | `tellCoupleTheBookingIsConfirmed`; `vendor_hold_date_on_fee_settled`; `answersOpen={ctx.feeUnlocked}` in `_pages/forms.tsx` |
| With the booking itself, no fee | A review that moves the stars; events done, medals, "Trusted by". | `fetchTrustedReviewStats`, `service_card_records`, `vendor_served_together_rows` |

The words on the panel (seven rows, then one short group):

1. **Full details and live updates.** Exact venue, the day's timeline, the seat plan, dietary notes. Your trade's pages. Guest numbers as they change.
2. **Requests to access features.** Ask the host to open parts of their event to you. Suggest changes.
3. **Your Papic service for this event.** Your camera on the day. Your plan sets how much you shoot. (By plan)
4. **Event Hub access.** Your day-of screen and your trade's tools. Your crew joins by QR.
5. **The portfolio for this event.** Its photos count in your portfolio. Add your finished work. Put photos on your shop page.
6. **Being part of their story.** Your album and your work, in the couple's story. (By plan)
7. **Everything else that waits for the fee.** Your couple hears "confirmed". Your date is held. Their answers to your forms open.

With the booking itself: **A review that counts** · **The event joins your record**.

**Three things the owner or controller should know:**

- **Credits from the fee are live in code and retired by ruling.** An approved, paid fee still writes portfolio
  credits for that shop and event (`grantVendorPapicCreditsForBookingFee`; the share and the top are
  `VENDOR_PAPIC_PHP_PER_CREDIT` and `VENDOR_PAPIC_FEE_CREDITS_CAP`). A free fee writes none. The album spends them
  (`fetchVendorPapicPortfolioCredits`). Production holds no grant, because no fee has been paid. The DECISION_LOG row
  of 24 Nov is about this very pool, not the couples' credits: "The supplier's private portfolio album is free; its
  credit pool retires … Nothing grants credits any more (the booking-fee approval and pack activation in
  `lib/sku-activation.ts`)". That ruling is not built. So the panel names the album, not credits.
- **Point 5 today: a free booking opens the album and can add nothing.** No credits, and the pack
  (`vendor_papic_portfolio_pack`) is off in production. Build the 24 Nov ruling, or keep "Add your finished work"
  off the panel on a free booking.
- **Point 6 has a gap: being named in the story does not wait for the fee.** The story lists every supplier on the
  couple's list, with a link and (Plus, Pro, Ultra) a fuller card, paid fee or not (`supplierRows` in
  `app/[slug]/_components/editorial/data.ts`; `readStorySupplierCards`). Only the shop's own part (the album, the
  editorial media) is behind the fee.

Left out on purpose: the lift in Find (it would read as a promise about rank); photo challenges and Booth Studio (not
confirmed on in production). The closing line is the shipped free rule, `FEE_FREE_RULE`, word for word.

## 4b · Every booking you register lifts your card (new owner direction, 9 Dec)

Owner: "the more bookings they get, the more visible their service cards — bookings, NOT booking fees — so they keep
registering ALL their bookings with us." Drawn in `index.html`, Proposed § 6 (frames G, H, I). Its own build, after
the fee flow; it needs one migration.

### Today (controller's map of 9 Dec, and my read of the three lists)

| Where | What decides the order | Bookings | Home |
|---|---|---|---|
| Find | The pool is the shops with the most reviews; inside it, trust | Not read | `readFindGrid` in `lib/find-grid.server.ts` |
| Category search | Relationship, fit, trust, ads, reviews, rating | Not read | `app/dashboard/[eventId]/vendors/_actions/category-search.ts` |
| Explore | A picked sort, else a score | A small part of the score, with a low top | `MarketplaceView`; `computePlatformHealthScore` in `lib/vendor-activity.ts` |
| Badges | Shown on the card | Shown, never a sort key | |
| "Add a booking from outside" | A private calendar block | Counts for nothing, opens nothing | `importExternalClient` in `app/vendor-dashboard/calendar/actions.ts`, RPC `import_external_client` |

### a · A registered booking becomes a real key

- **One fact, one reader.** "Counted bookings" per shop and per service card, built the way trust was
  (`lib/trust-rank.ts`, `fetchTrustSearchSteps`, `shop_trust_counts`): the database counts, turns the count into a
  step, and each list uses the step as one more key in its sort chain. No weight in code. The strength is one admin
  number in `platform_settings`, blank until the owner sets it (as `trust_search_step` is).
- **Find:** the pool is cut by counted bookings, then reviews; inside it, bookings, then trust.
- **Category search:** relationship, fit, counted bookings, trust, ads, reviews, rating.
- **Explore:** the default order gains counted bookings as a key beside trust. A sort the person picked stays theirs.
- **Cards:** a card's own counted bookings can order the cards in a category grid (`fetchMarketCategoryCards`).

**Anti-gaming rules (all seven hold, or the booking does not count):**

1. **The couple confirms it.** The event's host said yes on their own account: their lock, their claim of a Locked
   QR, or their approve of a supplier they added (`BOOKED_EVENT_VENDOR_STATUSES`). A supplier cannot type a booking
   into the count.
2. **Arm's length, by the shipped rule.** It passes `vendor_event_proof_route`: not the shop's own event, team or test
   account (`vendor_booking_is_arms_length`), and either found on Setnayan, or an event with real guests
   (`event_real_guest_count` at or above `platform_settings.proof_real_guests_min`). An empty event never counts.
3. **One event counts once per shop.** Each service card counts its own.
4. **Steps, not a straight count.** More counts more, with less and less effect.
5. **Never bought.** The count reads no plan, no fee and no payment to Setnayan. A free booking counts the same as a
   paid one. Ads keep their own place in the chain.
6. **It never beats fit.** It only reorders shops that already fit the work, the area and the date.
7. **A cancelled, disputed or refunded booking stops counting.**

Honest state: an unread count lifts nobody and sinks nobody.

### b · A booking from outside becomes a registered one

1. **G:** Calendar › "Add a booking from outside", today's sheet and fields. One line says why to register. Main button:
   "Save and invite your couple". Neutral button: "Save as a private block" (today's behaviour).
2. **H:** the block shows "Not registered yet" and the shop's shipped Locked QR (`locked-qr-generator.tsx`), filled
   from the block. The couple scans it, opens their event for free and confirms they booked the shop.
3. **I:** the couple's yes makes a real booking with a supplier-brought source (`SUPPLIER_BROUGHT_SOURCES`). The shipped
   rule decides the fee (`booking_fee_attribution_for`): a verified shop that brings a new client books it free today
   (`waived_import`), and a free fee opens everything on the panel. The calendar block joins the event, so the date is
   held once. It counts once the event passes rule 2.

No new page and no new piece. Until the couple says yes it stays a private block with an honest label.

### c · The words

- "Every booking you register lifts your card."
- "Found here or brought by you. It counts once your couple confirms."
- **Not before the build.** The lines ship only when the lists read the count. No number of places, no "top", no "first".

### Build notes for Opus (its own PR, with a migration)

- A counted-bookings view beside `vendor_proof_events` (which today holds only finished jobs and reviews), a step
  function that mirrors the trust one, and one `platform_settings` number with its admin field. Both ends in one PR.
- One comparator beside `compareTrust`; add it to the three chains named above. `readFindGrid` changes its pool order.
- The outside-booking sheet gains the second button and the QR; the block links to the event on the couple's yes.
- Ugat: a `UGAT_TYPES` node for the new view. A DECISION_LOG row first.

## 5 · Owner decisions: function and money

I recommend. The owner decides. **No rate or price change is recommended.** Question 7 changes who is free, not the rate. Questions 7 to 9 came with the 9 Dec direction on bookings (§ 4b).

| # | Question | Where it stands | My recommendation |
|---|---|---|---|
| 1 | **The rate** | Ruled 20 Nov (two bands, a minimum, a top; an unverified shop pays the head rate on everything). No paid fee exists yet. | **Keep it.** The supplier sees the peso amount on every quote, so the formula is not what makes it hard. Look again after the first twenty paid fees. |
| 2 | **The minimum** | Fixed in code (`minPhp`), the only fee number not at `/admin/pricing`. On the smallest bookings it is a far larger share than the head rate. | **Keep the amount. Make it a setting beside the other four**, so it can move without a build once small bookings arrive. |
| 3 | **Who pays** | Ruled 24 Jul: "vendors will pay it not the customers". Hosts never see it. | **Keep: the supplier pays.** A host-paid fee breaks "planning is free". |
| 4 | **When it is due** | 12 Oct: created at the supplier's yes. 17 Nov (Q10): "Booked" only after the first payment, and "booking fee stays on that payment". Code follows 12 Oct: due at the yes, and the couple is told nothing until it is paid. | **B: made at the yes, due when the couple's first payment is confirmed.** The supplier pays out of money in hand and the couple hears the yes at once. The event stays locked until the fee is paid. The couple's own record of that payment starts the same clock, so a supplier cannot sit on the confirmation. |
| 5 | **How it is paid, and where the yes lands** | Ruled 21 Nov: Maya first, BDO QR only as the safety. Live. | **Keep Maya first. Approve the yes landing on the pay page**, with "Pay later" as the quiet way out. |
| 6 | **A paid fee on a booking that never happens** | 12 Oct: it "becomes Papic credits". 24 Nov: the credit pool retired by ruling (not built; the code still writes credits). So by ruling it becomes nothing. No refunds (22 Oct). | **Carry it to that shop's next booking fee.** Not a refund. Rare if question 4 is B. |
| 7 | **Is a booking the supplier brings always free?** | Free today only for a verified shop that brings a new client inside the window, or is the first imported supplier on that event. Otherwise it is billed. | **Free for every verified shop, every time.** The rate does not change; only who is free does. A fee on a booking they brought is the strongest reason not to register it. Unverified shops still pay. |
| 8 | **How much do bookings lift a card, and before or after trust?** | Trust lifts by steps at a strength set in Admin. Bookings are not read. | **Bookings first, then trust; start at the same strength as trust.** Blank until the owner sets it. |
| 9 | **Which bookings count: all time, or recent?** | **Decided 9 Dec: as recommended.** | **Recent and coming bookings, over a window the owner sets.** A shop that stops registering drifts back down. |

## 6 · Look and word calls I made (the controller's to change)

- The panel is the owner's seven points in his order and words: one frame of seven rows, then a short group for what the booking brings with no fee. No icons; "By plan" is a quiet word on the right.
- On a free booking the heading reads "Open now".
- The lift in Find is left out of the panel.
- "Pay later" is a text link; the pay page keeps one main button.
- The locked card's label is "One step left".
- On a computer the panel sits open beside the card, with no sheet.
- Amounts in the drawing are dashed slots, never figures.

## 7 · Found while mapping, not fixed here

1. **Supplier words describe the backup route while Maya is on.** "by QR or transfer" (`bookingFeeForecast`);
   "up for verification, confirmation within 24 hrs" (the order description written in
   `lib/booking-fee-lock.server.ts`); "Payment instructions" and "transfer note" (`BookingFeeBody`).
2. **`BOOKING_FEE_CHARGED_WHEN`** says the fee is charged "once a couple we brought you agrees to book". It is made
   at the supplier's yes.
3. **The private album is still metered by credits.** The owner ruled it free on 24 Nov.
   `grantVendorPapicCreditsForBookingFee` still writes credits on a paid fee and the import route still asks for them.
   The pack is off, so a free booking cannot add a photo. Production holds no grant and no album photo.
4. **`withGiftOnTheBill`** still writes "booking fee + gift" as one sum for a gift on a quote, while a gift at the
   yes never rides the fee bill (`lib/agree-gifts.server.ts`). Not traced: whether that sentence can still show.
5. **The fee lock is on in production with no admin control that writes it** (`admin/switches` shows it read-only).
6. **Two pairs of rulings disagree** in the DECISION_LOG: the trigger (question 4) and the cancelled paid fee
   (question 6). The 23 Nov row on free paths still lists "the launch offer", which the 16 Nov row removed.

7. **Gap: pages are locked by the fee; some saves behind them are not.** No fee check in `cocktail/actions.ts`,
   `editorial-media/actions.ts` and `production-sheet/actions.ts` (I confirmed these three). The controller's map adds
   the schedule file route, the Song Desk actions and `floorSeatByQr`; I did not re-read those. To fix after 12 Dec.
8. **Gap: being named in the couple's story does not wait for the fee**, though point 6 of the 20 Sep ruling says so.
9. **Gap: a free booking opens the event's album and can add nothing** (credits; the 24 Nov ruling is not built).
10. **Gap: bookings do not rank a shop** in Find or category search, and an outside booking counts for nothing (§ 4b).

## 8 · Build notes for Opus (questions 4 and 5 answered 9 Dec)

No migration for the drawn flow. One PR, supplier side only.

1. **Pay doors go to the fee's pay page.** `PAY_THE_FEE_HREF` in `lib/lock-answer-notice.ts`, the "Pay" / "Pay now"
   in `BookingFeeBills` / `BookingFeeBillRow`, and the button in `EventLockedByFee` all open
   `payPath(order.reference_code)` (`lib/pay-path`) for that one fee. "All booking fees" keeps the list.
2. **The yes lands on the pay page** (question 5). In `vendorAgreeToLock`, when the fee is billed and unpaid and its
   order is read, redirect to that pay path with one marker; the pay page draws the one-line note from the shipped
   `BOOKING_STANDS`. A fee that cannot be read falls back to today's note. "Pay later" returns to `return_to`.
3. **One sentence at the yes.** The billable arm of `bookingFeeForecast` returns the short line; the position
   sentence and `bookingFeeScheduleSummary` move into the ⓘ that `BookingFeeNotice` draws. The free arms keep their
   shape: the amount, then the one reason.
4. **Words follow the route.** The forecast names no route. `BookingFeeBody` hides "Payment instructions" and the
   "up for verification" lines while Maya is open, using the same answer the pay page uses (`mayaOpen`);
   `feeOrderDescriptionNow` trims the 24-hour clause the same way.
5. **The lock's words.** `feeLockCopy` returns the "One step left" headline, the amount, and the withheld list as
   rows (`WITHHELD_FIELD_LABEL`), not a paragraph. Keep `feeEnforcementSentence` as the one source of what stays open.
6. **The panel.** One component beside `BookingAskPanel`, its seven rows in `lib/` as data keyed by gate, trade and plan (beside the ruling in `lib/event-access-stage.ts`), opened
   in the shared `Sheet` on a phone and drawn open in the right column when wide. It reads nothing new.
7. **Read first, these guards hold today's words and wiring:** `lib/booking-fee-copy.test.ts`,
   `lib/the-fee-finds-the-supplier.test.ts`, `app/vendor-dashboard/the-fee-unlocks-the-event.test.ts`,
   `lib/fee-copy-reads-the-live-rate.test.ts`, `lib/booking-fee-single-trigger.test.ts`,
   `app/pay/[reference]/_components/one-stage-at-a-time.test.ts`, `lib/the-couple-sees-booked-when-settled.test.ts`.
8. **Proof:** 375 light and dark and desktop beside drawings A to F; the yes walked for a billed fee, a free one, and
   Maya off; a test run stays free.

**If the owner picks 4-B**, that is its own PR with a migration (`do-not-auto-merge`), a DECISION_LOG row first, and
the couple's "said yes" no longer held behind the fee. **If the owner says yes to 2**, the minimum moves to
`platform_settings` with its SQL twin in the same migration. Neither is drawn here.

## 9 · Measured in production, 9 Dec (SELECTs only, nothing written)

- `maya_checkout_enabled` true · `fee_unlocks_event_enforced` true · `trust_search_step` set · `proof_real_guests_min` set
- `booking_fee_charges`: 2 rows, both `waived_import`. No paid, pending or expired charge.
- 3 booked marketplace bookings · 10 shops (8 Free, 1 Verified, 1 Ultra).
- Read by the controller the same day: `booking_fee_minting_live` true · `bookings_open` true · the launch offer off.
- Second pass: `data_privacy_controls.vendor_papic_capture` is `active` (since 23 Oct). No supplier capture, album photo, album share or credit grant exists yet. `vendor_papic_portfolio_pack` is not active in `vendor_billing_catalog`.

## 10 · Not verified

- "Now" is read from code. Nothing was walked in a browser and there are no screenshots of today's screens.
- Maya's own page was not opened; its presses are not counted.
- The day-of screen and the trade pages were located by code search, not opened.
- Three Vercel settings were not read (photo challenges, Booth Studio, crew joining with no account): reading them lists every setting of the site, secrets included. They are stated from the repo and left out of the panel.
- **Corrected in the second pass:** the first map called the supplier's Papic camera "built, off". It is live.
- The source audit of the 12 Oct "approve all" answers was not found in the corpus; the DECISION_LOG row was read.
- The drawing itself was opened at 390 wide (Proposed, Now, Notes): no sideways scroll; dark frames glow on the top block.

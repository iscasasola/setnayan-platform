## 2026-12-01 · feat(hub): the Hub tab of the simpler event dashboard: View · Share on top, a third chip, Tools

The owner approved the simpler event dashboard on 1 Dec ("Approve it", DECISION_LOG row "OWNER — SIMPLER EVENT DASHBOARD DRAWING APPROVED"). Drawing: specs `prototypes/event_dashboard_simpler_2026-12-01/index.html`, frames H1–H4; brief `EVENT_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 3.4. This is the Hub builder's part of the four-tab batch. It is built on the shipped Maker (`launch/`), with no new page.

- **The face is the page, edited in place, as before.** The Hub tab already lands on the page, not the last tool (#8628).
- **Top row (phone):** ‹ · stage ▾ · 👁 View · ⇪ Share · ✓ Apply · ⚙.
  - **View** opens two rows: "Preview as a guest" (the same preview event the eye sent) and "Open the live page" (the public Event Hub, a new tab). A desktop keeps its Preview menu, which gains "Open the live page".
  - **Share** is the shipped strip under the event QR (`StudioQrActions`: Download QR · Write to NFC · Copy link). It left Hub ⚙ › Share and print, so it is in one place. "Show the event QR" and QR look stay in ⚙.
  - The stage pill's least width went from 150 to 110 px to make room (`MAKER_BAR_PHONE.side`).
- **Resting bar:** the hint "Tap any scene to edit it" now sits one line above three chips: Look · Pages · **Tools** (`STAGE_REST_PX` +20).
- **Tools** (`hub-face.tsx` `HubToolsSheet`) is a grid of the existing doors:
  - Studio's three (Logo · Palette + Dress Code · Love Story) open their editors in the Maker;
  - Prints opens the shipped Prints page. Its ⚙ row moved here;
  - Live stream · Music · Video booth · Planner. An owned one opens **Today's own card** (`home-cards/`, imported, not copied) in a sheet. One that is not added opens its own page;
  - E-Gifts opens its editor; Event services opens its page.
- **Reads:** one new streamed read in the Maker's `late` block, `readEventHubToolServices` (`lib/event-hub-tool-services.server.ts`). It is the feature gate (`eventSkuActive` / `eventOwnsSku` / Setnayan AI's paywall) fed into Today's own builder (`homePaidFacts` → `paidRow`). No price is read or shown. A failed read says "Couldn't read". The event read gained `community_id, setnayan_ai_active, setnayan_ai_active_until` (one more column on a query already running).
- **Fix carried:** the Music card's "Use on my Event Hub" (`use-song-button.tsx`) now catches a request that never answers. It is reachable from the Maker now (`a-failed-press-never-replaces-the-maker`).
- **Guards:** new `launch/_components/the-hub-face-is-view-share-tools.test.ts`. Re-aimed: `the-play-button-previews` (the phone's eye is View) and `no-door-leads-to-the-removed-studio` (Prints is a Tools tile on the Hub).
- No migration. No new server action. No email.

SPEC IMPACT: None. It builds the APPROVED drawing (DECISION_LOG 2026-12-01). Differences from the drawing are listed in the PR body.

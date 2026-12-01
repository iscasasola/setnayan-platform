## 2026-12-01 · feat(supplier): five tabs B — Today is one list

The owner approved the five-tab supplier dashboard on 1 Dec. Drawing: specs `prototypes/supplier_five_tabs_2026-12-01/index.html` (commit bd61aa71), frames today-work · today-new · today-done · today-fail. Brief: `SUPPLIER_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 4.1 and § 11. This is scope B of four (A nav + Service cards · B Today · C Clients · D Shop).

- **Today = the date, one title and ONE list** in one frame ("5 things to do" · "You're done for today" · "Today" when a part could not be read).
- **The list keeps the 18–19 Nov rules:** rows open in place with the shipped forms, drag both ways, urgency colour, Tomorrow.
- **Only these rows:**
  - money: confirm a reservation fee, each booking-fee bill;
  - booking decisions: agree to a booking (amber "Soon" when the hold is about to end), a date-change request;
  - the event that is today → its live console (`eventHubViewHref`);
  - reputation: reply to a review, approve photos a couple tagged you in;
  - shop health: a fair-name fix (`readFairSweep`, new one reader in `lib/fair-presentation-sweep.server.ts`), a live card with no cover photo; the shipped notice lines stay (papers renewal, gift return, Setnayan's gifts, claim waits, which services stay on);
  - setup, for a shop not yet verified (`todaySetupRows`): Finish your details → `/profile#<fold>` · Add your logo → Shop `?view=logo` · Make your first service card → the maker · Send your 3 papers → `/profile#docs` · Add clients you already have · Get an alert for every new inquiry → Notifications.
- **No reply rows.** Inquiries, messages, meeting times, quote and contract drafts live in Clients › Unread (`isTodayNeed`, `TODAY_DESK_KINDS`).
- **Done rows grey out and stay** (`TodayDoneRow`): what was answered today and every setup step already met.
- **Removed from Today** (each has its home): the welcome, the six setup folds, the cover and its ⚙, the five stats, the badge-earned line and Next badge card, Next events, Coming up, Events you run, the Shop / How is business / Verified / Inspiration library rows, the thumb row, the grow stage, the recommended rows, What's trending, credit and gift door rows. The component files stay (the dev labs mount them).
- **Honest states:** a loader failure draws "Couldn't read your list" + Try again; an unread desk, bookings, bills, done count or health part is said on the list, and the title never says done on a guess.
- **Reads:** one batched round. Dropped the reads Today no longer draws. New: `readCouplePhotosWaiting`, `readAlertsOn` (`lib/supplier-today.server.ts`); `FirstStepsRail.serviceCount`.
- **Skeleton:** `loading.tsx` draws the date, the title and the framed rows only.
- **New guard:** `app/vendor-dashboard/_components/today-is-one-list.test.ts`. The guards that pinned the old Today are flipped, not deleted.
- No migration. No new server action. No email.

SPEC IMPACT: None. It builds the APPROVED drawing (owner 1 Dec, five tabs). The console root still lands on Today (the brief's "none → Clients" landing was not built in this scope).

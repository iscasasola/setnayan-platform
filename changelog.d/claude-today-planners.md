## 2026-12-03 · feat(today): the photo band's number line becomes one frosted panel of five facts, and the pinned row carries the numbers

Owner, 3 Dec, approving drawing v7 (specs `prototypes/today_planners_2026-12-03/`, DECISION_LOG "OWNER — TODAY, PLANNED SIMPLY"), together with the controller's combined drawing with #8696's logo tile (`today-together`).

**What changed (shipped parts, improved in place).**
- `home-cover-band.tsx`: the plain number line is now one frosted panel (`HomeGlancePanel`, `data-tour="home-glance"`). Row 1 is days to go · coming · to pay. Row 2 is next on the schedule (wider) · your plan. Each fact is a door with a small ›, and the doors are the same ones as before: Date Finder or Event Details, Guests `?q=coming`, `budgetPageHref`. The two new facts go to `schedulePageHref` and to the event's plan screen (`routes.dashboard.eventServices`). On desktop (lg and up) the five facts sit in one line. The name row is unchanged, so #8696's logo slot still lands where it expects.
- `home-cover-pin.tsx`: the pinned 52 px row now reads names · the three compact numbers (`14 d · 211 · ₱1.53M`) · ⚙ on a phone, and all five facts on desktop. Every fact is still a door. The date leaves the pinned row because the eyebrow already says it. The numbers and the ⚙ never shrink. Only the names ellipsize, and the long schedule fact ends in an ellipsis. The band's `xl:relative` exception is gone, so the band now pins on desktop too: Today is one 760 px column, so the old reason (a side rail) no longer applies.
- The schedule fact (`eventTodayPlanFacts`, `lib/event-today.ts`) has five honest states, all in the venue's time zone, and is read from the chapters `readHomeSchedule` already loads in Today's one batch, with no new query:
  - "<label> · <time>";
  - "N chapters need a time";
  - "<label> · until <end>" on the day;
  - "How the day ran";
  - "Start your schedule".
- The plan fact comes from the one reader (`readEventPlanHeld`, already in the page's one wait). The free level is now named **"Free Event"** (`FREE_EVENT_NAME`, `lib/event-plans.ts`). The plan screen, the Today line and the pricing page's first level all say it the same way.
- Honest states:
  - "No date yet";
  - a helper without budget access sees no to-pay fact, and the top row becomes two;
  - a failed read says "Couldn't read" in that fact.
- Today's tour gains one first step: "Your event at a glance. Tap any part to open it."
- Dark mode: the glow sits on the band only.
- `formatPhpCompact` (`lib/php.ts`) gives the pinned peso its compact form, with the `@rounds-to-the-peso` reason.
- Lab: `/dev/home-lab` gains `?sched=untimed|after` and `?held=free|plus|pro|ultra|unread`.

**Guards.** New `lib/today-glance.test.ts` has six guards, and each was sabotaged red once:
- every fact is a door to the right place;
- a helper without budget access never sees to pay;
- a failed read says "Couldn't read";
- the plan fact says "Free Event";
- the schedule fact covers all five states;
- the pinned row carries the numbers and the ⚙.

Tests that pinned the old number line were updated in place. The PR lists them.

SPEC IMPACT: Applies DECISION_LOG "OWNER — TODAY, PLANNED SIMPLY" (3 Dec). The free plan level's customer name is now "Free Event" on Today, the plan screen and /pricing. Spec pages that still say "Free plan" for that level should follow. The front door's plan rows still say "Free" and are left for a follow-up.

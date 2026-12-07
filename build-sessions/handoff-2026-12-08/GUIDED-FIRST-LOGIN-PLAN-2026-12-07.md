# Guided first login: from the first sign-in to the first event and the first post (plan, 7 Dec 2026)

> Owner, 7 Dec: *"a guided first login until they finish the event and create their first post story"*. ✅ **APPROVED 7 Dec, "Yes, all three": Q1 = the Love Story · Q2 = 3 questions · Q3 = step recording ships first.** Specs DECISION_LOG `9607f5ab`.
> Re-measure every line before building. Read from `origin/main` at `58608c4bc8`.

## The problem (measured 7 Dec)

Since 1 Dec, 8 new people signed in with Google or Apple:
- 1 made an event as a host;
- 2 joined as guests;
- **5 left during their first visit and never came back.**
  - 3 saved the You card, then left at the event-type picker or the setup wizard behind it.
  - 2 left at the You card, or at the terms sheet that follows it.

We can't see the exact screen: there are no analytics (removed 22 Oct), and the server keeps its logs for only one day.

## What already exists (RULE 0: extend, don't rebuild)

- **The spotlight tour IS live for every new host.** It is `host_spotlight_v1`: the approved look of 2 Oct, a ring on the real button, "Step N of M", Skip/Next, a once-only "Welcome, {name}", and "You're set 🎉". It spans pages.
  - Files: `app/_components/spotlight*.tsx`, `lib/tours.ts`, `lib/spotlight-steps.ts`. It is mounted in `app/dashboard/layout.tsx`.
  - **But it starts only AFTER the event exists.** It is not mounted on `/signup/you`, `/dashboard/create-event` or `/onboarding/*`, which is exactly where people leave.
- **The You card:** `app/signup/you`. **The type picker:** `/dashboard/create-event`.
- **The wedding wizard** is about 12 screens (`WEDDING_FLOW_ORDER` in `lib/onboarding/wedding-cards.ts`): names, event name, kind, date, area, guest count, budget, photo, look, colours, services, congrats.
  - This breaks the locked ruling of 12 Jul 2026: *creating an event is 3 questions, everything else derived.*
- **After the event:** Home shows "Needs you today" first, with "Finish your Event Hub — n of m" (`details-guide-home-card.tsx`). No first-run path mentions a post or a story.
- **"Post" and "story" today** are four different things:
  1. a **Discover article** (`/articles/write`, the `creator_chapters` table; the first post asks "Post as {name}"), with no door from Home or the tour;
  2. a **chapter on your profile** (`/dashboard/creator`, same table);
  3. the **Love Story** on the Event Hub (`[eventId]/website/our-story`);
  4. the **Post Event story** (`[eventId]/story`), written after the day.

## The plan: one guided run, sign-in → event → first post

1. **One tour, from the first screen.** Extend `host_spotlight_v1`, not a new engine:
   - mount it on the You card, the type picker and the setup wizard, so "Step 1 of N" starts at sign-in;
   - its last steps light the first-post button, and "You're set" fires only after the post is saved.
   - Skip stays; the person can always leave. The run's step is saved to the account, not only the browser, so a person who leaves and comes back resumes where they stopped.
2. **Fewer screens before the event exists** (the 12 Jul ruling):
   - the You card shrinks to the name only (photo and phone move to Profile, asked later);
   - the wedding wizard keeps 3 questions (names, date, area); the rest become "Needs you today" rows on the Event Home, which the tour then walks.
   - Other event types follow the same rule. This is a look/flow change on the existing screens: same routes, actions and `commit-event`, nothing re-coded.
3. **The first post.** After "Finish your Event Hub", the tour takes them to write the first post (Q1 decides which kind), with the existing composer, and celebrates when it is saved.
4. **Record each step** so we know where people leave:
   - a small first-party table (account, step, time reached), written by the tour as each step is reached;
   - no analytics SDK and no cookie (the 22 Oct ruling stands);
   - an admin view on the account card ("Reached: wizard · date"), and one funnel count on Insights.
   - It needs a migration, so your GO, pinned to the file.

## Order (once OK'd)

1. **Step 4 (recording) ships first, alone.** It changes nothing for users, and a week of it tells us which screen matters most.
2. **Then 1 + 2 + 3** as one build: a Fable drawing first (the guided path at 375 px, light and dark), then the owner sees it, then Opus builds it.
3. Proof: a fresh test account walks from sign-in to "You're set" on an iPhone, then is flagged as a test account.

## The owner's questions

- **Q1 · Which "first post story"?**
  - (a) a Discover article;
  - (b) their Love Story on the Event Hub;
  - (c) a first chapter on their profile.
  - **Recommendation: (b), the Love Story.** It is about their own event, it fills their Event Hub, and guests see it. A Discover article asks a brand-new couple to write for strangers.
- **Q2 · Cut the wedding wizard to 3 questions** (names, date, area), with the rest asked on the Event Home afterwards? **Recommendation: yes** (it is the 12 Jul ruling).
- **Q3 · OK the step-recording table** (a migration, your GO pinned to the file)? **Recommendation: yes, and ship it first.**

## ✅ Drawing approved (7 Dec, "Yes, all 8")

- The board: specs `prototypes/guided_first_login_2026-12-07/` (commit `57adc1fc`).
- The answers: DECISION_LOG `69bb18c5`.
  - Guests and Suppliers leave the run (9 steps).
  - A non-wedding type has no first post.
  - "Saved" = one moment with a few words.
  - The Discover tick is off by default, switched on per event.
  - The services step leaves the run.
  - The Love Story row is pinned first until saved.
  - The strip is resume only.
  - The partner invite is a Needs-you row.
- ✅ **Step record LIVE 7 Dec** (#8850, `35772db`): table, RLS, the admin "Reached" line and the Insights funnel verified on the live site. **NEXT: start the Opus build** (brief ready in the controller session).
- **The drawing now matches all 8 answers:** specs `bbeecdf7`. Build from that version.
- ✅ **Owner OK to create the test accounts** (8 Dec, *"5 yes you can"*): a test host for this walk (after the build is live, on an iPhone) and a test shop for the supplier sign-up walk. The live site takes a password: the owner types it, never Claude. Flag each as a test account afterwards.

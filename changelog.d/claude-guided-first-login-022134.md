## 2026-12-07 · feat(first-run): the guided first login, "Step N of 9"

DECISION_LOG 2026-12-07 "A GUIDED FIRST LOGIN" + "THE 8 QUESTIONS"; drawing `prototypes/guided_first_login_2026-12-07/`.

- **One run, one count** (`lib/first-run-path.ts`): 1 You · 2 type · 3 names · 4 date · 5 area · (welcome, not counted) · 6 the rest of your setup · 7 your Love Story row · 8 Add a moment · 9 In your words. Every run screen reads its "Step N of 9" line from there (`FirstRunStepLine`, the spotlight's own eyebrow and bar). Any other event type counts five and ends when its event is made.
- **You card asks the name only.** The photo, account name, full name and phone are asked later on Profile; the Discover tick left the card. "Done" is now "Continue".
- **The Terms sheet** shows only to an account that never agreed ("One quick thing"). It is not a step.
- **The type picker** carries Step 2 for a brand-new account.
- **The wedding asks three questions** (names, date, area) and ends on "Create my event" (`WEDDING_FLOW_ORDER`). What it no longer asks is saved as not set, never guessed: the ceremony is "Not decided yet", the guest count is empty, and there is no budget target.
- **Any other type asks three questions too** (drawing § Other types): who or what · when · where, as Steps 3–5 of 5 in the generic wizard (`/onboarding/[type]`, `genericFlowScreens({ run })`, `otherRunScreens`). A debut, birthday, christening, gender reveal or corporate event asks who (its celebrant or business screen) and names the event from it (`otherRunEventName`: "Maria’s Debut", "Lola Rosa turns 80"); any other type asks its name. "Where is it happening?" ends on "Create my event" and lands on Home. Only for a signed-in account with no event yet; nothing else is asked, and the guest count is not guessed.
- **Home's Needs-you rows** for what the wizard stopped asking (`lib/first-run-home.ts`, one read in `lib/first-run-home.server.ts`), each gone once answered:
  - Write your Love Story, pinned first until a moment with words is kept;
  - Invite <partner> to co-host;
  - Pick your ceremony;
  - About how many guests?;
  - Set your budget;
  - Add a cover photo;
  - Choose your look.

  A failed read is one "couldn't load" row.
- **The host tour's first run** walks the welcome, the setup rows (one ring), the Love Story row, "Add a moment" and the two voices. "You're set 🎉" fires only once a moment with words is kept (the `until: 'story-kept'` stop), and its link opens the Event Hub. Guests and Suppliers left the first run and stay in "Show me around".
- **Resume** (`lib/first-run-resume.server.ts`): a sign-in that named nowhere, by an account with no event and an unfinished run, lands on its saved step. The saved step is read from the account's own `first_run_steps` rows, through both the password door and the Google/Apple door. The landed screen says "Pick up where you left off". Resume only, no Start over.
- **The controller's review of 8 Dec, closed** (each with a guard in `lib/the-guided-first-login-closes-the-review.test.ts`, seen red first):
  - "Invite <partner> to co-host" clears when the partner's full co-host seat is live and claimed (`partnerHasJoined`), whatever member type the accept minted; a waiting, removed or limited-helper seat does not clear it;
  - `event_created` is written before the commit answers (`recordFirstRunStepNow`, awaited in all four commit paths), so Home never reads before it and the tour no longer drops steps 6–9;
  - resume and the generic wizard count only host memberships (a guest row from an RSVP is not an event of theirs), and resume ends with the first-run window;
  - red rows (Overdue · Today) sit above the setup rows on Home;
  - "One quick thing" is read from `terms_accepted_at` (`neverAgreedToTerms`);
  - a new moment in the run starts as "How we met" only when no moment holds that anchor (`runNewMomentAnchor`).
- 🔒 `lib/the-guided-first-login.test.ts` (the count of nine, "You're set" only after a kept moment, resume from own rows, the Love Story row pinned first, non-weddings ending at five, Guests and Suppliers out of the first run, any other type's three questions).

Not in this PR:
- the per-event Discover switch, which needs a column (owner question);
- Home rows for a non-wedding's leftovers (they stay in Event Details; the rows and their ring are a wedding's only);
- photos folded in the moment sheet in the run;
- spotlight progress across devices, which is still kept in this browser.

SPEC IMPACT: DECISION_LOG 2026-12-07 rows are the spec. Numbering follows the drawing (Home stops are steps 6–9); the per-event Discover switch is open.

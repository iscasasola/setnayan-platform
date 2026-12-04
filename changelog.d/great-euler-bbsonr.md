## 2026-12-02 · feat(my-home): the simpler My Home, part A — the Yours list

The owner said yes to all 10 points of `MY_HOME_SIMPLER_BRIEF_2026-12-01.md` and approved the drawing on 2 Dec (DECISION_LOG "MY HOME SIMPLER: YES TO ALL 10", "MY HOME SIMPLER DRAWING APPROVED"; specs `prototypes/my_home_simpler_2026-12-02/`, frames 1 · 2 · 3 · 6). This is part A of four: the list. It is built on the shipped Home (`app/(hub)/dashboard/page.tsx`, `unihome.tsx`); no second page.

- **Frame 1, Yours:**
  - the name line: "Yours · 3 planning · 1 invited", the sliders (Show & sort) and ⚙
  - the photo for the soonest event you organise or help with: days to go, "N coming" (the Guests summary's own `rosterStats().yes`)
  - the shop row, always first under the photo: "Your shop · N new · X of Y cards online"
  - "N people are asking to connect", only while above 0
  - one quiet row per event: any event happening today on top, then soonest first, undated last
  - the floating "Create an event" stays, now above the bottom bar
- **Q3:** a row's tap opens that event's dashboard. Its ⋯ opens Hub · Chat · Memories · Publish Story · Put away. "Open Dashboard" left the menu. A put-away row's menu reads "Bring it back", then Delete Event (the shipped flow). An invited row opens its Event Hub.
- **Frame 3, Show & sort:** Search events · Show (All · Planning · Invited · Helping · Shops · Celebrated · Put away) · Worth planning · Sort (By date · By name). It is the shipped Show & sort sheet frame, `Chips` and `PillSelector`. Past events leave the main list. The choices live in the address (`?show=` · `?sort=` · `?q=`).
- **Frame 6, nothing ahead:** the shop row, then "Plan your first event", then Your photos (only when Memories holds anything).
- **Q8:** `/dashboard?seg=events` forwards to the list (`&putaway=1` → Show › Put away); `?seg=shop` forwards to Show › Shops. `#finished` opens Celebrated, `#worth-planning` opens Show & sort; `#people`, `#memories` and `#discover` go to those pages.
- **Q7:** the shop's cover, VERIFIED badge and stat boxes left Home. They stay on the shop's own pages. Home no longer reads them.
- **Removed from Home (Unihome v5, 23 Nov, retired):** the tall profile head, the six jump icons, the big photo cards, the "New event" tile, the Shop quick view, the People · Memories · Discover parts, and the rule that hid the bottom bar.
- **Not drawn yet — Q4 "N need you":** it must be the event's own Today count (`buildEventToday(...).count`, `lib/event-today.ts`). That count is built from the event dashboard's whole read, which has no shared reader. Home leaves the figure out (never a 0, never a second count) until that reader exists. The slot, its words and its "Couldn't read Today" are built and wired.
- **Guards re-aimed, not deleted:** `unihome-is-the-drawing.test.ts` (Unihome v5 → the Yours list) and `the-card-opens-its-menu.test.ts` (25 Nov Add 40 → the row opens the dashboard, ⋯ the menu).
- **Lab:** `/dev/unihome-lab` draws frames 1, 3 and 6 (`?who=shop|empty|new`, `&fail=1`, `&need=1`).
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: None. It builds the APPROVED drawing (DECISION_LOG 2026-12-02 "MY HOME SIMPLER DRAWING APPROVED"). Q4's count is left out until a shared Today reader exists; that is said in the PR body for the controller.

## 2026-12-02 · chore(my-home): remove the unreachable Events board and the jump row (simpler My Home, cleanup after part A)

After part A (#8648), `/dashboard?seg=events` forwards to the Yours list, so the full Events board could no longer be reached. This removes it and re-aims every guard that read it. The drawing (specs `prototypes/my_home_simpler_2026-12-02/`, map card) says which rulings retired.

- **Removed:**
  - `EventsBoard` and its helpers from `app/(hub)/dashboard/page.tsx`: `GlassEventCard`, `BoardCardWithMenu`, `NewEventCard`, `PutAwaySwitch`, `ClashNotice`, `SectionLabel`, `ShelfInfo`, `PlanningHeaderActions`, `planningPageHref`, `eventAttention`, `uniqueEvents` and `publicHost`.
  - The page's dead `?seg=events` and `?seg=shop` branches. Both already forwarded to Yours.
  - `unihome-jump.tsx`, plus `UNIHOME_JUMPS`, `UNIHOME_PARTS`, `UNIHOME_TOP_ID` and `UNIHOME_JUMP_WORD`. `UnihomePart` and `unihomeHref` stay for the ☰ doors.
  - Three components only the board mounted: `home-shop-segment.tsx` (the Shop quick view), `year-moments-strip.tsx` and `year-moments-list.tsx` (the Worth planning shelf, now in Show & sort).
- **Kept on the Yours list (a rule that still applies moved, it was not dropped):**
  - The quiet refresh of a guest's saved schedule (owner, 5 Nov) is mounted on Home again. Only the board had mounted it.
  - A celebrated row is never scored: it shows no "N need you" and no days.
  - The guided tour's first stop lights the Yours title. The Worth-planning stop retired; it now lives in Show & sort.
  - "Events added to your account" (flag-gated, off) is mounted on Home again, behind the same flag. Only the board had mounted it.
  - An empty Worth planning in Show & sort offers "Add your birthday" again (the year strip's door, 15 Aug).
  - Also kept: the landing rules (`landHome`), `planningCountOf`, Delete only from a put-away row's menu, the one door derivation, the invited memberships, and the blip-safe reads.
- **Guards re-aimed** (38 files): each one names what retired and what it now holds. For example, `counter-on-the-card`, `two-levels-and-the-board`, `one-event-card-everywhere`, `a-celebrated-card-is-not-scored`, `planning-is-the-collection-template` and `the-ipad-and-layout-polish-holds` (test 2).
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: None in product terms; this removes code the approved drawing already retired. One note for the DECISION_LOG: Celebrated events now live under Show › Celebrated (frame 3). That supersedes the 13 Aug "two always-present shelves" wording, which the map card does not list among the retired rulings.

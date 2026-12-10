## 2026-12-10 · fix(today): the event day banner sits under the header, and says nothing when there is no schedule

Owner's screenshot (10 Dec 2026, desktop, a test event on its day): "Event day mode is active" drew above Today's full-bleed event band, outside the page, its bottom edge cut by the band.

- On Today (`/dashboard/<id>` exactly) the event layout's top notice slot stands down, as it already does on Guests (`event-notice-top.tsx`). Today draws its own slot (`TodayNoticeTop`) directly under the band, in the page column (`home-first-screen.tsx`, `data-home-notice-top`); after the day, where the summary has no band, at the top of the summary column. Every top notice on Today (the event-day notice, a supplier's gift, any other live or to-do line) now draws there. Every other event page is unchanged.
- Today's own slot steps aside while another event address is up (a panel opened over Today), so two top slots are never mounted at once.
- The event-day notice's line (`banner.tsx`, `dayOfBannerLine`): with no timed schedule block at all it says nothing under the title. "No schedule blocks queued — everything looks wrapped." only when timed blocks exist and every one has ended. A refused read is still said.
- Lab: `/dev/home-lab?shell=1&isday=1&dayban=none|tba|ended|on`.
- 🔒 `app/dashboard/[eventId]/today-notices-sit-under-the-band.test.ts`.

SPEC IMPACT: None.

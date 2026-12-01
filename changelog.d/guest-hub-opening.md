## 2026-12-01 · fix(event-hub): the guest's Save the Date opens on the cover, their shots become one row

The owner approved walkthrough 5's first drawing on 1 Dec ("Build all"). Drawing: specs `prototypes/walkthrough5_two_drawings_2026-12-01.html`, section 1. Before: live on /ana-miguel an invited guest's first screen was their own 14 selfies. There was an "Account" button, no names, no cover and no date, and the Camera tab was orange on every tab.

- **The cover first.** On the Save the Date the guest tree drew its cover on the ordinary body only, which was left over from when the film was the whole page. Now the guest gets the same cover (`PahinaMasthead`, `guestCoverDrawn` in `site-body.tsx`) on the Save the Date too. A quiet "Save the date" pill sits in the masthead's badge slot. The Maker's canvas is unchanged.
- **Then the countdown and what comes next.** The countdown takes a `foot` line in every style (`countdown.tsx`, `countdown-styles.tsx`). On the guest's Save the Date it reads "Your invitation and RSVP come here". A stranger's page and the Invitation stage don't show it.
- **The shots, one row.** Before the day, the gallery block (one mount, `galleryPart`) now draws after the stage's scenes, so it comes under the countdown. On the day it stays where it was. "Your shots" there is one row of four with "See all N", which opens the rest in place (`your-shots-strip.tsx`). The early read takes the same number as the camera's "My shots" (`OWN_SHOTS_SHOWN`, `lib/guest-live-gallery.ts`), so "See all 14" opens all 14.
- **One countdown.** The plain Save the Date view under the scenes drew its own countdown a second time. On the guest's page it now leaves that to the Countdown scene under the cover (`sceneCountdownDrawn`, `phasedBody` → `stdFilmView` in `site-body.tsx`). The film keeps its own beats, and the stranger's page is unchanged.
- **No Account button for a guest.** It is removed from `guest-hub-bar.tsx` along with its `hasAccount` prop. The page's one account card is still there.
- **Camera orange only when it is the current tab.** This is the shared bar (`site-menu-bar.tsx`), on both the phone bar and the desktop rail. At rest the Camera looks like the other tabs.
- **New guards:**
  - `lib/the-guests-save-the-date-opens-on-the-cover.test.ts`, run on the real page through the fixture render. Sabotage seen red: cover gate reverted; a second countdown (guard 6).
  - `app/[slug]/_components/the-camera-is-lit-only-when-current.test.ts`.
- **Not changed:** no migration, no new server action and no email.

SPEC IMPACT: None. This builds the approved drawing (DECISION_LOG 2026-12-01). The stage pill sits above the eyebrow, in the masthead's existing badge slot, not under the date as drawn. The PR body says so.

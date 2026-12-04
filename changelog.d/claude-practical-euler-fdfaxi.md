## 2026-12-02 · feat(my-home): one ⚙ settings place and the slim name line (My Home simpler, part C)

The owner said yes to all 10 points of `MY_HOME_SIMPLER_BRIEF_2026-12-01.md` and approved the drawing `prototypes/my_home_simpler_2026-12-02/` (DECISION_LOG 2026-12-02 "MY HOME SIMPLER: YES TO ALL 10" and "MY HOME SIMPLER DRAWING APPROVED"). This is part C: frame 4 (the ⚙) and the name line of frame 1.

- **The name line** (`home-profile.tsx`): the tall profile head leaves the face. One slim line shows the name, then the title ("Yours") in the shipped Cormorant Garamond with "N planning · N invited", then the caller's Show & sort (`sortSlot`), then the ⚙. A refused count says "couldn't be counted", never 0. "We made @handle from your name" stays on the face, so it is seen.
- **⚙ My Home settings** (new `home-gear-sheet.tsx`, rows in `lib/home-gear.ts`): Profile (photo, frame, name, @handle) · Public page · Shops (View your shop page, and Create your own shop with the photo sheet's own gate) · Your story (Untold · Told). It is the house `MenuSettingsButton` (new menu `myhome` in `lib/menu-settings.ts`). A refused shops read says so.
- **The old ⚙ beside the name** no longer exists in `HomeProfile`. Its rows already live behind the top-right photo (frame 5, unchanged). `account-switcher/**` is not edited.
- **New optional props on `HomeProfile`** (every old prop still works): `sortSlot`, `planning`, `invited`, `shops`, `storyDoors`, `pinRow`.
- **Guards:** new `home-gear-sheet.test.ts` (two sabotages seen red). Re-aimed `home-is-the-profile` 4–5 and `rw309` 2: the pens now live in the ⚙.
- **Lab:** `/dev/bar-lab/dashboard?yours=1` (`&shopread=0` for the refused read).
- No migration, no server action, no email.

SPEC IMPACT: None. It builds the APPROVED drawing. Its differences are listed in the PR body.

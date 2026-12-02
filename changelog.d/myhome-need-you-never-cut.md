## 2026-12-02 · fix(my-home): a row's "N need you" is never cut off

At 375 px, a long row ("YOU HELP · Jan 11 · 40 days · 4 need you") ran past its width. The line's one ellipsis then cut off the count ("4 need y…").

- **Fix:** an event row's meta line is now split in two. The lead (who · date) shrinks and ellipsises first. The rest (· days · N need you) never shrinks. The row stays one line, as drawn (specs `prototypes/my_home_simpler_2026-12-02/`, frame 1).
- **Files:** `unihome.tsx` (`EventRow`), plus new `.split`, `.lead` and `.need` rules in `unihome.module.css`. `.s` is unchanged for its other users.
- **Guard:** `unihome-is-the-drawing.test.ts` test 9 checks that the count sits in a part that never shrinks and that only the lead ellipsises. I broke it once on purpose and it went red.

SPEC IMPACT: None

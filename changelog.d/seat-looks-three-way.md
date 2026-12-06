## 2026-12-06 · feat(seats): List · 2D · 3D is a 3-way selector, not a dropdown

Owner, verbatim (on the List · 2D floor plan · 3D room menu): *"don't make this a drop down. make this a 3-way selector"*.

- Seats' look is now the house pill (`PillSelector`, the one selector for the views of one place) with the short words **List · 2D · 3D**. The long words stay as each choice's name and title.
- It sits at the right end of the Seats counts line (seated · unseated · tables). The thumb row has no room for three choices on a phone (measured at 375 px: field 44 · zoom 132 · ≡ 44 · ＋ 44), so the dropdown round left it.
- 🔒 `guests/the-top-row-is-guests-and-seats.test.ts`: the pill is on the counts line, it uses the short words, and the thumb row no longer has the dropdown round.

SPEC IMPACT: None.

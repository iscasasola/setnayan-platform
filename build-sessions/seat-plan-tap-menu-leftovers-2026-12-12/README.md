# Seat plan tap menu, leftovers: proof (12 Dec 2026)

The drawing is PR #8920, `build-sessions/seat-plan-tap-menu-2026-12-08/` (§ 3, "Pieces that overlap" and "Phone versus computer").

The walk used the dev lab `/dev/guests-lab?part=screen&gview=seats&big=1&parts=proposed` with sample data only. Real events were never touched, and nobody signed in. Dark was forced with `html.dark`.

| File | What it shows |
|---|---|
| `1440-light-01-door-1-of-2` | Room step, a tap where the hall's Main door and its tunnel overlap: "Main door · 1 of 2" on the name line. |
| `1440-light-02-what-is-here` | "1 of 2" opens What is here, the house sheet docked right. The picked row is filled. A row picks that piece. |
| `1440-light-03-r-turns-the-table` | Tables step, Family picked, after **R**: the table turned 45°. Measured: `rotate` went from none to `rotate(45deg)`. |
| `1440-dark-01-door-1-of-2` | The same as light 01, dark. |
| `1440-dark-02-tap-again-tunnel-2-of-2` | A second tap on the same spot walks to the tunnel: "Tunnel · 2 of 2". |
| `1440-dark-03-what-is-here` | What is here, dark. |
| `390-light-01-door-1-of-2` / `390-dark-01-…` | The phone: the same tap, the count on the name line. |
| `390-light-02-what-is-here` / `390-dark-02-…` | The phone: What is here rises as the house sheet. |
| `1024-light-rail-has-no-footer` | PLAN § 7.1's defect (the rail's count footer on a table row at about 1000 px) is not on `main`: the rail has no count footer now. |

The two 1440 What is here shots were taken before "1 of 2" moved onto the name line. The card behind the dim still shows it on a row of its own. The sheet itself is final.

## Keys, measured in the lab (Room step, the tunnel picked)

- **Tab**: tunnel → standing table 1 → 2 → 3.
- **Shift + Tab**: 3 → 2.
- **/**: the Find box takes the focus.

## Not shown here

- **The 3D custom booth board.** The lab has no custom booth. That rule is held by `lib/seat-plan-engine/the-tap-menu-leftovers-are-built.test.ts` test 3.
- **The venue supplier's Spaces.** It shares the editor, but it was not walked.

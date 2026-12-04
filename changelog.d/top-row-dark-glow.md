## 2026-12-02 · fix(dark): the shared top row wears the K2 dark glow

House standard Part K2 (dark keeps the glow): in dark, the one shared top row (`.fd-topwrap`, drawn by `FrontDoorShell` on every signed-in screen) drew flat frosted glass on every page. It now layers the one glow token, `--color-band-glow`, over its own frosted fill — in dark only. Light is unchanged. Each family's look already re-points the token (couple terracotta, supplier blue, admin monochrome), so the bar names no colour.

New guard `app/_components/frontdoor/the-top-row-wears-the-dark-glow.test.ts`: the dark row reads the token over its glass, no light-matching rule paints the glow, the row hand-types no glow colour, and light keeps its glass. Mutation-checked: moving the rule out of `html.dark` turns it red (2 pass · 2 fail); restoring turns it green.

SPEC IMPACT: None — applies HOUSE_DESIGN_STANDARD Part K2 and DARK_MODE_STANDARD §3 as written.

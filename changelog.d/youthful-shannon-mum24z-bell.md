## 2026-12-08 · fix(top bar): the bell's badge stops pulsing, and the bell and account menu open by the motion table (consolidation Phase 5)

Drawing: specs `prototypes/house_templates_2026-12-06/template-host.html` (the top bar "Where you are ▾ · bell · account", drawn still; the board's one loop is the skeleton's sheen). Rules: `MOTION_STANDARD_2026-11-18.md` § 0 and § 2 (five speeds + one loop, two easings, transform and opacity only).

- **The unread badge is a number, not an alarm.** The host bar's bell (`app/(hub)/layout.tsx`) asked for `pulse`, so the badge ran `sn-pulse 1.7s infinite` and a gold `sn-ring 2.6s infinite` on every host page, forever. The ring animated `box-shadow`, a paint every frame. The `pulse` prop is gone from `UnreadBellBadge`, so no bar can turn it back on. The `sn-ring` keyframes are gone with it. `sn-pulse` stays: the live dot uses it.
- **The bell's pop-over and the account menu open in Move on Settle** (`--sn-m-move`, `--sn-m-settle`) instead of a typed `0.3s ease`. This covers the bell's sheet and card, and the account menu's panel and side drawer. They keep the same paths (transform, plus opacity on the computer). Reduced motion: the global freeze stops them.
- **Guard:** new `app/_components/the-top-bar-moves-by-the-standard.test.ts`. It checks that nothing in the bell loops, no bar passes `pulse`, the ring keyframes are gone, both menus open on the tokens with no typed speed, and every keyframe they draw moves only transform or opacity. Three sabotages were each seen red, then restored.
- No migration. No new server action. `lint-motion-raw` counts only fell.

SPEC IMPACT: None. It builds the drawn still top bar and the MOTION_STANDARD tokens.

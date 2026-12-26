## 2026-12-26 · fix(admin): fee rows read whole on a phone, and a help note is plain and solid

- **Fees owed · Paid fees:** at 375 px a chip and a button left the supplier's name as "S…" and hid the amount. On a phone the chip and button now sit under the name, and the name, amount and event show whole (`TemplateRow stack`; other rows unchanged, wider screens unchanged).
- **An admin without Payments:** the "Ask the owner" line wraps under its button instead of running over the row (`AreaFence note="side"`).
- **ⓘ notes, everywhere:** a note no longer takes its heading's capitals, and its background is solid, so the page's words do not show through it.

SPEC IMPACT: None. The design standard already keeps glass to the thumb row and bottom pill.

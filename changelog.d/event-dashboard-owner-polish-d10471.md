## 2026-12-02 · fix(event dashboard): owner's phone review of Today, Guests and Suppliers, in light and dark

These are polish fixes inside the approved drawing `prototypes/event_dashboard_simpler_2026-12-01/`. Nothing is redesigned.

- **Today**
  - Each Your services row is now a full-width row: name, then one state line, then one action. Before, the old grid crushed it to "Pa… · On".
  - The "more plan tasks" icon lines up with the list's icon column.
  - In dark mode, the name strip on a paper or image cover is dark with the top-block glow, not a light band.
- **Guests**
  - The "get a notice when guests reply" ask is drawn under the pinned row. Before, the fixed row hid it, leaving an orphan "Yes · Not now" and a gap.
  - New guard: `guests-notices-sit-under-the-pinned-row.test.ts`.
- **Suppliers (booked)**
  - ⚙ sits on the title row; it no longer stands alone on a row of its own.
  - "Waiting for your first payment" shows once, as the row's next step only.
  - The price nudge reads "add their price so your budget counts it".
  - Long names wrap to two lines.
- **Chapter sheet**
  - Each choice reads as the chapter name plus one quiet line (venue · guests).
  - The list opens as its own sheet inside the 16 px gutter.
  - The kicker is a plain line.
  - "Done ✓" is spaced from the hint.
  - A save that hangs stops after 15 s with an honest error instead of "Saving…" forever.
- **Bottom bar:** the count badge ("9+") grows outward from the icon's corner instead of over the glyph.
- **Loading:** on Today, Guests and Suppliers the page's own Ghost skeleton shows. The gold "loading" veil no longer draws there.

SPEC IMPACT: None. This is polish inside the approved drawing. A data finding on the owner's own event (the church tagged on the wrong chapters) is reported to the controller and not changed.

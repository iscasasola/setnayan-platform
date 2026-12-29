## 2026-12-30 · fix(pop-ups): the guest card holds the page behind it still, and the shared menus close with Escape

- The label menu on People, a guest's Invite menu and the "Add a loved one" drawer ignored Escape and never took the focus. The guest card let the page behind it scroll. Each was drawn a moment after its keyboard and page lock had looked for it.
- A guard fails any pop-up that draws nothing at first but says it is already open.

SPEC IMPACT: None

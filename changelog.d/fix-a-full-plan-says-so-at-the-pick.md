## 2026-12-31 · fix(service card): a service the plan has no room for is said when it is picked

- The card maker counts the plan's room when it opens. A service of another kind of business that does not fit is said right there, with See plans and Pick another service. What was typed stays.
- It no longer asks "Add … to what you do?" for such a service.
- When the room could not be read nothing is said, and the save decides as before.

SPEC IMPACT: None

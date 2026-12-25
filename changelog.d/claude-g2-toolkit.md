## 2026-12-25 · fix(supplier): an installed payment plan opens with its payments

- A payment plan installed from the Toolkit opened empty, at "0% of the total", and saving it then would have replaced the plan's payments. It opens filled in now, as its page says.

Guard: `lib/toolkit-templates.test.ts` (all eight plans go in and come back the same).

SPEC IMPACT: None.

## 2026-12-10 · fix(guests, telemetry): a folded March heading is whole; steppers and photo pickers stop filing false faults

- **March, folded** (owner, live, 10 Dec: "When march folds"): every heading but the last lost the lower half of its words. A Guests March heading tucks 12 px up (`-mt-3`) under the walks above; with the section above folded it slid over that heading, and its paper covered the words. It now tucks only when the section above is open. 🔒 `a-folded-march-heading-is-whole.test.ts`
- **Fault watcher, steppers:** "Next month" (11), "Previous month", "More guests", "Zoom in/out" were the top rage taps on Admin › Problems. Paging a calendar a year ahead is meant to be fast, and each tap answered. The stepper allow-list now takes step words followed by the noun they step. A slow "Next step" or "More options" still counts.
- **Fault watcher, photo picker:** "Upload a photo — tap did nothing" was the phone's own picker, opened through a hidden file input the page cannot see. That input's click now counts as the tap's answer. 🔒 `lib/telemetry/a-stepper-is-not-a-rage-tap.test.ts`

SPEC IMPACT: None.

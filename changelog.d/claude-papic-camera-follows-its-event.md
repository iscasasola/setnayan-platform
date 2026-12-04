## 2026-12-03 · fix(papic): the guest camera opens as the event it was opened from

The owner opened Papic from Kale & Ice's Event Hub. The Kwento asked "Tell Ana & Miguel the story?", and the shots were filed to Ana & Miguel. The camera page took the browser's ACTIVE guest pass, which belonged to another event, and never asked which event `?from=` named.

- `app/papic/guest/page.tsx` now asks for the pass OF the `?from=` event. A pass for any other event counts as no pass there, so the existing doors decide: host camera, adopting a signed-in seat, or "Open your invitation first".
- Kwento (`/api/papic/kwento`) and tagging (`/api/papic/guest-tag`) now name the camera's event (`?event=`) and refuse a pass for any other event, the same way `guest-capture` already did.

Not changed: `/papic/decorate` (it carries no event) and the mission, pool and terms routes, which still read the active pass.

SPEC IMPACT: None (bug fix).

## 2026-12-06 · fix(demos): the pricing quiz goes; the Papic demo gives 5 credits and saves to the phone

Owner rulings, 6 Dec (consolidation report § 8.6).

- **The pricing quiz is removed** (owner: "remove pricing quiz"). `/pricing/plan` forwards to `/pricing` from the one middleware list (`lib/legacy-redirects.ts`; no Vercel route). The questionnaire's code (`app/(shell)/pricing/plan/`, `lib/old-way-costs.ts`) is deleted. Its link and tour step on `/pricing` are gone, and so is its app-shell row. `/pricing` alone shows the plans, each with its `PlanBuyCta`.
- **The Papic demo gives 5 credits,** shared by both phones (`DEMO_SHOT_CAP` 3 → 5 in `lib/demo-sessions.ts`, still the one source). Every word says "credits", never "shots".
- **Each photo goes straight to the phone that took it,** in the same shutter tap, through `saveFileToDevice` (`lib/save-to-device.ts`), in the look picked on the big screen. A save the browser would not start keeps one "Tap to save", and a failed one says so with Try again. Nothing says a photo is kept by Setnayan.
- **The demo pop-up is retired** (`papic-demo-overlay.tsx`). `/papic` and `/papic/try` show the two codes on the page, as they already did. The Papic row in the Studio list no longer carries a pop-up demo, and the page chrome holds one socket fewer.
- Not changed: the camera page and face tagging (they need a drawing the owner has not OK'd).

SPEC IMPACT: The pricing quiz is removed (`/pricing/plan` → `/pricing`), and `DEMO_SHOT_CAP` is 5 shared credits. Both are the owner's 6 Dec rulings (report § 8.6); the controller records them in the corpus.

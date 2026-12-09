## 2026-12-09 · fix(event services): the Pay button shows when Event services opens as a sheet

Owner's iPhone, live: the event Home opened Event services as a bottom sheet. He ticked "More guest photos" and there was no Pay button anywhere, so nothing could be bought.

- Cause: the cart bar stands in `ThumbDock`, which drew it into `<body>` at the thumb layer (`--sn-z-thumb`). The sheet stands above it at `--sn-z-modal`, and its lock makes everything else on `<body>` inert. The Pay bar was under the sheet and could not be pressed. The Apple step ("1 of 2 · Event Pro", the pop layer) had the same hole.
- `components/thumb-dock.tsx`: inside a sheet or a risen screen (`InSheet`), the row is drawn in place, standing at the foot of the sheet's own scroll (`.sheetLine`, sticky). This is the rule the supplier's thumb row already keeps. Off a sheet nothing changes.
- `event-services-view.tsx`: the Apple step goes into the dialog the page is open in, else `<body>` as before.
- `event-services-website.css`: the bar's home-indicator room inside a sheet.
- Other sheet-opened pages that use `ThumbDock`: none. Event services is the only event panel that uses it; supplier panels use `SupplierThumbRow`, which already keeps this rule.
- 🔒 `app/dashboard/[eventId]/studio/website-pro/the-pay-bar-shows-in-the-sheet.test.ts`: the Pay button is inside the real `Sheet`, on the web and in the app.

SPEC IMPACT: None.

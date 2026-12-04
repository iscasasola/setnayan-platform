## 2026-12-03 · feat(dashboard): "Your logo": download it, send it to suppliers

The owner asked for the couple's logo to be easy to reach from the dashboard, not inside the Event Hub (3 Dec 2026). The approved drawing is `logo_dashboard_2026-12-03_fable.html` v2.

- **Today:** the logo sits as a 48 px tile beside the names in the cover band. Once the band pins, the same tile rides the pinned line at 28 px. With no logo yet, the tile shows the couple's initials, dashed.
- **Event Details › Logo / monogram** (the read-only page helpers see; the couple's Event Details is Home's ⚙ sheet now): the row shows the logo as a thumbnail and opens the same sheet. The Logo studio is one tap further, through "Change your logo".
- **The "Your logo" sheet:**
  - **Download** as a 3000 px PNG (transparent or on white) or as SVG. Colours: the logo's own, the event colour, black or white. Files are named after the event slug, e.g. `cale-ice-logo-3000.png`.
  - **Send** to suppliers through the shipped chat send: the PNG arrives as an ordinary attachment with an optional note. Every open supplier chat for the event is listed, with booked suppliers ticked first. Each send is reported one by one.
  - Hand-added suppliers get **Share…**, which opens the phone's share sheet.
- **Which logo:** always the one guests see (`heroMarkSvg` on the live row), never an unapplied Maker draft. The sheet says when a draft is waiting.
- Read and send are one folded server action (`_actions/logo-share.ts`), and sending refuses a limited helper (`vendors` area).
- The tile's face comes from the render's one event row; `logo_wanted` was added to `DASHBOARD_ROW_CARRIES`. It costs no extra request.

SPEC IMPACT: new couple-side surface ("Your logo" sheet) with two doors (the Today cover band tile and the Event Details logo row). No schema change. Supplier chats receive the logo as a normal image message.

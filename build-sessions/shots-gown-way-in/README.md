# Gown Maker way in: build beside drawing (PR #8699)

Drawing: `prototypes/gown_maker_way_in_2026-12-03/index.html` (Setnayan-specs, merged PR #43), cropped per frame, light theme.

Build: dev labs on sample reads, run headless at 390×844 and 1280×900. No database (dummy Supabase address).
- `/dev/gown-maker-lab?view=wayin&fx=…`
- `/dev/gown-shop-lab?view=looks`

`<frame>-390-beside-drawing.png` puts the drawing on the left and the build at 390 on the right. `<frame>-1280.png` is the same build state at 1280.

No dark shots: the app is light-locked. See `apps/web/app/globals.css:95-100`: there is no `prefers-color-scheme` rule, `darkMode: 'class'` is set, and `.dark` is never added. An emulated dark device renders light.

## Frames

| Frame | Build source | Notes |
|---|---|---|
| A1 | `fx=cards` (1st card) | |
| A2 | `fx=tray-couple`, press ＋ | Tile at the end of Ask. Fixed in this push: it had landed under the Share word (the Cake tile too). |
| A3 | `fx=tray-vendor`, ＋ › For your service | |
| A4 | `fx=maker-loading` | |
| A5 | `fx=maker` | The one-time note is shown. The stage shows the default mark, not the shop's "CB" (no brand reader). |
| A6 | `fx=maker-failed` | |
| A7 | `fx=send`, panel opened, scrolled to Send | |
| A8 | `fx=send-anon`, panel opened, scrolled to Save and send | Fixed in this push: "Your email" was squeezed beside its box. It is now `TypedRow boxed`, with the name above and the box below. |
| A9 · A10 · A11 | `fx=cards` (3rd · 4th · 5th card) | A11 is shot as "Couldn't read" only. The card's loading state has no lab seed. |
| B1 | `/dev/gown-shop-lab?view=looks` | |
| B2 | `fx=share` | **Differs:** the build's Design and Event are bare dropdowns with no name above and no look thumbnail. |
| B3 | `fx=share`, Event ▾ pressed | **Differs:** the shipped PickMenu opens as a popover at 390, not as a rising sheet. |
| B4 | `fx=share`, Booked pressed | **Differs:** the drawing puts "Their date" in this sheet. The build takes the date on the shipped Booked QR form (the next screen). |
| B5 | `fx=share-making` | |
| B6 | `fx=share-done` | The shipped QrCard. Share, Copy and Download are below the fold at 390. |
| B7 | `fx=share-empty` | |
| B8 | `fx=share-failed` | |
| C1 / C2 | `fx=landing` | **Design block only**, beside the C1 drawing. The full landings need a live shop read. **Differs:** the drawing shows a gown picture in the block; the build shows words only. |
| C3 | `fx=landing-ghost` (the route's `loading.tsx`) | |
| C4 | not shot | Needs a failed read on a live shop. With no database at all, `/{shop}/invite` cannot tell a shop from an event and shows the invitation route's own error page, which is not C4. |
| C5 | not shot | Needs a Booked code that has already been used. The page is unchanged and shipped. |
| C6 | `fx=cards` (6th card) | Her side. The shop's side (7th card) was not cropped. The 1280 shots of A1, A9–A11 and C6 are the top of the same cards page. |

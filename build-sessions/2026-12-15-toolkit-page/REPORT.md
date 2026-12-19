# Business · Promote · Toolkit · Badges open full screen, like Settings (15 Dec 2026)

Owner, on the phone / Mac app, supplier side:

1. *"Toolkit going as a pop up. does not give the right interface for the toolkit. fix this"*
2. *"Business, Promote, Toolkit, Badges should be like settings with a full screen interface"*
3. *"with an exit on the upper left"*

## What was wrong

The Shop tab draws six tiles: Business · Promote · Toolkit · Badges · Plan · Settings. Plan and Settings rise full
screen (`@rise/(.)settings` → `RiseRoute` → `RiseScreen`). The supplier panels of 6 Dec (c431ed968a "the pages behind
the five supplier tabs open on top of their tab", with #8833's `?panel=`) gave the other four the `sheet` frame: half
the screen on a phone, a 440 px drawer on a computer, ✕ at the upper right. The Toolkit — a store with shelves and a
page per widget — was squeezed into that half sheet (`before-390-toolkit.png`, `before-390-toolkit-inner.png`).

## What changed

- `lib/supplier-panels.ts` — the four tiles' panels, and the Toolkit's shelf and widget pages, are `rise` (the full
  screen), not `sheet`.
- The exit is the first thing in the full screen's head. For these four the head runs the whole width, so on a computer
  ✕ sits in the upper left corner (the shared head, Settings' too, centres it over the 48 rem column: x = 272 at 1280),
  and its target is 44 × 44 (it was 40 × 44). `supplier-panel.css`.
- One step inside the Toolkit (a shelf, a widget's page) the head wears the page's own name over "Toolkit", and ‹
  ("Back") stands where ✕ was, one page back. Before this, a risen page's pinned row dropped its ‹ and its title and
  nothing else said the page's name. `panel-name.tsx`, `supplier-panel.tsx`.
- The full screen keeps the pages' side margins. Inside a panel a page's root column gives up its own padding
  (`panel-body.css`), and a risen supplier page got none back, so these would have run edge to edge; the frame's column
  carries 16 px (24 from `sm`) and 12 px under the head for these four, as the sheet did.
- Back inside the Toolkit steps one page back. The router's push wrote the new entry without the screen's history mark,
  so Back from a widget's page closed the whole Toolkit; the page that arrives now marks its entry
  (`markEntryForOpenLayer`, `lib/use-back-closes.ts`).
- ✕ on the Toolkit after a visit to a shelf steps back to Shop; it used to replace the address and leave a dead entry
  (`use-panel-doors.ts` remembers every address opened by a press, not only the last).

Not changed: each page on its own address (a typed URL, an email link, a reload) is the whole page with its own ‹ and
title, as before — the same as Settings. `?maker=` still opens its maker over Shop. Motion: the four grow out of the
pressed tile (the query panels' shipped motion); Settings slides up from the foot (`kind="stack"`).

## Walk

The real `ShopCover` tiles, `SupplierPanelDoors`, `SupplierPanel` → `PanelFrame` → `RiseRoute` → `RiseScreen`, and the
real Toolkit / Your awards screens on the supplier lab's fixtures, bundled with esbuild (`harness/`; `next/navigation`
is a stand-in router that, like Next, writes a fresh history state on every push). Chromium, 390 × 844 touch and
1280 × 800 mouse. Business and Promote bodies are stand-in rows (their pages read the database); their frame is real. The lab wraps the
Toolkit in one more box than the page does, so its gutter reads 32 px in the shots; the page's is 16.

| Step | 390 touch | 1280 mouse |
|---|---|---|
| Shop → each of the four tiles | full screen 390 × 844, ✕ "Close" at 16,8 · 44 × 44 | full screen 1280 × 800, ✕ at 16,8 · 44 × 44 |
| ✕ | back on Shop, same scroll (180 → 180) | same |
| Toolkit → "Your widgets" | same screen; head "Widgets / Toolkit", ‹ "Back" at 16,8 | same |
| → a widget's page | same screen; head "<widget> / Toolkit", ‹ | same |
| ‹ · ‹ · ✕ | widget → shelf → Toolkit → Shop | same |
| phone / browser Back, twice from a shelf | Toolkit, then Shop | same |
| Esc on Your awards | closes to Shop | same |
| a widget's page loaded on its own `?panel=` address, ‹ | lands on Shop | same |
| each page on its own address | whole page, own ‹ and title, no pop-up | same |

Every step with its address is in `walk-steps.txt`. No page error, no sideways overflow.

Before (main): each tile opened a sheet — 390 × 439 at y = 405 on the phone, 440 × 800 at x = 840 on a computer, ✕ at
the upper right (`before-*.png`).

## Not verified here

The real Next router (no `next dev` here) and a real iPhone / the Mac app's web view. The history steps were walked on
the stand-in router; under Next, if a late commit of a streamed page rewrites an entry without the mark (the hazard
`rise-route.tsx` already notes), Back from a widget's page closes the screen and re-opens the Toolkit's front instead of
its shelf — one page further back, nothing lost.

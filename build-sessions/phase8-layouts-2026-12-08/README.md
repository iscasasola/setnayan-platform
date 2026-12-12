# Phase 8 · the missing layouts for hosts, events and suppliers · 8 Dec 2026 · DRAWINGS (not yet approved)

> Drawing and plan only. No app code is touched, nothing is merged, nothing goes live from this folder.
> It finishes the list in the consolidation plan (PR #8867, `build-sessions/consolidation-final-2026-12-08/PLAN.md` § 3 "Phase 8",
> "Still to draw"), for the three areas the owner put first on 8 Dec: *"focus on the user, events, and suppliers first"*.
> Public and admin layouts wait. The sign-in door is not drawn: the owner likes the shipped sign-in.

Open `index.html` first. It links the eight new boards beside the 25 boards of 6 Dec
(specs corpus, `prototypes/house_templates_2026-12-06/`), and `PLAN.md` gives the build batches.

| Board | File | Screens it carries |
|---|---|---|
| 1 · Chat thread | `layout-chat-thread.html` | host, supplier, coordinator and group threads |
| 2 · The one shop editor | `layout-shop-editor.html` | the three supplier pages that edit one public shop page |
| 3 · The one start flow | `layout-start-flow.html` | how a new host starts an event and a new supplier opens a shop |
| 4 · The sample event | `layout-sample-event.html` | `/sample` and the old tour pages that forward into it |
| 5 · Photo gallery | `layout-photo-gallery.html` | 9 kept screens |
| 6 · Add-on or lock card | `layout-lock-card.html` | 8 kept screens |
| 7 · QR or share-link card | `layout-qr-share-card.html` | 6 kept screens |
| 8 · Home dashboard | `layout-home-dashboard.html` | 6 kept screens (drawn as shipped: the owner likes them) |

## What every board shows

- **Proposed:** Full · Empty · Failed read · Loading at **375** and at **1440**, each in **light and dark**
  (dark keeps the glow on the top block, HOUSE K2). Then the frames that are particular to the layout.
- **Now:** the 6 Dec audit shots of the screens it will hold, and what ships today.
- **Routes and notes:** every real route the layout carries, with its page file and build batch; the rules it follows; what it removes.
- **Owner questions:** the FUNCTION questions, numbered, each with what ships today and a recommendation. Look choices
  are listed apart from them, because the controller decides those.

## How the boards are made

- **Script-free.** Each `.html` is one self-contained file with no JavaScript. The switch is four radio inputs.
  Fonts load from Google Fonts (Hanken Grotesk, Space Mono, Cormorant Garamond), as on the 6 Dec boards.
- **The same stylesheet as the 6 Dec boards, not a copy.** `_src/ht.mjs` imports `css.mjs` and `lib.mjs` from the corpus folder
  `prototypes/house_templates_2026-12-06/_src/`, so the tokens, the frame and the notes style are the same by construction.
  `_src/lib8.mjs` adds only the two sizes this brief asks for (375 and 1440), the fourth tab and the routes table.
- **No price, no count.** A dashed slot marks a value read at runtime; its `title` names the one reader or catalogue.
- **To run it again:** export the corpus folder, unpack the Lucide icons beside its `lib.mjs` (`_src/package/icons/*.svg`),
  put the audit shots in one folder, then `HT_SRC=<corpus _src> SHOTS=<shots folder> node _src/build.mjs`.
  The shots are read from `origin/audit/design-2026-12-06-{couple,supplier,public,guest,team}` under
  `build-sessions/design-audit-2026-12-06/`; `_src/shots.txt` lists the files used.

## Status

Nothing here is approved. Each board's questions are the owner's; `PLAN.md` § "What blocks each batch" says which batch waits on which answer.

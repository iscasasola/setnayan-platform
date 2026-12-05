# House templates · 6 Dec 2026 · DRAWINGS (not yet approved)

> **PARKED HERE, NEVER MERGE.** This folder belongs in the specs corpus at
> `iscasasola/Setnayan-specs` → `prototypes/house_templates_2026-12-06/`, on branch `design/house-templates-2026-12-06`.
> The cloud session that drew it was refused push access to the specs repo, so the folder is parked on this
> platform branch until someone with access moves it. `DECISION_LOG-rows-to-append.md` holds the five rows to add at
> the bottom of the corpus `DECISION_LOG.md`. No app code is touched.

Owner, 6 Dec: *we design SCREEN TEMPLATES and every page adapts to them.* The consolidation audit (platform PR #8809)
found about 185 screens still in the old design. This folder draws about 25 boards once, so builders can move each
screen onto a template, look only: **6 shared pieces + 5 page templates + 14 layouts.**

Open `index.html` first. It links every board and maps each layout to the screens it covers.

| Part | Files |
|---|---|
| A · Shared pieces | `piece-button` · `piece-popup` · `piece-confirm` · `piece-states` · `piece-loading` · `piece-toast` |
| B · Page templates | `template-public` · `template-host` · `template-supplier` · `template-guest` · `template-admin` |
| C · Layouts | `layout-list-row-sheet` · `layout-record-folds` · `layout-public-shop` · `layout-directory` · `layout-pricing` · `layout-step-setup` · `layout-numbers` · `layout-settings-form` · `layout-maker-tool` · `layout-join-accept` · `layout-guest-hub-page` · `layout-live-control` · `layout-print-sheet` · `layout-public-story` |

## How the boards are made

- **Script-free.** Every `.html` is one self-contained file: no JavaScript, the stylesheet is inlined. The one switch
  (Proposed / Now / Notes) is three radio inputs. Fonts load from Google Fonts (Hanken Grotesk, Space Mono, Cormorant Garamond).
- **Real tokens.** Colours, radii and motion are the shipped values (`apps/web/app/globals.css` "ONE COLOUR SET, BY JOB",
  `supplier-look.css`, `admin-look.css`) and HOUSE_DESIGN_STANDARD Parts B to F, I and K. Where the corpus and the shipped
  token disagree (card radius 12 vs 14, hairline vs soft lift) the corpus is drawn and the gap is listed in the board's Notes.
- **Frames are real, fluid screens.** Each frame is a container; the same HTML reflows by container query at
  320 · 390 · 720 (foldable open) · 1024 · 1280. Wide frames are drawn at half scale.
- **No price, no count.** A dashed slot marks a value read at runtime. Its `title` names the one reader or catalogue.
- **Generated.** `_src/` holds the generator as it was run (`css.mjs` is the one stylesheet, `lib.mjs` the frame and
  piece helpers, one module per group of boards). The `.html` files are the drawings; `_src/` is how they were made, kept
  so a rule change is one edit, not 25. To run it again it needs two inputs that are not committed: the Lucide icons
  (`npm pack lucide-static`, unpacked beside it) and the audit's "today" screenshots (read from the platform's
  `audit/design-2026-12-06-*` branches; paths are at the top of each `layouts-*.mjs`).

## What every template and layout board shows

FULL · EMPTY · FAILED READ · LOADING, in light and dark with the K2 glow on the top block (public signed-out pages are
light only today and say so; the guest Event Hub shows two couple themes instead of dark), then the K5 sizes
320 · 390 · foldable open · 1024 · 1280.

## Status

Nothing here is approved. Each board's Notes lists its open questions. The standards conflicts found are listed at the
foot of `index.html`.

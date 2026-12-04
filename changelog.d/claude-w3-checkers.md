## 2026-11-29 · fix(checkers wave 3): guest card skeleton · credit(s) left · contracts empty state · one Tab stop per uploader

From the 27 Nov walkthrough list re-measured on 29 Nov (rows C11b, C17c, C18e, G16b):

- **C11b** — the guest card (the Guest list's ≥1280 panel and the sheet the March and Seats open) waited on the sentence "Opening their card…". It now draws a skeleton of the card's fold rows (`FoldRowsSkeleton` in `components/skeletons`); the words stay for screen readers only.
- **C17c** — Home's Papic tile and Details' Papic row read "1 credits left". Both now go through `countNoun` / `formatCount` ("1 of 1 credit left").
- **C18e** — the booking workspace's empty contracts block explained itself in two sentences. It is now the shared `ContractsEmptyState`: "No contracts yet." plus [Open chat], the same as the Contracts page.
- **G16b** — five clipped file inputs that a visible button (or the chat ＋ sheet's rows) opens were a second, invisible Tab stop: the Pabuya gift screenshot, the manual supplier photo, the Logo Maker image layer, the logo upload (while a logo is shown) and the chat attach / camera / photo inputs. They now leave the Tab order. Inputs whose only way in is a `<label>` stay the keyboard's way in (the rule in `one-tab-stop-per-control.test.ts`). The guard now scans the whole `app/` + `components/` tree.

Guard: `lib/wave-3-checker-fixes.test.ts` (5 tests; all 5 fail on main before this change).

SPEC IMPACT: None — fixes to already-drawn screens; no product decision changed.

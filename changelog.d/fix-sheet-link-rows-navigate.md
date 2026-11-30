## 2026-11-30 · fix(sheets): a link row inside a sheet navigates again (Home → event card → Open Dashboard)

Live fault on build 1f7be94, from the owner: *"the browser cannot jump to dashboard?"* On Home, a tap on the event card opened its menu sheet, and a tap on "Open Dashboard" closed the sheet but never left Home. The RSC fetch returned 200, the address stayed put, and the console showed `AbortError: Transition was skipped`.

- **Cause:** the row's tap both closes the sheet and starts the navigation.
  - The sheet holds the phone's Back through `useBackCloses` (`lib/use-back-closes.ts`), and its clean-up stepped back through its own history entry one tick later.
  - The bar-set slide (`bar-set-slide.tsx`) starts `router.push` a frame later still, inside the View Transition.
  - The Back's popstate restore cancelled the push. The slide's 1.2 s valve then skipped the transition.
- **Fix:** the hook notes a press on a link that leaves the page (`pressLeavesPage`). A layer that closes within 600 ms of such a press drops its mark from the entry (`layerCloseStep` → `strip`) and does not step back, so the navigation pushes the next page.
- Every sheet, rise screen and lightbox built on `useBackCloses` gets the fix, including Open Chat, Open your Memories and the whole-page Event Hub row.
- **Trade:** the closed sheet's same-address entry stays under the new page, so a Back from there lands on the same Home again.
- **Guard:** `lib/a-link-in-a-layer-still-navigates.test.ts` (the rule, plus the race on a model of the history stack). `lib/the-layer-back-is-owned.test.ts` follows the new wiring.

SPEC IMPACT: None

## 2026-12-08 · fix(states): one ErrorState and one Try again for the host, event and supplier error screens (consolidation Phase 5)

Drawing: specs `prototypes/house_templates_2026-12-06/piece-states.html` ("Error: three beats, what broke, what survived, what to do. Lead with what survived. One Try again." · "What it removes: hand-made error cards in five error.tsx files"). Rules: HOUSE F4, Law 7.

- **One Try again.** `TryAgain` moved from the supplier folder (`vendor-dashboard/_components/set-two/try-again.tsx`) to `app/_components/states/try-again.tsx`, beside `ErrorState` and `EmptyState`. It still re-runs the read in place (`router.refresh()`). In an error boundary it also takes `reset`, so the segment is drawn again after the fresh read. The supplier's failed-read frame, the four Studio pages and the `/u` boundary now import it from `states/`. The old path is a one-line pointer, kept only for the guest Event Hub's import (`app/[slug]/…/were-you-there.tsx`, held by an open PR).
- **The error screens wear the one ErrorState**, inside their area's shell, never a full-screen takeover:
  - **Seat plan** (`dashboard/[eventId]/seating/error.tsx`): "Couldn't open the seat plan". It says "Your tables and guest list are safe. Nothing was lost." One Try again replaces the old "Reload the plan" and "Refresh from saved" pair.
  - **Supplier console** (`vendor-dashboard/error.tsx`): "Couldn't open your shop console". It says "Your shop, cards, bookings and chats are safe." The main button is Try again; "Switch to customer view" is the neutral way out.
  - **A person's page** (`u/error.tsx`): it already used ErrorState, and its hand-made button is now the one Try again.
  - Each still reloads a stale open tab once, records the crash, and shows the reference with its Copy button.
- **Guards:**
  - New `app/_components/states/one-error-state.test.ts`:
    - (1) Every `error.tsx` under the host, event and supplier areas draws ErrorState with TryAgain and `reset`. None draws its own heading or button. None reads like emptiness or success. All four beats are filled.
    - (2) TryAgain is defined once.
    - (3) TryAgain refreshes, then redraws, and never navigates.
    - Four sabotages were each seen red, then restored.
  - Extended: `set-two-reads-are-honest.test.ts` rule 0 now reads the moved file. `account-pages-tell-the-truth.test.ts` follows the `/u` boundary to the one Try again. The release rehearsal's sweep finds the two boundaries by the ErrorState title (`[data-error-boundary] h3`, `ERROR_SCREEN_HEADINGS`), and its guard checks that.
- **Not in this PR:** admin and public (`app/error.tsx`) boundaries; the guest Event Hub's `app/[slug]/error.tsx` (and `papic/me`, which re-exports it), held by an open PR; the budget page's own retry link (`budget-screen.tsx`, its drawn look) and the admin `ReadFailed`, which fold in their own passes. The board's open question on ErrorState's own look (the 3 px top edge and labels vs a hairline card) is left for the controller, so ErrorState itself is unchanged.
- No migration. No new server action.

SPEC IMPACT: None. It builds the drawn error state with the shipped ErrorState.

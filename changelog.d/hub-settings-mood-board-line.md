## 2026-12-01 · fix(hub): Hub ⚙ › Event info names where the Mood Board really is

Live fault F4 (event dashboard walk, 1 Dec 2026): Hub ⚙ › Event info said "Mood Board and dress
colours · **In Event › Mood Board**". There has been no "Event" menu since the bar became
Today · Guests · Suppliers · Memories · Hub. The row's door (`/studio/mood-board`) lands the couple
on the Maker's Look › Mood Board, so the line now reads **"In Hub › Look"**.

- `launch/_components/hub-settings.tsx` — the `mood` row's `line`, and the `HUB_EVENT_INFO` docblock.
- `lib/maker-parts.ts` — the same retired words in two comments (the Dress code door).
- 🔒 `lib/the-hub-settings-sheet-holds-the-rest.test.ts` asserts the new line and that "Event › Mood Board"
  is gone from the sheet. SABOTAGE seen red: restoring the old line.

SPEC IMPACT: None — wording only; the approved v17 gear sheet named the menu before the bar was renamed.

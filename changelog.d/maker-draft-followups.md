## 2026-12-23 · fix(makers): drafts keep the jewellery set and the gown step, and the draft line stays clear of the controls

Follow-ups to the on-device maker drafts (#9207).

- **Jewellery:** the draft now keeps the other pieces ticked to go with the piece being designed as a set. Reopening the maker opens the set again (this piece first, the ticked ones ticked). Ticking a piece in or out is kept too. A ticked piece the jeweller no longer makes leaves the set; the piece being designed must still fit, or there is no draft.
- **Gown/Attire:** a restored draft now reopens on the step where she stopped (Measurements or Design, the same step, fine-tune on or off; Review and send if she stopped there), not always on Design. The step rides beside the design: moving between steps alone never makes a draft. Older drafts without a step open on Design as before.
- **Phone check:** the "Picked up where you left off · Start fresh" line sat at a fixed 64 px. Checked in the dev labs at 390×844 and 360×740, it covered a two-line head (Shoe at 360, Bag) and the Shoe stage's 3D button. It now sits just under the maker's own head (measured, so the notch is always above it) and steps down past any button, tab or chip it would cover, never into the lower half of the screen.
- **How it works:** `lib/maker-design-draft.ts` keeps an optional `aside` with a draft (read with `readMakerDraftRecord`); `useMakerDraft`'s `keep(value, aside)` compares only the design, and `restore`'s check receives the aside. `makerDraftLineTop` places the line.
- **Shops:** nothing changes.

Guard: `lib/maker-drafts-keep-the-set-and-the-step.test.ts` (and `lib/maker-design-drafts-are-kept-until-sent.test.ts` updated).

SPEC IMPACT: None. No table, no server write.

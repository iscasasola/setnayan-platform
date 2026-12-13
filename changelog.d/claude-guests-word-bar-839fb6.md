## 2026-12-10 · feat(guests): the add box becomes a word bar on the search bar; both search-bar drags removed

The owner approved the drawing in PR #8963 (`build-sessions/guests-add-box-2026-12-10/`) on 10 Dec: "Yes, build both". It is built on the shipped Guests screen and the shared `ThumbRow`. No second page.

- **The word bar.** While the Guests box adds, one bar rides on the search bar: the preview line ("→ Ana Cruz · +1 · Groom's side · Family"), the one main "＋ Add", and a row of chips. It moves with the keyboard and opens below the field on desktop.
  - The chips are in the order Side · Plus (+1…+4) · Group (the standard groups, the couple's own on the guest's side, "＋ Group") · Role (the event's roles, in the couple's words). Each is labelled with the exact word the box reads ("Groom", "+1", "#Family", "+Ninong"), so the chips teach the typing.
  - A tap lights the word for this guest and keeps the name clean (P1). Side, plus, a standard group and the role are one-of each: tapping one swaps. A lit chip goes dark on a tap. A chip lit by a typed word takes that word out of the box.
  - The picks stay lit for the next names (P2). The four dropdowns and their footnote are gone.
  - "＋ Group" opens the shared new-group strip in the bar. The new group is made on the guest's side and lit.
  - "#Family" (any standard group's name) is the standard group, never an own group of that name. What is typed still wins over a pick.
  - Pure model: `lib/guest-word-chips.ts` (`addWordChips`, `tapWordChip`). The bar draws what it returns (`search-add-card.tsx` › `AddWordChips`).
- **Both search-bar drags removed (R1).** The shared `ThumbRow` no longer drags right to add or left to search, so Guests and March both lose it. The "Drag the box right to add…" lines are deleted with no replacement. The auto ＋, a tap on the icon and Enter still add. March's "Walk ▾" now sits in the box while it adds, through the new `ThumbField.addKind`. The Not walking tray's own drag stays.
- **The icon morph is kept exactly as shipped (R2).** `search-add.module.css` is untouched, held by a hash pin.
- **The Group list's Done is pinned (C2).** Done now sits in the list's sticky head row, beside its label, everywhere the one Group list opens. The list body scrolls under it and is capped to the room the bars and the keyboard leave. The old foot row ("Tick as many as apply. · Done") is gone.
- **Guards:**
  - New: `lib/guest-word-chips.test.ts` (chip order, lighting, taps, typed words, "#Family", the preview's side).
  - Changed:
    - `lib/a-search-that-adds-shows-add.test.ts`: no drag anywhere and no drag-hint line returns; the morph's CSS is pinned; March adds a walk by Enter and by ＋.
    - `search-or-add.test.ts` and `one-enter-adds-one-guest-at-once.test.ts`: the one word bar.
    - `drawing-v4-delta-holds.test.ts` case 4: March's box adds by ＋ and Enter, `addKind` = Walk ▾.
    - `the-group-list-follows-the-side.test.ts`: the create moved into `NewGroupStrip`.
    - `an-open-list-sits-above-the-bar.test.ts`: Done is in the pinned head.
    - `a-search-pins-its-first-result.test.ts`: the no-match pin target.
  - Each new or changed assertion was seen red on a sabotage (table in the PR body).
- **No migration. No new server action. No email.**

SPEC IMPACT: DECISION_LOG rows for the 10 Dec owner picks P1 (a tap lights the word for this guest), P2 (Side · Role · Group · Plus become chips and stay lit), P3 (keep the short "＋ Add"); controller C3 (the chips bend HOUSE D2 "any set of choices is a dropdown", allowed by the owner's 10 Dec words); R1 (both search-bar drags removed: this retires the 20 Nov Guests redesign pick 1, March's drag included); R2 (the 🔍＋ → ＋ morph kept as shipped). Corpus prototype note: this supersedes `guest_group_and_fast_add_2026-10-20.html` B2's four pickers in the add flow and A2's foot-row Done.

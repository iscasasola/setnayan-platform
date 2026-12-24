## 2026-12-24 · fix(event hub maker): a scene you add opens at once, and closing a sheet never asks to save

- "Save your 5 changes?", with Discard beside it, came up when a couple only added a scene or a photo and its sheet closed. A save that refreshes the page made the router drop the mark that tells a closing sheet from leaving; the mark is now kept.
- After "Adding your scene…" the page landed somewhere else with nothing selected. The new scene is now brought into view with its toolbar open.
- The first words typed in any new scene were answered with "Changed on another screen a moment ago", with one screen open. An empty box is no longer read as someone else's change.
- The template sheet says "our four favourites" for ★, not "the four approved arrangements".
- The map pin beside a long address in the schedule keeps its size.

SPEC IMPACT: None.

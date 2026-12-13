## 2026-12-10 · feat(walks): the feel kit — walks check what a person sees and feels, not only the page's text

Owner, 10 Dec: *"These are the things i want detected when you conduct walkthroughs on the checkers. How come you do not detect these"* and *"it needs to be universally correct as an app and not just correct in content. but in placement and animation and reaction too."* Every walk had passed the faults he found by hand: a badge flying on its own, a Done off the screen, and folded March headings cut in half. The walks only read page text.

- `lib/words-showing-probe.ts` lists every line of text that is cut (part-covered) or clipped (half outside its box).
- `lib/walk-feel-probes.ts`:
  - buttons under 44 px;
  - buttons in a sheet that sit off the screen;
  - a recorder for layout jumps, things moving apart from their page, late arrivals, presses with no pressed look, and taps answered slower than 0.7 s.
- Each check is a plain browser function, so CI runs it with `page.evaluate` and a walk pastes it (`scripts/print-walk-kit.ts`).
- Proof, server-free, so CI runs it: each check catches its fault shape and stays quiet on the fixed shape (13 cases).
  - `tests/e2e/the-words-probe-sees-what-a-person-sees.spec.ts`
  - `tests/e2e/the-feel-kit-sees-what-a-person-feels.spec.ts`
- `tests/e2e/every-word-is-showing.spec.ts` runs the words check on the Guests › March lab with every section folded (labs only).
- `build-sessions/WALK-FEEL-STANDARD.md` is the standard every walk now follows. Order: host screens → Event Hub → suppliers → admin.

SPEC IMPACT: None (walk tooling).

# Dead taps: proof (9 Dec 2026)

`tap-during-slide.html` is a self-contained page. Open it, press **1 · Start slide**, then press **2** while the page slides.
- Without `?fix=1`, the press on 2 hits `<html>` and the counter stays at 0.
- With `?fix=1`, the shipped module (bundled in the page) ends the slide, and the press counts.

## Results

**Chromium (Playwright), 390 px.** The slide holds for 600 ms, then animates. Taps were sent at 200 ms (during the hold) and at 900 ms (during the animation).

| | touch, hold | touch, animation | mouse, hold | mouse, animation |
|---|---|---|---|---|
| Before | lost (hit HTML) | lost | lost | lost |
| After | lands on the button | lands | lands (handed on) | lands (handed on) |

**Live site, event dashboard, 375 px, test account.** Tap Today, then Memories 58 ms later.
- Before: the Memories press hit `<html>` during the slide, and the page stayed on Today.
- After (module injected): the press was handed to the Memories tab, and the page went to Memories.

**Not run:** iPhone Safari (WebKit). The only simulator was in use by another session.

## Exactly once, and nothing else changes (controller's conditions)

Page: `exactly-once.html`. It has a link, a submit button, a toggle and a sheet trigger, and the slide holds for 600 ms. The test counts each control's real effect: `hashchange`, `submit`, `change`, and the dialog opening.

| Press | Before | After |
|---|---|---|
| Each of the 4 controls, no slide (touch, mouse) | 1 | 1 |
| Each of the 4, during the hold (touch, mouse) | 0 | **1** |
| Each of the 4, during the animation (touch, mouse) | 0 | **1** |
| A drag of 80 px begun during a slide | 0 | 0 (never a click) |
| An 800 ms long press begun during a slide | 0 | 0 (never a click) |
| Keyboard Enter on the focused trigger during a slide | 1 | 1 |
| Reduced motion: no slide starts; tap the link or the sheet trigger | n/a | 1 |

No control ever activated twice.

## The same table without `document.activeViewTransition`

The iPhone's WebKit may not have `activeViewTransition`; it was not available to check here. So the run above was repeated in Chromium 148 with `Document.prototype.activeViewTransition` deleted before the page loaded. That forces the module's other path: the handle it remembers as the slide starts.

- **Before the fix:** every press during the hold or the slide gave 0 activations (16 of 16).
- **After the fix:** the link, submit, toggle and sheet trigger each gave exactly 1, by touch and by mouse, idle, during the hold and during the slide.
- A drag gave 0, and so did a long press.
- A keyboard Enter gave 1. Under reduced motion a tap gave 1.
- The module never starts a View Transition of its own (`one-tab-slide-everywhere.test.ts` #2 is green).

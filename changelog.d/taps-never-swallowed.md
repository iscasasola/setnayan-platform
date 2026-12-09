## 2026-12-09 · fix(taps): a press during a page slide reaches its button; no tap is spent on a hover

Owner, verbatim: *"why are there moments, buttons are unresponsive and it is on the second click before I see them respond. or sometimes, all the buttons on the screen just does not work."*

- **The main cause: page slides swallowed every press.** While a View Transition runs, the browser sends every press to `<html>`. The bottom-bar tab slide holds the old frame for up to 600 ms, then slides for 320 ms. The account / event / shop bar-set slide holds for up to 1.2 s at every width, then slides for 280 ms. For that long, every button on the screen did nothing. Measured in Chromium and reproduced on the live event dashboard: a tap on Memories 58 ms after a tap on Today hit `<html>`, and the page stayed on Today.
  - New `lib/press-cuts-through-a-slide.ts`, mounted once in the root layout (`PressCutsThroughSlides`). A press that starts during a slide ends the slide (the navigation goes on). A touch tap then reaches its button. A mouse click left on `<html>` is handed to the element under the pointer.
  - Before → after, standalone page in Chromium: 0 of 4 → 4 of 4 presses landed (touch and mouse, during the wait and during the slide). Live dashboard with the module injected: the Memories tap now lands.
  - Every rescued press works exactly once. A link, a submit button, a toggle and a sheet trigger, by touch and by mouse, with no slide, during the wait and during the slide: 1 activation each. A drag (over 10 px) or a long press (over 500 ms) is never turned into a click. Keyboard and screen-reader clicks are left alone. Under reduced motion nothing changes. Every handed-on click goes through one helper (`reaimClick`) and is marked (`isReaimedClick`).
  - When it skips a slide, that slide's "Transition was skipped" rejection is not reported as a crash. Only that one is quieted, and only right after its own skip.
  - The slide is ended through its own handle (`activeViewTransition`; where a browser lacks it, the handle is remembered as the slide starts). The module never starts a View Transition of its own.
  - No slide file was edited. `::view-transition { pointer-events: none }` was tried and does not help.
- **Hover-first taps (iPhone):** a `:hover` that makes something appear turns the first tap into a hover. Fixed:
  - Story › Make it yours: the photo ✓ (`.film:hover .tick`), and the words' × (already hidden on a phone), now only show on hover where the pointer can hover.
  - Notifications: the row's More now shows on hover only where the pointer can hover (it is wide screens only, so an iPad).
  - Marketing ⓘ (`site-stage.tsx`): it opened on enter, and the tap's click closed it again. Now only a mouse hovers it open.
- **The sheet handle:** after a drag that lifted off the handle, the next tap on the handle was swallowed. Every press now starts clean (`sheet.tsx`).
- 🔒 `lib/press-cuts-through-a-slide.test.ts` (10: once only, no drag or long press, keyboard untouched, mounted once) and `lib/no-tap-is-spent-on-a-hover.test.ts` (4: Tailwind hover reveals, stylesheet `:hover` reveals, enter handlers that open). Each one fails with its fix removed.

Ruled out:
- A pop-up lock left behind: live open and close on Guests left no `inert`, and `inertBehind`'s undo is already held. A sweep of event Today, Guests, supplier Today and account Home found no invisible layer over the buttons. The scrim's fade-out copy and the boot splash both already let presses through.
- Long tasks while browsing: none over 200 ms in the walk.

Still open, measured, not fixed here: on the guest Event Hub at 4× CPU slowdown, buttons do nothing for 1.0 to 1.7 s after the first paint, until hydration (one 470 to 550 ms task).

SPEC IMPACT: None.

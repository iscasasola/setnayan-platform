# Walk standard: how the app FEELS (owner, 10 Dec 2026)

> *"the page animations, how the app feels to run like an app. mostly for user to their events and event hub and
> suppliers. admin can be last priority … how each element loads, reacts, how buttons work, placeholders, number of
> texts, arrangement of text and buttons … it needs to be universally correct as an app and not just correct in
> content. but in placement and animation and reaction too."*

**Why this exists.** On 10 Dec the owner found six faults just by using the app. Every walk had passed all six:
- a "5" badge flying on its own in the Today → Guests move;
- Today a different white from Guests;
- Home tabs moving differently from event tabs;
- folded March headings cut in half;
- a group's Done pushed off the screen;
- a "Nobody matches" box with too many words.

Walks read the page as **text**, opened each screen in its **first state only**, and never watched **motion**.
**A walk that only lists page text is not a walk.**

## Order

1. Host event screens (Today, Guests, Suppliers, Budget, Plan, and every maker).
2. Event Hub (what guests see).
3. Suppliers.
4. Admin, last.

## For every screen

Run each screen at **375 × 812**, in **light and dark**, in **every state**:
- empty, full, and failed to load;
- folded and open (Fold all);
- every menu and sheet open;
- keyboard up.

| Feel | What to check | Tool |
|---|---|---|
| Words | Every word fully showing, none cut or covered. No placeholder text. Only the words a person needs. | `feel.words()` + read it |
| Placement | Every button at least 44 × 44. The main button on screen, with the keyboard up too. Same background and header as the sibling screens. Text and buttons line up. | `feel.taps()`, `feel.reach()`, screenshot |
| Loading | No blank flash. The placeholder has the page's shape. The page arrives once. Nothing jumps. | `feel.start(3000)` → navigate → `feel.read()` |
| Motion | Nothing moves apart from its page. The same move for the same kind of change everywhere. | `feel.start` around every tab change, plus a frame strip |
| Reaction | Every press looks pressed at once. The page answers within 0.7 s, or shows it is working. | `feel.start` around every tap |

## The kit

From `apps/web`:

```bash
pnpm exec tsx scripts/print-walk-kit.ts > /tmp/feel.js
```

Paste the printed text into the page with the browser tool (`javascript_exec`). This defines `window.feel`:

- `feel.words()` lists every line of text that is **cut** (part-covered by something in front of it) or **clipped** (half outside its box).
- `feel.taps()` lists buttons and links **under 44 px**.
- `feel.reach()` lists buttons in a sheet or bar that sit **off the screen**.
- `feel.start(ms)` starts the recorder. Then **tap in the same batch**. Then call `feel.read()`.

The recorder reports:
- `layout-jump`;
- `moves-alone`;
- `arrives-late`;
- `no-press`;
- `slow-answer`, where the first answer comes more than 700 ms after the tap.

The kit only reads; it writes nothing. A full page load wipes `window.feel`, so paste it again after one. A soft tab change keeps it.

Every check is proven to catch its fault and to stay quiet on the fixed version:
- `tests/e2e/the-words-probe-sees-what-a-person-sees.spec.ts`;
- `tests/e2e/the-feel-kit-sees-what-a-person-feels.spec.ts`.

## Reporting

Report each fault the way the owner would see it, with a screenshot or a frame strip, the screen, the state, and what to change.

A kit finding is a lead, not a verdict. Look at the screenshot before you report it: a deliberate entrance stagger shows up as `arrives-late`.

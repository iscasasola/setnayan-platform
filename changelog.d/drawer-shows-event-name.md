## 2026-12-01 · fix(rail): the phone ☰ drawer shows the event's name again

Live fault F3 (event dashboard walk, 1 Dec 2026): at 375 px the ☰ drawer drew "← My Home", the event
mark, then an empty band, where the 1440 rail reads "Maria & Jose". The `max-width: 1279.98px` block
hides `.fd-rctx` for the 72px icon strip; below 1024 the rail becomes a 280px drawer whose restore list
(`.fd-rail .fd-label-text, …`) never named the event name back — and the app-chrome strip rule
outranks a bare restore anyway.

- `front-door.css`: in the app's one sub-1024 block, `.fd[data-chrome='app'] .fd-rail .fd-rctx { display: revert; }`.
  Proven by injecting the same rule on setnayan.com at 375 px: "Maria & Jose" renders under the mark.
- 🔒 `one-shell-event-rail.test.ts` — "the phone drawer shows the event name the 72px strip hides".
  SABOTAGE seen red: removing the rule.

SPEC IMPACT: None — restores the shipped rail's own name row on the phone drawer.

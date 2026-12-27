## 2026-12-27 · fix(event-hub): the rest of a sign-out follows only a guest's own press

- An invitation's sign-out is finished on our side only when a person signed out on that phone. A cookie the browser lost, two pages opened at once, or a second guest's link on the same phone never start it.

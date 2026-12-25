## 2026-12-25 · fix(join): a guest with no account can ask to join again

Guest walk on a phone, 25 Dec 2026. On an event set to "Anyone, I approve", a guest without an account who filled in the request was told "Please enter your name so the couple can find you on their list", every time, with the name in the boxes.

- The form has drawn First and Last name since 30 September 2026. `selfJoinAction` still checked for the single `name` box it replaced, so every signed-out request was refused. The name is now read once, by `readRequestAnswers`, which already refused an empty one.
- What a request may do is unchanged: it is a request, it opens nothing until the couple accepts, and a private event still refuses it.

Guard: `app/join/a-signed-out-guest-can-ask.test.ts` (new).

SPEC IMPACT: None.

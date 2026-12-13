## 2026-12-13 · fix(sign-in): the code step no longer bounces to the sign-in form; Face ID says what went wrong

Owner, iPhone, 13 Dec 2026, on production. Google, Apple and Face ID reached "Enter your code", then "jumped back to the login page" before he could type. Email worked. The Face ID button also sat flush against "Continue with Apple".

- **/login, opened by a session that still owes its code, now shows the code step itself**, in place: the same card `/login/code` draws.
  - Before, `/login` (open to such a session, so one signed out elsewhere never loops) showed the sign-in form.
  - There is no redirect, so it can't loop with `/login/code`.
  - Only when the account's factors were READ (a failed read still shows the form), with two-step sign-in on, and with a session cookie present; every other visitor pays nothing.
- **A Face ID sign-in always leaves by a whole-page load**, in the sign-in sheet too. The in-place success closed the sheet on the new session while the middleware's two-step gate redirected, and the two raced. Now the next request carries the new session and the server decides: Face ID counts as the second step (Q4), and anything still owed goes to the code step.
- **Every Face ID failure says what happened.**
  - "Face ID didn't finish. If Face ID isn't on for this account on this phone yet, sign in another way, then turn it on in Profile › Sign-in & security."
  - A small **Details** line names the refusal: the auth server's error code (`auth: …`) or the browser's error name (`browser: NotAllowedError`). It is never a token. This is `lastPasskeyDetail` in the one passkey door, `lib/auth/passkey.ts`, and it shows on the sign-in card and the code step's "Use Face ID instead".
- **The bounce reports itself next time** (`lib/auth/code-step-trail.ts`). The code step leaves a mark in the tab and clears it when the code is accepted. `/login` reports a fresh mark to the Problems list once, as `DEAD_END`, sent without credentials. The report says whether a session cookie was still there, whether it was the phone app, the code step's path and the referrer, with booleans and paths only.
- **The Face ID row gets the same 8 px above Google · Apple** as the buttons between them (`home-reskin.css`).
- 🔒 `lib/auth/the-code-step-never-bounces-to-login.test.ts` (with neutralisation cases). `app/login/the-code-step-is-honest.test.ts` now matches the Face ID failure branch's new block shape; its rule is unchanged.

**Not proven:** the root cause of the bounce. It could not be reproduced without a real iPhone sign-in; checked and ruled out, by reading, are listed in the PR. The safety net above keeps the code step on screen whatever the cause, and the report names the cause the next time it happens.

SPEC IMPACT: None.

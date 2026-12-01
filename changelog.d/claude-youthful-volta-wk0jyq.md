## 2026-12-02 · feat(my-home): the apps open on sign-in when signed out, and My Home goes dark (simpler My Home, part D)

Part D of the approved simpler My Home (DECISION_LOG 2026-12-02 "MY HOME SIMPLER: YES TO ALL 10" and "MY HOME SIMPLER DRAWING APPROVED"; brief `MY_HOME_SIMPLER_BRIEF_2026-12-01.md` § 5 Q10 and § 6 F2; drawing `prototypes/my_home_simpler_2026-12-02/`, frames `375-8-signin-*`).

- **Login-first in the apps (Q10).** When someone who is signed out opens `/` in the iPhone, Android or desktop app, they now go to `/login` (307).
  - The rule lives in `lib/app-login-first.ts` and runs from middleware. It finds the app with the markers the apps already send, read by `classifyShell`: the `SetnayanApp` user-agent token and the `setnayan-client-type` cookie.
  - These are unchanged: the website, anyone signed in, every other page, taps inside the app (`Sec-Fetch-Dest: empty`) and a business door app.
  - The sign-in card's ✕ now goes to Discover at `/?discover=1`. That is the same page, and this rule never sends that address back to `/login`, so the ✕ never loops.
  - The apps need no new build and no store review.
- **My Home goes dark (F2).** `'/dashboard$'` (exact) is now on `DARK_READY`.
  - Under Dark, the event cards' photo scrim used `ink`, which is light in dark mode, so it washed the cards pale. It now pairs `dark:…black` (`event-scene.tsx`).
- **Guards:**
  - `lib/app-login-first.test.ts` (new).
  - `app/login/the-app-login-has-no-dead-close.test.ts` is re-aimed. It runs the ✕ target through the rule for each app.
  - `lib/appearance.test.ts`: My Home is now on the dark list.

SPEC IMPACT: None. The corpus already records both rulings (DECISION_LOG 2026-12-02). Q10 overrides 2 Nov "EVERY PAGE HELD BACK FROM THE APP FOR APPLE GOES LIVE IN THE APP TOO" only for the app's signed-out first screen.

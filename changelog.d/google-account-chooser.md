## 2026-12-02 · fix(auth): Google sign-in always shows its account chooser

Owner, on the iPhone app: "why is it when I log in on the app via google, i do not get to choose which email address to pick?" The phone app signs in through Safari's own Google session, and with no `prompt` Google silently reused the account Safari last used. Every Google sign-in (website, phone app, desktop app) now goes through one helper, `googleQueryParams` in `lib/google-address.ts`: a typed Google address still goes as `login_hint` (Google opens on that account); otherwise Google gets `prompt=select_account` and shows "Choose an account" with "Use another account". No new scope or consent. Guarded in `lib/google-address.test.ts`.

SPEC IMPACT: None (no product rule changed; the 2026-10-18 typed-address rule is kept).

## 2026-12-23 · fix(forms): a save that opens another page no longer says "That could not be saved"

Found on the supplier walk, just as shops can post their first Articles. Pressing Post on a good post showed "That could
not be saved just now. Please try again." until the new article was drawn, and the Post button could be pressed again,
which would post it twice. `StayForm` (and `StayConfirmForm`) caught Next's own redirect as a failure. It is now handed back to
the router, as `lib/not-through.ts` already does, and the press stays spent. Every form that saves in place and then leaves
the screen gets the fix (Articles' Post, a signed-out press going to sign-in). Guard: `lib/a-save-never-resets-the-screen.test.ts`.

SPEC IMPACT: None.

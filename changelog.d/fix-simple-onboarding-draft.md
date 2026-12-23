## 2026-12-24 · fix(onboarding): a refresh keeps the Get-together form

Refreshing `/onboarding/simple` lost everything typed. It now keeps the answers and the screen, as the other onboarding flows do.

- **One mechanism.** `/onboarding/[type]`'s draft moved to `lib/onboarding/draft.ts`; both flows use it (30 days, this browser only). A browser that refuses storage still gets a working form.
- **One person's.** The draft carries the account that typed it. Another account on the same device opens an empty form, and the earlier draft is removed.
- **Cleared once the event is made.** Picking Get-together on the create grid opens an empty form.
- **A refused save keeps everything**, Papic picks included, and opens the screen that can fix it (name or date: the first one). A dropped connection keeps the answers too. Papic picks are never in the draft, so a refresh clears them, as in the other flows.
- **Who the event is for** (a shop, or you) now survives a refresh.
- `/dev/onboarding-lab?type=simple_event` walks it over a pretend save.
- 🔒 `app/onboarding/simple/a-refresh-keeps-the-get-together.test.ts`.

SPEC IMPACT: None.

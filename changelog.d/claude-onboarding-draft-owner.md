## 2026-12-24 · fix(onboarding): a draft belongs to the person who typed it

The wedding flow and `/onboarding/[type]` kept one draft per device, so the next person on it could be shown the last one's answers for up to 30 days.

- **Signed in:** the draft carries the account id, as the Get-together's does. Another account opens an empty form and the draft is deleted. A signed-out visitor opens an empty form, and the draft waits for its owner.
- **Signed out:** the draft has its own slot, so it never overwrites an owner's. Signing in from the flow (Google, Apple, a password or an emailed link) keeps the answers and makes them that account's. Signing in from anywhere else keeps them only within 30 minutes of the last answer.
- **Drafts already on devices** have no owner: the first person to open one keeps it, then it is theirs alone.
- **A new start opens empty.** Picking a type on the create grid, or a row on the Year page, no longer shows an earlier draft's answers, only what that start says (who it is for, the day). "Change who it's for" keeps the answers. A refresh still restores.
- The wedding's sign-in address with no draft behind it starts at the first question, not the last.
- One mechanism, `lib/onboarding/draft.ts`, for all three flows. `/dev/onboarding-lab` takes `?owner=` and `?resume=1`.
- 🔒 `app/onboarding/a-draft-is-one-persons.test.ts`.

SPEC IMPACT: None.

## 2026-12-02 · feat(people): one list, "Needs you" on top

Owner, 2 Dec ("approved" on `prototypes/people_list_needs_you_2026-12-02/`, DECISION_LOG row f165de9f): My Home › People takes the Guests shape. A **Needs you** group leads the list with two heads, each showing its first three rows then "See all" (the shipped `asking` / `waiting` filter):

- **Asking you · n** — connect requests and label asks (`isRequestForMe`); Accept / Decline stay on each row.
- **Waiting for them · n** — `isWaitingOnThem`; **Send again** on the head runs the shipped per-row `resendConnectionInvitation` on everyone still waiting (owner: same rules as Guests' Nudge — no new action or limit). Per-row ➤ stays.

Each head hides at 0 and the whole group hides when both are 0. The loose request rows at the top and the "Waiting for them" section at the bottom are no longer drawn on the whole list (both live in Needs you; the filters still show them in full). Family · Ninong & Ninang · Friends · No label yet · Loved ones · Groups · tree are unchanged, under a "Your people" label while Needs you shows. No new data, no migration.

Guard: `app/dashboard/(account)/people/people-needs-you-is-made-of-filters.test.ts` (sabotage-checked).

SPEC IMPACT: None — the drawing and DECISION_LOG row f165de9f already record it.

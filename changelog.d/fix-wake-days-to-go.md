## 2026-12-26 · fix(today): a wake names its day instead of counting down

A wake's Today showed "59 days to go", and its row on My Home did too. A solemn event, one whose type has `terminology.register === 'solemn'`, now names its day:
- **Today's panel:** "23 Feb · the wake", then "Tomorrow · the wake" and "Today · the wake", with no count animation and no Day turns.
- **My Home's row:** drops the countdown and keeps its date line ("Tomorrow" and "Happening today" stay).
- **Unchanged:** past days, and every other event type.

The rule lives in `solemnDay` (lib/home-facts.ts).
- `homeFacts` takes `solemnWord`, which Today's reader passes from the type's profile.
- My Home reads each board type's profile in its one wait.

SPEC IMPACT: None.

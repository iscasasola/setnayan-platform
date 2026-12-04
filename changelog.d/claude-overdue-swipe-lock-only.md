## 2026-12-02 · fix(today): an overdue row's swipe-left strip shows a lock alone

Swiping left on an OVERDUE Today row (event, supplier, admin share `TwoWayPanes`) revealed a red strip whose words
"Can't push — urgent" wrapped and were cut off ("n't / ish / — / ent") because a red row only gives a little before it
springs back. The strip now shows the lock alone; the refusal is still said in words by the message the release raises
("Urgent · can't go to tomorrow"). Guard: `app/_components/the-overdue-strip-is-a-lock-alone.test.ts`.

SPEC IMPACT: None.

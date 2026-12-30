## 2026-12-30 · fix(seating): unsaved seat changes come back even when one of them is a priority

A host who changed a guest's seating priority, left the seat plan before Done and came back found every unsaved change
gone, seat moves included. The kept list is read back strictly (one unreadable change drops the list), and the
`priority` kind had no reader. It has one now, and `OP_READERS` in `lib/seat-plan-pending.ts` is typed so a new kind of
change without a reader does not compile.

SPEC IMPACT: None

## 2026-12-25 · fix(access): a yes to a request gives the parts that were granted

- A request for access is answered part by part. A new seat now starts with every part written Off and takes only the granted parts. A seat already in use keeps what it holds.
- When a person's access was removed, a host answers their next request. The coordinator is told so, and the person asking sees that it waits for the host.
- A booked coordinator who asks without a seat, and is granted every part asked for, first gets what the booking gives, through the same door every booking uses. A part declined or left unanswered stays closed.
- Tests ask for each part alone and count the rows the person can read behind every part.
- Migration `20271403602277_an_answer_gives_what_was_asked`. No server action was added.

SPEC IMPACT: None.

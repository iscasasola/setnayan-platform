## 2026-12-27 · fix(bookings): who answers an ask reads its day

- A team member a service is assigned to can answer its asks. The check of the day before the yes now answers them as it answers the owner: a hall that is taken, or a schedule that is full, is said and nothing is booked.
- When the check cannot be made, nothing is booked and the words say so.
- Migration `20271415890217_who_answers_an_ask_reads_its_day.sql`: two functions, one condition each.

SPEC IMPACT: None.

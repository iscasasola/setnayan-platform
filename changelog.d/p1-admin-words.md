## 2026-12-24 · fix(admin): disputes say who settles and where a report goes, and a lost press keeps its notes

- **Disputes, team members.** The database lets only a full admin settle a refused payment, a refused first payment or a booking-fee dispute. Team members were given the form and then an error page. They now read the case with one line, "A full admin settles this", and any refusal is said on the page in words. Who may settle did not change.
- **Disputes, a failed save.** A settlement or a resolution that could not be saved lands back on the page with a sentence, and the note stays in its box.
- **Force majeure.** "Resolve as" and "Take ownership" pressed with no signal closed the page and lost the notes. The words stay and the form says it did not send.
- **Disputes, empty list.** It said couples' reports appear there. "Report a problem" goes to Force majeure, and the page now says so.
- **Budget, delete a payment.** A delete that failed showed the database's own error. It says a plain sentence and the detail goes to the log. A payment the supplier refused is answered before the press reaches the database.

Guards: `app/admin/a-team-member-reads-a-dispute-a-full-admin-settles.test.ts`, `app/admin/an-admin-form-keeps-its-words.test.ts`, `app/dashboard/[eventId]/budget/a-payment-delete-speaks-plainly.test.ts`. No migration, no new server action.

SPEC IMPACT: None.

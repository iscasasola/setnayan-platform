## 2026-12-02 · fix(supplier): the supplier's "No reply" counts invited guests only

Owner, 2 Dec: *"yes, invited guests only everywhere"*, and of the supplier side *"add it after the dashboard is live"* (#8641 is live). The couple's dashboard counts "No reply" with `awaitsReply()`; the supplier's view of the same couple still counted every unanswered guest, including guests the couple had not invited yet.

- **Migration `20271373605706_supplier_no_reply_counts_invited_guests_only.sql`:** redefines `get_vendor_event_brief` (shipped body of `20271362770154`, two pax keys changed).
  - `pax.pending` = not answered AND `invitation_sent_at` set, never the bride, groom or celebrant.
  - New `pax.to_invite` = not answered, never sent, not the couple.
  - `invited` / `attending` / `maybe` / `declined` and every headcount basis are unchanged.
- **Numbers sheet** (`their-event-parts.tsx`): a "To invite" row when above 0, so the sheet still adds up (A6-B19).
- **Proposal `{{guest_count_ceiling}}`** (`lib/proposal-merge.ts`): Invited − Can't come, instead of Coming + Maybe + pending, so it keeps counting the guests still to invite.
- **Guard** `lib/one-no-reply-everywhere.test.ts`: the supplier-view exception is gone; test 4 reads the newest migration that defines the brief. New db-test `tests/db/supplier-no-reply-is-invited-only.db.test.ts`; `the-brief-says-how-the-hosts-count` now expects `pending` 0 for its never-invited guest.
- Not done: "Invited" still counts everyone listed (it feeds the hosts' `invited` basis and On the day's pax). An unnamed +1 seat with no stamp of its own is not counted as "No reply" by the brief.

SPEC IMPACT: DECISION_LOG.md — new 2026-12-02 row "BUILT — THE SUPPLIER'S NO REPLY IS INVITED GUESTS ONLY" (specs 95756626).

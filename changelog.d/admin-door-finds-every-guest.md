## 2026-12-12 · fix(admin): the Door finds every guest, keeps working past 1,000 check-ins, and undoing an undo keeps the time

**Why.** A post-merge review of #8982 (live on setnayan.com) found these on the Door fold of `/admin/events/[eventId]`. The fourth finding, the live invite link, is fixed in #9017, which this branch is built on.
- **Honest states.** The search ran over the face list, which reads the first 1,000 guests. On a bigger event it said "No guest on this list matches" for a guest who was on the list.
- **Dead buttons.** The check-in read had no range. Past 1,000 check-ins it could not be trusted, so the Door showed no buttons. An admin without Help & messages saw buttons that were refused only after the press.
- **Undo of an undo.** The toast's Undo after "check-in undone" stamped a new check-in at the second tap. The guest's real arrival time, how they came in and who checked them in were lost.

**What.**
- The Door searches on the server, over every guest of the event: every typed word must be in some part of the name. A refused search says so, never "no match". "Showing 25 of N matches" when there are more.
- Check-ins: the fold's summary is an exact count. The times are read only for the guests found.
- An admin without Help & messages can search, but sees no Check in, Undo or Replace QR, with one line saying why. The check fails closed.
- Undoing an undo puts the deleted check-in back as it was. Only when this admin's latest Door row for the guest is that undo, from the last 10 minutes; anything else stamps now.

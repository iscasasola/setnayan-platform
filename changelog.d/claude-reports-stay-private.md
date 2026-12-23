## 2026-12-24 · fix(privacy): hosts read only the photo reports of their event

The read rule on `user_reports` gave an event's hosts every report naming the event, with the reporter's account. It now covers photo reports only, which is the one kind a host page reads. No page changes.

- **Migration:** `20271392173293_hosts_read_only_photo_reports.sql` (one policy).
- **Test:** `couple-host-policy-scope.db.test.ts` T3 reads each kind as the host, the reporter and the coordinator.

SPEC IMPACT: None.

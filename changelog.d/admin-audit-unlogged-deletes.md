## 2026-12-11 · fix(admin): two admin deletions now leave a permanent record

Approving a couple's removal request (`/admin/event-deletions`) and deleting a
verification document (`/admin/verification-docs`) wrote nothing to
`admin_audit_log`. Both now write an append-only row, only after the thing is
actually gone, and a failed record never turns a real delete into a reported
failure.

- `approveEventDeletion` reuses the direct delete's `buildEventDeleteAuditRow`,
  with the admin's note as the reason and the request id in metadata. The
  "what was in it" snapshot moved to `lib/admin-event-delete-audit.server.ts`
  so both removals share it.
- `performVerificationDelete` gains `recordDeleted`, called once after a
  successful delete; the writer lives in `lib/verification-docs-audit.server.ts`.
  `ACTIONS_BODY_PIN` updated: the action now passes the acting admin's id.
- Guard: `lib/admin-deletes-leave-a-record.test.ts`.

SPEC IMPACT: None

### Security
- **Admin event page: a guest's working invitation link shows only right after the admin's own reissue.** Editing the
  page address (`?saved=guest_qr_reissued&guest=…`) no longer prints any guest's live link: the page asks the door's
  gate (Help & messages · basic) and the reader needs a reissue by the same admin in the last 10 minutes
  (`guest_qr_rotations`). Guard: `lib/admin-door-link-only-after-own-reissue.test.ts`.

SPEC IMPACT: None

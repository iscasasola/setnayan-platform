## 2026-12-10 · feat(admin): the admin can check a guest in, undo it, or replace a guest's QR from the event page

**Why.** The admin support audit (`build-sessions/ADMIN-SUPPORT-AUDIT-2026-12-10.md`, P0 items 1 and 2) found that only the hosts' desk could do these. When the desk could not run, support had no button. The database already allowed an admin to do both, through RLS `guest_checkins_member_manage` and the RPC `rotate_guest_qr_token`; nothing in the console called them. Owner: "Yes, build both".

**What.** A new **Door** fold on `/admin/events/[eventId]`:
- **Search by guest name** with the house `SearchBox`. The fold acts only on searched guests, up to 25 matches; it never lists every guest with buttons.
- **Check in / Undo, at once.** Owner ruling 19 (admin people search, 2026-12-11): no ask-first dialog. Check in is the row's one filled button, Undo is neutral. A toast from the top says "<name> checked in" (or "check-in undone") with **Undo**, which posts the reverse through the same action. The search stays on screen. These come back on `?door=`, not `?saved=`, so the app-wide toast does not say it a second time.
  - Each writes the same `guest_checkins` row the desk does (`method` = `manual_search`, by = the admin).
  - Check-in keeps the door's rule: a request the couple has not accepted is refused.
  - "Already checked in" changes nothing.
  - Undo says "undone" only when a row came back.
- **Replace QR.** It cannot be undone, so it still asks.
  - The confirm dialog asks for a reason as one tap (Lost phone · Code shared by mistake · Pass printed wrong · Other; only a listed reason is accepted), then calls `rotate_guest_qr_token` on the admin's own session. The database types the caller 'admin' and keeps the reason on `guest_qr_rotations`.
  - The page then shows the guest's new invitation link with Copy, to hand over.
  - A guest with an email gets the same no-token, no-link notice the host's reissue sends.

Each write records an `admin_audit_log` row (`guest_checked_in_by_admin`, `guest_check_in_undone_by_admin`, `guest_qr_reissued_by_admin`, area `help`). The action is gated **Help & messages · basic**.

**How.** No new server action. These are three more intents on `setEventFaceMode`, the same way `reopen_guest_list` rides it, because the action budget is 1 under its ceiling. Logic is in `lib/admin-guest-door.ts` (pure) and `lib/admin-guest-door.server.ts`; it is held by `lib/admin-guest-door.test.ts`. No migration.

SPEC IMPACT: None. It uses existing tables, RLS and the RPC; there is no product rule change.

## 2026-12-12 · feat(admin): view an event as its host — one event, read-only, 30 minutes, logged, both hosts told

Owner ruling 26 (admin people search, 2026-12-11, all 26 approved): "View as host: one event only, read-only, timed,
logged, both hosts told? — Yes to all." Ruling 8: a reason is required.

- **Start** from the event's admin record (`#view-as`): a sheet with three tapped reasons, posting to
  `POST /api/admin/view-as-host` (a route, not a server action: End must work on host pages where the save block
  refuses actions, and it spends no action slot). Needs Help & messages · basic.
- **Session swap** (`lib/view-as-host.server.ts`, `lib/supabase/server.ts`): the admin's requests read with the first
  host's own session, sealed in an httpOnly cookie, so every RLS rule the host sees applies unchanged.
- **Read-only**: middleware refuses every write (non-GET/HEAD) outside `/admin` and `/api/admin` while the cookie is
  held, before any page or route runs. Page-load side effects (`after()` sweeps, "seen" markers, presence, seat locks)
  are skipped while viewing; guarded by `lib/view-as-host-page-writes.test.ts`.
- **Timed**: 30 minutes. The dark bar counts down from server time; the first page load after the deadline goes to
  `/api/admin/view-as-host/timed-out`, which closes the host's session and logs it.
- **Logged**: `admin_audit_log` rows `view_as_host_started` (reason, host, deadline) and `view_as_host_ended`
  (pressed End or timed out, minutes, whether the host session was closed).
- **Both hosts told**: every host of the event gets a `security_alert` (tray, email, phone) with the reason and the
  time. Reuses an existing emailed type, so the frozen email list is unchanged and no migration is added.

Known gap: if no request arrives within 12 hours of the deadline, the host session is never revoked: it stays open on
Supabase, though no browser holds its tokens once the cookie expires. A sweep would need a migration. The 30 minutes is a constant for now; the drawing reads it
from `platform_settings`, which needs a migration (owner GO).

SPEC IMPACT: None — implements ruling 26 / ruling 8 as already recorded in DECISION_LOG (2026-12-11).

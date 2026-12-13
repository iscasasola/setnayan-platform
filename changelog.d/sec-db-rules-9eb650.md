## 2026-12-11 · fix(security): event hosts for connections, people claims and quote status are held in SQL

Migration `20271384396618_require_event_hosts_for_connections_pin_people_claims_quote_status.sql` (security register 11 Dec, H3 · H7 · H10):

- **`generate_event_connections`** asks the server action's own host question in SQL. The caller must be a couple member, or an accepted helper who is not a viewer. A signed-in caller is always the creator. Service-role calls are unchanged.
- **`vendor_completed_events`**: a browser role keeps the four columns a shop page shows (`vendor_profile_id`, `event_type`, `event_date`, `completed_at`). `event_id` and `vendor_id` become service-role only. `lib/supplier-sheet-read.ts` now reads the track record with its admin client.
- **`people`**: a browser role never sets or changes `claimed_by_user_id` or `email`. These are written only by the definer functions, and the sign-up claim still works.
- **`vendor_proposals`**: a browser write moves a quote only to `draft` or `sent`. Accept, decline, supersede and expire stay with their definer functions.
- **Tests:** a new DB test, `tests/db/hosts-claims-and-quote-status-are-held-in-sql.db.test.ts`, has 10 cases. Each refusal goes red without the migration. Three grant tests now ask about column privileges on the track-record view: `vendor-public-view-grants`, `anon-table-grants-closed` and `elevated-views-checked`.

SPEC IMPACT: None. Security fixes only; no product rule changes.

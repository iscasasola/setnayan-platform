## 2026-12-04 · fix(db): a booking write that changes nothing refreshes no stats

- **The lock-request sweeps stop timing out.** `expire_stale_lock_requests` and `nudge_stale_lock_requests` hit the 8 s statement timeout with nothing pending: `event_vendors`' statement-level trigger refreshed four materialized views even for an UPDATE that matched no row. The UPDATE half is now its own trigger with a transition table (`REFERENCING NEW TABLE AS ev_changed`) and returns when no row changed; INSERT and DELETE keep the shipped trigger. The four refreshes live once, in `refresh_vendor_completed_events_stats_now()` (identity_clusters stays in it). Migration `20271377385347`; owner GO 4 Dec.

SPEC IMPACT: None

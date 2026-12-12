## 2026-12-12 · feat(admin): retry an event's stranded Google Drive copies

Admin support audit, P0 item 5 (Drive half). `/admin/papic-storage` now lists, per event, the photos whose
Drive copy gave up after the automatic attempt cap, with one "Retry Drive copy" button each. The button runs
up to 10 copies for that event past the cap, then says in one sentence what happened (all landed · some
landed · still failing · the couple's Drive is no longer connected · nothing left). Each press writes an
`admin_audit_log` row (`drive_copy_retried_by_admin`). Needs the `help` area at `basic`.

Uses 1 server-action slot (1251/1252 — one left).

The audit's other half ("re-run failed renders") is not built: Patiktok reels render in the couple's browser
and already have Try again, recaps are assembled live, and `render_jobs` has no writer — there is nothing on
the server to re-run.

SPEC IMPACT: None.

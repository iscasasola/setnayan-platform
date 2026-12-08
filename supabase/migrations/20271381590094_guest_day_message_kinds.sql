-- guest_day_message_kinds
-- ============================================================================
-- 💬 "MESSAGE THE COORDINATOR" — THE TWO NEW NAMES IT NEEDS (the Event Hub day
-- template, owner-approved 8 Dec 2026: drawing PR #8894,
-- build-sessions/event-hub-day-template-2026-12-08/PLAN.md §5.3 — "an in-app
-- message, reusing Ask the hosts. No call button." · "An event with no
-- coordinator: does the same row message the hosts? Yes.").
--
--   · `day_request_origin` gains `guest`: a guest's message is one more LANE of
--     the day-of requests stream (`event_day_requests`, 20271013100000), the
--     coordinator's one inbox. That table's own rule: "New lanes are added by
--     extending the enum (ALTER TYPE ... ADD VALUE), never by adding a column a
--     reader must know about."
--   · `notification_type` gains `guest_day_message`: the in-app notice each
--     coordinator (or, with none, each host) gets. No existing type says it
--     truthfully — `chat_message_in_app` is a supplier thread, `access_more_asked`
--     a helper's ask. In-app only: it never passes emitNotification, so no email
--     and no push can follow it.
--
-- ⚠ ITS OWN FILE, AND NOTHING ELSE IN IT, ON PURPOSE. Both are Postgres ENUMs and
-- Postgres forbids USING a newly-added value in the same transaction that adds
-- it (same shape as 20271299515167_access_more_asked_notification_type.sql).
-- Used by 20271382547823_a_guest_messages_the_coordinator.sql.
--
-- Never applied by hand — the pipeline's `db push --include-all` applies it.
-- ============================================================================

ALTER TYPE public.day_request_origin ADD VALUE IF NOT EXISTS 'guest';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'guest_day_message';

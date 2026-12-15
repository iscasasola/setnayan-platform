-- ============================================================================
-- 20271382187779_notification_type_article_reply.sql
-- Articles like Reddit · Stage 4 — "Replies to you" (drawing 5 Dec 2026, screen 14; Setnayan-specs PR #74,
-- owner "approve all").
--
-- One new `notification_type` value, so a reply to your post (or to your reply) can reach your bell. It is written
-- by the database itself (20271382571649, `article_reply_tells`), never by a session.
--
-- A DEDICATED MIGRATION: Postgres forbids using a newly-added enum value in the same transaction that adds it, so
-- this file only runs the ALTER TYPE (the house pattern, as 20270815640306).
-- Idempotent — ADD VALUE IF NOT EXISTS.
-- ============================================================================

ALTER TYPE public.notification_type
  ADD VALUE IF NOT EXISTS 'article_reply';

-- notification_type_article_moderated
-- ============================================================================
-- What a writer is told when Setnayan takes their article or comment down after
-- a review, or shows one that was held for a check (owner 8 Dec 2026, the
-- Articles desk, pick 3: "on the bell, with the reason. No email."). The words
-- live in lib/article-moderation.ts, where a unit test can read them.
--
-- ⚠ ITS OWN FILE, AND NOTHING ELSE IN IT, ON PURPOSE. notification_type is a
-- Postgres ENUM and Postgres forbids USING a newly added value in the same
-- transaction that adds it. Exact shape of
-- 20271309178198_notification_type_service_card_moderated.sql.
--
-- 🔑 IN-APP ONLY: deliberately NOT on EMAIL_ENABLED_TYPES. Low in push-levels.
-- ============================================================================

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'article_moderated';

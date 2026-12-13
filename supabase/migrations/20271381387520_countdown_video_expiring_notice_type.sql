-- countdown_video_expiring_notice_type
-- ⏳ THE EVENT ULTRA COUNTDOWN VIDEO (owner, planning session 7 Dec 2026): the finished file is kept only until the event
-- day and the couple is reminded to download their own copy before it is deleted — in-app, plus email only if it fits
-- the existing notification + email allowlist (both halves, or neither). The email allowlist is frozen
-- (`lib/the-email-allowlist-is-frozen.test.ts`), so this notice is IN-APP ONLY: never on EMAIL_ENABLED_TYPES.
--   · countdown_video_expiring → the couple, once, in the days before the file is deleted.
-- Its own file because a new enum value cannot be used in the transaction that adds it. Idempotent.
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'countdown_video_expiring';

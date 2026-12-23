-- articles post limit default three a day
-- Created via `pnpm migration:new`. Idempotent: an UPDATE that fills only what is unset, and two SET DEFAULTs.
--
-- 🕶 OWNER 23 Dec 2026, verbatim: "yes to all" — to the recommendation "Articles posting limit: 3 posts per shop per
-- 1440 minutes (a day)". The limit is the owner's number on Admin › Business (migration 20271379713767, re-stated by
-- 20271384112618): `articles_posts_per_window` posts per `articles_limit_window_minutes`, counted per posting account.
-- Until now both shipped NULL, and NULL fails closed (`articles_limit_not_set`: every public post refused).
--
-- WHAT THIS CHANGES: the stored row gets 3 posts per 1440 minutes, ONLY where a value is still unset — a number the
-- admin already typed on Admin › Business is kept as it is. The two columns also default to 3 and 1440, so a fresh
-- settings row starts with the owner's numbers. The admin can still change either later, on the same page.
-- WHAT IT DOES NOT: no trigger, rule, reply or edit window changes (replies stay unlimited; NULL still fails closed
-- if the admin blanks a field). No price, fee or legal text.
--
-- Applied only by the deploy pipeline, never by hand.

BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.platform_settings ALTER COLUMN articles_posts_per_window SET DEFAULT 3;
ALTER TABLE public.platform_settings ALTER COLUMN articles_limit_window_minutes SET DEFAULT 1440;

UPDATE public.platform_settings
   SET articles_posts_per_window = COALESCE(articles_posts_per_window, 3),
       articles_limit_window_minutes = COALESCE(articles_limit_window_minutes, 1440)
 WHERE id = 1
   AND (articles_posts_per_window IS NULL OR articles_limit_window_minutes IS NULL);

COMMIT;

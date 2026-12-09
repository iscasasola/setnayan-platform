-- 👣 THE FIRST-RUN STEP RECORD (owner 7 Dec 2026, specs DECISION_LOG "A GUIDED FIRST LOGIN", Q3: "step recording
-- ships first"). 5 of 8 new accounts in the week to 7 Dec left on their first visit and nothing said on which screen.
--
-- ONE row per account per step: the first time the account reached it. A repeat is a no-op (the primary key, and the
-- writers insert with ON CONFLICT DO NOTHING). First-party only: no SDK, no cookie, no third party.
--
-- The steps are named once in apps/web/lib/first-run-steps.ts (FIRST_RUN_STEPS); the CHECK below is that list, held
-- equal by apps/web/lib/first-run-steps.test.ts. `detail` is '' except on the three steps that happen on many screens
-- (type_picked = the event type · wizard = the setup screen id · spotlight_step = the tour's step number).
--
-- RLS is on at CREATE (RLS_Policy_Pattern.md):
--   · Pattern A without UPDATE or DELETE: an account may INSERT only its own rows (user_id = auth.uid()), and an
--     event it names must be one of its own (current_event_ids()); it may read only its own rows. It can never change
--     or remove one, and no other account's row is visible or writable to it.
--     Why its own read: Postgres applies the SELECT policies to INSERT … ON CONFLICT, which is how "a repeat is a
--     no-op" is written; an admin-only read refuses the account's own first write. It is also the subject's own data
--     (RA 10173), exported to them as `first_run_steps`.
--   · Pattern F: is_admin() reads every row. The admin screens read on the service role (apps/web/lib/admin/first-run.ts).
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.first_run_steps (
  user_id    UUID        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  step       TEXT        NOT NULL CHECK (step IN (
               'signed_up',
               'you_card_seen',
               'you_card_done',
               'you_card_later',
               'terms_sheet_seen',
               'terms_accepted',
               'type_picker_seen',
               'type_picked',
               'wizard',
               'event_created',
               'event_home_seen',
               'spotlight_step',
               'spotlight_done',
               'spotlight_skipped',
               'love_story_saved'
             )),
  detail     TEXT        NOT NULL DEFAULT '',
  event_id   UUID        REFERENCES public.events (event_id) ON DELETE SET NULL,
  event_type TEXT        CHECK (event_type IS NULL OR event_type ~ '^[a-z0-9_.-]{1,48}$'),
  reached_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, step, detail),
  CONSTRAINT first_run_steps_detail_shape CHECK (
    CASE WHEN step IN ('type_picked', 'wizard', 'spotlight_step')
      THEN detail ~ '^[a-z0-9_.-]{1,48}$'
      ELSE detail = ''
    END
  )
);
ALTER TABLE public.first_run_steps ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.first_run_steps FROM anon, authenticated;
GRANT ALL ON TABLE public.first_run_steps TO service_role;
GRANT SELECT, INSERT ON TABLE public.first_run_steps TO authenticated;

DROP POLICY IF EXISTS first_run_steps_own_insert ON public.first_run_steps;
CREATE POLICY first_run_steps_own_insert ON public.first_run_steps
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (event_id IS NULL OR event_id IN (SELECT public.current_event_ids()))
  );

DROP POLICY IF EXISTS first_run_steps_own_read ON public.first_run_steps;
CREATE POLICY first_run_steps_own_read ON public.first_run_steps
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS first_run_steps_admin_read ON public.first_run_steps;
CREATE POLICY first_run_steps_admin_read ON public.first_run_steps
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

-- The funnel reads "new accounts since", then each account's steps.
CREATE INDEX IF NOT EXISTS first_run_steps_step_reached_idx ON public.first_run_steps (step, reached_at DESC);
CREATE INDEX IF NOT EXISTS first_run_steps_user_reached_idx ON public.first_run_steps (user_id, reached_at DESC);
CREATE INDEX IF NOT EXISTS first_run_steps_event_idx ON public.first_run_steps (event_id) WHERE event_id IS NOT NULL;

COMMENT ON TABLE public.first_run_steps IS
  'Where a new account got to on its first run: one row per (account, step, detail), the first time it was reached. Steps are named once in apps/web/lib/first-run-steps.ts. Written by the account itself through the beacon route (app/api/first-run/step, own rows only under RLS) and by the server at sign-up, Done on the You card, the Terms agreement, the event commit and the first Love Story save (lib/first-run-steps.server.ts, service role). Read by admins (the account card''s "Reached" line and the Insights funnel: lib/admin/first-run.ts, RPC admin_first_run_funnel) and, for their own rows only, by the account itself (its data export).';

-- The funnel: for the HOST accounts whose `signed_up` was reached in the last N days (test and internal accounts
-- left out), how many reached each step (and detail). Service role only, like admin_signup_sources.
CREATE OR REPLACE FUNCTION public.admin_first_run_funnel(p_days INTEGER DEFAULT 30)
RETURNS TABLE (step TEXT, detail TEXT, accounts BIGINT)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $fn$
  WITH cohort AS (
    SELECT s.user_id
    FROM public.first_run_steps s
    JOIN public.users u ON u.user_id = s.user_id
    WHERE s.step = 'signed_up'
      AND s.reached_at >= now() - make_interval(days => GREATEST(1, LEAST(COALESCE(p_days, 30), 365)))
      AND u.account_type = 'customer'
      AND NOT COALESCE(u.is_test_account, false)
      AND NOT COALESCE(u.is_internal, false)
  )
  SELECT f.step, f.detail, count(DISTINCT f.user_id)::bigint
  FROM public.first_run_steps f
  JOIN cohort c ON c.user_id = f.user_id
  GROUP BY f.step, f.detail;
$fn$;
REVOKE ALL ON FUNCTION public.admin_first_run_funnel(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_first_run_funnel(INTEGER) TO service_role;

DO $post$
BEGIN
  IF has_table_privilege('anon', 'public.first_run_steps', 'SELECT')
     OR has_table_privilege('anon', 'public.first_run_steps', 'INSERT')
     OR has_table_privilege('authenticated', 'public.first_run_steps', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.first_run_steps', 'DELETE') THEN
    RAISE EXCEPTION 'first_run_steps must be closed to anon, and insert/read-only for authenticated';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.first_run_steps'::regclass) THEN
    RAISE EXCEPTION 'first_run_steps must have RLS enabled';
  END IF;
END
$post$;

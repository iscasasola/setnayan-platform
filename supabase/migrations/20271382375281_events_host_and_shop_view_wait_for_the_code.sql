-- ============================================================================
-- THE TWO PRIVATE DEFINER VIEWS WAIT FOR THE CODE TOO (must land before TWO_STEP_SIGN_IN_ENABLED)
-- ============================================================================
--
-- Follow-up 1 of #8900 (PR 1b of the two-step plan #8879). #8900 puts the restrictive `two_step_required` policy on
-- every public RLS table, so a session that still owes its code (aal1 on an account with a verified code factor)
-- reads and writes nothing. But a view with `security_invoker = false` runs as its owner (`postgres`) and never
-- meets a table policy. #8900 listed six such views readable by `authenticated`. Four of them are also granted to
-- `anon` (vendor_completed_events · vendor_review_stats · vendor_trusted_review_stats ·
-- vendor_public_completed_events_stats): an owed session reads there only what a signed-out visitor reads, so
-- holding them would hide nothing. Three of those are MATERIALIZED and cannot be invoker views anyway.
--
-- The two that matter are granted to `authenticated` ONLY and carry columns the base table hides:
--   public.events_host           — the host's own events with birth data, budget, wizard state, Drive folder …
--   public.vendor_profiles_self  — the shop's own row with the tax / registration / owner-identity columns.
-- They CANNOT become `security_invoker = true`: their whole job is to project columns `authenticated` has no column
-- grant for, so an invoker view would refuse every read. Instead each one's row filter gains the SAME check the
-- policy uses, `(SELECT public.two_step_satisfied())` (owner-approved named helper, DECISION_LOG fde22fd8, option A):
-- an owed session gets ZERO rows, everyone else exactly what they got before (no factor → TRUE; service role →
-- no uid → TRUE).
--
-- Each block below is copied VERBATIM from its latest carrier (events_host: 20271355916558 · vendor_profiles_self:
-- 20271360126307, extracted mechanically, not retyped); the ONLY change in each is the added `AND (SELECT …)` line
-- and the comment's last sentence.
-- Depends on 20271381995053 (#8900), which creates public.two_step_satisfied(). Idempotent.
-- Held by apps/web/tests/db/private-definer-views-wait-for-the-code.db.test.ts.
-- ============================================================================

BEGIN;

-- Never queue behind live traffic for long: a push that cannot get the lock fails and is retried.
SET LOCAL lock_timeout = '5s';

-- ── 1 · events_host (block from 20271355916558) ────────────────────────────
DROP VIEW IF EXISTS public.events_host;

DO $$
DECLARE
  private_columns TEXT[] := ARRAY[
    'partner_a_birth_date','partner_a_birth_time',
    'partner_b_birth_date','partner_b_birth_time',
    'bazi_birthdata_consent_at',
    'estimated_budget_centavos','budget_band',
    'wizard_state',
    'photo_delivery_folder_id','photo_delivery_folder_name',
    'photo_delivery_account_email',
    'setnayan_ai_tier_at_purchase',
    'signature_details','honoree_label','honoree_dependent_id'
  ];
  projected TEXT;
BEGIN
  SELECT string_agg('e.' || quote_ident(c.column_name), ', ' ORDER BY c.ordinal_position)
    INTO projected
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = 'events'
    AND (
      has_column_privilege('authenticated', 'public.events', c.column_name, 'SELECT')
      OR c.column_name = ANY (private_columns)
    );

  IF projected IS NULL THEN
    RAISE EXCEPTION 'refusing to apply: computed events_host projection is empty';
  END IF;

  EXECUTE format($ddl$
    CREATE VIEW public.events_host
      WITH (security_invoker = false)
      AS
      SELECT %s
        FROM public.events e
       WHERE (e.event_id IN (SELECT public.current_couple_event_ids())
          OR e.event_id IN (SELECT public.current_moderator_event_ids())
          -- service_role only, named EXPLICITLY. NOT `auth.uid() IS NULL` —
          -- that is also true for anon, which would hand every row to an
          -- unauthenticated caller. Reproduced verbatim from 20271008731642.
          OR current_user = 'service_role'
          OR auth.role() = 'service_role')
         -- Two-step (#8900 follow-up 1): a session that still owes its code reads nothing here.
         AND (SELECT public.two_step_satisfied())
  $ddl$, projected);
END $$;

REVOKE ALL ON public.events_host FROM PUBLIC;
REVOKE ALL ON public.events_host FROM anon;
REVOKE ALL ON public.events_host FROM authenticated;
GRANT SELECT ON public.events_host TO authenticated, service_role;

COMMENT ON VIEW public.events_host IS
  'Couple/moderator-scoped read path for events, including the columns denied to authenticated on the base table (20271008731642 + 20271025120000: birth data, budget, wizard_state, Drive folder, AI tier, signature_details, honoree_label, honoree_dependent_id). Guests, vendors and coordinators get ZERO rows, and so does a session that still owes its two-step code (two_step_satisfied(), 20271382375281). security_invoker=false by design.';

-- ── 2 · vendor_profiles_self (block from 20271360126307) ───────────────────
DROP VIEW IF EXISTS public.vendor_profiles_self;

DO $$
DECLARE
  cols text;
BEGIN
  SELECT string_agg('vp.' || quote_ident(column_name), ', ' ORDER BY ordinal_position)
    INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'vendor_profiles';
  IF cols IS NULL THEN
    RAISE EXCEPTION 'refusing to apply: computed vendor_profiles_self projection is empty';
  END IF;
  IF position('find_locked_at' IN cols) = 0 OR position('is_findable' IN cols) = 0
     OR position('gallery_video_titles' IN cols) = 0
     OR position('papers_lapsed_at' IN cols) = 0 OR position('papers_current' IN cols) = 0
     OR position('paused_at' IN cols) = 0 OR position('paused_by' IN cols) = 0
     OR position('booking_min_days' IN cols) = 0 OR position('booking_max_months' IN cols) = 0
     OR position('store_layout' IN cols) = 0 THEN
    RAISE EXCEPTION 'ANTI-VACUITY FAILED: vendor_profiles_self would not carry the find-lock, video-title, papers, pause, booking-window or Store layout columns';
  END IF;
  EXECUTE format($v$
    CREATE VIEW public.vendor_profiles_self
      WITH (security_invoker = false) AS
      SELECT %s
        FROM public.vendor_profiles vp
       WHERE (vp.user_id = auth.uid()
          OR vp.vendor_profile_id IN (SELECT public.current_vendor_ids('viewer')))
         -- Two-step (#8900 follow-up 1): a session that still owes its code reads nothing here.
         AND (SELECT public.two_step_satisfied())
  $v$, cols);
END $$;

ALTER VIEW public.vendor_profiles_self OWNER TO postgres;
REVOKE ALL ON public.vendor_profiles_self FROM PUBLIC;
REVOKE ALL ON public.vendor_profiles_self FROM anon;
REVOKE ALL ON public.vendor_profiles_self FROM authenticated;
GRANT SELECT ON public.vendor_profiles_self TO authenticated, service_role;

COMMENT ON VIEW public.vendor_profiles_self IS
  'Definer view: the caller''s OWN shops (owner via user_id = auth.uid(), or a '
  'team member via current_vendor_ids(''viewer'')), projecting every '
  'vendor_profiles column INCLUDING the eleven tax/registration/owner-identity '
  'columns that 20271217955839 revoked from `authenticated` at table level. '
  'Predicate mirrors policies vendor_profiles_owner + vendor_profiles_member_read '
  'exactly -- it widens nothing. SELECT ONLY: an auto-updatable definer view '
  'would let a teammate write past vendor_profiles_owner. Admin and public '
  'surfaces do NOT use this -- they read the table on the service-role client. '
  'A session that still owes its two-step code reads ZERO rows '
  '(two_step_satisfied(), 20271382375281).';

COMMIT;

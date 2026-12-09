-- ============================================================================
-- A FRAUD WIPE REFRESHES THE REVIEW STATS (owner "Yes, start it", 6 Dec 2026)
--
-- ── THE FAULT ────────────────────────────────────────────────────────────────
-- Admin › Fraud › ban-and-wipe voids the shop's reviews, then refreshes the views
-- that read them. The raw `vendor_review_stats` view (the star breakdown) had no
-- refresh the app could call: its only refresh, `refresh_vendor_review_stats()`,
-- RETURNS trigger, and PostgREST cannot call a trigger function. So after a wipe
-- the breakdown kept the voided reviews until the next unrelated vendor_reviews
-- write (#8768 named this gap and left it open).
--
-- ── THE SHAPE (mirrors 20271377385347 for the completed-events views) ─────────
-- The four REFRESH lines move into ONE callable function,
-- `refresh_vendor_review_stats_now()` (RETURNS void, service_role only). The
-- shipped trigger function keeps its name and its trigger and now PERFORMs it,
-- so there is never a second copy of the list to drift. The list is the last
-- shipped definition of the trigger function (20271361301072), unchanged:
--   identity_clusters · vendor_proof_events · vendor_review_stats ·
--   vendor_trusted_review_stats
-- Each has a unique index, which REFRESH ... CONCURRENTLY requires.
-- Fail-soft exactly as before: a failed refresh warns and never rolls back the
-- review write that fired it.
--
-- Idempotent: CREATE OR REPLACE FUNCTION; REVOKE/GRANT are repeatable.
-- 🔒 tests/db/a-fraud-wipe-refreshes-the-review-stats.db.test.ts
-- ============================================================================

-- 1 · The refresh itself, once.
CREATE OR REPLACE FUNCTION public.refresh_vendor_review_stats_now()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.identity_clusters;
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.vendor_proof_events;
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.vendor_review_stats;
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.vendor_trusted_review_stats;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'refresh_vendor_review_stats failed: %', SQLERRM;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_vendor_review_stats_now() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.refresh_vendor_review_stats_now() FROM anon;
REVOKE ALL ON FUNCTION public.refresh_vendor_review_stats_now() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_vendor_review_stats_now() TO service_role;

COMMENT ON FUNCTION public.refresh_vendor_review_stats_now() IS
  'The ONE list of views a review change refreshes (identity_clusters, vendor_proof_events, vendor_review_stats, '
  'vendor_trusted_review_stats). Called by the trigger function refresh_vendor_review_stats() and, through PostgREST, '
  'by the admin fraud ban-and-wipe. Fail-soft: a failed refresh warns and never rolls back the write. '
  'service_role only. Migration 20271378739449.';

-- 2 · The shipped trigger function, now calling the one list. Same behaviour, same trigger.
CREATE OR REPLACE FUNCTION public.refresh_vendor_review_stats()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.refresh_vendor_review_stats_now();
  RETURN NULL;
END;
$$;

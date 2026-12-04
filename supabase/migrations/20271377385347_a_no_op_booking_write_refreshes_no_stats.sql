-- ============================================================================
-- A NO-OP BOOKING WRITE REFRESHES NO STATS (owner GO, 4 Dec 2026)
--
-- ── THE FAULT ────────────────────────────────────────────────────────────────
-- Admin › Problems: `DB_WRITE_REFUSED · POST rpc/expire_stale_lock_requests` and
-- `rpc/nudge_stale_lock_requests`, 57014 "canceling statement due to statement
-- timeout", with ZERO lock requests pending in production. Both RPCs are one
-- UPDATE on event_vendors. event_vendors carries the STATEMENT-level trigger
-- `event_vendors_refresh_completed_stats` (AFTER INSERT OR UPDATE OR DELETE,
-- 20260515020000), and a statement-level trigger fires even when the statement
-- changes no row. Its function refreshes four materialized views CONCURRENTLY
-- (identity_clusters — a recursive walk over every user — vendor_proof_events,
-- vendor_public_completed_events_stats, vendor_full_completed_events_stats), so
-- an empty sweep paid the whole refresh and ran into service_role's 8 s
-- statement_timeout. (`EXCEPTION WHEN OTHERS` does not catch query_canceled.)
--
-- ── WHY NOT `UPDATE OF <columns>` ────────────────────────────────────────────
-- 1. A statement-level `UPDATE OF cols` trigger still fires on a zero-row
--    UPDATE whose SET names a listed column, so it cures only the statements
--    that happen not to name one.
-- 2. The list cannot be proven complete. vendor_proof_events calls
--    vendor_event_proof_route(), which calls six more functions
--    (booking_fee_first_contact_at, booking_fee_attribution_for(_event),
--    vendor_booking_is_arms_length, event_real_guest_count,
--    booking_fee_shop_verified_since); any column any of them reads, now or
--    after a later CREATE OR REPLACE, would have to be on the list, and a
--    missing one leaves the public counts stale with no error.
-- So the UPDATE half asks the one question that is always right: did any row
-- change? It reads the statement's transition table and returns at once when
-- it is empty. Every real change still refreshes, whatever its columns.
--
-- ── THE SHAPE ────────────────────────────────────────────────────────────────
-- PostgreSQL refuses transition tables on a trigger with more than one event,
-- so the one trigger becomes two:
--   · event_vendors_refresh_completed_stats         AFTER INSERT OR DELETE
--     (unchanged behaviour; INSERT and DELETE are not the sweeps' path)
--   · event_vendors_refresh_completed_stats_update  AFTER UPDATE
--     REFERENCING NEW TABLE AS ev_changed — skips when ev_changed is empty.
-- The four REFRESH lines live in ONE place, `refresh_vendor_completed_events_
-- stats_now()`, which both trigger functions call — so there is never a second
-- copy of the list to drift. identity_clusters stays in it (removing it is a
-- separate owner decision). vendor_team_members and comp_grants keep their
-- triggers on the shipped function, whose behaviour is unchanged.
--
-- Idempotent: CREATE OR REPLACE FUNCTION, DROP TRIGGER IF EXISTS + CREATE.
-- 🔒 tests/db/a-no-op-booking-write-refreshes-no-stats.db.test.ts
-- ============================================================================

-- 1 · The refresh itself, once. Fail-soft exactly as before.
CREATE OR REPLACE FUNCTION public.refresh_vendor_completed_events_stats_now()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.identity_clusters;
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.vendor_proof_events;
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.vendor_public_completed_events_stats;
  REFRESH MATERIALIZED VIEW CONCURRENTLY public.vendor_full_completed_events_stats;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'refresh_vendor_completed_events_stats failed: %', SQLERRM;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_vendor_completed_events_stats_now() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.refresh_vendor_completed_events_stats_now() FROM anon;
REVOKE ALL ON FUNCTION public.refresh_vendor_completed_events_stats_now() FROM authenticated;

COMMENT ON FUNCTION public.refresh_vendor_completed_events_stats_now() IS
  'The ONE list of views a completed-events change refreshes (identity_clusters, vendor_proof_events, '
  'vendor_public_completed_events_stats, vendor_full_completed_events_stats). Called by the trigger functions '
  'refresh_vendor_completed_events_stats() and refresh_vendor_completed_events_stats_if_changed(). Fail-soft: '
  'a failed refresh warns and never rolls back the write. Not callable by anon or authenticated. Migration 20271377385347.';

-- 2 · The shipped trigger function, now calling the one list. Same behaviour.
CREATE OR REPLACE FUNCTION public.refresh_vendor_completed_events_stats()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.refresh_vendor_completed_events_stats_now();
  RETURN NULL;
END;
$$;

-- 3 · The UPDATE path: only when a row actually changed.
CREATE OR REPLACE FUNCTION public.refresh_vendor_completed_events_stats_if_changed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  -- A statement that matched no row (the lock sweeps on a quiet day) changes nothing the views read.
  IF NOT EXISTS (SELECT 1 FROM ev_changed) THEN
    RETURN NULL;
  END IF;
  PERFORM public.refresh_vendor_completed_events_stats_now();
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_vendor_completed_events_stats_if_changed() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.refresh_vendor_completed_events_stats_if_changed() FROM anon;
REVOKE ALL ON FUNCTION public.refresh_vendor_completed_events_stats_if_changed() FROM authenticated;

COMMENT ON FUNCTION public.refresh_vendor_completed_events_stats_if_changed() IS
  'AFTER UPDATE ... FOR EACH STATEMENT on event_vendors, REFERENCING NEW TABLE AS ev_changed: refreshes the '
  'completed-events views only when the statement changed at least one row. A zero-row UPDATE (the lock-request '
  'sweeps with nothing pending) returns at once instead of running four concurrent refreshes into the 8 s '
  'statement timeout. Migration 20271377385347.';

-- 4 · The triggers: INSERT/DELETE as before; UPDATE gated on a changed row.
DROP TRIGGER IF EXISTS event_vendors_refresh_completed_stats ON public.event_vendors;
CREATE TRIGGER event_vendors_refresh_completed_stats
  AFTER INSERT OR DELETE ON public.event_vendors
  FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_vendor_completed_events_stats();

DROP TRIGGER IF EXISTS event_vendors_refresh_completed_stats_update ON public.event_vendors;
CREATE TRIGGER event_vendors_refresh_completed_stats_update
  AFTER UPDATE ON public.event_vendors
  REFERENCING NEW TABLE AS ev_changed
  FOR EACH STATEMENT EXECUTE FUNCTION public.refresh_vendor_completed_events_stats_if_changed();

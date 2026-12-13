-- events_concierge_columns_service_role_only
-- ============================================================================
-- Setnayan AI (TODAYS_FOCUS, service key `concierge_complete`) entitlement lives
-- on public.events in the `concierge_*` columns. It is a paid product, so those
-- columns are written only by server code running with the service role:
--
--   • lib/concierge-activation.server.ts  activateConciergeForPaidOrder — the
--     paid-order activation hook (lib/sku-activation.ts `concierge_complete`);
--   • lib/sku-activation.ts               deactivate / re-derive on refund or move;
--   • lib/concierge.ts                     sweepExpiredConcierge.
--
-- Until this migration the column-privilege baseline (20271005100000) left every
-- `concierge_*` column UPDATE/INSERT-able by `authenticated`, because the
-- columns were not in its deny-set. No application code writes them with a
-- user's session (verified by grep before writing this file), so closing them
-- changes nothing for any shipped screen.
--
-- ── WHAT THIS DOES ──────────────────────────────────────────────────────────
--   1. REVOKE UPDATE and INSERT on every events.concierge_* column from
--      `authenticated` and `anon`. The column set is read from the catalog, so a
--      concierge column added later is not silently left open by this file —
--      the trigger below covers it either way.
--   2. A guard trigger, independent of GRANTs (a later re-application of the
--      computed privilege baseline would otherwise grant the columns back):
--        • UPDATE by authenticated/anon that changes any concierge_* value →
--          refused;
--        • INSERT by authenticated/anon that sets any concierge_* value other
--          than its default (status 'diy' or NULL, everything else NULL) →
--          refused.
--      service_role, postgres and SECURITY DEFINER functions are unaffected.
--   3. Post-conditions against the live catalog.
--
-- SELECT is untouched: the couple still reads their own status.
--
-- Idempotent: REVOKE is declarative, the function is CREATE OR REPLACE, the
-- trigger is dropped and re-created.
-- ============================================================================

BEGIN;

-- ── 1 · Privileges ──────────────────────────────────────────────────────────
DO $$
DECLARE
  col TEXT;
BEGIN
  FOR col IN
    SELECT column_name
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'events'
       AND column_name LIKE 'concierge\_%'
  LOOP
    EXECUTE format('REVOKE UPDATE (%I), INSERT (%I) ON public.events FROM authenticated, anon', col, col);
    EXECUTE format('GRANT SELECT (%I), UPDATE (%I), INSERT (%I) ON public.events TO service_role', col, col, col);
  END LOOP;
END $$;

-- ── 2 · Guard trigger (GRANT-independent) ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.guard_events_concierge_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  new_j JSONB;
  old_j JSONB;
  k TEXT;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  new_j := to_jsonb(NEW);

  IF TG_OP = 'INSERT' THEN
    FOR k IN SELECT key FROM jsonb_object_keys(new_j) AS key WHERE key LIKE 'concierge\_%' LOOP
      IF k = 'concierge_status' THEN
        IF new_j->>k IS NOT NULL AND new_j->>k <> 'diy' THEN
          RAISE EXCEPTION 'events.% is set only when Setnayan AI is paid for', k
            USING ERRCODE = 'insufficient_privilege';
        END IF;
      ELSIF jsonb_typeof(new_j->k) <> 'null' THEN
        RAISE EXCEPTION 'events.% is set only when Setnayan AI is paid for', k
          USING ERRCODE = 'insufficient_privilege';
      END IF;
    END LOOP;
    RETURN NEW;
  END IF;

  old_j := to_jsonb(OLD);
  FOR k IN SELECT key FROM jsonb_object_keys(new_j) AS key WHERE key LIKE 'concierge\_%' LOOP
    IF (new_j->k) IS DISTINCT FROM (old_j->k) THEN
      RAISE EXCEPTION 'events.% is set only when Setnayan AI is paid for', k
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.guard_events_concierge_columns() IS
  'Setnayan AI entitlement (events.concierge_*) is written only by service-role server code on a paid order. Refuses any authenticated/anon statement that changes those columns. Independent of column GRANTs, so a re-applied privilege baseline cannot re-open them.';

DROP TRIGGER IF EXISTS guard_events_concierge_columns_trg ON public.events;
CREATE TRIGGER guard_events_concierge_columns_trg
  BEFORE INSERT OR UPDATE ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_events_concierge_columns();

-- ── 3 · Post-conditions ─────────────────────────────────────────────────────
DO $$
DECLARE
  bad TEXT[] := ARRAY[]::TEXT[];
  col TEXT;
  n INT := 0;
BEGIN
  FOR col IN
    SELECT column_name
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'events'
       AND column_name LIKE 'concierge\_%'
  LOOP
    n := n + 1;
    IF has_column_privilege('authenticated', 'public.events', col, 'UPDATE') THEN
      bad := array_append(bad, 'authenticated-update:' || col);
    END IF;
    IF has_column_privilege('authenticated', 'public.events', col, 'INSERT') THEN
      bad := array_append(bad, 'authenticated-insert:' || col);
    END IF;
    IF has_column_privilege('anon', 'public.events', col, 'UPDATE') THEN
      bad := array_append(bad, 'anon-update:' || col);
    END IF;
    IF has_column_privilege('anon', 'public.events', col, 'INSERT') THEN
      bad := array_append(bad, 'anon-insert:' || col);
    END IF;
    IF NOT has_column_privilege('service_role', 'public.events', col, 'UPDATE') THEN
      bad := array_append(bad, 'service_role-cannot-update:' || col);
    END IF;
  END LOOP;

  -- The three columns the entitlement is read from must exist (a typo'd LIKE would pass vacuously).
  IF n < 3 THEN
    bad := array_append(bad, 'expected-concierge-columns-missing');
  END IF;

  -- The couple still reads their own status.
  IF NOT has_column_privilege('authenticated', 'public.events', 'concierge_status', 'SELECT') THEN
    bad := array_append(bad, 'authenticated-cannot-read:concierge_status');
  END IF;

  -- An ordinary host edit stays open.
  IF NOT has_column_privilege('authenticated', 'public.events', 'display_name', 'UPDATE') THEN
    bad := array_append(bad, 'lost-host-write:display_name');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
     WHERE tgrelid = 'public.events'::regclass
       AND tgname = 'guard_events_concierge_columns_trg'
       AND NOT tgisinternal
  ) THEN
    bad := array_append(bad, 'guard-trigger-missing');
  END IF;

  IF array_length(bad, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'events concierge columns post-condition failed: %', array_to_string(bad, ', ');
  END IF;
END $$;

COMMIT;

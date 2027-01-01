-- only_a_host_cancels_a_booking
-- KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied).
-- ============================================================================
-- Owner, 21 Nov 2026, for a booked coordinator: "no booking, no paying". Undoing a booking is the same kind of act.
--
-- `event_vendors_only_a_host_books_trg` (20271358554489) refuses a browser writer who is not a host when a supplier row
-- moves INTO booked. This is its other half: the row may not LEAVE booked by their hand either, by status, by being put
-- away, or by being removed. Moving a booked row along (delivered, complete) stays as it was, and so does everything on a
-- row that isn't booked: a coordinator still adds to the shortlist and takes off it.
--
-- Unchanged, as in the first half: the server (service role), definer functions (both sides agree to end a booking, a
-- supplier answers), foreign keys that follow a deleted event, and platform admins.
--
-- Never applied by hand: the pipeline's `db push --include-all` applies it.
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.event_vendors_only_a_host_cancels()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon')
     AND OLD.archived_at IS NULL
     AND OLD.status::text IN ('contracted', 'deposit_paid', 'delivered', 'complete')
     AND (TG_OP = 'DELETE'
          OR NEW.archived_at IS NOT NULL
          OR NEW.event_id IS DISTINCT FROM OLD.event_id
          OR NEW.status::text NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete'))
     AND NOT COALESCE(public.is_admin(), false)
     AND OLD.event_id NOT IN (SELECT public.current_couple_event_ids())
  THEN
    RAISE EXCEPTION 'ONLY_A_HOST_CANCELS: only a host of the event can cancel a booking' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.event_vendors_only_a_host_cancels() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS event_vendors_only_a_host_cancels_trg ON public.event_vendors;
CREATE TRIGGER event_vendors_only_a_host_cancels_trg
  BEFORE DELETE OR UPDATE OF status, archived_at, event_id ON public.event_vendors
  FOR EACH ROW EXECUTE FUNCTION public.event_vendors_only_a_host_cancels();

COMMIT;

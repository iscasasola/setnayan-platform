-- A paid booking ends through the same steps, whichever screen it starts on.
--
-- For a person's own session only: a supplier row stays booked while it holds a payment the supplier confirmed, and it
-- stays finished once the supplier has said the work is done. A line of a package stays in it while the package holds
-- such a payment. The way on is "Report a problem".
--
-- Still possible in that same session: undoing a deposit the host marked by mistake (nobody confirmed a payment), and
-- moving a row forward. Not asked at all: the server, the functions the app calls (they run as their owner, so WHEN
-- below is false for them), an admin, and the supplier's own team. A DELETE has its own rule
-- (event_vendors_refuse_delete_with_payments).
--
-- WHEN reads the role of the statement itself; the function then runs as its owner, because a co-host whose access
-- leaves payments out would otherwise read none.

CREATE OR REPLACE FUNCTION public.guard_event_vendor_stays_booked()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_booked CONSTANT TEXT[] := ARRAY['contracted', 'deposit_paid', 'delivered', 'complete'];
  v_leaves BOOLEAN := OLD.archived_at IS NULL AND OLD.status::text = ANY (v_booked)
                      AND (NEW.archived_at IS NOT NULL OR NOT (NEW.status::text = ANY (v_booked)));
  v_unfinishes BOOLEAN := OLD.status::text IN ('delivered', 'complete')
                      AND NOT (NEW.status::text IN ('delivered', 'complete'));
  v_unlinks BOOLEAN := OLD.event_vendor_package_id IS NOT NULL AND OLD.status::text = ANY (v_booked)
                      AND NEW.event_vendor_package_id IS DISTINCT FROM OLD.event_vendor_package_id;
BEGIN
  IF NOT v_leaves AND NOT v_unfinishes AND NOT v_unlinks THEN
    RETURN NEW;
  END IF;
  IF public.is_admin()
     OR COALESCE(OLD.linked_vendor_profile_id, OLD.marketplace_vendor_id) IN (SELECT public.current_vendor_ids()) THEN
    RETURN NEW;
  END IF;

  -- A package's payments are on its main line, and answer for every line of it.
  IF (v_leaves OR v_unlinks) AND EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE (ev.vendor_id = OLD.vendor_id
            OR (OLD.event_vendor_package_id IS NOT NULL AND ev.event_vendor_package_id = OLD.event_vendor_package_id))
       AND ((ev.deposit_acknowledged_at IS NOT NULL AND ev.deposit_declined_at IS NULL)
            OR EXISTS (SELECT 1 FROM public.event_vendor_payments p
                        WHERE p.vendor_id = ev.vendor_id
                          AND p.vendor_confirmed_at IS NOT NULL AND p.payment_refused_at IS NULL))
  ) THEN
    RAISE EXCEPTION 'a booking with a payment the supplier confirmed stays booked'
      USING ERRCODE = '42501', HINT = 'If something is wrong with this booking, report a problem.';
  END IF;

  IF v_unfinishes AND (
    OLD.service_marked_complete_at IS NOT NULL
    OR OLD.completion_status IN ('vendor_marked', 'confirmed', 'auto_confirmed', 'disputed')
    OR EXISTS (SELECT 1 FROM public.booking_handovers bh WHERE bh.event_vendor_id = OLD.vendor_id AND bh.kind = 'signoff')
  ) THEN
    RAISE EXCEPTION 'a booking the supplier finished stays finished'
      USING ERRCODE = '42501', HINT = 'If something is wrong with this booking, report a problem.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_event_vendor_stays_booked() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS event_vendors_guard_stays_booked ON public.event_vendors;
CREATE TRIGGER event_vendors_guard_stays_booked
  BEFORE UPDATE OF status, archived_at, event_vendor_package_id ON public.event_vendors
  FOR EACH ROW
  WHEN (CURRENT_USER IN ('authenticated', 'anon')
        AND (OLD.status IS DISTINCT FROM NEW.status OR OLD.archived_at IS DISTINCT FROM NEW.archived_at
             OR OLD.event_vendor_package_id IS DISTINCT FROM NEW.event_vendor_package_id))
  EXECUTE FUNCTION public.guard_event_vendor_stays_booked();

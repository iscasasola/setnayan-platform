-- A booked package ends in one step, and a line leaves it in one step.
--
-- For a person's own session only: while the package is booked, none of its supplier rows is deleted by itself, the main
-- line included, none is first taken out of the package, and none goes back to the shortlist or into the archive. (package_role is written once already:
-- guard_package_anchor_price.) release_package lets the whole package go; take_package_line_out takes one line out with
-- the price change beside it.
--
-- Not asked at all: the server, the functions the app calls and a deleted event (they run as the tables' owner, so WHEN
-- below is false for them), and an admin. Not touched: a supplier booked on their own, a package that is only asked for,
-- and one that was let go, whose rows a host still clears away one by one.

CREATE OR REPLACE FUNCTION public.guard_package_line_leaves_in_one_step()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT public.is_admin() AND EXISTS (
    SELECT 1 FROM public.event_vendor_packages p
     WHERE p.booking_id = OLD.event_vendor_package_id AND p.status = 'locked'
  ) THEN
    -- Read by people: the app shows this sentence as it stands.
    RAISE EXCEPTION 'This supplier is booked as part of a package. Open “See the package” to release the package or take a line out.'
      USING ERRCODE = '42501', HINT = 'package_line_leaves_in_one_step';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_package_line_leaves_in_one_step() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS event_vendors_package_line_is_not_deleted ON public.event_vendors;
CREATE TRIGGER event_vendors_package_line_is_not_deleted
  BEFORE DELETE ON public.event_vendors
  FOR EACH ROW
  WHEN (CURRENT_USER IN ('authenticated', 'anon') AND OLD.event_vendor_package_id IS NOT NULL)
  EXECUTE FUNCTION public.guard_package_line_leaves_in_one_step();

DROP TRIGGER IF EXISTS event_vendors_package_line_stays_a_line ON public.event_vendors;
CREATE TRIGGER event_vendors_package_line_stays_a_line
  BEFORE UPDATE OF event_vendor_package_id, package_item_id ON public.event_vendors
  FOR EACH ROW
  WHEN (CURRENT_USER IN ('authenticated', 'anon')
        AND OLD.event_vendor_package_id IS NOT NULL
        AND (OLD.event_vendor_package_id IS DISTINCT FROM NEW.event_vendor_package_id
             OR OLD.package_item_id IS DISTINCT FROM NEW.package_item_id))
  EXECUTE FUNCTION public.guard_package_line_leaves_in_one_step();

-- A booked row's way back or into the archive. Its next steps (paid, delivered, finished) and a way out of the archive
-- are not touched.
DROP TRIGGER IF EXISTS event_vendors_package_line_stays_booked ON public.event_vendors;
CREATE TRIGGER event_vendors_package_line_stays_booked
  BEFORE UPDATE OF status, archived_at ON public.event_vendors
  FOR EACH ROW
  WHEN (CURRENT_USER IN ('authenticated', 'anon')
        AND OLD.event_vendor_package_id IS NOT NULL
        AND OLD.archived_at IS NULL
        AND OLD.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
        AND (NEW.archived_at IS NOT NULL OR NEW.status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete')))
  EXECUTE FUNCTION public.guard_package_line_leaves_in_one_step();

-- The booking itself is released by the server (release_package). A host's session writes only which line is its main one.
REVOKE UPDATE (status, released_at) ON public.event_vendor_packages FROM authenticated;

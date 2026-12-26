-- ═══════════════════════════════════════════════════════════════════════════
-- THE "VERIFIED" MARK ON A REVIEW NEEDS A BOOKING
--
-- A review says "Verified booking" when the event has the shop on its list. A row there is a booking only from
-- `contracted` on: a shop still being considered, or one whose booking was taken back, is not booked. The two functions
-- the review page asks, and the stamp every review passes, now ask for a booked row. Who may write a review is not
-- changed, and neither is any other text of these functions. Reviews already written are not changed.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.review_is_booked_through_setnayan(p_event_id uuid, p_vendor_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
  SELECT (SELECT public.may_ask_about_booking(p_event_id, p_vendor_profile_id)) AND EXISTS (
    SELECT 1
    FROM public.event_vendors ev
    WHERE ev.event_id = p_event_id
      AND (
        ev.linked_vendor_profile_id = p_vendor_profile_id
        OR ev.marketplace_vendor_id = p_vendor_profile_id
      )
      AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
  );
$function$;

CREATE OR REPLACE FUNCTION public.review_via_vendor_import(p_event_id uuid, p_vendor_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
  SELECT (SELECT public.may_ask_about_booking(p_event_id, p_vendor_profile_id)) AND EXISTS (
    SELECT 1
    FROM public.event_vendors ev
    WHERE ev.event_id = p_event_id
      AND (
        ev.linked_vendor_profile_id = p_vendor_profile_id
        OR ev.marketplace_vendor_id = p_vendor_profile_id
      )
      AND ev.source = 'vendor_invite'
      AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
  );
$function$;

CREATE OR REPLACE FUNCTION public.stamp_review_provenance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $fn$
BEGIN
  -- An orphaned review (its celebration is gone) keeps the receipt it has; it is never worked out again.
  IF NEW.event_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- The same two facts `review_is_booked_through_setnayan` and `review_via_vendor_import` answer, for any writer.
  SELECT count(*) > 0, COALESCE(bool_or(ev.source = 'vendor_invite'), FALSE)
    INTO NEW.booked_through_setnayan, NEW.via_vendor_import
    FROM public.event_vendors ev
   WHERE ev.event_id = NEW.event_id
     AND (ev.linked_vendor_profile_id = NEW.vendor_profile_id OR ev.marketplace_vendor_id = NEW.vendor_profile_id)
     AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');
  RETURN NEW;
END;
$fn$;

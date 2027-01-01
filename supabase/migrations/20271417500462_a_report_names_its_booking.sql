/*
  A REPORT NAMES ITS BOOKING.

  A report ("something is missing") had to name an order or a payout. A booking without either is a booking all the same
  (no fee, a fee not billed yet), and its report could not be saved. The report now carries the event and the booking.

  WHAT CHANGES
    · Two columns, both optional: `event_id` and `event_vendor_id`.
    · A new report names an order, a payout or a booking. This was a CHECK on the row; it is now asked when the row is
      written. A CHECK holds for the row's whole life, so the day a booking or an event is deleted it would refuse the
      deletion. The report must survive that, without its link.
    · The event is taken from the booking, never from the caller, and the booking must be this shop's.
    · One open report per booking.

  OLD ROWS keep both columns empty. Readers go on finding the event through the order.
  A DELETED BOOKING OR EVENT empties its link; the report, its words and its decision stay. A booked supplier's booking
  outlives its event (without one), so such a report keeps its booking and loses the event.
  WHO READS: nobody new. No policy changes. A signed-in person who files by hand still names an order of their own, and
  can't name a booking (it could take the one open place of somebody else's).

  Idempotent.
*/

ALTER TABLE public.vendor_disputes
  ADD COLUMN IF NOT EXISTS event_id uuid REFERENCES public.events(event_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS event_vendor_id uuid REFERENCES public.event_vendors(vendor_id) ON DELETE SET NULL;

COMMENT ON COLUMN public.vendor_disputes.event_id IS 'The event of the booking this report is about, taken from the booking when the report is written. Empty on older rows (their order names the event) and after the event is deleted.';
COMMENT ON COLUMN public.vendor_disputes.event_vendor_id IS 'The booking this report is about. Empty on older rows and after the booking is deleted. At most one open report per booking.';

CREATE INDEX IF NOT EXISTS vendor_disputes_event_idx ON public.vendor_disputes (event_id) WHERE event_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS vendor_disputes_one_open_per_booking
  ON public.vendor_disputes (event_vendor_id) WHERE status = 'open' AND event_vendor_id IS NOT NULL;

-- ── What a new report must name ──────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.vendor_disputes DROP CONSTRAINT IF EXISTS vendor_disputes_check;

CREATE OR REPLACE FUNCTION public.vendor_disputes_names_its_subject()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_event uuid;
BEGIN
  IF NEW.event_vendor_id IS NOT NULL THEN
    SELECT ev.event_id INTO v_event
      FROM public.event_vendors ev
     WHERE ev.vendor_id = NEW.event_vendor_id
       AND NEW.vendor_profile_id IN (ev.linked_vendor_profile_id, ev.marketplace_vendor_id);
    IF NOT FOUND THEN
      RAISE EXCEPTION 'a report names a booking of this supplier' USING ERRCODE = '23514';
    END IF;
  END IF;
  NEW.event_id := v_event;

  IF NEW.payout_id IS NULL AND NEW.order_id IS NULL AND NEW.event_vendor_id IS NULL THEN
    RAISE EXCEPTION 'a report names an order, a payout or a booking' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.vendor_disputes_names_its_subject() FROM PUBLIC, anon, authenticated;

-- Fires after `vendor_disputes_a_browser_insert_is_a_report` (triggers fire by name).
DROP TRIGGER IF EXISTS vendor_disputes_names_its_subject ON public.vendor_disputes;
CREATE TRIGGER vendor_disputes_names_its_subject
  BEFORE INSERT ON public.vendor_disputes
  FOR EACH ROW EXECUTE FUNCTION public.vendor_disputes_names_its_subject();

-- ── A person's own insert: as it was, and never with a booking ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.vendor_disputes_a_browser_insert_is_a_report()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF NEW.payout_id IS NOT NULL
     OR NEW.order_id IS NULL
     OR NOT EXISTS (
       SELECT 1
         FROM public.orders o
        WHERE o.order_id = NEW.order_id
          AND o.user_id = auth.uid()
          AND o.vendor_profile_id = NEW.vendor_profile_id
     ) THEN
    RAISE EXCEPTION 'a dispute names one of your own orders with this supplier'
      USING ERRCODE = '42501';
  END IF;

  NEW.event_id               := NULL;
  NEW.event_vendor_id        := NULL;
  NEW.status                 := 'open';
  NEW.counts_toward_demotion := FALSE;
  NEW.resolved_at            := NULL;
  NEW.resolution_notes       := NULL;
  NEW.vendor_contest         := NULL;
  NEW.vendor_contested_at    := NULL;
  NEW.created_at             := now();
  NEW.updated_at             := now();
  RETURN NEW;
END;
$function$;

-- ── The shop's own answer: as it was, and the two links are not its to change ────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.guard_vendor_dispute_contest_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  -- The neutral team (service-role admin client) may change anything. A vendor
  -- (any non-service-role caller) may set ONLY vendor_contest +
  -- vendor_contested_at; every other column is reverted to its prior value, so
  -- a vendor can never self-clear the demotion flag, flip status, or edit the
  -- resolution the team recorded.
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    NEW.dispute_id              := OLD.dispute_id;
    NEW.public_id               := OLD.public_id;
    NEW.vendor_profile_id       := OLD.vendor_profile_id;
    NEW.payout_id               := OLD.payout_id;
    NEW.order_id                := OLD.order_id;
    -- A host who deletes a booking or an event empties these through the foreign key, which runs as the table's owner.
    -- Put back, the link would point at nothing and the deletion would be refused.
    IF current_user IN ('authenticated', 'anon') OR NEW.event_id IS NOT NULL THEN
      NEW.event_id              := OLD.event_id;
    END IF;
    IF current_user IN ('authenticated', 'anon') OR NEW.event_vendor_id IS NOT NULL THEN
      NEW.event_vendor_id       := OLD.event_vendor_id;
    END IF;
    NEW.opened_by_user_id       := OLD.opened_by_user_id;
    NEW.category                := OLD.category;
    NEW.description             := OLD.description;
    NEW.status                  := OLD.status;
    NEW.resolved_at             := OLD.resolved_at;
    NEW.resolution_notes        := OLD.resolution_notes;
    NEW.counts_toward_demotion  := OLD.counts_toward_demotion;
    NEW.created_at              := OLD.created_at;
    -- vendor_contest + vendor_contested_at + updated_at are the only mutable
    -- fields on the vendor path.
    NEW.updated_at := NOW();
  END IF;
  RETURN NEW;
END;
$function$;

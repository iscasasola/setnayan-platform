-- An ended booking stays ended when a payment is logged.
--
-- `event_vendor_booked_by_payment_catch_up` books a supplier the hosts added by hand, and who joined since, when a payment is
-- logged (owner, 2026-10-20). A booking both sides ended, one Setnayan ended, or one a new date released keeps its payments on
-- record, and one more payment written down later books nothing: the same rule as the app's own (`lib/booked-by-payment.ts`).
--
-- Two places changed against 20271386057593, its newest definition; the trigger, its events (a payment added, or its refusal
-- changed) and who may call the function stay (CREATE OR REPLACE):
--   1. The two `NOT EXISTS` at the end of the UPDATE.
--      `booking_end_asks.state`: 'agreed' = both sides, 'ended_by_setnayan' = the decision. An ask that is open, taken back,
--      standing or overtaken ended nothing. `event_date_change_answers.answer`: 'unlocked' = the shop let go, 'dropped' = the
--      hosts did, 'ended' = the question was open when the booking ended.
--   2. The COMMENT says so.
-- A supplier booked again after that by a real yes has a booked status already, so this function does not touch it, as before.

CREATE OR REPLACE FUNCTION public.event_vendor_booked_by_payment_catch_up()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.payment_refused_at IS NOT NULL THEN
    RETURN NEW;
  END IF;
  BEGIN
    UPDATE public.event_vendors ev
       SET status = 'contracted'
     WHERE ev.vendor_id = NEW.vendor_id
       AND ev.status::TEXT IN ('considering', 'shortlisted')
       AND ev.marketplace_vendor_id IS NOT NULL
       AND ev.manual_vendor_id IS NOT NULL
       -- The bond came from the shop's own claim (controller review): a claim ask on THIS row — `kind` and
       -- `event_vendor_id` are not browser-writable — answered with access granted. A row a couple created already
       -- pointing at a shop is never booked by a payment.
       AND EXISTS (
         SELECT 1 FROM public.event_access_requests r
          WHERE r.event_vendor_id = ev.vendor_id
            AND r.kind = 'claim'
            AND r.status = 'answered'
            AND r.decisions ->> 'access' = 'granted'
       )
       -- A booking that ended is not booked again by a payment.
       AND NOT EXISTS (
         SELECT 1 FROM public.booking_end_asks a
          WHERE a.event_vendor_id = ev.vendor_id
            AND a.state IN ('agreed', 'ended_by_setnayan')
       )
       AND NOT EXISTS (
         SELECT 1 FROM public.event_date_change_answers d
          WHERE d.event_vendor_id = ev.vendor_id
            AND d.answer IN ('unlocked', 'dropped', 'ended')
       );
  EXCEPTION WHEN OTHERS THEN
    -- A guard that refuses the status leaves the payment standing (the couple's screens read Booked from it anyway).
    RAISE NOTICE 'event_vendor_booked_by_payment_catch_up: status stayed for % (%)', NEW.vendor_id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;
-- A trigger function, never an RPC.
REVOKE ALL ON FUNCTION public.event_vendor_booked_by_payment_catch_up() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.event_vendor_booked_by_payment_catch_up() IS
  'A hand-added supplier with a payment the supplier has not refused is booked (owner 2026-10-20; lib/booked-by-payment.ts). '
  'When such a payment lands on a hand-added row the couple''s Approve already bonded to the claimed shop (shop set, the '
  'couple''s own card kept), its stored status moves from considering/shortlisted to contracted, so the day-of room, the claim scanner and the guests'' stubs read what the '
  'couple reads. Never a Setnayan-found shop; never a booking that ended; never refuses the payment. 20271417500487.';

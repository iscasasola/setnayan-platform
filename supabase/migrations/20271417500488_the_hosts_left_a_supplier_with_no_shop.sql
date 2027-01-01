-- The hosts left a supplier who has no shop here.
--
-- A booking with a shop ends by two people (20271417500482). A supplier the hosts typed themselves has nobody who could agree,
-- and while a payment is logged nothing could be pressed: the hosts had to delete a true payment. Now a host ends it alone, and
-- takes that back alone. The mark is a line of `booking_end_asks`, as for every ended booking; nothing is deleted.
--
--   1. `booking_end_asks.vendor_profile_id` may be empty, for such a line only.
--   2. One more closing word, 'ended_by_hosts'. 'agreed' would say that two sides did.
--   3. `hosts_leave_supplier` and `hosts_still_have_supplier`: for a host of the event, one step each.
--   4. `event_vendor_booked_by_payment_catch_up` knows the new word (one word in one list; else as in 20271417500487).
-- A shop reads no such line: both policies on the table ask for the shop, and there is none.

-- 1 · 2 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.booking_end_asks ALTER COLUMN vendor_profile_id DROP NOT NULL;
ALTER TABLE public.booking_end_asks DROP CONSTRAINT IF EXISTS booking_end_asks_state_check;
ALTER TABLE public.booking_end_asks ADD CONSTRAINT booking_end_asks_state_check
  CHECK (state IN ('open', 'taken_back', 'agreed', 'ended_by_setnayan', 'stands', 'day_came', 'booking_gone', 'ended_by_hosts'));
-- Without a shop it is never open, so nobody is asked, no day-3 step moves it and no desk counts it.
ALTER TABLE public.booking_end_asks DROP CONSTRAINT IF EXISTS booking_end_asks_no_shop_is_the_hosts_own;
ALTER TABLE public.booking_end_asks ADD CONSTRAINT booking_end_asks_no_shop_is_the_hosts_own
  CHECK (vendor_profile_id IS NOT NULL OR (asked_side = 'couple' AND state IN ('ended_by_hosts', 'taken_back')));
-- Left twice is one line.
CREATE UNIQUE INDEX IF NOT EXISTS booking_end_asks_one_left ON public.booking_end_asks (event_vendor_id) WHERE state = 'ended_by_hosts';

-- 3 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.hosts_leave_supplier(p_event_vendor_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev     public.event_vendors%ROWTYPE;
  v_ask  UUID;
  v_was  TEXT;
  v_seat UUID[];
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501'; END IF;
  -- The lock puts two hosts in a row: the second one reads the first one's line. A payment logged meanwhile is a row of its own.
  SELECT * INTO ev FROM public.event_vendors WHERE vendor_id = p_event_vendor_id FOR UPDATE;
  -- The same answer for a supplier that isn't there and one that isn't theirs. A coordinator has no button.
  IF NOT FOUND OR NOT COALESCE(ev.event_id IN (SELECT public.current_couple_event_ids()), false) THEN
    RAISE EXCEPTION 'not your supplier' USING ERRCODE = '42501';
  END IF;
  v_was := ev.status::text;
  SELECT ask_id INTO v_ask FROM public.booking_end_asks WHERE event_vendor_id = ev.vendor_id AND state = 'ended_by_hosts';
  IF FOUND AND v_was IN ('considering', 'shortlisted') THEN RETURN jsonb_build_object('result', 'already_left', 'ask_id', v_ask); END IF;
  -- Somebody can answer: that booking ends by two people.
  IF ev.marketplace_vendor_id IS NOT NULL THEN RETURN jsonb_build_object('result', 'has_a_shop'); END IF;
  IF ev.archived_at IS NOT NULL THEN RETURN jsonb_build_object('result', 'not_on_the_list'); END IF;
  IF ev.event_vendor_package_id IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.event_vendor_packages p WHERE p.booking_id = ev.event_vendor_package_id AND p.status = 'locked')
  THEN RETURN jsonb_build_object('result', 'in_a_package'); END IF;
  IF v_was IN ('delivered', 'complete') THEN RETURN jsonb_build_object('result', 'finished'); END IF;
  -- With no payment there is nothing to keep: "Cancel booking" and "Remove" stand, as before.
  IF NOT EXISTS (SELECT 1 FROM public.event_vendor_payments p WHERE p.vendor_id = ev.vendor_id AND p.payment_refused_at IS NULL) THEN
    RETURN jsonb_build_object('result', 'no_payment');
  END IF;

  -- Left before, then booked again by hand: that line is closed, this one holds what stands now.
  UPDATE public.booking_end_asks SET state = 'taken_back', closed_at = now(), closed_by = auth.uid() WHERE ask_id = v_ask;
  SELECT array_agg(m.moderator_id) INTO v_seat FROM public.event_moderators m
   WHERE m.opened_by_event_vendor_id = ev.vendor_id AND m.removed_at IS NULL;
  INSERT INTO public.booking_end_asks (event_id, event_vendor_id, vendor_profile_id, asked_side, asked_by, reason, state, closed_by, closed_at, ended_facts)
  VALUES (ev.event_id, ev.vendor_id, NULL, 'couple', auth.uid(), 'The hosts left this supplier.', 'ended_by_hosts', auth.uid(), now(),
          -- What `hosts_still_have_supplier` gives back.
          jsonb_build_object('was', v_was, 'seats', to_jsonb(COALESCE(v_seat, '{}'::uuid[]))))
  RETURNING ask_id INTO v_ask;
  -- As at every other end. One that only its payment booked has such a status already, and keeps it.
  IF v_was NOT IN ('considering', 'shortlisted') THEN
    UPDATE public.event_vendors SET status = 'considering' WHERE vendor_id = ev.vendor_id;
  END IF;
  RETURN jsonb_build_object('result', 'left', 'ask_id', v_ask);
END;
$$;

CREATE OR REPLACE FUNCTION public.hosts_still_have_supplier(p_event_vendor_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  ev public.event_vendors%ROWTYPE;
  a  public.booking_end_asks%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501'; END IF;
  SELECT * INTO ev FROM public.event_vendors WHERE vendor_id = p_event_vendor_id FOR UPDATE;
  IF NOT FOUND OR NOT COALESCE(ev.event_id IN (SELECT public.current_couple_event_ids()), false) THEN
    RAISE EXCEPTION 'not your supplier' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO a FROM public.booking_end_asks WHERE event_vendor_id = ev.vendor_id AND state = 'ended_by_hosts' FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_left'); END IF;
  -- They joined since: booking them goes through their yes.
  IF ev.marketplace_vendor_id IS NOT NULL THEN RETURN jsonb_build_object('result', 'has_a_shop'); END IF;
  -- Another one was booked in their place, which put this one away.
  IF ev.archived_at IS NOT NULL THEN RETURN jsonb_build_object('result', 'another_is_booked'); END IF;
  IF ev.status IN ('considering', 'shortlisted') AND ev.status::text <> a.ended_facts->>'was' THEN
    BEGIN
      UPDATE public.event_vendors SET status = (a.ended_facts->>'was')::public.vendor_status WHERE vendor_id = ev.vendor_id;
    EXCEPTION WHEN unique_violation THEN
      RETURN jsonb_build_object('result', 'another_is_booked');
    END;
  END IF;
  -- Only the seats that this leaving closed, and only if nobody did anything with them since.
  UPDATE public.event_moderators m SET removed_at = NULL, removal_reason = NULL, updated_at = now()
   WHERE m.opened_by_event_vendor_id = ev.vendor_id AND m.removal_reason = 'booking_cancelled'
     AND a.ended_facts->'seats' ? m.moderator_id::text;
  UPDATE public.booking_end_asks SET state = 'taken_back', closed_at = now(), closed_by = auth.uid() WHERE ask_id = a.ask_id;
  RETURN jsonb_build_object('result', 'taken_back');
END;
$$;
REVOKE ALL ON FUNCTION public.hosts_leave_supplier(UUID), public.hosts_still_have_supplier(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hosts_leave_supplier(UUID), public.hosts_still_have_supplier(UUID) TO authenticated;

-- 4 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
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
            AND a.state IN ('agreed', 'ended_by_setnayan', 'ended_by_hosts')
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
  'couple reads. Never a Setnayan-found shop; never a booking that ended; never refuses the payment. 20271417500488.';

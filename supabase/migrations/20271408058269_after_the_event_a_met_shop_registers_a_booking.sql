-- AFTER THE EVENT, A SHOP THE COUPLE MET ON SETNAYAN REGISTERS A BOOKING.
--
-- Owner, 26 Dec 2026: after the event a listing is free, unless Setnayan connected the shop and the couple; then it is
-- a normal booking with the normal booking fee.
--
--   * Proof is decided here, when the hosts add the shop, and read again at the yes. It is one of: a chat that began
--     from finding the shop on Setnayan, a quote that was sent, or a booking ask, each before the end of the event's
--     last day. It is kept: "no proof" may become "proof", never back.
--   * With proof the yes opens a bill through the one charge maker (booking_fee_open_lock_charge), on the last quote
--     sent before the end of the event. With no quote the shop enters the price and the hosts confirm it.
--   * NO BOOKING ROW EXISTS UNTIL THE FEE IS SETTLED. Everything that lists, counts, names or reviews a booking reads
--     event_vendors, so nothing can show the shop early. Settling the charge makes the row, in the same transaction.
--   * Unpaid at day 30: the bill closes, the ticket, credit and gift go back, and nothing is owed.
--   * Rates, minimum, cap, free bookings and tickets are not touched.

ALTER TABLE public.event_work_credits DROP CONSTRAINT IF EXISTS event_work_credits_status_check;
ALTER TABLE public.event_work_credits ADD CONSTRAINT event_work_credits_status_check
  CHECK (status IN ('asked', 'accepted', 'declined', 'removed', 'waiting', 'booked', 'lapsed'));

-- The booking half of a credit. Its own table with no browser read: the hosts never read about the shop's fee.
CREATE TABLE IF NOT EXISTS public.event_work_credit_bookings (
  credit_id          UUID PRIMARY KEY REFERENCES public.event_work_credits(credit_id) ON DELETE CASCADE,
  met_by             TEXT NOT NULL CHECK (met_by IN ('quote', 'ask', 'chat')),
  met_at             TIMESTAMPTZ NOT NULL,
  price_centavos     BIGINT CHECK (price_centavos > 0),
  price_from         TEXT CHECK (price_from IN ('quote', 'shop', 'admin')),
  price_set_at       TIMESTAMPTZ,
  price_confirmed_at TIMESTAMPTZ,
  price_confirmed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  price_doubt_at     TIMESTAMPTZ,
  price_doubt_note   TEXT CHECK (char_length(price_doubt_note) <= 500),
  gift_codes         TEXT[],
  yes_at             TIMESTAMPTZ,
  yes_by             UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  pay_by             DATE,
  event_vendor_id    UUID REFERENCES public.event_vendors(vendor_id) ON DELETE SET NULL,
  booked_at          TIMESTAMPTZ,
  held_up            TEXT
);
CREATE INDEX IF NOT EXISTS event_work_credit_bookings_row_idx ON public.event_work_credit_bookings (event_vendor_id);
ALTER TABLE public.event_work_credit_bookings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.event_work_credit_bookings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.event_work_credit_bookings TO service_role;
COMMENT ON TABLE public.event_work_credit_bookings IS
  'A credit whose shop and event had met on Setnayan before the event ended: the proof, the price, the yes and the booking it became. Never read by a browser. Migration 20271408058269.';

-- The charge names the credit it is for until its booking exists. No foreign key: a charge outlives its credit.
ALTER TABLE public.booking_fee_charges ADD COLUMN IF NOT EXISTS work_credit_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS booking_fee_charges_one_live_per_work_credit ON public.booking_fee_charges (work_credit_id)
  WHERE work_credit_id IS NOT NULL AND kind = 'primary'
    AND status IN ('pending', 'paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch');
ALTER TABLE public.booking_fee_charges DROP CONSTRAINT IF EXISTS booking_fee_charges_anchor_ck;
ALTER TABLE public.booking_fee_charges ADD CONSTRAINT booking_fee_charges_anchor_ck
  CHECK (proposal_id IS NOT NULL OR event_vendor_id IS NOT NULL OR proposal_detached_at IS NOT NULL
         OR booking_ended_at IS NOT NULL OR work_credit_id IS NOT NULL);

-- ── THE PROOF ────────────────────────────────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.work_credit_last_day(p_event_id UUID)
RETURNS DATE
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT GREATEST(e.event_date, COALESCE(e.event_end_date, e.event_date)) FROM public.events e WHERE e.event_id = p_event_id;
$$;

-- The strongest thing that happened between them before the end of the last day (Manila), and the last quote sent by then.
-- A quote that was withdrawn, replaced or expired since still counts: it was sent.
CREATE OR REPLACE FUNCTION public.work_credit_proof(p_event_id UUID, p_vendor_profile_id UUID)
RETURNS TABLE (met_by TEXT, met_at TIMESTAMPTZ, price_centavos BIGINT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH day AS (
    SELECT ((public.work_credit_last_day(p_event_id) + 1)::timestamp AT TIME ZONE 'Asia/Manila') AS ends
  ), quote AS (
    SELECT COALESCE(p.sent_at, p.created_at) AS at, p.total_centavos
      FROM public.vendor_proposals p, day
     WHERE p.event_id = p_event_id AND p.vendor_profile_id = p_vendor_profile_id
       AND p.status <> 'draft' AND COALESCE(p.sent_at, p.created_at) < day.ends
     ORDER BY COALESCE(p.sent_at, p.created_at) DESC, p.created_at DESC
     LIMIT 1
  ), ask AS (
    SELECT min(ev.lock_requested_at) AS at
      FROM public.event_vendors ev, day
     WHERE ev.event_id = p_event_id AND ev.marketplace_vendor_id = p_vendor_profile_id AND ev.lock_requested_at < day.ends
  ), chat AS (
    SELECT min(t.created_at) AS at
      FROM public.chat_threads t, day
     WHERE t.event_id = p_event_id AND t.vendor_profile_id = p_vendor_profile_id AND t.created_at < day.ends
       AND public.booking_fee_is_sourced_surface(t.inquiry_source)
  )
  SELECT x.met_by, x.at, (SELECT NULLIF(q.total_centavos, 0) FROM quote q)
    FROM (SELECT 1 AS o, 'quote' AS met_by, q.at FROM quote q
          UNION ALL SELECT 2, 'ask', a.at FROM ask a WHERE a.at IS NOT NULL
          UNION ALL SELECT 3, 'chat', c.at FROM chat c WHERE c.at IS NOT NULL) x
   ORDER BY x.o
   LIMIT 1;
$$;

-- Writes the proof down. Proof already written stays, and so does a price already set.
CREATE OR REPLACE FUNCTION public.work_credit_keep_proof(p_credit_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.event_work_credit_bookings AS b (credit_id, met_by, met_at, price_centavos, price_from, price_set_at)
  SELECT c.credit_id, p.met_by, p.met_at, p.price_centavos,
         CASE WHEN p.price_centavos IS NOT NULL THEN 'quote' END,
         CASE WHEN p.price_centavos IS NOT NULL THEN NOW() END
    FROM public.event_work_credits c
    CROSS JOIN LATERAL public.work_credit_proof(c.event_id, c.vendor_profile_id) p
   WHERE c.credit_id = p_credit_id
  ON CONFLICT (credit_id) DO UPDATE
    SET price_centavos = EXCLUDED.price_centavos, price_from = 'quote', price_set_at = NOW()
  WHERE b.price_centavos IS NULL AND EXCLUDED.price_centavos IS NOT NULL;
  RETURN EXISTS (SELECT 1 FROM public.event_work_credit_bookings WHERE credit_id = p_credit_id);
END;
$$;

-- ── THE BILL CLOSES ──────────────────────────────────────────────────────────────────────────────────────────────────

-- Closes the unpaid bill of a credit. False = the shop already sent the money and nobody has checked it yet: the bill
-- stays until somebody has. A closed bill gives back the shop's earlier credit by itself (booking_fee_charge_keeps_its_carry).
CREATE OR REPLACE FUNCTION public.work_credit_close_bill(p_credit_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_charge UUID;
BEGIN
  SELECT c.charge_id INTO v_charge FROM public.booking_fee_charges c
   WHERE c.work_credit_id = p_credit_id AND c.kind = 'primary' AND c.status = 'pending' FOR UPDATE;
  IF v_charge IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.orders o JOIN public.payments p ON p.order_id = o.order_id
       WHERE o.service_key = 'vendor_booking_fee__' || v_charge::text
         AND o.status NOT IN ('cancelled', 'refunded')
         AND p.status <> 'rejected'
         AND (btrim(COALESCE(p.reference_number, '')) <> '' OR btrim(COALESCE(p.screenshot_url, '')) <> '')
    ) THEN
      RETURN FALSE;
    END IF;
    UPDATE public.booking_fee_charges SET status = 'cancelled_unbilled', expires_at = NOW(), updated_at = NOW()
     WHERE charge_id = v_charge;
    PERFORM public.booking_fee_upsert_vendor_order(v_charge);
  END IF;
  UPDATE public.event_work_credit_bookings SET gift_codes = NULL, yes_at = NULL, yes_by = NULL, held_up = NULL
   WHERE credit_id = p_credit_id;
  RETURN TRUE;
END;
$$;

-- An event that is deleted takes its credits with it; an unpaid bill does not stay behind.
CREATE OR REPLACE FUNCTION public.work_credit_deleted_closes_its_bill()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.status = 'waiting' THEN
    PERFORM public.work_credit_close_bill(OLD.credit_id);
  END IF;
  RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS work_credit_deleted_closes_its_bill ON public.event_work_credits;
CREATE TRIGGER work_credit_deleted_closes_its_bill BEFORE DELETE ON public.event_work_credits
  FOR EACH ROW EXECUTE FUNCTION public.work_credit_deleted_closes_its_bill();

-- ── THE FEE IS SETTLED: THE BOOKING IS MADE ──────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.work_credit_category(p_event_id UUID, p_vendor_profile_id UUID)
RETURNS public.vendor_category
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT ev.category FROM public.event_vendors ev
      WHERE ev.event_id = p_event_id AND ev.marketplace_vendor_id = p_vendor_profile_id
      ORDER BY (ev.archived_at IS NULL) DESC, ev.created_at DESC LIMIT 1),
    (SELECT vs.category::public.vendor_category FROM public.vendor_services vs
      WHERE vs.vendor_profile_id = p_vendor_profile_id AND vs.is_active
        AND vs.category = ANY (enum_range(NULL::public.vendor_category)::text[])
      ORDER BY vs.created_at LIMIT 1),
    'misc'::public.vendor_category);
$$;

-- A booking registered after the event carries its credit. Nobody paid through Setnayan for it and nobody says the couple
-- did, so the couple is asked for no payment on it. Written here only; no foreign key, so it outlives the credit row.
ALTER TABLE public.event_vendors ADD COLUMN IF NOT EXISTS work_credit_id UUID;
COMMENT ON COLUMN public.event_vendors.work_credit_id IS
  'Set when the booking was registered after the event (work_credit_book). Its payments are not tracked: it counts at its total and owes nothing. Cleared when the booking ends or is agreed again.';
GRANT SELECT (work_credit_id) ON public.event_vendors TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.event_vendors_registered_after_the_event()
RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
DECLARE
  v_changed BOOLEAN := CASE WHEN TG_OP = 'INSERT' THEN NEW.work_credit_id IS NOT NULL ELSE NEW.work_credit_id IS DISTINCT FROM OLD.work_credit_id END;
BEGIN
  IF v_changed AND current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'event_vendors: work_credit_id is written only when a booking is registered after the event' USING ERRCODE = '42501';
  END IF;
  -- A copied or merged row never carries another booking's credit.
  IF v_changed AND NEW.work_credit_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.event_work_credits c
        WHERE c.credit_id = NEW.work_credit_id AND c.status = 'booked'
          AND c.event_id = NEW.event_id AND c.vendor_profile_id = NEW.marketplace_vendor_id) THEN
    RAISE EXCEPTION 'event_vendors: work_credit_id does not belong to this booking' USING ERRCODE = '42501';
  END IF;
  -- Ended, agreed again or handed to another shop: from here it is an ordinary booking, which owes as usual.
  IF TG_OP = 'UPDATE' AND NOT v_changed AND OLD.work_credit_id IS NOT NULL
     AND ((OLD.status IN ('contracted', 'deposit_paid', 'delivered', 'complete') AND NEW.status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete'))
          OR (NEW.lock_agreed_at IS NOT NULL AND NEW.lock_agreed_at IS DISTINCT FROM OLD.lock_agreed_at)
          OR (NEW.marketplace_vendor_id IS NOT NULL AND NEW.marketplace_vendor_id IS DISTINCT FROM OLD.marketplace_vendor_id)) THEN
    NEW.work_credit_id := NULL;
    IF NEW.completion_status::text = 'confirmed' THEN   -- it was said by the registration, not by this booking
      NEW.completion_status := 'awaiting_vendor';
      NEW.service_marked_complete_at := NULL;
      NEW.customer_confirmed_received_at := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
-- Named to run after event_vendors_guard_completion: triggers of one kind run in name order.
DROP TRIGGER IF EXISTS event_vendors_registered_after_the_event ON public.event_vendors;
CREATE TRIGGER event_vendors_registered_after_the_event BEFORE INSERT OR UPDATE ON public.event_vendors
  FOR EACH ROW EXECUTE FUNCTION public.event_vendors_registered_after_the_event();

-- A Booked QR scanned onto that booking is a new agreement with its own payment plan.
CREATE OR REPLACE FUNCTION public.booked_qr_is_an_ordinary_booking()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.event_vendors SET work_credit_id = NULL WHERE vendor_id = NEW.claimed_event_vendor_id AND work_credit_id IS NOT NULL;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS booked_qr_is_an_ordinary_booking ON public.vendor_locked_qr_tokens;
CREATE TRIGGER booked_qr_is_an_ordinary_booking AFTER UPDATE OF claimed_event_vendor_id ON public.vendor_locked_qr_tokens
  FOR EACH ROW WHEN (NEW.claimed_event_vendor_id IS NOT NULL) EXECUTE FUNCTION public.booked_qr_is_an_ordinary_booking();

-- From here it is a normal booking. p_no_fee is for a Setnayan that charges no booking fee at all.
CREATE OR REPLACE FUNCTION public.work_credit_book(p_credit_id UUID, p_no_fee BOOLEAN DEFAULT FALSE)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_credit public.event_work_credits%ROWTYPE;
  v_deal   public.event_work_credit_bookings%ROWTYPE;
  v_charge UUID;
  v_row    UUID;
  v_status TEXT;
  v_pick   JSONB;
BEGIN
  SELECT * INTO v_credit FROM public.event_work_credits WHERE credit_id = p_credit_id FOR UPDATE;
  IF v_credit.credit_id IS NULL OR v_credit.status <> 'waiting' THEN
    RETURN 'not_waiting';
  END IF;
  SELECT * INTO v_deal FROM public.event_work_credit_bookings WHERE credit_id = p_credit_id;
  SELECT c.charge_id INTO v_charge FROM public.booking_fee_charges c
   WHERE c.work_credit_id = p_credit_id AND c.kind = 'primary'
     AND c.status IN ('paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch');
  IF v_charge IS NULL AND (p_no_fee IS NOT TRUE OR EXISTS (
       SELECT 1 FROM public.booking_fee_charges c WHERE c.work_credit_id = p_credit_id AND c.status = 'pending')) THEN
    RETURN 'not_settled';
  END IF;

  UPDATE public.event_work_credits SET status = 'booked' WHERE credit_id = p_credit_id;
  SELECT ev.vendor_id, ev.status::text INTO v_row, v_status FROM public.event_vendors ev
   WHERE ev.event_id = v_credit.event_id AND ev.marketplace_vendor_id = v_credit.vendor_profile_id
     AND ev.archived_at IS NULL AND ev.package_role IS DISTINCT FROM 'covered'
   FOR UPDATE;
  IF v_row IS NULL THEN
    INSERT INTO public.event_vendors
      (event_id, marketplace_vendor_id, linked_vendor_profile_id, category, vendor_name, status, total_cost_php,
       lock_request_state, lock_requested_at, lock_requested_by_user_id, lock_agreed_at, lock_answered_by_user_id,
       work_credit_id, completion_status, service_marked_complete_at, customer_confirmed_received_at)
    SELECT v_credit.event_id, v_credit.vendor_profile_id, v_credit.vendor_profile_id,
           public.work_credit_category(v_credit.event_id, v_credit.vendor_profile_id),
           COALESCE(NULLIF(btrim(vp.business_name), ''), 'A supplier'), 'contracted', v_deal.price_centavos / 100.0,
           'agreed', v_credit.asked_at, v_credit.asked_by, v_deal.yes_at, v_deal.yes_by,
           -- both sides have said the work was done: the shop's yes, and the hosts who named it
           p_credit_id, 'confirmed', v_deal.yes_at, v_credit.asked_at
      FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = v_credit.vendor_profile_id
    RETURNING vendor_id INTO v_row;
  ELSIF v_status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete') THEN
    UPDATE public.event_vendors
       SET status = 'contracted', total_cost_php = v_deal.price_centavos / 100.0,
           linked_vendor_profile_id = COALESCE(linked_vendor_profile_id, v_credit.vendor_profile_id),
           lock_request_state = 'agreed', lock_requested_at = COALESCE(lock_requested_at, v_credit.asked_at),
           lock_requested_by_user_id = COALESCE(lock_requested_by_user_id, v_credit.asked_by),
           lock_request_expires_at = NULL, lock_declined_at = NULL, lock_decline_reason = NULL, lock_request_cancelled_at = NULL,
           lock_agreed_at = v_deal.yes_at, lock_answered_by_user_id = v_deal.yes_by, updated_at = NOW(),
           work_credit_id = p_credit_id,
           completion_status = CASE WHEN completion_status = 'disputed' THEN completion_status ELSE 'confirmed' END,
           service_marked_complete_at = COALESCE(service_marked_complete_at, v_deal.yes_at),
           customer_confirmed_received_at = COALESCE(customer_confirmed_received_at, v_credit.asked_at)
     WHERE vendor_id = v_row;
  END IF;
  UPDATE public.booking_fee_charges SET event_vendor_id = v_row, updated_at = NOW() WHERE charge_id = v_charge;
  UPDATE public.event_work_credit_bookings SET event_vendor_id = v_row, booked_at = NOW(), held_up = NULL WHERE credit_id = p_credit_id;

  -- The gift the shop picked at its yes, now that there is a booking to give it on. A gift that cannot be given now never
  -- holds the name back: the booking asks for it again.
  BEGIN
    v_pick := public.booking_gift_pick(v_row, v_deal.gift_codes, 'none', FALSE);
    IF v_pick ->> 'status' <> 'ok' THEN   -- 'ok': booking_gift_lines_land_after_the_event gives it
      UPDATE public.event_work_credit_bookings SET held_up = 'gift' WHERE credit_id = p_credit_id;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'work_credit_book gift %: %', p_credit_id, SQLERRM;
    UPDATE public.event_work_credit_bookings SET held_up = 'gift' WHERE credit_id = p_credit_id;
  END;
  RETURN 'booked';
END;
$$;

-- A real booking made while the yes still waits for its fee (a Booked QR): one bill, not two. The booking takes it over.
CREATE OR REPLACE FUNCTION public.work_credit_adopt(p_event_vendor_id UUID, p_vendor_profile_id UUID, p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_credit UUID;
BEGIN
  SELECT c.credit_id INTO v_credit FROM public.event_work_credits c
   WHERE c.event_id = p_event_id AND c.vendor_profile_id = p_vendor_profile_id AND c.status = 'waiting' FOR UPDATE;
  IF v_credit IS NULL THEN
    RETURN;
  END IF;
  UPDATE public.booking_fee_charges SET event_vendor_id = p_event_vendor_id, updated_at = NOW()
   WHERE work_credit_id = v_credit AND event_vendor_id IS NULL AND status IN ('pending', 'paid');
  UPDATE public.event_work_credits SET status = 'booked' WHERE credit_id = v_credit;
  UPDATE public.event_work_credit_bookings SET event_vendor_id = p_event_vendor_id, held_up = NULL WHERE credit_id = v_credit;
END;
$$;

-- The one thing that makes the booking: its charge is settled, by a payment or by one of the free rules. If the booking
-- cannot be made, the payment still counts, and Admin's list says so (held_up); work_credit_tidy tries again.
CREATE OR REPLACE FUNCTION public.work_credit_fee_settled()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.work_credit_id IS NULL OR NEW.kind <> 'primary' OR NEW.event_vendor_id IS NOT NULL
     OR NEW.status NOT IN ('paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch') THEN
    RETURN NULL;
  END IF;
  BEGIN
    PERFORM public.work_credit_book(NEW.work_credit_id);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'work_credit_fee_settled %: % %', NEW.work_credit_id, SQLSTATE, SQLERRM;
    UPDATE public.event_work_credit_bookings SET held_up = 'booking' WHERE credit_id = NEW.work_credit_id;
  END;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS booking_fee_charges_book_the_work_credit ON public.booking_fee_charges;
CREATE TRIGGER booking_fee_charges_book_the_work_credit AFTER INSERT OR UPDATE OF status ON public.booking_fee_charges
  FOR EACH ROW WHEN (NEW.work_credit_id IS NOT NULL) EXECUTE FUNCTION public.work_credit_fee_settled();

-- Day 30 has passed unpaid, or a settled fee whose booking could not be made. Run from the pages that show either.
CREATE OR REPLACE FUNCTION public.work_credit_tidy(p_vendor_profile_id UUID DEFAULT NULL)
RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  r   RECORD;
  v_n INTEGER := 0;
BEGIN
  FOR r IN
    SELECT c.credit_id, b.pay_by, EXISTS (
             SELECT 1 FROM public.booking_fee_charges f WHERE f.work_credit_id = c.credit_id AND f.event_vendor_id IS NULL
                AND f.status IN ('paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch')) AS settled
      FROM public.event_work_credits c
      JOIN public.event_work_credit_bookings b ON b.credit_id = c.credit_id
     WHERE c.status = 'waiting' AND (p_vendor_profile_id IS NULL OR c.vendor_profile_id = p_vendor_profile_id)
     ORDER BY c.credit_id
     LIMIT 200
       FOR UPDATE OF c SKIP LOCKED
  LOOP
    IF r.settled THEN
      BEGIN
        PERFORM public.work_credit_book(r.credit_id);
        v_n := v_n + 1;
      EXCEPTION WHEN OTHERS THEN
        UPDATE public.event_work_credit_bookings SET held_up = 'booking' WHERE credit_id = r.credit_id;
      END;
    ELSIF r.pay_by < (NOW() AT TIME ZONE 'Asia/Manila')::date AND public.work_credit_close_bill(r.credit_id) THEN
      UPDATE public.event_work_credits SET status = 'lapsed', review_opened_at = NULL WHERE credit_id = r.credit_id;
      v_n := v_n + 1;
    END IF;
  END LOOP;
  RETURN v_n;
END;
$$;

-- ── THE SHOP'S YES ───────────────────────────────────────────────────────────────────────────────────────────────────

-- The packs held for yeses still waiting for their fee. Only the shop itself, and Setnayan, get rows.
CREATE OR REPLACE FUNCTION public.work_credit_gift_holds(p_vendor_profile_id UUID)
RETURNS TABLE (pack_code TEXT, event_id UUID, packs INTEGER)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT u.code, c.event_id, COUNT(*)::INTEGER
    FROM public.event_work_credits c
    JOIN public.event_work_credit_bookings b ON b.credit_id = c.credit_id
    CROSS JOIN LATERAL unnest(b.gift_codes) AS u(code)
   WHERE c.vendor_profile_id = p_vendor_profile_id AND c.status = 'waiting'
     AND (auth.uid() IS NULL OR p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR (SELECT public.is_admin()))
   GROUP BY u.code, c.event_id;
$$;

CREATE OR REPLACE FUNCTION public.shop_gift_pack_stock_status(p_vendor_profile_id uuid, p_except_event_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(pack_code text, balance integer, held integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH live AS (
    SELECT p.proposal_id, p.event_id
      FROM public.vendor_proposals p
     WHERE p.vendor_profile_id = p_vendor_profile_id
       AND p.event_id IS NOT NULL
       AND (p_except_event_id IS NULL OR p.event_id <> p_except_event_id)
       AND (
         p.status = 'accepted'
         OR (p.status IN ('sent', 'viewed')
             AND (p.valid_until IS NULL
                  OR p.valid_until >= (NOW() AT TIME ZONE 'Asia/Manila')::date))
       )
  ),
  promised AS (
    SELECT g.service_code AS pack_code, l.event_id, COUNT(*)::INTEGER AS packs
      FROM live l
      JOIN public.vendor_proposal_shop_gifts g ON g.proposal_id = l.proposal_id
     WHERE g.gift_kind = 'papic'
     GROUP BY g.service_code, l.event_id
    UNION ALL
    -- 🎁 picked from stock at a yes (gift for services)
    SELECT b.service_code, b.event_id, COUNT(*)::INTEGER
      FROM public.booking_gift_lines b
      JOIN public.event_vendors ev ON ev.vendor_id = b.event_vendor_id
     WHERE b.vendor_profile_id = p_vendor_profile_id
       AND b.from_stock AND b.cleared_at IS NULL
       AND b.gift_kind = 'papic'
       AND ev.archived_at IS NULL
       AND (p_except_event_id IS NULL OR b.event_id <> p_except_event_id)
     GROUP BY b.service_code, b.event_id
    UNION ALL
    -- ⟵ 26 DEC: picked at a yes after the event, waiting for its fee
    SELECT h.pack_code, h.event_id, h.packs
      FROM public.work_credit_gift_holds(p_vendor_profile_id) h
     WHERE p_except_event_id IS NULL OR h.event_id <> p_except_event_id
  ),
  per_event AS (
    SELECT pr.pack_code, pr.event_id, SUM(pr.packs)::INTEGER AS packs
      FROM promised pr
     GROUP BY pr.pack_code, pr.event_id
  ),
  given AS (
    SELECT e.pack_code, e.event_id, (-SUM(e.packs))::INTEGER AS packs
      FROM public.shop_gift_stock_entries e
     WHERE e.vendor_profile_id = p_vendor_profile_id
       AND e.kind = 'given'
       AND e.pack_code IS NOT NULL
       AND e.event_id IS NOT NULL
     GROUP BY e.pack_code, e.event_id
  ),
  codes AS (
    SELECT e.pack_code FROM public.shop_gift_stock_entries e
     WHERE e.vendor_profile_id = p_vendor_profile_id AND e.pack_code IS NOT NULL
    UNION
    SELECT pe.pack_code FROM per_event pe
  )
  SELECT c.pack_code,
         COALESCE((SELECT SUM(e.packs) FROM public.shop_gift_stock_entries e
                    WHERE e.vendor_profile_id = p_vendor_profile_id
                      AND e.pack_code = c.pack_code), 0)::INTEGER,
         COALESCE((SELECT SUM(GREATEST(0, pe.packs - COALESCE(gv.packs, 0)))
                     FROM per_event pe
                     LEFT JOIN given gv
                       ON gv.event_id = pe.event_id AND gv.pack_code = pe.pack_code
                    WHERE pe.pack_code = c.pack_code), 0)::INTEGER
    FROM codes c;
$function$;

-- May these packs go with this yes? Papic packs only: a plan gives nothing once the event is over. The limit and the
-- stock are the ones booking_gift_pick judges by; it judges again when the booking is made.
CREATE OR REPLACE FUNCTION public.work_credit_gift_check(p_vendor_profile_id UUID, p_price_centavos BIGINT, p_codes TEXT[])
RETURNS TEXT
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_n     INTEGER := COALESCE(cardinality(p_codes), 0);
  v_known INTEGER;
  v_value BIGINT;
  v_limit BIGINT;
BEGIN
  IF v_n = 0 THEN RETURN 'none'; END IF;
  IF v_n > 40 THEN RETURN 'too_many'; END IF;
  SELECT COUNT(*)::INTEGER, COALESCE(SUM(round(cat.retail_price_php * 100)), 0)::BIGINT INTO v_known, v_value
    FROM unnest(p_codes) AS u(code)
    JOIN public.platform_retail_catalog_v2 cat ON cat.service_code = u.code AND cat.is_active IS TRUE
     AND cat.retired_at IS NULL AND cat.retail_price_php > 0
    JOIN public.papic_pass_tiers t ON t.service_code = u.code AND t.is_active IS TRUE AND t.is_topup IS NOT TRUE AND t.points > 0
   WHERE left(u.code, 11) = 'PAPIC_GUEST';
  IF v_known <> v_n THEN RETURN 'unknown_pack'; END IF;
  v_limit := floor(public.booking_fee_centavos_for(p_price_centavos, p_vendor_profile_id)
                   * COALESCE((SELECT s.gift_limit_pct::BIGINT FROM public.platform_settings s WHERE s.id = 1), 40) / 100.0)::BIGINT;
  IF v_value > v_limit AND NOT (v_n = 1 AND p_codes[1] = (SELECT sp.service_code FROM public.shop_gift_smallest_papic_pack() sp)) THEN
    RETURN 'over_limit';
  END IF;
  IF EXISTS (
    SELECT 1 FROM (SELECT u.code, COUNT(*) AS want FROM unnest(p_codes) AS u(code) GROUP BY u.code) w
      LEFT JOIN public.shop_gift_pack_stock_status(p_vendor_profile_id, NULL) s ON s.pack_code = w.code
     WHERE w.want > COALESCE(s.balance, 0) - COALESCE(s.held, 0)
                    + (SELECT COUNT(*) FROM public.shop_gift_sent_order_lines(p_vendor_profile_id) x WHERE x.service_code = w.code)
  ) THEN
    RETURN 'needs_stock';
  END IF;
  RETURN 'ok';
END;
$$;

-- "Register this as a booking". Answers a word; the bill is opened next, by the server, through the one charge maker.
CREATE OR REPLACE FUNCTION public.work_credit_register(p_credit_id UUID, p_codes TEXT[])
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_row    public.event_work_credits%ROWTYPE;
  v_deal   public.event_work_credit_bookings%ROWTYPE;
  v_window TEXT;
  v_group  TEXT;
  v_gift   TEXT;
BEGIN
  SELECT * INTO v_row FROM public.event_work_credits
   WHERE credit_id = p_credit_id AND vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) FOR UPDATE;
  IF v_row.credit_id IS NULL OR v_row.status = 'removed' THEN RETURN 'gone'; END IF;
  IF v_row.status = 'waiting' THEN RETURN 'waiting'; END IF;
  IF v_row.status <> 'asked' THEN RETURN 'already'; END IF;
  v_window := public.work_credit_window(v_row.event_id);
  IF v_window IS DISTINCT FROM 'open' THEN RETURN COALESCE(v_window, 'no_date'); END IF;
  IF NOT public.work_credit_keep_proof(p_credit_id) THEN RETURN 'no_proof'; END IF;
  SELECT * INTO v_deal FROM public.event_work_credit_bookings WHERE credit_id = p_credit_id FOR UPDATE;
  IF v_deal.price_doubt_at IS NOT NULL THEN RETURN 'price_check'; END IF;
  IF v_deal.price_centavos IS NULL THEN RETURN 'no_price'; END IF;
  IF v_deal.price_from = 'shop' AND v_deal.price_confirmed_at IS NULL THEN RETURN 'price_waiting'; END IF;
  IF NOT public.bookings_are_open() THEN RETURN 'bookings_closed'; END IF;
  IF public.booking_fee_shop_overdue(v_row.vendor_profile_id) THEN RETURN 'fee_overdue'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vendor_profiles vp
                  WHERE vp.vendor_profile_id = v_row.vendor_profile_id AND vp.is_findable AND vp.papers_current) THEN
    RETURN 'no_shop';
  END IF;
  IF EXISTS (SELECT 1 FROM public.event_vendors ev
              WHERE ev.event_id = v_row.event_id AND v_row.vendor_profile_id IN (ev.marketplace_vendor_id, ev.linked_vendor_profile_id)
                AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')) THEN
    RETURN 'booked';
  END IF;
  -- Only one supplier of some kinds may be booked on an event. Asked before the bill, so nobody pays for a booking that
  -- cannot be made.
  v_group := public.one_per_event_category(public.work_credit_category(v_row.event_id, v_row.vendor_profile_id));
  IF v_group IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.event_vendors ev
        WHERE ev.event_id = v_row.event_id AND ev.hard_single_group = v_group AND ev.archived_at IS NULL
          AND ev.package_role IS DISTINCT FROM 'covered'
          AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')) THEN
    UPDATE public.event_work_credit_bookings SET held_up = 'taken' WHERE credit_id = p_credit_id;
    RETURN 'taken';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('shop_gift_stock:' || v_row.vendor_profile_id::text, 0));
  v_gift := public.work_credit_gift_check(v_row.vendor_profile_id, v_deal.price_centavos, p_codes);
  IF v_gift <> 'ok' THEN RETURN 'gift_' || v_gift; END IF;

  UPDATE public.event_work_credit_bookings
     SET gift_codes = p_codes, yes_at = NOW(), yes_by = auth.uid(), held_up = NULL,
         pay_by = public.work_credit_last_day(v_row.event_id) + 30
   WHERE credit_id = p_credit_id;
  UPDATE public.event_work_credits SET status = 'waiting', answered_at = NOW(), answered_by = auth.uid() WHERE credit_id = p_credit_id;
  RETURN 'registered';
END;
$$;

-- THE PRICE, when no quote set it. The shop enters it (shop_set), the hosts say yes or no to that very number (host_yes ·
-- host_no). A shop that thinks its quote is not the price types nothing: it goes to Setnayan (shop_wrong).
CREATE OR REPLACE FUNCTION public.work_credit_price(p_credit_id UUID, p_op TEXT, p_centavos BIGINT DEFAULT NULL, p_note TEXT DEFAULT NULL)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_row    public.event_work_credits%ROWTYPE;
  v_deal   public.event_work_credit_bookings%ROWTYPE;
  v_window TEXT;
BEGIN
  SELECT * INTO v_row FROM public.event_work_credits WHERE credit_id = p_credit_id FOR UPDATE;
  IF p_op IN ('shop_set', 'shop_wrong') THEN
    IF v_row.credit_id IS NULL OR v_row.vendor_profile_id NOT IN (SELECT public.current_vendor_profile_ids()) THEN RETURN 'gone'; END IF;
  ELSIF p_op IN ('host_yes', 'host_no') THEN
    IF v_row.credit_id IS NULL OR v_row.event_id NOT IN (SELECT public.current_couple_event_ids())
       OR public.is_limited_helper(v_row.event_id) THEN RETURN 'not_host'; END IF;
  ELSE
    RETURN 'bad_op';
  END IF;
  IF v_row.status <> 'asked' THEN RETURN 'gone'; END IF;
  v_window := public.work_credit_window(v_row.event_id);
  IF v_window IS DISTINCT FROM 'open' THEN RETURN COALESCE(v_window, 'no_date'); END IF;
  SELECT * INTO v_deal FROM public.event_work_credit_bookings WHERE credit_id = p_credit_id FOR UPDATE;
  IF v_deal.credit_id IS NULL THEN RETURN 'gone'; END IF;

  IF p_op = 'shop_wrong' THEN
    IF v_deal.price_from IS DISTINCT FROM 'quote' THEN RETURN 'gone'; END IF;
    UPDATE public.event_work_credit_bookings
       SET price_doubt_at = COALESCE(price_doubt_at, NOW()), price_doubt_note = NULLIF(left(btrim(COALESCE(p_note, '')), 500), '')
     WHERE credit_id = p_credit_id;
    RETURN 'price_check';
  END IF;
  IF p_op = 'shop_set' THEN
    IF v_deal.price_from IN ('quote', 'admin') OR v_deal.price_confirmed_at IS NOT NULL THEN RETURN 'price_set'; END IF;
    IF p_centavos IS NULL OR p_centavos < 100 OR p_centavos > 10000000000 THEN RETURN 'bad_price'; END IF;
    UPDATE public.event_work_credit_bookings SET price_centavos = p_centavos, price_from = 'shop', price_set_at = NOW()
     WHERE credit_id = p_credit_id;
    RETURN 'price_sent';
  END IF;
  -- The hosts answer the number they read. A number the shop changed meanwhile is asked again.
  IF v_deal.price_from IS DISTINCT FROM 'shop' OR v_deal.price_confirmed_at IS NOT NULL
     OR v_deal.price_centavos IS DISTINCT FROM p_centavos THEN RETURN 'gone'; END IF;
  IF p_op = 'host_no' THEN
    UPDATE public.event_work_credit_bookings SET price_centavos = NULL, price_from = NULL, price_set_at = NULL WHERE credit_id = p_credit_id;
    RETURN 'price_no';
  END IF;
  UPDATE public.event_work_credit_bookings SET price_confirmed_at = NOW(), price_confirmed_by = auth.uid() WHERE credit_id = p_credit_id;
  RETURN 'price_yes';
END;
$$;

-- Setnayan answers a price the shop doubts. The server calls it, for an admin it has checked.
CREATE OR REPLACE FUNCTION public.work_credit_admin_price(p_credit_id UUID, p_centavos BIGINT)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_centavos IS NULL OR p_centavos < 100 OR p_centavos > 10000000000 THEN RETURN 'bad_price'; END IF;
  PERFORM 1 FROM public.event_work_credits WHERE credit_id = p_credit_id AND status = 'asked' FOR UPDATE;
  IF NOT FOUND THEN RETURN 'gone'; END IF;
  UPDATE public.event_work_credit_bookings
     SET price_centavos = p_centavos, price_from = 'admin', price_set_at = NOW(), price_doubt_at = NULL
   WHERE credit_id = p_credit_id;
  IF NOT FOUND THEN RETURN 'gone'; END IF;
  RETURN 'price_set';
END;
$$;

-- The hosts: add · remove · review. Answers a word; the app says it in a sentence.
CREATE OR REPLACE FUNCTION public.work_credit_host(p_event_id UUID, p_vendor_profile_id UUID, p_op TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_window TEXT;
  v_row    public.event_work_credits%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL
     OR p_event_id NOT IN (SELECT public.current_couple_event_ids())
     OR public.is_limited_helper(p_event_id) THEN
    RETURN 'not_host';
  END IF;
  SELECT * INTO v_row FROM public.event_work_credits
   WHERE event_id = p_event_id AND vendor_profile_id = p_vendor_profile_id FOR UPDATE;

  IF p_op = 'remove' THEN
    IF v_row.credit_id IS NULL OR v_row.status NOT IN ('asked', 'accepted', 'waiting') THEN
      RETURN 'gone';
    END IF;
    -- ⟵ 26 DEC: an answer still being settled closes with it; one Setnayan is checking right now stays.
    IF v_row.status = 'waiting' AND NOT public.work_credit_close_bill(v_row.credit_id) THEN
      RETURN 'checking';
    END IF;
    UPDATE public.event_work_credits SET status = 'removed', review_opened_at = NULL WHERE credit_id = v_row.credit_id;
    RETURN 'removed';
  END IF;

  IF p_op = 'review' THEN
    IF v_row.credit_id IS NULL OR v_row.status <> 'accepted' THEN
      RETURN 'gone';
    END IF;
    UPDATE public.event_work_credits SET review_opened_at = COALESCE(review_opened_at, NOW()) WHERE credit_id = v_row.credit_id;
    RETURN 'review';
  END IF;

  IF p_op IS DISTINCT FROM 'add' THEN
    RETURN 'bad_op';
  END IF;
  v_window := public.work_credit_window(p_event_id);
  IF v_window IS DISTINCT FROM 'open' THEN
    RETURN COALESCE(v_window, 'no_date');
  END IF;
  IF v_row.status IN ('asked', 'accepted', 'waiting', 'booked', 'lapsed') THEN
    RETURN 'already';
  END IF;
  IF v_row.status = 'declined' THEN
    RETURN 'declined';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.vendor_profiles vp
     WHERE vp.vendor_profile_id = p_vendor_profile_id AND vp.is_findable AND vp.papers_current
  ) THEN
    RETURN 'no_shop';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE ev.event_id = p_event_id
       AND p_vendor_profile_id IN (ev.marketplace_vendor_id, ev.linked_vendor_profile_id)
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
  ) THEN
    RETURN 'booked';
  END IF;
  IF (SELECT count(*) FROM public.event_work_credits WHERE event_id = p_event_id AND status IN ('asked', 'accepted', 'waiting')) >= 40 THEN
    RETURN 'too_many';
  END IF;
  INSERT INTO public.event_work_credits AS c (event_id, vendor_profile_id, asked_by)
  VALUES (p_event_id, p_vendor_profile_id, auth.uid())
  ON CONFLICT (event_id, vendor_profile_id) DO UPDATE
    SET status = 'asked', asked_at = NOW(), asked_by = auth.uid(), answered_at = NULL, answered_by = NULL, review_opened_at = NULL
  WHERE c.status = 'removed';
  IF NOT FOUND THEN
    RETURN 'already';
  END IF;
  -- ⟵ 26 DEC: did Setnayan connect them? Decided now, once.
  PERFORM public.work_credit_keep_proof(c.credit_id) FROM public.event_work_credits c
    WHERE c.event_id = p_event_id AND c.vendor_profile_id = p_vendor_profile_id;
  -- 'again': the shop was told the first time, so the app does not tell it twice.
  RETURN CASE WHEN v_row.status = 'removed' THEN 'again' ELSE 'added' END;
END;
$$;

-- The shop: accept · decline. A shop may also step back from a credit it accepted (decline), any day.
CREATE OR REPLACE FUNCTION public.work_credit_shop(p_credit_id UUID, p_op TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row    public.event_work_credits%ROWTYPE;
  v_window TEXT;
BEGIN
  SELECT * INTO v_row FROM public.event_work_credits
   WHERE credit_id = p_credit_id
     AND vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
   FOR UPDATE;
  IF v_row.credit_id IS NULL OR v_row.status = 'removed' THEN
    RETURN 'gone';
  END IF;
  IF p_op = 'decline' THEN
    IF v_row.status IN ('declined', 'booked', 'lapsed') THEN
      RETURN 'already';
    END IF;
    -- ⟵ 26 DEC: a no after the yes closes the unpaid bill; money already sent is checked first.
    IF v_row.status = 'waiting' AND NOT public.work_credit_close_bill(p_credit_id) THEN
      RETURN 'checking';
    END IF;
    UPDATE public.event_work_credits
       SET status = 'declined', answered_at = NOW(), answered_by = auth.uid(), review_opened_at = NULL
     WHERE credit_id = p_credit_id;
    RETURN 'declined';
  END IF;
  IF p_op IS DISTINCT FROM 'accept' THEN
    RETURN 'bad_op';
  END IF;
  IF v_row.status <> 'asked' THEN
    RETURN 'already';
  END IF;
  v_window := public.work_credit_window(v_row.event_id);
  IF v_window IS DISTINCT FROM 'open' THEN
    RETURN COALESCE(v_window, 'no_date');
  END IF;
  -- ⟵ 26 DEC: Setnayan connected them, so the yes is "Register this as a booking" (work_credit_register).
  IF public.work_credit_keep_proof(p_credit_id) THEN
    RETURN 'register';
  END IF;
  UPDATE public.event_work_credits
     SET status = 'accepted', answered_at = NOW(), answered_by = auth.uid()
   WHERE credit_id = p_credit_id;
  RETURN 'accepted';
END;
$$;

-- ── THE CHARGE MAKER TAKES A CREDIT ──────────────────────────────────────────────────────────────────────────────────
-- The live function, with one more way to say what the bill is for. Nothing that decides whether or how much is changed.
-- The old signature goes, so a call can only mean one function.
DROP FUNCTION IF EXISTS public.booking_fee_open_lock_charge(UUID, TEXT);
CREATE OR REPLACE FUNCTION public.booking_fee_open_lock_charge(p_event_vendor_id uuid, p_schedule_version text DEFAULT '2026-07-25-taper5-1-over-100k'::text, p_work_credit_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_pay_by      TIMESTAMPTZ;   -- ⟵ 26 DEC: the last day to pay a booking registered after the event
  v_ev          RECORD;
  v_ledger      RECORD;
  v_existing    RECORD;
  v_ordinal     INTEGER;
  v_is_free     BOOLEAN;
  v_fee         BIGINT;
  v_charge_amount BIGINT;
  v_status      TEXT;
  v_attribution TEXT;
  v_charge_id   UUID;
  v_launch_no   INTEGER;
  v_credits     INTEGER;
  v_badge       UUID;
  v_gift_on     BOOLEAN;
  v_stamp       RECORD;
  v_gift_credits INTEGER;
  v_gift_grant  UUID;
  v_business    TEXT;
  v_withheld    TEXT;
  v_lock_id     UUID;
  v_platform_no BIGINT;   -- ⟵ 20 NOV: this booking's place among Setnayan's fee bookings
  v_platform_free BOOLEAN := FALSE;  -- ⟵ 20 NOV: the every-Nth waiver
  v_for_you     BOOLEAN := FALSE;  -- ⟵ 23 NOV: the event is "For you" — the only kind a free path may waive
  v_import_free BOOLEAN := FALSE;  -- ⟵ 24 DEC: this import is free (brought by a verified shop, or a For-you event)
  v_carried     BIGINT := 0;       -- ⟵ CARRY: what this shop's carried-over fees pay of this one
  v_test_run    BOOLEAN := FALSE;  -- ⟵ 30 NOV: every couple and the shop's owner are test accounts — no fee at all
BEGIN
  -- ⟵ 26 DEC: a booking registered after the event has no booking row yet. Its shop, event and price come from the credit.
  IF p_work_credit_id IS NOT NULL THEN
    p_event_vendor_id := NULL;
    SELECT c.vendor_profile_id AS vpid, c.event_id, 'contracted'::public.vendor_status AS status, NULL::TEXT AS package_role,
           b.price_centavos AS amount_centavos
      INTO v_ev
      FROM public.event_work_credits c
      JOIN public.event_work_credit_bookings b ON b.credit_id = c.credit_id
     WHERE c.credit_id = p_work_credit_id AND c.status = 'waiting' AND b.price_centavos > 0;
    SELECT ((b.pay_by + TIME '12:00') AT TIME ZONE 'Asia/Manila') INTO v_pay_by
      FROM public.event_work_credit_bookings b WHERE b.credit_id = p_work_credit_id;
    IF v_ev.vpid IS NULL THEN
      RETURN jsonb_build_object('skipped', 'not_found');
    END IF;
  ELSE
  SELECT ev.marketplace_vendor_id AS vpid,
         ev.event_id,
         ev.status,
         ev.package_role,
         GREATEST(
           COALESCE(round((
             COALESCE(ev.total_cost_php, 0)
             + COALESCE((SELECT SUM(li.amount_php)
                           FROM public.event_vendor_line_items li
                          WHERE li.vendor_id = ev.vendor_id
                            AND li.is_change_delta), 0)
           ) * 100)::BIGINT, 0),
           0
         ) AS amount_centavos
    INTO v_ev
    FROM public.event_vendors ev
    WHERE ev.vendor_id = p_event_vendor_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('skipped', 'not_found');
  END IF;
  END IF;                                                              -- ⟵ 26 DEC

  IF v_ev.package_role = 'covered' THEN
    RETURN jsonb_build_object('skipped', 'covered_row_no_fee');
  END IF;

  IF v_ev.vpid IS NULL THEN
    RETURN jsonb_build_object('skipped', 'not_verified_vendor');
  END IF;
  IF v_ev.status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete') THEN
    RETURN jsonb_build_object('skipped', 'not_contracted');
  END IF;

  v_attribution := public.booking_fee_attribution_for(v_ev.vpid, v_ev.event_id);
  -- ⟵ 23 NOV (owner, DECISION_LOG "Free booking fee only on 'For you' events, locked once a supplier joins"): every
  -- free path below — the import, the launch offer, a free-fee window, the every-Nth booking fee, a free booking fee
  -- ticket — waives a fee ONLY when the account that made the event is its celebrant. Anything else (someone else, a
  -- business, a memorial, or an event that never recorded the answer) pays. A waiver already granted is never taken
  -- back: the reuse checks return a live waived charge, and a ledger place frozen free or in the launch offer keeps it.
  -- The attribution itself stays honest ('import' is still 'import'): other readers (proof, reviews) ask it who
  -- brought the client, not whether the fee is waived.
  -- ⟵ 24 DEC (owner 9 Dec #7 "always free, every time"; 24 Dec "Build both"): the IMPORT path no longer needs a For-you
  -- event when the verified shop brought the client. Every other free path still does.
  v_for_you := public.booking_fee_event_is_for_you(v_ev.event_id);
  v_import_free := public.booking_fee_import_is_free(v_ev.vpid, v_ev.event_id);
  -- ⟵ 30 NOV (owner: "yes waive all fees on test run"): the ONE rule, public.booking_fee_is_test_run.
  v_test_run := public.booking_fee_is_test_run(v_ev.event_id, v_ev.vpid);

  BEGIN
    FOR v_lock_id IN
      SELECT s.id FROM (
        SELECT v_ev.vpid AS id
        UNION
        SELECT m.other_vendor_profile_id FROM public.booking_fee_business_matches(ARRAY[v_ev.vpid]) m
      ) s
      ORDER BY s.id
    LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended(v_lock_id::text, 0));
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_ev.vpid::text, 0));
  END;

  INSERT INTO public.booking_fee_ledger
    (vendor_profile_id, event_id, source, attribution, attribution_frozen_at,
     highest_declared_centavos)
  VALUES
    (v_ev.vpid, v_ev.event_id, 'lock', v_attribution, NOW(), v_ev.amount_centavos)
  ON CONFLICT (vendor_profile_id, event_id) DO UPDATE
    SET highest_declared_centavos =
          GREATEST(COALESCE(public.booking_fee_ledger.highest_declared_centavos, 0),
                   EXCLUDED.highest_declared_centavos),
        source = 'lock',
        updated_at = NOW()
  RETURNING * INTO v_ledger;

  -- ⟵ 26 DEC: the same shop and event already have a bill from a yes after the event: this booking takes it over.
  IF p_work_credit_id IS NULL THEN
    PERFORM public.work_credit_adopt(p_event_vendor_id, v_ev.vpid, v_ev.event_id);
  END IF;

  -- ⟵ 30 NOV · A TEST RUN CARRIES NO FEE. Every couple on the event and the shop's owner are test accounts
  -- (users.is_test_account OR users.is_internal). It gets the ₱0 waived_import charge, settled the instant it is made,
  -- so the booking is fully booked on both sides at once. It sits above every other arm: a test run takes no launch
  -- place, no free-five place, no place in Setnayan's count and no ticket. A live charge already made is reused as it is.
  IF v_test_run THEN
    SELECT charge_id, status, amount_charged_centavos, computed_fee_centavos INTO v_existing
      FROM public.booking_fee_charges
      WHERE (event_vendor_id = p_event_vendor_id OR work_credit_id = p_work_credit_id)
        AND status IN ('pending', 'paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch')
      LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'charge_id', v_existing.charge_id, 'status', v_existing.status,
        'amount_charged_centavos', v_existing.amount_charged_centavos,
        'computed_fee_centavos', v_existing.computed_fee_centavos,
        'is_free', v_existing.status <> 'pending', 'attribution', v_ledger.attribution,
        'for_you', v_for_you, 'test_run', TRUE, 'reused', TRUE);
    END IF;

    INSERT INTO public.booking_fee_charges
      (ledger_id, proposal_id, event_vendor_id, work_credit_id, source, vendor_profile_id, event_id,
       proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos,
       schedule_version, status)
    VALUES
      (v_ledger.ledger_id, NULL, p_event_vendor_id, p_work_credit_id, 'lock', v_ev.vpid, v_ev.event_id,
       v_ev.amount_centavos, 0, 0, p_schedule_version, 'waived_import')
    RETURNING charge_id INTO v_charge_id;

    RETURN jsonb_build_object(
      'charge_id', v_charge_id, 'status', 'waived_import',
      'amount_charged_centavos', 0, 'computed_fee_centavos', 0,
      'is_free', TRUE, 'attribution', v_ledger.attribution, 'for_you', v_for_you,
      'test_run', TRUE, 'reused', FALSE);
  END IF;

  IF v_ledger.attribution = 'import' AND v_import_free THEN   -- ⟵ 24 DEC: whoever the event is for
    SELECT charge_id, status INTO v_existing
      FROM public.booking_fee_charges
      WHERE (event_vendor_id = p_event_vendor_id OR work_credit_id = p_work_credit_id)
        AND status IN ('pending', 'paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch')
      LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'charge_id', v_existing.charge_id, 'status', v_existing.status,
        'amount_charged_centavos', 0, 'computed_fee_centavos', 0,
        'is_free', TRUE, 'attribution', 'import', 'for_you', v_for_you, 'reused', TRUE);
    END IF;

    INSERT INTO public.booking_fee_charges
      (ledger_id, proposal_id, event_vendor_id, work_credit_id, source, vendor_profile_id, event_id,
       proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos,
       schedule_version, status)
    VALUES
      (v_ledger.ledger_id, NULL, p_event_vendor_id, p_work_credit_id, 'lock', v_ev.vpid, v_ev.event_id,
       v_ev.amount_centavos, 0, 0, p_schedule_version, 'waived_import')
    RETURNING charge_id INTO v_charge_id;

    RETURN jsonb_build_object(
      'charge_id', v_charge_id, 'status', 'waived_import',
      'amount_charged_centavos', 0, 'computed_fee_centavos', 0,
      'is_free', TRUE, 'attribution', 'import', 'for_you', v_for_you, 'reused', FALSE);
  END IF;

  -- THE LAUNCH OFFER (unchanged): the first N sourced bookings on the platform carry no fee.
  IF v_ledger.booking_ordinal IS NULL THEN
    SELECT charge_id, status, amount_charged_centavos, computed_fee_centavos
      INTO v_existing
      FROM public.booking_fee_charges
      WHERE (event_vendor_id = p_event_vendor_id OR work_credit_id = p_work_credit_id)
        AND status IN ('pending', 'paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch')
      LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'charge_id', v_existing.charge_id, 'status', v_existing.status,
        'amount_charged_centavos', v_existing.amount_charged_centavos,
        'computed_fee_centavos', v_existing.computed_fee_centavos,
        'booking_ordinal', NULL, 'is_free', v_existing.status <> 'pending',
        'launch_offer_number', v_ledger.launch_offer_number,
        'attribution', v_ledger.attribution, 'for_you', v_for_you, 'reused', true);
    END IF;

    IF v_ledger.launch_offer THEN
      v_launch_no := v_ledger.launch_offer_number;      -- a launch place already held is never taken back
    ELSIF v_for_you THEN                                -- ⟵ 23 NOV: a new launch place only for a For-you event
      v_launch_no := public.booking_fee_launch_offer_take(v_ledger.ledger_id);
    ELSE
      v_launch_no := NULL;
    END IF;

    IF v_launch_no IS NOT NULL THEN
      v_fee := public.booking_fee_centavos_for(v_ev.amount_centavos, v_ev.vpid);   -- ⟵ 20 NOV: this shop's schedule
      INSERT INTO public.booking_fee_charges
        (ledger_id, proposal_id, event_vendor_id, work_credit_id, source, vendor_profile_id, event_id,
         proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos,
         schedule_version, status)
      VALUES
        (v_ledger.ledger_id, NULL, p_event_vendor_id, p_work_credit_id, 'lock', v_ev.vpid, v_ev.event_id,
         v_ev.amount_centavos, v_fee, 0, p_schedule_version, 'waived_launch')
      RETURNING charge_id INTO v_charge_id;

      SELECT s.launch_offer_papic_credits INTO v_credits
        FROM public.platform_settings s WHERE s.id = 1;
      IF COALESCE(v_credits, 0) > 0 AND v_ev.event_id IS NOT NULL THEN
        INSERT INTO public.vendor_papic_portfolio_credit_grants
          (vendor_profile_id, event_id, credits, source, booking_fee_charge_id, note)
        VALUES
          (v_ev.vpid, v_ev.event_id, v_credits, 'launch_offer', v_charge_id,
           'Launch offer — booking ' || v_launch_no)
        ON CONFLICT (booking_fee_charge_id, source) WHERE booking_fee_charge_id IS NOT NULL
        DO NOTHING;
      END IF;

      RETURN jsonb_build_object(
        'charge_id', v_charge_id, 'status', 'waived_launch',
        'amount_charged_centavos', 0, 'computed_fee_centavos', v_fee,
        'booking_ordinal', NULL, 'is_free', TRUE,
        'launch_offer_number', v_launch_no, 'papic_credits', COALESCE(v_credits, 0),
        'attribution', v_ledger.attribution, 'for_you', v_for_you, 'reused', false);
    END IF;
  END IF;

  IF v_ledger.booking_ordinal IS NULL THEN
    SELECT count(*) INTO v_ordinal
      FROM public.booking_fee_ledger l2
      WHERE l2.vendor_profile_id = v_ev.vpid
        AND l2.source = 'lock'
        AND l2.attribution = 'sourced'
        AND NOT l2.launch_offer
        AND (l2.created_at, l2.ledger_id) <= (v_ledger.created_at, v_ledger.ledger_id);
    v_ordinal := GREATEST(v_ordinal, 1);
    -- ⟵ 20 NOV: the limit is now 0, so no booking that takes its place now is free. The arm stays so the one home of
    -- the number keeps deciding it.
    v_is_free := v_for_you AND v_ordinal <= public.booking_fee_free_booking_limit();   -- ⟵ 23 NOV
    IF v_is_free THEN
      v_business := public.booking_fee_business_free_standing(v_ev.vpid);
      IF v_business IS DISTINCT FROM 'available' THEN
        v_is_free := FALSE;
        v_withheld := CASE WHEN v_business = 'used_by_business'
                           THEN 'business_already_used'
                           ELSE 'business_check_unreadable' END;
      END IF;
    END IF;
    UPDATE public.booking_fee_ledger
      SET booking_ordinal = v_ordinal, is_free_booking = v_is_free,
          free_booking_withheld_reason = v_withheld,
          updated_at = NOW()
      WHERE ledger_id = v_ledger.ledger_id;
  ELSE
    -- A waiver already granted stays granted (frozen, never re-derived).
    v_ordinal := v_ledger.booking_ordinal;
    v_is_free := v_ledger.is_free_booking;
    v_withheld := v_ledger.free_booking_withheld_reason;
  END IF;

  SELECT charge_id, status, amount_charged_centavos, computed_fee_centavos,
         platform_fee_number, free_by_platform_count            -- ⟵ 20 NOV
    INTO v_existing
    FROM public.booking_fee_charges
    WHERE (event_vendor_id = p_event_vendor_id OR work_credit_id = p_work_credit_id)
      AND status IN ('pending', 'paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch')
    LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'charge_id', v_existing.charge_id, 'status', v_existing.status,
      'amount_charged_centavos', v_existing.amount_charged_centavos,
      'computed_fee_centavos', v_existing.computed_fee_centavos,
      'booking_ordinal', v_ordinal, 'is_free', v_is_free,
      'free_withheld', v_withheld,
      'platform_fee_number', v_existing.platform_fee_number,          -- ⟵ 20 NOV
      'free_by_platform_count', v_existing.free_by_platform_count,    -- ⟵ 20 NOV
      'attribution', v_ledger.attribution, 'for_you', v_for_you, 'reused', true);
  END IF;

  v_fee := public.booking_fee_centavos_for(v_ev.amount_centavos, v_ev.vpid);   -- ⟵ 20 NOV: taper or flat, locked

  IF v_is_free THEN
    v_status := 'waived_free5';
    v_charge_amount := 0;
  ELSIF v_fee <= 0 THEN
    v_status := 'paid';
    v_charge_amount := 0;
  ELSIF v_for_you AND public.booking_fee_free_window_active() THEN   -- ⟵ 23 NOV
    v_status := 'waived_promo';
    v_charge_amount := 0;
  ELSE
    -- ⟵ 20 NOV · THE BOOKING CARRIES A FEE: it takes its place among every fee booking on Setnayan. Every Nth is free
    -- (owner: "every 100,000th booking fee", "All of Setnayan"). It sits ABOVE the badge ticket on purpose: a booking
    -- Setnayan waives has no fee for a ticket to pay, so the shop keeps its ticket for the next one.
    v_platform_no := public.booking_fee_take_platform_number();
    -- ⟵ 23 NOV: a booking on an event made for someone else still takes its place in Setnayan's count (it carries a
    -- fee), but the Nth number never waives it.
    v_platform_free := v_for_you AND public.booking_fee_platform_number_is_free(v_platform_no);
    IF v_platform_free THEN
      v_status := 'paid';
      v_charge_amount := 0;
    ELSE
      -- The free booking fee ticket (badge reward), auto-claimed: the shop's OLDEST unused one pays this fee. No
      -- choice, no redeem — owner 2026-11-20 "auto claimed on your next event booking" (unchanged code).
      -- ⟵ 23 NOV: only on a For-you event. Otherwise the shop keeps its ticket for a booking it may pay.
      IF v_for_you THEN
        SELECT r.reward_id INTO v_badge
          FROM public.shop_badge_rewards r
         WHERE r.vendor_profile_id = v_ev.vpid
           AND r.reward_kind = 'fee_waiver'
           AND r.revoked_at IS NULL
           AND r.used_on_charge_id IS NULL
         ORDER BY r.granted_at, r.reward_id
         LIMIT 1
         FOR UPDATE;
      END IF;
      IF v_badge IS NOT NULL THEN
        v_status := 'paid';
        v_charge_amount := 0;
      ELSE
        -- ⟵ CARRY (owner 9 Dec 2026, 6): money this shop paid on a booking that never happened comes off this fee
        -- first, oldest first. Below the every-Nth and the ticket on purpose: a fee nobody owes must not spend money.
        v_carried := public.booking_fee_take_carry(v_ev.vpid, v_fee);
        v_charge_amount := v_fee - v_carried;
        v_status := CASE WHEN v_charge_amount <= 0 THEN 'paid' ELSE 'pending' END;
      END IF;
    END IF;
  END IF;

  INSERT INTO public.booking_fee_charges
    (ledger_id, proposal_id, event_vendor_id, work_credit_id, source, vendor_profile_id, event_id,
     proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos,
     schedule_version, status, paid_at, expires_at, badge_reward_id,
     platform_fee_number, free_by_platform_count,                       -- ⟵ 20 NOV
     carried_in_centavos)                                               -- ⟵ CARRY
  VALUES
    (v_ledger.ledger_id, NULL, p_event_vendor_id, p_work_credit_id, 'lock', v_ev.vpid, v_ev.event_id,
     v_ev.amount_centavos, v_fee, v_charge_amount, p_schedule_version, v_status,
     CASE WHEN v_status = 'paid' THEN NOW() ELSE NULL END,
     CASE WHEN v_status = 'pending' THEN COALESCE(v_pay_by, NOW() + INTERVAL '7 days') ELSE NULL END,
     v_badge,
     v_platform_no, v_platform_free,                                    -- ⟵ 20 NOV
     v_carried)                                                         -- ⟵ CARRY
  RETURNING charge_id INTO v_charge_id;

  IF v_badge IS NOT NULL THEN
    UPDATE public.shop_badge_rewards
       SET used_on_charge_id = v_charge_id, used_at = NOW(),
           returned_at = NULL, returned_from_charge_id = NULL
     WHERE reward_id = v_badge;

    SELECT c.setnayan_gift_offered INTO v_gift_on
      FROM public.booking_fee_charges c WHERE c.charge_id = v_charge_id;
    IF COALESCE(v_gift_on, FALSE) AND v_ev.event_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
           FROM public.shop_badge_rewards r2
           JOIN public.papic_event_point_grants g2 ON g2.grant_id = r2.setnayan_gift_grant_id
          WHERE r2.vendor_profile_id = v_ev.vpid
            AND g2.event_id = v_ev.event_id
       ) THEN
      SELECT ev.setnayan_gift_locked_at, ev.setnayan_gift_credits_at_lock
        INTO v_stamp
        FROM public.event_vendors ev
       WHERE ev.vendor_id = p_event_vendor_id;
      IF v_stamp.setnayan_gift_locked_at IS NOT NULL
         AND COALESCE(v_stamp.setnayan_gift_credits_at_lock, 0) > 0 THEN
        v_gift_credits := v_stamp.setnayan_gift_credits_at_lock;
      ELSE
        SELECT g.credits INTO v_gift_credits
          FROM public.setnayan_gift_for_fee(v_fee, v_ev.vpid) g;
      END IF;
      IF COALESCE(v_gift_credits, 0) > 0 THEN
        INSERT INTO public.papic_event_point_grants (event_id, points, source, note)
        VALUES (v_ev.event_id, v_gift_credits, 'comp',
                'Setnayan gift · ' || v_gift_credits
                  || ' photos · your supplier''s free booking fee (badge reward)')
        RETURNING grant_id INTO v_gift_grant;
        UPDATE public.shop_badge_rewards
           SET setnayan_gift_credits = v_gift_credits, setnayan_gift_grant_id = v_gift_grant
         WHERE reward_id = v_badge;
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'charge_id', v_charge_id, 'status', v_status,
    'amount_charged_centavos', v_charge_amount, 'computed_fee_centavos', v_fee,
    'booking_ordinal', v_ordinal, 'is_free', v_is_free,
    'badge_reward_id', v_badge,
    'free_withheld', v_withheld,
    'platform_fee_number', v_platform_no,          -- ⟵ 20 NOV
    'free_by_platform_count', v_platform_free,     -- ⟵ 20 NOV
    'carried_in_centavos', v_carried,              -- ⟵ CARRY
    'attribution', v_ledger.attribution, 'for_you', v_for_you, 'reused', false);
END;
$function$;
REVOKE ALL ON FUNCTION public.booking_fee_open_lock_charge(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_open_lock_charge(UUID, TEXT, UUID) TO service_role;

-- A gift on a booking registered after the event: no first payment is waited for.
CREATE OR REPLACE FUNCTION public.shop_gift_deliver_for_booking(p_event_vendor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_event    UUID;
  v_shop     UUID;
  v_ack      TIMESTAMPTZ;
  v_proposal UUID;
  v_lines    INTEGER;
  v_credits  INTEGER := 0;
  v_given    INTEGER;
  v_name     TEXT;
  v_grant    UUID;
  v_entry    UUID;
  v_due      jsonb;
  v_after    BOOLEAN;   -- ⟵ 26 DEC: registered after the event
  r          RECORD;
BEGIN
  IF p_event_vendor_id IS NULL THEN
    RETURN jsonb_build_object('status', 'no_booking');
  END IF;
  SELECT ev.event_id, ev.marketplace_vendor_id, ev.deposit_acknowledged_at
    INTO v_event, v_shop, v_ack
    FROM public.event_vendors ev
   WHERE ev.vendor_id = p_event_vendor_id;
  IF NOT FOUND OR v_event IS NULL OR v_shop IS NULL THEN
    RETURN jsonb_build_object('status', 'no_booking');
  END IF;
  -- "Gifts leave the stock when that couple's first payment clears."
  -- ⟵ 26 DEC: a booking registered after the event gives its gift once its own fee is settled.
  v_after := EXISTS (SELECT 1 FROM public.event_work_credit_bookings b
                      WHERE b.event_vendor_id = p_event_vendor_id AND b.booked_at IS NOT NULL);
  IF v_ack IS NULL AND NOT v_after THEN
    RETURN jsonb_build_object('status', 'not_paid');
  END IF;

  SELECT p.proposal_id INTO v_proposal
    FROM public.vendor_proposals p
   WHERE p.event_id = v_event
     AND p.vendor_profile_id = v_shop
     AND p.status = 'accepted'
   ORDER BY p.resolved_at DESC NULLS LAST, p.created_at DESC
   LIMIT 1;

  SELECT (SELECT COUNT(*) FROM public.vendor_proposal_shop_gifts g
           WHERE v_proposal IS NOT NULL AND g.proposal_id = v_proposal AND g.gift_kind = 'papic')
       + (SELECT COUNT(*) FROM public.booking_gift_lines b
           WHERE b.event_vendor_id = p_event_vendor_id AND b.from_stock AND b.cleared_at IS NULL AND b.gift_kind = 'papic')
    INTO v_lines;
  IF v_lines <= 0 THEN
    IF v_proposal IS NULL THEN
      RETURN jsonb_build_object('status', 'no_accepted_quote');
    END IF;
    RETURN jsonb_build_object('status', 'no_gift');
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('shop_gift_stock:' || v_shop::text, 0));

  -- A gift given BEFORE packs were counted (a 'given' row the backfill could not
  -- name a pack for) is invisible to the per-pack count below: that event already
  -- received its gift from the credit-counted door, so it is 'already' — never twice.
  SELECT COALESCE(-SUM(e.delta), 0)::INTEGER INTO v_given
    FROM public.shop_gift_stock_entries e
   WHERE e.vendor_profile_id = v_shop
     AND e.event_id = v_event
     AND e.gift_kind = 'papic'
     AND e.kind = 'given'
     AND e.pack_code IS NULL;
  IF v_given > 0 THEN
    RETURN jsonb_build_object('status', 'already', 'credits', v_given);
  END IF;

  -- Per pack: the quote's lines + the booking's stock picks − what this shop already gave this event.
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'pack_code', w.pack_code,
           'packs',     w.packs - COALESCE(gv.packs, 0),
           'credits',   (w.packs - COALESCE(gv.packs, 0)) * w.credits_each)
           ORDER BY w.pack_code), '[]'::jsonb)
    INTO v_due
    FROM (
      SELECT a.pack_code, COUNT(*)::INTEGER AS packs,
             (SUM(a.credits) / COUNT(*))::INTEGER AS credits_each
        FROM (
          SELECT g.service_code AS pack_code, g.credits
            FROM public.vendor_proposal_shop_gifts g
           WHERE v_proposal IS NOT NULL
             AND g.proposal_id = v_proposal
             AND g.gift_kind = 'papic'
          UNION ALL
          SELECT b.service_code, b.credits
            FROM public.booking_gift_lines b
           WHERE b.event_vendor_id = p_event_vendor_id
             AND b.from_stock AND b.cleared_at IS NULL
             AND b.gift_kind = 'papic'
        ) a
       GROUP BY a.pack_code
    ) w
    LEFT JOIN (
      SELECT e.pack_code, (-SUM(e.packs))::INTEGER AS packs
        FROM public.shop_gift_stock_entries e
       WHERE e.vendor_profile_id = v_shop
         AND e.event_id = v_event
         AND e.kind = 'given'
         AND e.pack_code IS NOT NULL
       GROUP BY e.pack_code
    ) gv ON gv.pack_code = w.pack_code
   WHERE w.packs - COALESCE(gv.packs, 0) > 0;

  IF jsonb_array_length(v_due) = 0 THEN
    SELECT COALESCE(-SUM(e.delta), 0)::INTEGER INTO v_given
      FROM public.shop_gift_stock_entries e
     WHERE e.vendor_profile_id = v_shop
       AND e.event_id = v_event
       AND e.gift_kind = 'papic'
       AND e.kind = 'given';
    RETURN jsonb_build_object('status', 'already', 'credits', v_given);
  END IF;

  -- Every pack still owed must be in stock AS THAT PACK.
  FOR r IN
    SELECT d.pack_code, d.packs,
           COALESCE((SELECT SUM(e.packs) FROM public.shop_gift_stock_entries e
                      WHERE e.vendor_profile_id = v_shop
                        AND e.pack_code = d.pack_code), 0)::INTEGER AS balance
      FROM jsonb_to_recordset(v_due) AS d(pack_code TEXT, packs INTEGER, credits INTEGER)
  LOOP
    IF r.balance < r.packs THEN
      RETURN jsonb_build_object('status', 'short', 'pack_code', r.pack_code,
                                'wanted', r.packs, 'balance', r.balance);
    END IF;
  END LOOP;

  SELECT COALESCE(SUM(d.credits), 0)::INTEGER INTO v_credits
    FROM jsonb_to_recordset(v_due) AS d(pack_code TEXT, packs INTEGER, credits INTEGER);
  IF v_credits <= 0 THEN
    RETURN jsonb_build_object('status', 'no_gift');
  END IF;

  SELECT vp.business_name INTO v_name
    FROM public.vendor_profiles vp
   WHERE vp.vendor_profile_id = v_shop;

  INSERT INTO public.papic_event_point_grants (event_id, points, source, note)
  VALUES (v_event, v_credits, 'shop_gift',
          'Gift from ' || COALESCE(NULLIF(btrim(v_name), ''), 'your supplier') || ' · Papic credits')
  RETURNING grant_id INTO v_grant;

  FOR r IN SELECT d.pack_code, d.packs, d.credits
             FROM jsonb_to_recordset(v_due) AS d(pack_code TEXT, packs INTEGER, credits INTEGER)
            ORDER BY d.pack_code LOOP
    INSERT INTO public.shop_gift_stock_entries
      (vendor_profile_id, gift_kind, delta, kind, event_id, proposal_id, pool_grant_id, note, pack_code, packs)
    VALUES
      (v_shop, 'papic', -r.credits, 'given', v_event, v_proposal, v_grant,
       CASE WHEN v_ack IS NULL THEN 'Given when the booking was registered after the event'
            ELSE 'Given when the couple''s first payment cleared' END, r.pack_code, -r.packs)
    RETURNING entry_id INTO v_entry;
  END LOOP;

  RETURN jsonb_build_object('status', 'ok', 'credits', v_credits,
                            'entry_id', v_entry, 'grant_id', v_grant);
END;
$function$;
-- A gift that was bought but not yet landed at the yes is given when it lands.
CREATE OR REPLACE FUNCTION public.work_credit_gift_landed()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.event_work_credit_bookings b WHERE b.event_vendor_id = NEW.event_vendor_id AND b.booked_at IS NOT NULL) THEN
    PERFORM public.shop_gift_deliver_for_booking(NEW.event_vendor_id);
    UPDATE public.event_work_credit_bookings SET held_up = NULL WHERE event_vendor_id = NEW.event_vendor_id AND held_up = 'gift';
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS booking_gift_lines_land_after_the_event ON public.booking_gift_lines;
CREATE TRIGGER booking_gift_lines_land_after_the_event AFTER INSERT OR UPDATE OF from_stock ON public.booking_gift_lines
  FOR EACH ROW WHEN (NEW.from_stock AND NEW.cleared_at IS NULL) EXECUTE FUNCTION public.work_credit_gift_landed();

CREATE OR REPLACE FUNCTION public.refuse_yes_while_fee_overdue()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Only the supplier's yes: the one write that stamps lock_agreed_at (vendor_agree_to_lock). An agreed booking is
  -- never re-checked, an off-platform row has no shop, and every other write to the row passes untouched.
  IF NEW.marketplace_vendor_id IS NULL
     OR NEW.lock_agreed_at IS NULL
     OR OLD.lock_agreed_at IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- ⟵ 26 DEC: a booking registered after the event was asked this at its own yes; its fee is settled by now.
  IF EXISTS (SELECT 1 FROM public.event_work_credits c
              JOIN public.event_work_credit_bookings b ON b.credit_id = c.credit_id
             WHERE c.event_id = NEW.event_id AND c.vendor_profile_id = NEW.marketplace_vendor_id
               AND c.status = 'booked' AND b.booked_at IS NULL) THEN
    RETURN NEW;
  END IF;

  IF public.booking_fee_shop_overdue(NEW.marketplace_vendor_id) THEN
    RAISE EXCEPTION
      'booking_fee_overdue: a booking fee of this shop is overdue, so it cannot take a new booking until it is paid (marketplace_vendor_id=%)',
      NEW.marketplace_vendor_id
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_proposals_a_browser_write_is_draft_or_sent()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF current_user IN ('authenticated', 'anon')
     AND NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status NOT IN ('draft', 'sent') THEN
    RAISE EXCEPTION 'a quote is accepted, declined or closed only through its own flow'
      USING ERRCODE = '42501';
  END IF;
  -- ⟵ 26 DEC: the day a quote was sent is the day it was sent, never a day the browser gives.
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.status = 'sent' AND OLD.status IS DISTINCT FROM 'sent' THEN
      NEW.sent_at := NOW();
    ELSE
      NEW.sent_at := OLD.sent_at;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

-- ── ADMIN'S LIST ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- CREDITS TO LOOK AT — for Setnayan's admins only. A credit whose shop and event had already met on Setnayan before the
-- credit was asked, with what and when. It lists. It changes nothing, charges nothing and blocks nobody.
-- ⟵ 26 DEC: with proof the rule above decides, so only what a person must look at is listed: a price the shop entered,
-- a quote it says is not the price, and a booking or gift that could not be made.
DROP FUNCTION IF EXISTS public.work_credits_to_look_at();
CREATE FUNCTION public.work_credits_to_look_at()
RETURNS TABLE (
  credit_id UUID, event_id UUID, vendor_profile_id UUID, status TEXT, asked_at TIMESTAMPTZ,
  found_at TIMESTAMPTZ, saved_at TIMESTAMPTZ, chat_at TIMESTAMPTZ, quote_at TIMESTAMPTZ, quote_centavos BIGINT,
  lock_asked_at TIMESTAMPTZ, joined_at TIMESTAMPTZ, typed_at TIMESTAMPTZ,
  price_centavos BIGINT, price_from TEXT, price_confirmed_at TIMESTAMPTZ, price_doubt_at TIMESTAMPTZ, price_doubt_note TEXT, held_up TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.* FROM (
    SELECT c.credit_id, c.event_id, c.vendor_profile_id, c.status, c.asked_at,
      (SELECT min(v.viewed_at) FROM public.vendor_profile_views v
        WHERE v.event_id = c.event_id AND v.vendor_profile_id = c.vendor_profile_id
          AND public.booking_fee_is_sourced_surface(v.source) AND v.viewed_at < c.asked_at) AS found_at,
      (SELECT min(ev.created_at) FROM public.event_vendors ev
        WHERE ev.event_id = c.event_id AND ev.marketplace_vendor_id = c.vendor_profile_id
          AND ev.source IN ('host_marketplace_search', 'auto_cascade_from_finalize') AND ev.created_at < c.asked_at) AS saved_at,
      (SELECT min(t.created_at) FROM public.chat_threads t
        WHERE t.event_id = c.event_id AND t.vendor_profile_id = c.vendor_profile_id AND t.created_at < c.asked_at) AS chat_at,
      q.created_at AS quote_at, q.total_centavos AS quote_centavos,
      (SELECT min(ev.lock_requested_at) FROM public.event_vendors ev
        WHERE ev.event_id = c.event_id AND ev.marketplace_vendor_id = c.vendor_profile_id AND ev.lock_requested_at < c.asked_at) AS lock_asked_at,
      -- A shop that already had its account and joined this event from the hosts' own link.
      (SELECT min(ev.created_at) FROM public.event_vendors ev
        JOIN public.vendor_profiles vp ON vp.vendor_profile_id = c.vendor_profile_id
        WHERE ev.event_id = c.event_id AND c.vendor_profile_id IN (ev.marketplace_vendor_id, ev.linked_vendor_profile_id)
          AND ev.manual_vendor_id IS NOT NULL AND vp.created_at < ev.created_at AND ev.created_at < c.asked_at) AS joined_at,
      -- The hosts typed a supplier by hand that Setnayan matched to this shop.
      (SELECT min(m.created_at) FROM public.event_manual_vendors m
        JOIN public.event_vendors ev ON ev.manual_vendor_id = m.manual_vendor_id
        WHERE ev.event_id = c.event_id AND m.leak_match_vendor_profile_id = c.vendor_profile_id AND m.created_at < c.asked_at) AS typed_at,
      b.price_centavos, b.price_from, b.price_confirmed_at, b.price_doubt_at, b.price_doubt_note, b.held_up
    FROM public.event_work_credits c
    LEFT JOIN public.event_work_credit_bookings b ON b.credit_id = c.credit_id
    LEFT JOIN LATERAL (
      SELECT p.created_at, p.total_centavos FROM public.vendor_proposals p
       WHERE p.event_id = c.event_id AND p.vendor_profile_id = c.vendor_profile_id AND p.created_at < c.asked_at
         AND p.status::text <> 'draft'
       ORDER BY p.created_at DESC LIMIT 1
    ) q ON TRUE
    WHERE c.status IN ('asked', 'accepted', 'waiting', 'booked')
      AND (b.credit_id IS NULL OR b.price_from = 'shop' OR b.price_doubt_at IS NOT NULL OR b.held_up IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM public.event_work_credit_looks l
                       WHERE l.credit_id = c.credit_id AND l.looked_at >= GREATEST(c.asked_at, b.price_set_at, b.price_doubt_at))
  ) r
  WHERE COALESCE(r.found_at, r.saved_at, r.chat_at, r.quote_at, r.lock_asked_at, r.joined_at, r.typed_at, r.price_doubt_at) IS NOT NULL
     OR r.price_from IS NOT NULL OR r.held_up IS NOT NULL
  ORDER BY r.asked_at DESC;
$$;
REVOKE ALL ON FUNCTION public.work_credits_to_look_at() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.work_credits_to_look_at() TO service_role;

REVOKE ALL ON FUNCTION public.work_credit_last_day(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_proof(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_keep_proof(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_close_bill(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_deleted_closes_its_bill() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_category(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_book(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_adopt(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.event_vendors_registered_after_the_event() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.booked_qr_is_an_ordinary_booking() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_fee_settled() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_tidy(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_gift_check(UUID, BIGINT, TEXT[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_gift_landed() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_admin_price(UUID, BIGINT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.work_credit_gift_holds(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.work_credit_register(UUID, TEXT[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.work_credit_price(UUID, TEXT, BIGINT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.work_credit_book(UUID, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.work_credit_tidy(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.work_credit_admin_price(UUID, BIGINT) TO service_role;
GRANT EXECUTE ON FUNCTION public.work_credit_gift_holds(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.work_credit_register(UUID, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.work_credit_price(UUID, TEXT, BIGINT, TEXT) TO authenticated;

-- The shop's payment timeline (newest body: 20271394938812): a booking registered after the event has no plan rows and no
-- balance to collect.
CREATE OR REPLACE FUNCTION public.vendor_payday_installments()
 RETURNS TABLE(event_vendor_id uuid, event_id uuid, event_name text, event_date date, seq integer, label text, amount_php numeric, due_date date, confirmed boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- ARM 1 — the frozen installment plan.
  SELECT
    ev.vendor_id                                   AS event_vendor_id,
    pl.event_id                                    AS event_id,
    e.display_name                                 AS event_name,
    e.event_date                                   AS event_date,
    (inst->>'seq')::INT                            AS seq,
    (inst->>'label')                               AS label,
    CASE
      WHEN inst->>'amount_php' IS NULL THEN NULL
      ELSE (inst->>'amount_php')::NUMERIC
    END                                            AS amount_php,
    CASE
      WHEN inst->>'due_date' IS NULL THEN NULL
      ELSE (inst->>'due_date')::DATE
    END                                            AS due_date,
    -- By the money, not by the instalment's number alone (public.plan_settlement).
    EXISTS (
      SELECT 1
      FROM public.plan_settlement(ev.vendor_id) s
      WHERE s.seq = (inst->>'seq')::INT
        AND s.state = 'paid'
    )                                              AS confirmed
  FROM public.vendor_profiles vp
  JOIN public.event_vendors ev
    ON ev.marketplace_vendor_id = vp.vendor_profile_id
  JOIN public.event_vendor_payment_plan pl
    ON pl.event_vendor_id = ev.vendor_id
  JOIN public.events e
    ON e.event_id = pl.event_id
  CROSS JOIN LATERAL jsonb_array_elements(pl.instances_json) AS inst
  WHERE vp.user_id = auth.uid()
    -- Registered after the event: nothing on a plan is asked for. Money that was logged still shows, from ARM 2.
    AND ev.work_credit_id IS NULL

  UNION ALL

  -- ARM 2 — a booking with no plan: the money actually logged, then the balance.
  SELECT
    b.vendor_id, b.event_id, b.display_name, b.event_date,
    r.seq, r.label, r.amount_php, r.due_date, r.confirmed
  FROM (
    SELECT ev.vendor_id, ev.event_id, ev.total_cost_php, ev.work_credit_id,
           ev.deposit_declined_at, ev.deposit_acknowledged_at,
           e.display_name, e.event_date
    FROM public.vendor_profiles vp
    JOIN public.event_vendors ev
      ON ev.marketplace_vendor_id = vp.vendor_profile_id
    JOIN public.events e
      ON e.event_id = ev.event_id
    WHERE vp.user_id = auth.uid()
      AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
      AND ev.archived_at IS NULL
      AND ev.voided_by_fraud IS NOT TRUE
      AND (ev.work_credit_id IS NOT NULL OR NOT EXISTS (
        SELECT 1 FROM public.event_vendor_payment_plan pl
         WHERE pl.event_vendor_id = ev.vendor_id
           -- A plan of `[]` is the documented "no schedule / direct-pay"
           -- snapshot: it yields no Arm-1 rows, so it must not hide Arm 2.
           AND jsonb_array_length(pl.instances_json) > 0
      ))
  ) b
  CROSS JOIN LATERAL (
    WITH counted AS (
      SELECT p.payment_id, p.amount_php, p.paid_at, p.created_at, p.is_deposit_record,
             (p.vendor_confirmed_at IS NOT NULL
               OR p.payment_dispute_outcome IS NOT DISTINCT FROM 'payment_stands') AS is_confirmed
        FROM public.event_vendor_payments p
       WHERE p.vendor_id = b.vendor_id
         AND (p.payment_refused_at IS NULL OR p.payment_dispute_outcome = 'payment_stands')
         AND NOT (p.is_deposit_record
                  AND b.deposit_declined_at IS NOT NULL
                  AND b.deposit_acknowledged_at IS NULL)
    )
    SELECT (1000 + row_number() OVER (ORDER BY c.paid_at, c.created_at, c.payment_id))::INT AS seq,
           CASE WHEN c.is_deposit_record THEN 'Deposit' ELSE 'Payment' END
             || CASE WHEN c.is_confirmed THEN '' ELSE ' · awaiting your confirmation' END AS label,
           c.amount_php::NUMERIC AS amount_php,
           CASE WHEN c.is_confirmed THEN c.paid_at::DATE ELSE NULL END AS due_date,
           c.is_confirmed AS confirmed
      FROM counted c
    UNION ALL
    SELECT 9999, 'Balance',
           (b.total_cost_php - COALESCE((SELECT sum(amount_php) FROM counted), 0))::NUMERIC,
           NULL::DATE, false
     WHERE b.total_cost_php IS NOT NULL
       AND b.work_credit_id IS NULL
       AND b.total_cost_php - COALESCE((SELECT sum(amount_php) FROM counted), 0) > 0
  ) r;
$function$;

REVOKE ALL ON FUNCTION public.vendor_payday_installments() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_payday_installments() TO authenticated;

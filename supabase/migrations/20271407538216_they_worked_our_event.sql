-- THEY WORKED OUR EVENT — a credit, not a booking.
--
-- After the event's last day, for 30 days, the hosts may name a shop that worked it. The shop says yes or no. A yes
-- names the shop in the event's Story and lets it add its own photos there. That is all it does.
--
--   * It has its OWN table. No event_vendors row is made, so nothing that starts from a booking starts here: no price,
--     no payment plan, no fee, no reminder, no review request.
--   * Hosts may write a review only after THEY open one (review_opened_at).
--   * Both sides write through the two functions below; the table itself takes no write from a browser.
--   * The days are the ones lib/after-the-day-adds.ts counts: Manila's calendar, from the event's last day.

CREATE TABLE IF NOT EXISTS public.event_work_credits (
  credit_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id          UUID NOT NULL REFERENCES public.events(event_id) ON DELETE CASCADE,
  vendor_profile_id UUID NOT NULL REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  status            TEXT NOT NULL DEFAULT 'asked' CHECK (status IN ('asked', 'accepted', 'declined', 'removed')),
  asked_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  asked_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  answered_at       TIMESTAMPTZ,
  answered_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  review_opened_at  TIMESTAMPTZ,
  UNIQUE (event_id, vendor_profile_id)
);
CREATE INDEX IF NOT EXISTS event_work_credits_shop_idx ON public.event_work_credits (vendor_profile_id, status);

ALTER TABLE public.event_work_credits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.event_work_credits FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.event_work_credits TO authenticated;
GRANT ALL ON public.event_work_credits TO service_role;

DROP POLICY IF EXISTS event_work_credits_read ON public.event_work_credits;
CREATE POLICY event_work_credits_read ON public.event_work_credits
  FOR SELECT TO authenticated
  USING (
    event_id IN (SELECT public.current_couple_event_ids())
    OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    OR (SELECT public.is_admin())
  );

COMMENT ON TABLE public.event_work_credits IS
  'A host''s credit to a shop that worked their event. Not a booking: no price, plan, fee, reminder or review comes from it. Written only by work_credit_host and work_credit_shop. Migration 20271407538216.';

-- Which credits a Setnayan admin has looked at. Its own table: neither the hosts nor the shop may see that anybody looked.
CREATE TABLE IF NOT EXISTS public.event_work_credit_looks (
  credit_id UUID PRIMARY KEY REFERENCES public.event_work_credits(credit_id) ON DELETE CASCADE,
  looked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.event_work_credit_looks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.event_work_credit_looks FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.event_work_credit_looks TO service_role;
DROP POLICY IF EXISTS event_work_credit_looks_admin_read ON public.event_work_credit_looks;
CREATE POLICY event_work_credit_looks_admin_read ON public.event_work_credit_looks
  FOR SELECT TO authenticated USING ((SELECT public.is_admin()));

-- 'open' from the day after the last day, up to and including day 30. Otherwise why not.
CREATE OR REPLACE FUNCTION public.work_credit_window(p_event_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
           WHEN COALESCE(e.event_end_date, e.event_date) IS NULL THEN 'no_date'
           WHEN t.today <= GREATEST(e.event_date, COALESCE(e.event_end_date, e.event_date)) THEN 'not_yet'
           WHEN e.archived IS TRUE THEN 'over'
           WHEN t.today > GREATEST(e.event_date, COALESCE(e.event_end_date, e.event_date)) + 30 THEN 'over'
           ELSE 'open'
         END
    FROM public.events e, (SELECT (NOW() AT TIME ZONE 'Asia/Manila')::date AS today) t
   WHERE e.event_id = p_event_id;
$$;
REVOKE ALL ON FUNCTION public.work_credit_window(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.work_credit_window(UUID) TO service_role;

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
    IF v_row.credit_id IS NULL OR v_row.status NOT IN ('asked', 'accepted') THEN
      RETURN 'gone';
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
  IF v_row.status IN ('asked', 'accepted') THEN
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
  IF (SELECT count(*) FROM public.event_work_credits WHERE event_id = p_event_id AND status IN ('asked', 'accepted')) >= 40 THEN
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
  -- 'again': the shop was told the first time, so the app does not tell it twice.
  RETURN CASE WHEN v_row.status = 'removed' THEN 'again' ELSE 'added' END;
END;
$$;
REVOKE ALL ON FUNCTION public.work_credit_host(UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.work_credit_host(UUID, UUID, TEXT) TO authenticated;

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
    IF v_row.status = 'declined' THEN
      RETURN 'already';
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
  UPDATE public.event_work_credits
     SET status = 'accepted', answered_at = NOW(), answered_by = auth.uid()
   WHERE credit_id = p_credit_id;
  RETURN 'accepted';
END;
$$;
REVOKE ALL ON FUNCTION public.work_credit_shop(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.work_credit_shop(UUID, TEXT) TO authenticated;

-- A review for a credit exists only when the hosts opened one. The booking's own review rule is not touched.
CREATE OR REPLACE FUNCTION public.host_opened_a_credit_review(p_event_id UUID, p_vendor_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_event_id IN (SELECT public.current_couple_event_ids())
     AND EXISTS (
       SELECT 1 FROM public.event_work_credits c
        WHERE c.event_id = p_event_id AND c.vendor_profile_id = p_vendor_profile_id
          AND c.status = 'accepted' AND c.review_opened_at IS NOT NULL
     );
$$;
REVOKE ALL ON FUNCTION public.host_opened_a_credit_review(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.host_opened_a_credit_review(UUID, UUID) TO authenticated;

DROP POLICY IF EXISTS vendor_reviews_couple_insert ON public.vendor_reviews;
CREATE POLICY vendor_reviews_couple_insert ON public.vendor_reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    couple_user_id = (SELECT auth.uid())
    AND event_id IN (SELECT public.current_couple_event_ids())
    AND (
      public.host_review_booking_is_complete(event_id, vendor_profile_id)
      OR public.host_opened_a_credit_review(event_id, vendor_profile_id)
    )
  );

-- The "Verified" marks on a review belong to a booking. The shipped body, with one step added: a review written on a
-- credit carries neither mark, also when the shop was on the hosts' list without being booked.
CREATE OR REPLACE FUNCTION public.stamp_review_provenance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  -- An orphaned review (its celebration is gone) keeps the receipt it has; it is never worked out again.
  IF NEW.event_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- ⟵ 20271407538216: credited, and no booked row with this shop.
  IF EXISTS (
       SELECT 1 FROM public.event_work_credits c
        WHERE c.event_id = NEW.event_id AND c.vendor_profile_id = NEW.vendor_profile_id AND c.review_opened_at IS NOT NULL
     )
     AND NOT EXISTS (
       SELECT 1 FROM public.event_vendors ev
        WHERE ev.event_id = NEW.event_id
          AND NEW.vendor_profile_id IN (ev.linked_vendor_profile_id, ev.marketplace_vendor_id)
          AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
     ) THEN
    NEW.booked_through_setnayan := FALSE;
    NEW.via_vendor_import := FALSE;
    RETURN NEW;
  END IF;

  -- The same two facts `review_is_booked_through_setnayan` and `review_via_vendor_import` answer, for any writer.
  SELECT count(*) > 0, COALESCE(bool_or(ev.source = 'vendor_invite'), FALSE)
    INTO NEW.booked_through_setnayan, NEW.via_vendor_import
    FROM public.event_vendors ev
   WHERE ev.event_id = NEW.event_id
     AND (ev.linked_vendor_profile_id = NEW.vendor_profile_id OR ev.marketplace_vendor_id = NEW.vendor_profile_id);
  RETURN NEW;
END;
$$;

-- CREDITS TO LOOK AT — for Setnayan's admins only. A credit whose shop and event had already met on Setnayan before the
-- credit was asked, with what and when. It lists. It changes nothing, charges nothing and blocks nobody.
CREATE OR REPLACE FUNCTION public.work_credits_to_look_at()
RETURNS TABLE (
  credit_id UUID, event_id UUID, vendor_profile_id UUID, status TEXT, asked_at TIMESTAMPTZ,
  found_at TIMESTAMPTZ, saved_at TIMESTAMPTZ, chat_at TIMESTAMPTZ, quote_at TIMESTAMPTZ, quote_centavos BIGINT,
  lock_asked_at TIMESTAMPTZ, joined_at TIMESTAMPTZ, typed_at TIMESTAMPTZ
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
        WHERE ev.event_id = c.event_id AND m.leak_match_vendor_profile_id = c.vendor_profile_id AND m.created_at < c.asked_at) AS typed_at
    FROM public.event_work_credits c
    LEFT JOIN LATERAL (
      SELECT p.created_at, p.total_centavos FROM public.vendor_proposals p
       WHERE p.event_id = c.event_id AND p.vendor_profile_id = c.vendor_profile_id AND p.created_at < c.asked_at
         AND p.status::text <> 'draft'
       ORDER BY p.created_at DESC LIMIT 1
    ) q ON TRUE
    WHERE c.status IN ('asked', 'accepted')
      AND NOT EXISTS (SELECT 1 FROM public.event_work_credit_looks l WHERE l.credit_id = c.credit_id AND l.looked_at >= c.asked_at)
  ) r
  WHERE COALESCE(r.found_at, r.saved_at, r.chat_at, r.quote_at, r.lock_asked_at, r.joined_at, r.typed_at) IS NOT NULL
  ORDER BY r.asked_at DESC;
$$;
REVOKE ALL ON FUNCTION public.work_credits_to_look_at() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.work_credits_to_look_at() TO service_role;

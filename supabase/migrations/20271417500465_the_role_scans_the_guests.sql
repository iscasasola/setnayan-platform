-- The team role decides who scans guests for a shop and who dresses its booth: whoever works the day there
-- (may_work_the_day, 20271417500464). The three functions are as they were but for that question.
-- Idempotent; no row is touched.

CREATE OR REPLACE FUNCTION public.supplier_scan_shop_for(p_event_id UUID, p_coverage_id BIGINT)
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_vendor UUID;
BEGIN
  SELECT vc.vendor_profile_id INTO v_vendor FROM public.vendor_coverages vc WHERE vc.id = p_coverage_id;
  IF v_vendor IS NULL THEN
    RETURN NULL;
  END IF;
  IF NOT (
    public.may_work_the_day(v_vendor, p_event_id)
    -- Switched on for this event by the shop; a paused seat waits until it is back.
    OR (EXISTS (
          SELECT 1 FROM public.vendor_event_access_grants g
           WHERE g.vendor_profile_id = v_vendor AND g.event_id = p_event_id
             AND g.grantee_user_id = auth.uid() AND g.revoked_at IS NULL)
        AND NOT EXISTS (
          SELECT 1 FROM public.vendor_team_members tm
           WHERE tm.vendor_profile_id = v_vendor AND tm.user_id = auth.uid() AND tm.deactivated_at IS NOT NULL))
  ) THEN
    RETURN NULL;
  END IF;
  RETURN public.supplier_scan_service_booked(p_event_id, p_coverage_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.vendor_set_booth_poster(p_event_id uuid, p_poster_ref text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_ids UUID[];
  v_profile_id  UUID;
  v_ref         TEXT;
  v_event_date  DATE;
BEGIN
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT public.current_vendor_ids()
  ) INTO v_profile_ids;
  IF v_profile_ids IS NULL OR COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'not_a_vendor' USING ERRCODE = '42501';
  END IF;

  -- Booked on THIS event — same status set the cocktail gate uses.
  SELECT ev.marketplace_vendor_id INTO v_profile_id
  FROM public.event_vendors ev
  WHERE ev.event_id = p_event_id
    AND ev.marketplace_vendor_id = ANY (v_profile_ids)
    AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
    -- The team role decides, as for the day's other lists.
  ORDER BY public.may_work_the_day(ev.marketplace_vendor_id, ev.event_id) DESC
  LIMIT 1;
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;
  IF NOT public.may_work_the_day(v_profile_id, p_event_id) THEN
    RAISE EXCEPTION 'not_your_day' USING ERRCODE = '42501';
  END IF;

  -- ⛔ THE BOOKING FEE UNLOCKS THE EVENT, in SQL too (20271383915451): this shop's fee for this event.
  -- While platform_settings.fee_unlocks_event_enforced is NULL/FALSE this is a no-op.
  IF public.vendor_event_fee_gate_stage_for_shop(p_event_id, v_profile_id, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  -- T-24h FREEZE (owner 2026-07-21). Vendor-authored booth surfaces lock a day
  -- out. Two reasons, and the second is the important one:
  --   1. it stops a poster being swapped mid-reception, when guests are already
  --      walking the room and the couple could not possibly notice;
  --   2. it IS the couple's review window — what appears in their wedding is
  --      settled 24h ahead, which is why no approval queue is needed.
  -- Compared in Asia/Manila civil time (PH-first product, matching the schedule
  -- pools convention): the freeze begins at the start of the day BEFORE the
  -- event date. A dateless event never freezes.
  SELECT e.event_date INTO v_event_date FROM public.events e WHERE e.event_id = p_event_id;
  IF v_event_date IS NOT NULL
     AND (v_event_date - INTERVAL '1 day')
         <= (NOW() AT TIME ZONE 'Asia/Manila') THEN
    RAISE EXCEPTION 'booth_frozen' USING ERRCODE = '42501';
  END IF;

  v_ref := NULLIF(btrim(COALESCE(p_poster_ref, '')), '');

  IF v_ref IS NULL THEN
    DELETE FROM public.event_vendor_booth_posters
    WHERE event_id = p_event_id AND vendor_profile_id = v_profile_id;
    RETURN;
  END IF;

  IF char_length(v_ref) > 500 THEN
    RAISE EXCEPTION 'poster_ref_too_long' USING ERRCODE = '22001';
  END IF;

  INSERT INTO public.event_vendor_booth_posters
    (event_id, vendor_profile_id, poster_ref, updated_by)
  VALUES (p_event_id, v_profile_id, v_ref, auth.uid())
  ON CONFLICT (event_id, vendor_profile_id) DO UPDATE
    SET poster_ref = EXCLUDED.poster_ref,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW();
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_set_booth_studio_content(p_event_id uuid, p_content jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_ids UUID[];
  v_profile_id  UUID;
  v_content     JSONB;
BEGIN
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT public.current_vendor_ids()
  ) INTO v_profile_ids;
  IF v_profile_ids IS NULL OR COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'not_a_vendor' USING ERRCODE = '42501';
  END IF;

  SELECT ev.marketplace_vendor_id INTO v_profile_id
  FROM public.event_vendors ev
  WHERE ev.event_id = p_event_id
    AND ev.marketplace_vendor_id = ANY (v_profile_ids)
    AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
    -- The team role decides, as for the day's other lists.
  ORDER BY public.may_work_the_day(ev.marketplace_vendor_id, ev.event_id) DESC
  LIMIT 1;
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;
  IF NOT public.may_work_the_day(v_profile_id, p_event_id) THEN
    RAISE EXCEPTION 'not_your_day' USING ERRCODE = '42501';
  END IF;

  -- ⛔ THE BOOKING FEE UNLOCKS THE EVENT, in SQL too (20271383915451): this shop's fee for this event.
  -- While platform_settings.fee_unlocks_event_enforced is NULL/FALSE this is a no-op.
  IF public.vendor_event_fee_gate_stage_for_shop(p_event_id, v_profile_id, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  -- Only a JSON OBJECT is meaningful content; anything else clears it.
  v_content := CASE WHEN jsonb_typeof(p_content) = 'object' AND p_content <> '{}'::jsonb
                    THEN p_content ELSE NULL END;

  -- Guard against oversized blobs (the client fields are short; the readers cap
  -- them again). 2 KB is generous for headline/offer/price/accent.
  IF v_content IS NOT NULL AND char_length(v_content::text) > 2000 THEN
    RAISE EXCEPTION 'poster_content_too_large' USING ERRCODE = '22001';
  END IF;

  IF v_content IS NULL THEN
    -- Clearing content: null it, then drop the row if nothing else remains.
    UPDATE public.event_vendor_booth_posters
      SET poster_content = NULL, updated_by = auth.uid(), updated_at = NOW()
      WHERE event_id = p_event_id AND vendor_profile_id = v_profile_id;
    DELETE FROM public.event_vendor_booth_posters
      WHERE event_id = p_event_id AND vendor_profile_id = v_profile_id
        AND poster_ref IS NULL AND poster_content IS NULL;
    RETURN;
  END IF;

  INSERT INTO public.event_vendor_booth_posters
    (event_id, vendor_profile_id, poster_content, updated_by)
  VALUES (p_event_id, v_profile_id, v_content, auth.uid())
  ON CONFLICT (event_id, vendor_profile_id) DO UPDATE
    SET poster_content = EXCLUDED.poster_content,
        updated_by     = EXCLUDED.updated_by,
        updated_at     = NOW();
END;
$function$;

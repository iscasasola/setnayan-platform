-- Somebody who works their own clients (the rank 'agent': Account Manager, Branch Manager) runs the schedule for the clients
-- given to them and no others: asks for a time, takes that ask back, answers a host's ask, marks Seen, confirms their times,
-- locks them, asks for their chapters, and reads and ticks a note sent to the shop from the control room.
-- Added policies beside the ones that stand; function bodies as they were, only the question of who may. The booking fee's
-- gate, the final-week rule and the hosts' own say are unchanged. Owner, managers, helpers and hosts are as they were.
-- Safe to run twice. Stands on my_given_clients (20271416650400).

CREATE OR REPLACE FUNCTION public.current_vendor_owns_schedule_block(p_block_id uuid, p_vendor_profile_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT (
           p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
           OR EXISTS (
             SELECT 1
               FROM public.event_schedule_blocks mine
               JOIN public.my_given_clients() g ON g.event_id = mine.event_id
              WHERE mine.block_id = p_block_id
                AND g.vendor_profile_id = p_vendor_profile_id
           )
         )
     AND EXISTS (
       SELECT 1
         FROM public.event_schedule_blocks b
         JOIN public.event_vendors ev
           ON ev.event_id = b.event_id
          AND ev.vendor_id = ANY (b.responsible_vendor_ids)
        WHERE b.block_id = p_block_id
          AND ev.marketplace_vendor_id = p_vendor_profile_id
     );
$function$;

CREATE OR REPLACE FUNCTION public.withdraw_schedule_request(p_suggestion_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_rows INTEGER;
BEGIN
  UPDATE public.event_schedule_suggestions s
     SET status      = 'withdrawn',
         resolved_at = NOW()
   WHERE s.suggestion_id = p_suggestion_id
     AND s.status = 'open'
     AND (
       s.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
       OR (s.vendor_profile_id, s.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
     );
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows > 0;
END;
$function$;

CREATE OR REPLACE FUNCTION public.may_answer_schedule_ask(p_suggestion_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.event_schedule_suggestions s
     WHERE s.suggestion_id = p_suggestion_id
       AND s.direction = 'to_supplier'
       AND s.status = 'open'
       AND (
         s.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
         OR (s.vendor_profile_id, s.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
       )
       AND s.event_id IN (SELECT public.current_vendor_booked_event_ids())
  );
$function$;

CREATE OR REPLACE FUNCTION public.supplier_mark_schedule(p_event_id uuid, p_mark text)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_vp    UUID;
  v_day   DATE;
  v_today DATE := (NOW() AT TIME ZONE 'Asia/Manila')::date;
  v_now   TIMESTAMPTZ := NOW();
BEGIN
  IF p_mark NOT IN ('seen', 'confirm', 'lock', 'unlock') THEN
    RAISE EXCEPTION 'Unknown mark.' USING ERRCODE = '22023';
  END IF;
  IF p_event_id IS NULL OR p_event_id NOT IN (SELECT public.current_vendor_booked_event_ids()) THEN
    RAISE EXCEPTION 'Only a supplier booked on this event can do that.' USING ERRCODE = '42501';
  END IF;

  -- The caller's own supplier org on this event (the booked one; owner or team member).
  SELECT ev.marketplace_vendor_id INTO v_vp
    FROM public.event_vendors ev
   WHERE ev.event_id = p_event_id
     AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
     AND (
       ev.marketplace_vendor_id IN (SELECT public.current_vendor_profile_ids())
       OR (ev.marketplace_vendor_id, ev.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
     )
   ORDER BY ev.created_at
   LIMIT 1;
  IF v_vp IS NULL THEN
    RAISE EXCEPTION 'Only a supplier booked on this event can do that.' USING ERRCODE = '42501';
  END IF;

  -- ⛔ THE BOOKING FEE UNLOCKS THE EVENT, in SQL too (20271383915451): this shop's fee for this event.
  -- 'seen' stays open: the chat's schedule-change card answers with it, and the conversation is never gated.
  -- While platform_settings.fee_unlocks_event_enforced is NULL/FALSE this is a no-op.
  IF p_mark <> 'seen' AND public.vendor_event_fee_gate_stage_for_shop(p_event_id, v_vp, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  -- 🔒 Lock / unlock: only `locked_at` moves; Seen and Confirm are left as they were.
  IF p_mark IN ('lock', 'unlock') THEN
    INSERT INTO public.event_supplier_schedule_marks AS m (event_id, vendor_profile_id, locked_at)
    VALUES (p_event_id, v_vp, CASE WHEN p_mark = 'lock' THEN v_now END)
    ON CONFLICT (event_id, vendor_profile_id) DO UPDATE
       SET locked_at = CASE WHEN p_mark = 'lock' THEN v_now END;
    RETURN v_now;
  END IF;

  IF p_mark = 'confirm' THEN
    SELECT e.event_date INTO v_day FROM public.events e WHERE e.event_id = p_event_id;
    IF v_day IS NULL OR v_today < v_day - 7 OR v_today > v_day THEN
      RAISE EXCEPTION 'Confirm my times opens one week before the event.' USING ERRCODE = '22023';
    END IF;
  END IF;

  INSERT INTO public.event_supplier_schedule_marks AS m (event_id, vendor_profile_id, seen_at, confirmed_at)
  VALUES (p_event_id, v_vp, v_now, CASE WHEN p_mark = 'confirm' THEN v_now END)
  ON CONFLICT (event_id, vendor_profile_id) DO UPDATE
     SET seen_at      = v_now,
         confirmed_at = CASE WHEN p_mark = 'confirm' THEN v_now ELSE m.confirmed_at END;

  RETURN v_now;
END;
$function$;

CREATE OR REPLACE FUNCTION public.supplier_ask_where(p_vendor_id uuid, p_block_ids uuid[], p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid   UUID := auth.uid();
  v_ev    public.event_vendors%ROWTYPE;
  v_ids   UUID[];
  v_names TEXT;
  v_shop  TEXT;
  v_id    UUID;
BEGIN
  SELECT * INTO v_ev FROM public.event_vendors WHERE vendor_id = p_vendor_id FOR UPDATE;
  -- Only the booked shop itself (owner or team). A stranger cannot tell "not yours" from "not there".
  IF NOT FOUND OR v_uid IS NULL OR v_ev.marketplace_vendor_id IS NULL
     OR NOT (
       v_ev.marketplace_vendor_id IN (SELECT public.current_vendor_profile_ids())
       OR (v_ev.marketplace_vendor_id, v_ev.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
     )
     OR v_ev.archived_at IS NOT NULL
     OR v_ev.status::text NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete') THEN
    RAISE EXCEPTION 'whereask:not_yours: only the booked supplier can ask for their chapters' USING ERRCODE = '42501';
  END IF;

  -- ⛔ THE BOOKING FEE UNLOCKS THE EVENT, in SQL too (20271383915451): this shop's fee for this event.
  -- While platform_settings.fee_unlocks_event_enforced is NULL/FALSE this is a no-op.
  IF public.vendor_event_fee_gate_stage_for_shop(v_ev.event_id, v_ev.marketplace_vendor_id, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  v_ids := public.supplier_where_ask_checked(v_ev, p_block_ids);
  v_names := public.supplier_where_names(v_ids);
  SELECT NULLIF(btrim(vp.business_name), '') INTO v_shop
    FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = v_ev.marketplace_vendor_id;

  -- A re-pick replaces their own request still waiting.
  UPDATE public.event_schedule_suggestions
     SET status = 'withdrawn', resolved_at = now()
   WHERE where_vendor_id = v_ev.vendor_id AND kind = 'where' AND direction = 'to_host' AND status = 'open';

  INSERT INTO public.event_schedule_suggestions
    (event_id, vendor_profile_id, suggested_by_user_id, suggested_by_name, kind, direction, where_vendor_id,
     proposed_block_ids, note, status)
  VALUES
    (v_ev.event_id, v_ev.marketplace_vendor_id, v_uid, COALESCE(v_shop, NULLIF(btrim(v_ev.vendor_name), '')), 'where',
     'to_host', v_ev.vendor_id, v_ids,
     left(COALESCE(NULLIF(btrim(p_note), ''), format('Asks to work %s', v_names)), 1000), 'open')
  RETURNING suggestion_id INTO v_id;

  RETURN jsonb_build_object('suggestion_id', v_id, 'event_id', v_ev.event_id, 'names', v_names);
END;
$function$;

DROP POLICY IF EXISTS schedule_suggestions_given_read ON public.event_schedule_suggestions;
CREATE POLICY schedule_suggestions_given_read ON public.event_schedule_suggestions
  FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));

-- The same rule as schedule_suggestions_vendor_insert, word for word, for a client given to me.
DROP POLICY IF EXISTS schedule_suggestions_given_insert ON public.event_schedule_suggestions;
CREATE POLICY schedule_suggestions_given_insert ON public.event_schedule_suggestions
  FOR INSERT TO authenticated
  WITH CHECK (direction = 'to_host' AND ((event_id IN (SELECT public.current_vendor_booked_event_ids()))
    AND ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g))
    AND (suggested_by_user_id = (SELECT auth.uid()))
    AND (status = 'open')
    AND (auto_agreed = false)
    AND ((kind = 'new') = (block_id IS NULL))
    AND ((block_id IS NULL) OR (EXISTS ( SELECT 1
   FROM public.event_schedule_blocks b
  WHERE ((b.block_id = event_schedule_suggestions.block_id)
    AND (b.event_id = event_schedule_suggestions.event_id)))))
    AND ((proposed_parent_block_id IS NULL) OR ((EXISTS ( SELECT 1
   FROM public.event_schedule_blocks c
  WHERE ((c.block_id = event_schedule_suggestions.proposed_parent_block_id)
    AND (c.event_id = event_schedule_suggestions.event_id)
    AND (c.parent_block_id IS NULL)))) AND public.current_vendor_owns_schedule_block(proposed_parent_block_id, vendor_profile_id)))
    AND ((kind = 'new') OR ((kind = 'adjust')
    AND (proposed_label IS NULL)
    AND (proposed_start_at IS NULL)
    AND (proposed_end_at IS NULL)
    AND (proposed_location IS NULL)
    AND (proposed_crew IS NULL)) OR public.current_vendor_owns_schedule_block(block_id, vendor_profile_id))));

DROP POLICY IF EXISTS event_supplier_schedule_marks_given_read ON public.event_supplier_schedule_marks;
CREATE POLICY event_supplier_schedule_marks_given_read ON public.event_supplier_schedule_marks
  FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));

DROP POLICY IF EXISTS event_stage_notes_given_read ON public.event_stage_notes;
CREATE POLICY event_stage_notes_given_read ON public.event_stage_notes
  FOR SELECT TO authenticated
  USING ((recipient_vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));

DROP POLICY IF EXISTS event_stage_notes_given_ack ON public.event_stage_notes;
CREATE POLICY event_stage_notes_given_ack ON public.event_stage_notes
  FOR UPDATE TO authenticated
  USING ((recipient_vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g))
  WITH CHECK ((recipient_vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));

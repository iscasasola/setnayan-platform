-- an_answer_gives_what_was_asked
-- A yes to a request for access gives the parts that were granted, and no other part.
--   1 · A seat that is new, or opened again, starts with every part written Off, then gets the granted parts. A live
--       seat keeps what it holds.
--   2 · A person whose access was removed is let back in by a host only. Their request, made before or after the
--       removal, is the hosts' to answer (`answerable_by_coordinator` = false); it stays open until a host answers.

CREATE OR REPLACE FUNCTION public.stamp_access_request_answerer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_removed BOOLEAN := EXISTS (
    SELECT 1 FROM public.event_moderators m
     WHERE m.event_id = NEW.event_id AND m.user_id = NEW.requester_user_id AND m.removed_at IS NOT NULL);
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.answerable_by_coordinator :=
      NEW.kind = 'areas'
      AND NOT v_removed
      AND public.supplier_proposes_only_for(NEW.event_id, NEW.requester_user_id);
  ELSE
    -- Never opened to the coordinator later; closed to them once the person's access is removed.
    NEW.answerable_by_coordinator := OLD.answerable_by_coordinator AND NOT v_removed;
  END IF;
  RETURN NEW;
END;
$$;

-- A removal hands the person's waiting request to the hosts (the stamp above decides).
CREATE OR REPLACE FUNCTION public.a_removed_persons_ask_is_the_hosts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.event_access_requests
     SET answerable_by_coordinator = FALSE
   WHERE event_id = NEW.event_id
     AND requester_user_id = NEW.user_id
     AND status = 'pending'
     AND answerable_by_coordinator;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.a_removed_persons_ask_is_the_hosts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_removed_persons_ask_is_the_hosts ON public.event_moderators;
CREATE TRIGGER a_removed_persons_ask_is_the_hosts
AFTER UPDATE OF removed_at ON public.event_moderators
FOR EACH ROW
WHEN (NEW.removed_at IS NOT NULL AND OLD.removed_at IS NULL AND NEW.user_id IS NOT NULL)
EXECUTE FUNCTION public.a_removed_persons_ask_is_the_hosts();

CREATE OR REPLACE FUNCTION public.answer_area_access_request(p_request_id uuid, p_verdicts jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid        UUID := auth.uid();
  v_req        RECORD;
  v_as         TEXT;
  v_req_coord  BOOLEAN;
  v_area       TEXT;
  v_verdict    TEXT;
  v_level      TEXT;
  v_decisions  JSONB := '{}'::jsonb;
  v_granted    TEXT[] := ARRAY[]::TEXT[];
  v_seat       RECORD;
  v_has_seat   BOOLEAN := FALSE;
  v_live       BOOLEAN := FALSE;
  v_perms      JSONB;
  v_areas      JSONB;
  -- A seat that is new, or opened again, starts with every part written Off.
  v_template   CONSTANT JSONB := jsonb_build_object(
                  'edit_all', FALSE, 'checkout', FALSE, 'invite_hosts', FALSE, 'remove_hosts', FALSE,
                  'areas', jsonb_build_object(
                    'guest_list', NULL, 'seat_plan', NULL, 'schedule', NULL, 'vendors', NULL, 'invitations', NULL,
                    'mood_board', NULL, 'budget', NULL, 'payments', NULL, 'photos', NULL));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'answer_area_access_request: not signed in' USING ERRCODE = '42501';
  END IF;

  SELECT request_id, event_id, requester_user_id, requested_areas, status, kind, answerable_by_coordinator
    INTO v_req
    FROM public.event_access_requests
   WHERE request_id = p_request_id
   FOR UPDATE;
  IF NOT FOUND OR v_req.kind <> 'areas' THEN
    RAISE EXCEPTION 'answer_area_access_request: no such ask' USING ERRCODE = 'P0002';
  END IF;
  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'answer_area_access_request: already answered' USING ERRCODE = '55000';
  END IF;
  IF v_req.requester_user_id = v_uid THEN
    RAISE EXCEPTION 'answer_area_access_request: nobody answers their own ask' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.event_members m
     WHERE m.event_id = v_req.event_id AND m.user_id = v_uid AND m.member_type = 'couple'
  ) AND NOT public.is_limited_helper(v_req.event_id) THEN
    v_as := 'host';
  ELSIF v_req.answerable_by_coordinator
        AND public.is_booked_coordinator(v_req.event_id)
        AND NOT public.is_limited_helper(v_req.event_id) THEN
    v_as := 'coordinator';
  ELSE
    RAISE EXCEPTION 'answer_area_access_request: only a host or the coordinator answers this ask' USING ERRCODE = '42501';
  END IF;

  SELECT moderator_id, permissions_json, removed_at, accepted_at
    INTO v_seat
    FROM public.event_moderators
   WHERE event_id = v_req.event_id AND user_id = v_req.requester_user_id
   FOR UPDATE;
  -- Captured at once: a later statement resets FOUND.
  v_has_seat := FOUND;
  v_live := v_has_seat AND v_seat.removed_at IS NULL AND v_seat.accepted_at IS NOT NULL;

  -- A person whose access was removed is let back in by a host. Refused before anything is written: the ask waits.
  IF v_has_seat AND v_seat.removed_at IS NOT NULL AND v_as <> 'host' THEN
    RAISE EXCEPTION 'answer_area_access_request: their access was removed, so a host answers this ask' USING ERRCODE = '42501';
  END IF;

  v_req_coord := public.is_booked_coordinator_for(v_req.event_id, v_req.requester_user_id);

  FOREACH v_area IN ARRAY v_req.requested_areas LOOP
    v_verdict := p_verdicts ->> v_area;
    IF v_verdict IS NULL OR v_verdict NOT IN ('granted', 'declined') THEN
      CONTINUE;
    END IF;
    IF v_verdict = 'granted' AND v_as = 'coordinator'
       AND public.moderator_area_level(v_req.event_id, v_area) IS NULL THEN
      RAISE EXCEPTION 'answer_area_access_request: the coordinator cannot share %, which they do not hold', v_area
        USING ERRCODE = '42501';
    END IF;
    v_decisions := v_decisions || jsonb_build_object(v_area, v_verdict);
    IF v_verdict = 'granted' THEN
      v_granted := v_granted || v_area;
    END IF;
  END LOOP;

  IF v_decisions = '{}'::jsonb THEN
    RAISE EXCEPTION 'answer_area_access_request: choose share or decline for at least one part' USING ERRCODE = '22023';
  END IF;

  IF cardinality(v_granted) > 0 THEN
    IF v_live THEN
      v_perms := COALESCE(v_seat.permissions_json, v_template);
    ELSE
      v_perms := v_template;
    END IF;

    -- Materialise: every area written out at what this seat resolves to today.
    IF v_perms ? 'areas' AND jsonb_typeof(v_perms -> 'areas') = 'object' THEN
      v_areas := v_perms -> 'areas';
    ELSE
      v_areas := '{}'::jsonb;
      FOREACH v_area IN ARRAY ARRAY['guest_list', 'seat_plan', 'schedule', 'vendors', 'invitations', 'mood_board', 'budget', 'payments', 'photos'] LOOP
        v_level := CASE
          WHEN v_area = 'budget'
            THEN CASE WHEN COALESCE((v_perms ->> 'checkout')::boolean, FALSE) THEN 'view' END
          WHEN v_area = 'mood_board' THEN 'view'
          WHEN v_area IN ('guest_list', 'seat_plan', 'schedule', 'vendors', 'invitations')
            THEN CASE WHEN COALESCE((v_perms ->> 'edit_all')::boolean, FALSE) THEN 'edit' ELSE 'view' END
          ELSE NULL
        END;
        v_areas := v_areas || jsonb_build_object(v_area, v_level);
      END LOOP;
    END IF;

    FOREACH v_area IN ARRAY v_granted LOOP
      v_level := CASE
        WHEN v_req_coord AND v_area IN ('guest_list', 'seat_plan', 'schedule', 'vendors', 'mood_board') THEN 'edit'
        ELSE 'view'
      END;
      v_areas := v_areas || jsonb_build_object(v_area, v_level);
    END LOOP;
    v_perms := v_perms || jsonb_build_object('areas', v_areas);

    IF v_has_seat THEN
      UPDATE public.event_moderators
         SET permissions_json = v_perms,
             role_subtype     = CASE WHEN v_live THEN role_subtype ELSE 'wedding_planner_external' END,
             accepted_at      = CASE WHEN v_live THEN accepted_at ELSE now() END,
             removed_at       = NULL,
             removal_reason   = NULL
       WHERE moderator_id = v_seat.moderator_id;
    ELSE
      INSERT INTO public.event_moderators
        (event_id, user_id, role_subtype, permissions_json, invited_by_user_id, accepted_at)
      VALUES
        (v_req.event_id, v_req.requester_user_id, 'wedding_planner_external', v_perms, v_uid, now());
    END IF;
  END IF;

  UPDATE public.event_access_requests
     SET status = 'answered',
         decisions = v_decisions,
         decided_by_user_id = v_uid
   WHERE request_id = p_request_id;

  RETURN jsonb_build_object(
    'answered_as', v_as,
    'decisions', v_decisions,
    'asker_is_coordinator', v_req_coord,
    'requester_user_id', v_req.requester_user_id
  );
END;
$function$
;

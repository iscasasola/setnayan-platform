-- A helper's changes follow the access the hosts set.
--
-- 1 · Seven tables get the same RESTRICTIVE refusal the others already carry (20271251336140, 20271288470033,
--     20271302707661): a limited helper writes only in an area the hosts set to Edit for them. The area is the one the
--     app's own gate names for the same change (lib/limited-helper-gate.ts):
--       event hub        event_site_drafts (insert, update; its delete has the refusal) · invitation_widgets
--       no area (hosts)  event_editorial · event_paperwork · event_meaningful_dates · papic_mission_completions ·
--                        editorial_vendor_media
--     Guests and the camera write papic_mission_completions through SECURITY DEFINER functions and the service role,
--     which these policies do not touch. A shop keeps its own rows on editorial_vendor_media.
-- 2 · Ten functions that asked only "is this person on the event" also ask `helper_may_change(event, area)`:
--       photos      wall_retract · wall_unhide · wall_approve_caption · wall_clear_caption · papic_review_vendor_challenge
--       mood board  request_part_finalization · request_part_reopen · cancel_part_finalization_request ·
--                   cancel_part_reopen_request
--       suppliers   acknowledge_handover
--     Their bodies are the live ones with that one check added.
--
-- Hosts, co-hosts, a coordinator, admins and the server are unchanged. Safe to run twice.

CREATE OR REPLACE FUNCTION public.helper_may_change(p_event_id UUID, p_area TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT NOT COALESCE(public.is_limited_helper(p_event_id), FALSE)
      OR COALESCE(public.moderator_area_level(p_event_id, p_area) = 'edit', FALSE);
$$;

COMMENT ON FUNCTION public.helper_may_change(UUID, TEXT) IS
  'False only for a limited helper the hosts did not set to Edit on this area. It is a refusal, never a permission: ask it beside a membership check.';

REVOKE ALL ON FUNCTION public.helper_may_change(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.helper_may_change(UUID, TEXT) TO authenticated, service_role;

DO $$
DECLARE
  r    record;
  v    record;
  cond text;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('event_editorial',           NULL,          true, false),
      ('event_paperwork',           NULL,          true, false),
      ('event_meaningful_dates',    NULL,          true, false),
      ('papic_mission_completions', NULL,          true, false),
      ('editorial_vendor_media',    NULL,          true, true),
      ('invitation_widgets',        'invitations', true, false),
      ('event_site_drafts',         'invitations', false, false)
    ) AS t(t, area, del, shop)
  LOOP
    IF to_regclass('public.' || r.t) IS NULL THEN
      CONTINUE;
    END IF;
    cond := 'NOT public.is_limited_helper(event_id)';
    IF r.area IS NOT NULL THEN
      cond := cond || format(' OR event_id IN (SELECT l.event_id FROM public.current_moderator_area_levels(%L) l WHERE l.level = ''edit'')', r.area);
    END IF;
    IF r.shop THEN
      cond := cond || ' OR vendor_profile_id IN (SELECT public.current_vendor_ids())';
    END IF;
    FOR v IN
      SELECT * FROM (VALUES ('ins', 'INSERT', 'WITH CHECK'), ('upd', 'UPDATE', 'USING'), ('del', 'DELETE', 'USING')) AS c(short, cmd, clause)
       WHERE c.cmd <> 'DELETE' OR r.del
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'lh_ro_' || v.short || '_' || r.t, r.t);
      EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR %s TO authenticated %s (%s)',
        'lh_ro_' || v.short || '_' || r.t, r.t, v.cmd, v.clause, cond);
    END LOOP;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.wall_retract(p_source_table text, p_source_id uuid, p_also_gallery boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event UUID;
BEGIN
  IF p_source_table = 'papic_photos' THEN
    SELECT event_id INTO v_event FROM public.papic_photos WHERE photo_id = p_source_id;
  ELSIF p_source_table = 'papic_guest_captures' THEN
    SELECT event_id INTO v_event FROM public.papic_guest_captures WHERE capture_id = p_source_id;
  ELSE
    RETURN FALSE;
  END IF;
  IF v_event IS NULL THEN RETURN FALSE; END IF;

  IF NOT (public.is_admin() OR EXISTS (
    SELECT 1 FROM public.event_members em
    WHERE em.event_id = v_event AND em.user_id = auth.uid()
      AND em.member_type IN ('couple', 'coordinator')
  )) THEN
    RAISE EXCEPTION 'not authorized to moderate this wall';
  END IF;

  -- A limited helper: only where the hosts set this area to Edit.
  IF NOT public.helper_may_change(v_event, 'photos') THEN
    RAISE EXCEPTION 'not authorized to moderate this wall' USING ERRCODE = '42501';
  END IF;

  IF p_source_table = 'papic_photos' THEN
    UPDATE public.papic_photos
      SET wall_hidden_at = NOW(),
          wall_hidden_by_guest_id = NULL,   -- this hide is the couple's, not a guest's
          hidden_at = CASE WHEN p_also_gallery THEN COALESCE(hidden_at, NOW()) ELSE hidden_at END
      WHERE photo_id = p_source_id;
  ELSE
    UPDATE public.papic_guest_captures
      SET wall_hidden_at = NOW(),
          wall_hidden_by_guest_id = NULL,   -- this hide is the couple's, not a guest's
          hidden_at = CASE WHEN p_also_gallery THEN COALESCE(hidden_at, NOW()) ELSE hidden_at END
      WHERE capture_id = p_source_id;
  END IF;

  UPDATE public.wall_feed SET wall_hidden_at = NOW()
    WHERE source_table = p_source_table AND source_id = p_source_id;
  RETURN TRUE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.wall_unhide(p_source_table text, p_source_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event UUID;
  v_by_guest UUID;
BEGIN
  IF p_source_table = 'papic_photos' THEN
    SELECT event_id, wall_hidden_by_guest_id INTO v_event, v_by_guest
      FROM public.papic_photos WHERE photo_id = p_source_id;
  ELSIF p_source_table = 'papic_guest_captures' THEN
    SELECT event_id, wall_hidden_by_guest_id INTO v_event, v_by_guest
      FROM public.papic_guest_captures WHERE capture_id = p_source_id;
  ELSE
    RETURN FALSE;
  END IF;
  IF v_event IS NULL THEN RETURN FALSE; END IF;

  IF NOT (public.is_admin() OR EXISTS (
    SELECT 1 FROM public.event_members em
    WHERE em.event_id = v_event AND em.user_id = auth.uid()
      AND em.member_type IN ('couple', 'coordinator')
  )) THEN
    RAISE EXCEPTION 'not authorized to moderate this wall';
  END IF;

  -- A limited helper: only where the hosts set this area to Edit.
  IF NOT public.helper_may_change(v_event, 'photos') THEN
    RAISE EXCEPTION 'not authorized to moderate this wall' USING ERRCODE = '42501';
  END IF;

  -- ⚖ THE GUEST'S OWN REMOVAL IS FINAL. Checked AFTER authorisation so the
  -- message a couple sees is about the photograph, not about their access —
  -- they are allowed to moderate this wall; this one photograph is not theirs
  -- to restore. An admin may still act (NPC / abuse), per the note above.
  IF v_by_guest IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'this photograph was taken down by the guest in it, and only she can put it back';
  END IF;

  -- Wall-only un-hide (the durable gallery hidden_at is NOT touched here —
  -- restoring a gallery-hidden photo is a gallery decision, not a wall one).
  IF p_source_table = 'papic_photos' THEN
    UPDATE public.papic_photos
      SET wall_hidden_at = NULL, wall_hidden_by_guest_id = NULL
      WHERE photo_id = p_source_id;
  ELSE
    UPDATE public.papic_guest_captures
      SET wall_hidden_at = NULL, wall_hidden_by_guest_id = NULL
      WHERE capture_id = p_source_id;
  END IF;
  UPDATE public.wall_feed SET wall_hidden_at = NULL
    WHERE source_table = p_source_table AND source_id = p_source_id;
  RETURN TRUE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.wall_approve_caption(p_message_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_msg public.photo_messages%ROWTYPE;
BEGIN
  SELECT * INTO v_msg FROM public.photo_messages WHERE message_id = p_message_id;
  IF v_msg.id IS NULL THEN RETURN FALSE; END IF;

  IF NOT (public.is_admin() OR EXISTS (
    SELECT 1 FROM public.event_members em
    WHERE em.event_id = v_msg.event_id AND em.user_id = auth.uid()
      AND em.member_type IN ('couple','coordinator')
  )) THEN
    RAISE EXCEPTION 'not authorized to moderate kwento';
  END IF;

  -- A limited helper: only where the hosts set this area to Edit.
  IF NOT public.helper_may_change(v_msg.event_id, 'photos') THEN
    RAISE EXCEPTION 'not authorized to moderate kwento' USING ERRCODE = '42501';
  END IF;

  IF v_msg.moderation_state <> 'clean' THEN
    RAISE EXCEPTION 'kwento:not_clean';  -- flagged is NEVER wall-eligible
  END IF;

  UPDATE public.photo_messages SET
    status = CASE WHEN status = 'pending' THEN 'approved' ELSE status END,
    wall_eligible = TRUE,
    hide_from_wall = FALSE,
    reviewed_by_couple_at = NOW(),
    reviewed_by_user_id = auth.uid(),
    updated_at = NOW()
  WHERE id = v_msg.id;

  UPDATE public.wall_feed wf SET
    caption_text = v_msg.body_text,
    caption_message_id = v_msg.message_id
  WHERE wf.source_table = v_msg.source_table AND wf.source_id = v_msg.source_id;

  RETURN TRUE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.wall_clear_caption(p_message_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_msg public.photo_messages%ROWTYPE;
BEGIN
  SELECT * INTO v_msg FROM public.photo_messages WHERE message_id = p_message_id;
  IF v_msg.id IS NULL THEN RETURN FALSE; END IF;

  IF NOT (public.is_admin() OR EXISTS (
    SELECT 1 FROM public.event_members em
    WHERE em.event_id = v_msg.event_id AND em.user_id = auth.uid()
      AND em.member_type IN ('couple','coordinator')
  )) THEN
    RAISE EXCEPTION 'not authorized to moderate kwento';
  END IF;

  -- A limited helper: only where the hosts set this area to Edit.
  IF NOT public.helper_may_change(v_msg.event_id, 'photos') THEN
    RAISE EXCEPTION 'not authorized to moderate kwento' USING ERRCODE = '42501';
  END IF;

  UPDATE public.photo_messages SET
    hide_from_wall = TRUE,
    wall_eligible = FALSE,
    updated_at = NOW()
  WHERE id = v_msg.id;

  UPDATE public.wall_feed wf SET caption_text = NULL, caption_message_id = NULL
    WHERE wf.caption_message_id = v_msg.message_id;

  RETURN TRUE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.request_part_finalization(p_event_id uuid, p_part_id text, p_vendor_id uuid, p_snapshot jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_status TEXT;
  v_ev_event UUID;
  v_id     UUID;
  v_live   TEXT;
BEGIN
  -- Ownership: the caller must be a couple/coordinator on this event, or admin.
  -- DEFINER + granted to authenticated, so this is the whole gate.
  IF NOT EXISTS (
    SELECT 1 FROM public.event_members em
     WHERE em.event_id = p_event_id
       AND em.user_id  = auth.uid()
       AND em.member_type IN ('couple', 'coordinator')
  ) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_your_event' USING ERRCODE = '42501';
  END IF;

  -- A limited helper: only where the hosts set this area to Edit.
  IF NOT public.helper_may_change(p_event_id, 'mood_board') THEN
    RAISE EXCEPTION 'not_your_event' USING ERRCODE = '42501';
  END IF;

  -- 🛑 NO FINALIZE WITHOUT A BOOKED SUPPLIER — ENFORCED HERE, NOT ONLY IN THE UI.
  -- The four CONFIRMED statuses are lib/events.ts's CONFIRMED_VENDOR_STATUSES,
  -- the same four `lockRequestStateOf` calls a real booking. A shortlisted or
  -- merely-contacted shop has agreed to nothing and cannot be asked to agree to
  -- a design; and the booking must belong to THIS event, or a couple could aim
  -- a request at somebody else's supplier.
  SELECT ev.status::TEXT, ev.event_id INTO v_status, v_ev_event
    FROM public.event_vendors ev
   WHERE ev.vendor_id = p_vendor_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_ev_event <> p_event_id THEN
    RAISE EXCEPTION 'booking_not_on_this_event' USING ERRCODE = '42501';
  END IF;
  IF v_status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete') THEN
    RETURN jsonb_build_object('status', 'not_booked', 'current', v_status);
  END IF;

  -- A part with a live handshake is not askable again — the partial unique
  -- index enforces it, but returning the reason beats a 23505 the UI has to
  -- guess at.
  SELECT state INTO v_live
    FROM public.moodboard_part_finalizations
   WHERE event_id = p_event_id AND part_id = p_part_id
     AND state IN ('pending', 'agreed')
   LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('status', 'already', 'current', v_live);
  END IF;

  INSERT INTO public.moodboard_part_finalizations
    (event_id, part_id, vendor_id, state, design_snapshot,
     requested_at, requested_by_user_id)
  VALUES
    (p_event_id, p_part_id, p_vendor_id, 'pending', COALESCE(p_snapshot, '{}'::jsonb),
     NOW(), auth.uid())
  RETURNING finalization_id INTO v_id;

  RETURN jsonb_build_object('status', 'ok', 'finalization_id', v_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.request_part_reopen(p_finalization_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_row  public.moodboard_part_finalizations%ROWTYPE;
  v_rows INTEGER;
BEGIN
  SELECT * INTO v_row
    FROM public.moodboard_part_finalizations
   WHERE finalization_id = p_finalization_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'finalization_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.event_members em
     WHERE em.event_id = v_row.event_id
       AND em.user_id  = auth.uid()
       AND em.member_type IN ('couple', 'coordinator')
  ) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_your_event' USING ERRCODE = '42501';
  END IF;

  -- A limited helper: only where the hosts set this area to Edit.
  IF NOT public.helper_may_change(v_row.event_id, 'mood_board') THEN
    RAISE EXCEPTION 'not_your_event' USING ERRCODE = '42501';
  END IF;

  IF v_row.state <> 'agreed' THEN
    RETURN jsonb_build_object('status', 'not_finalized', 'current', v_row.state);
  END IF;
  IF v_row.reopen_state = 'pending' THEN
    RETURN jsonb_build_object('status', 'already', 'expires_at', v_row.reopen_expires_at);
  END IF;

  -- A fresh round clears the previous round's receipts, so a re-ask after a
  -- decline does not render carrying the last answer. The trigger stamps a
  -- FRESH reopen_expires_at on the transition into pending.
  UPDATE public.moodboard_part_finalizations
     SET reopen_state                = 'pending',
         reopen_requested_at         = NOW(),
         reopen_requested_by_user_id = auth.uid(),
         reopen_answered_at          = NULL,
         reopen_answered_by_user_id  = NULL,
         reopen_decline_reason       = NULL
   WHERE finalization_id = p_finalization_id
     AND state = 'agreed'
     AND (reopen_state IS NULL OR reopen_state <> 'pending');
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RETURN jsonb_build_object('status', 'already');
  END IF;

  RETURN jsonb_build_object('status', 'ok');
END;
$function$;

CREATE OR REPLACE FUNCTION public.cancel_part_finalization_request(p_finalization_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_row  public.moodboard_part_finalizations%ROWTYPE;
  v_rows INTEGER;
BEGIN
  SELECT * INTO v_row
    FROM public.moodboard_part_finalizations
   WHERE finalization_id = p_finalization_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'finalization_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.event_members em
     WHERE em.event_id = v_row.event_id
       AND em.user_id  = auth.uid()
       AND em.member_type IN ('couple', 'coordinator')
  ) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_your_event' USING ERRCODE = '42501';
  END IF;

  -- A limited helper: only where the hosts set this area to Edit.
  IF NOT public.helper_may_change(v_row.event_id, 'mood_board') THEN
    RAISE EXCEPTION 'not_your_event' USING ERRCODE = '42501';
  END IF;

  -- 🛑 A COUPLE MAY WITHDRAW A QUESTION. A COUPLE MAY NOT WITHDRAW AN ANSWER.
  -- If `agreed` could be cancelled here, the counter-handshake would be
  -- decorative: the couple could un-finalize alone and the supplier would be
  -- building against a design that moved without them. Re-opening a finalized
  -- part goes through request_part_reopen and needs the supplier's yes.
  IF v_row.state = 'cancelled' THEN
    RETURN jsonb_build_object('status', 'already', 'cancelled_at', v_row.cancelled_at);
  END IF;
  IF v_row.state <> 'pending' THEN
    RETURN jsonb_build_object('status', 'not_pending', 'current', v_row.state);
  END IF;

  UPDATE public.moodboard_part_finalizations
     SET state = 'cancelled', cancelled_at = NOW()
   WHERE finalization_id = p_finalization_id
     AND state = 'pending';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    SELECT * INTO v_row FROM public.moodboard_part_finalizations
     WHERE finalization_id = p_finalization_id;
    RETURN jsonb_build_object('status', 'already', 'current', v_row.state);
  END IF;

  RETURN jsonb_build_object('status', 'ok', 'cancelled_at', NOW());
END;
$function$;

CREATE OR REPLACE FUNCTION public.cancel_part_reopen_request(p_finalization_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_row  public.moodboard_part_finalizations%ROWTYPE;
  v_rows INTEGER;
BEGIN
  SELECT * INTO v_row
    FROM public.moodboard_part_finalizations
   WHERE finalization_id = p_finalization_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'finalization_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.event_members em
     WHERE em.event_id = v_row.event_id
       AND em.user_id  = auth.uid()
       AND em.member_type IN ('couple', 'coordinator')
  ) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_your_event' USING ERRCODE = '42501';
  END IF;

  -- A limited helper: only where the hosts set this area to Edit.
  IF NOT public.helper_may_change(v_row.event_id, 'mood_board') THEN
    RAISE EXCEPTION 'not_your_event' USING ERRCODE = '42501';
  END IF;

  IF v_row.reopen_state IS DISTINCT FROM 'pending' THEN
    RETURN jsonb_build_object('status', 'not_pending', 'current', v_row.reopen_state);
  END IF;

  UPDATE public.moodboard_part_finalizations
     SET reopen_state       = 'cancelled',
         reopen_answered_at = NOW()
   WHERE finalization_id = p_finalization_id
     AND reopen_state = 'pending';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RETURN jsonb_build_object('status', 'already');
  END IF;

  RETURN jsonb_build_object('status', 'ok');
END;
$function$;

CREATE OR REPLACE FUNCTION public.acknowledge_handover(p_handover_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id        UUID;
  v_event_vendor_id UUID;
  v_status          TEXT;
  v_rows            INTEGER;
BEGIN
  -- FOR UPDATE serializes concurrent acknowledgers (double-click / two tabs):
  -- the second waits, re-reads the now-acked row, and is caught by the
  -- idempotent branch below.
  SELECT event_id, event_vendor_id, status
    INTO v_event_id, v_event_vendor_id, v_status
    FROM public.booking_handovers
   WHERE handover_id = p_handover_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'handover_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Ownership — DEFINER + granted to authenticated, so gate explicitly. Only a
  -- host/couple/coordinator on the event (or admin) may confirm receipt.
  IF v_event_id NOT IN (SELECT public.current_couple_or_coordinator_event_ids())
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_your_event' USING ERRCODE = '42501';
  END IF;

  -- A limited helper: only where the hosts set this area to Edit.
  IF NOT public.helper_may_change(v_event_id, 'vendors') THEN
    RAISE EXCEPTION 'not_your_event' USING ERRCODE = '42501';
  END IF;

  -- IDEMPOTENCY: a re-call on an already-acknowledged row returns gracefully
  -- (the single-winner already won) instead of raising. A 'disputed' row is a
  -- terminal off-path state — surfaced, not silently flipped.
  IF v_status = 'acknowledged' THEN
    RETURN jsonb_build_object(
      'status', 'already', 'handover_id', p_handover_id,
      'event_vendor_id', v_event_vendor_id);
  END IF;
  IF v_status <> 'delivered' THEN
    RETURN jsonb_build_object('status', 'not_ackable', 'current', v_status);
  END IF;

  -- status='delivered' in the WHERE is the single-winner gate (defense in depth
  -- alongside FOR UPDATE) — the transition is atomically single-winner even if
  -- the lock above is ever removed.
  UPDATE public.booking_handovers
     SET status                 = 'acknowledged',
         couple_acknowledged_at = NOW()
   WHERE handover_id = p_handover_id
     AND status = 'delivered';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    -- Lost the race to a concurrent winner between the FOR UPDATE read and the
    -- UPDATE (only possible if the lock is removed) — re-read & report.
    SELECT status INTO v_status
      FROM public.booking_handovers WHERE handover_id = p_handover_id;
    RETURN jsonb_build_object(
      'status', 'already', 'handover_id', p_handover_id,
      'event_vendor_id', v_event_vendor_id, 'current', v_status);
  END IF;

  -- Return the booked event_vendor so the app layer can OPTIONALLY advance
  -- event_vendors.status→'delivered' by REUSING updateVendorStatus (which owns
  -- the review-request emit) — this RPC adds NO duplicate emit and moves no money.
  RETURN jsonb_build_object(
    'status', 'ok', 'handover_id', p_handover_id,
    'event_vendor_id', v_event_vendor_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.papic_review_vendor_challenge(p_mission_id uuid, p_approve boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id UUID;
  v_rows     INTEGER;
BEGIN
  -- Only a PENDING vendor challenge is actionable (source=vendor, approved=false,
  -- still active). FOR UPDATE serializes a double-tap into a single winner.
  SELECT event_id INTO v_event_id
  FROM public.papic_missions
  WHERE mission_id = p_mission_id
    AND source = 'vendor'
    AND approved = false
    AND is_active = true
  FOR UPDATE;
  IF v_event_id IS NULL THEN
    RAISE EXCEPTION 'no pending vendor challenge for this mission';
  END IF;

  -- Couple / coordinator of THIS event only (admin override for support).
  IF NOT (public.is_admin() OR EXISTS (
    SELECT 1 FROM public.event_members em
    WHERE em.event_id = v_event_id
      AND em.user_id = auth.uid()
      AND em.member_type IN ('couple', 'coordinator')
  )) THEN
    RAISE EXCEPTION 'not authorized to review this challenge';
  END IF;

  -- A limited helper: only where the hosts set this area to Edit.
  IF NOT public.helper_may_change(v_event_id, 'photos') THEN
    RAISE EXCEPTION 'not authorized to review this challenge' USING ERRCODE = '42501';
  END IF;

  IF p_approve THEN
    -- Approve → goes live (isMissionLive = is_active AND approved).
    UPDATE public.papic_missions
    SET approved = true, updated_at = NOW()
    WHERE mission_id = p_mission_id
      AND source = 'vendor' AND approved = false AND is_active = true;
  ELSE
    -- Reject → deactivate; it stays approved=false and never shows to guests.
    UPDATE public.papic_missions
    SET is_active = false, updated_at = NOW()
    WHERE mission_id = p_mission_id
      AND source = 'vendor' AND approved = false AND is_active = true;
  END IF;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows > 0;
END;
$function$;

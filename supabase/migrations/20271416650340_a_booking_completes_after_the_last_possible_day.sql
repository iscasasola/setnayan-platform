-- A booking completes thirty days after the last day the event can still be.
--
-- "30 days after the event" is one of the ways a booking counts as completed (the supplier took part, nobody pressed
-- anything). With only a month chosen events.event_date holds the month's first day, so it counted from the 1st. Here it
-- counts from the month's last day, and from the end date of an event of several days: the later of the two, never
-- early, never endless. A chosen day of a one-day event counts as before.
--
-- Changed, one line each (⟵ CHANGED): host_review_booking_is_complete, guest_submit_column, and the write check of
-- vendor_recommendations_couple_insert, which holds the same rule as text.
-- guest_submit_column: a guest can write until the page itself says the day is over, 06:00 at the venue on the morning
-- after the last day. It closed at 08:00 on the day.
--
-- Needs public.last_possible_event_day (20271416117384) and public.papic_chapter_tz.

BEGIN;

-- 1 · The review opens, by the date alone.
CREATE OR REPLACE FUNCTION public.host_review_booking_is_complete(p_event_id UUID, p_vendor_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_event_id IN (SELECT public.current_couple_event_ids())
     AND EXISTS (
       SELECT 1
         FROM public.event_vendors ev
         JOIN public.events e ON e.event_id = ev.event_id
        WHERE ev.event_id = p_event_id
          AND (
            p_vendor_profile_id IN (ev.marketplace_vendor_id, ev.linked_vendor_profile_id)
            OR (
              ev.marketplace_vendor_id IS NULL
              AND ev.linked_vendor_profile_id IS NULL
              AND ev.contact_email IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM public.vendor_profiles vp
                 WHERE vp.vendor_profile_id = p_vendor_profile_id
                   AND lower(vp.contact_email) = lower(ev.contact_email)
              )
              -- ⟵ 20271384371144: a hand-typed row speaks for a shop only when the event has no row WITH that shop.
              AND NOT EXISTS (
                SELECT 1 FROM public.event_vendors ev2
                 WHERE ev2.event_id = p_event_id
                   AND p_vendor_profile_id IN (ev2.marketplace_vendor_id, ev2.linked_vendor_profile_id)
              )
            )
          )
          -- An open non-delivery dispute freezes the gate until it resolves.
          AND ev.completion_status IS DISTINCT FROM 'disputed'
          AND (
            ev.customer_confirmed_received_at IS NOT NULL
            OR ev.completion_status IN ('confirmed', 'auto_confirmed')
            OR ev.status IN ('delivered', 'complete')
            OR (ev.service_marked_complete_at IS NOT NULL
                AND now() >= ev.service_marked_complete_at + interval '7 days')
            -- ⟵ CHANGED: counted from the last day it can still be, or a later end date (GREATEST skips an empty one)
            OR (now() >= (GREATEST(e.event_end_date, public.last_possible_event_day(e.event_date, e.event_date_precision)) + interval '30 days')::timestamptz
                -- ⟵ 20271384371144: for a row with a shop, the date counts once the supplier took part.
                -- ⚠ Keep in step with guard_event_vendor_delivered_needs_the_supplier above.
                AND (
                  (ev.marketplace_vendor_id IS NULL AND ev.linked_vendor_profile_id IS NULL)
                  OR ev.lock_agreed_at IS NOT NULL
                  OR ev.source IN ('vendor_invite', 'vendor_locked_qr', 'reuse_accept')
                  OR EXISTS (SELECT 1 FROM public.booking_handovers bh WHERE bh.event_vendor_id = ev.vendor_id)
                  OR EXISTS (SELECT 1 FROM public.vendor_proposals vpr
                              WHERE vpr.event_id = ev.event_id
                                AND vpr.vendor_profile_id = COALESCE(ev.linked_vendor_profile_id, ev.marketplace_vendor_id)
                                AND vpr.status = 'accepted')
                ))
          )
     );
$$;

-- 2 · A recommendation, by the date alone. The rest of the check is unchanged.
ALTER POLICY vendor_recommendations_couple_insert ON public.vendor_recommendations
  WITH CHECK (
    recommended_by_user_id = (SELECT auth.uid())
    AND event_id IN (SELECT public.current_couple_event_ids())
    AND EXISTS (
      SELECT 1
        FROM public.event_vendors ev
       WHERE ev.event_id = vendor_recommendations.event_id
         AND ev.marketplace_vendor_id = vendor_recommendations.vendor_profile_id
         AND ev.completion_status <> 'disputed'
         AND (
           ev.customer_confirmed_received_at IS NOT NULL
           OR ev.completion_status IN ('confirmed', 'auto_confirmed')
           OR (ev.service_marked_complete_at IS NOT NULL AND now() >= ev.service_marked_complete_at + interval '7 days')
           -- ⟵ CHANGED: the same day as host_review_booking_is_complete
           OR now() >= ((SELECT GREATEST(e.event_end_date, public.last_possible_event_day(e.event_date, e.event_date_precision))
                           FROM public.events e WHERE e.event_id = ev.event_id) + interval '30 days')::timestamptz
           OR ev.status IN ('delivered', 'complete')
         )
    )
  );

-- 3 · Guest columns close when the day is over.
CREATE OR REPLACE FUNCTION public.guest_submit_column(p_guest_id uuid, p_title text, p_body text, p_moderation_state text, p_moderation_labels jsonb DEFAULT NULL::jsonb, p_name_me boolean DEFAULT false)
 RETURNS SETOF guest_columns
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event UUID;
  v_event_date DATE;
  v_existing public.guest_columns%ROWTYPE;
BEGIN
  IF p_moderation_state NOT IN ('clean','flagged') THEN
    RAISE EXCEPTION 'gcol:invalid_state';
  END IF;
  IF p_title IS NULL OR char_length(trim(p_title)) < 1 OR char_length(trim(p_title)) > 60 THEN
    RAISE EXCEPTION 'gcol:invalid_title';
  END IF;
  IF p_body IS NULL OR char_length(trim(p_body)) < 1 OR char_length(trim(p_body)) > 280 THEN
    RAISE EXCEPTION 'gcol:invalid_body';
  END IF;

  SELECT g.event_id INTO v_event FROM public.guests g
    WHERE g.guest_id = p_guest_id AND g.deleted_at IS NULL;
  IF v_event IS NULL THEN RAISE EXCEPTION 'gcol:unknown_guest'; END IF;

  -- Block lever (shared with Kwento — one lever silences a hostile guest's
  -- words everywhere).
  IF EXISTS (
    SELECT 1 FROM public.guest_message_blocks b
    WHERE b.event_id = v_event AND b.guest_id = p_guest_id AND b.revoked_at IS NULL
  ) THEN RAISE EXCEPTION 'gcol:blocked'; END IF;

  -- Editorial-phase cutoff (see header comment). Gates NEW submissions AND
  -- edits — "submissions close" closes the whole authoring path; withdraw
  -- (RA 10173 takedown) and couple moderation stay open.
  SELECT GREATEST(e.event_end_date, public.last_possible_event_day(e.event_date, e.event_date_precision)) INTO v_event_date -- ⟵ CHANGED: or a later end date
    FROM public.events e WHERE e.event_id = v_event;
  IF v_event_date IS NOT NULL
     AND NOW() >= ((v_event_date + 1)::timestamp + TIME '06:00') AT TIME ZONE public.papic_chapter_tz(v_event) THEN -- ⟵ CHANGED: 06:00 at the venue on the morning after
    RAISE EXCEPTION 'gcol:submissions_closed';
  END IF;

  -- Serialize this guest's submissions (upsert + burst are race-safe).
  PERFORM pg_advisory_xact_lock(hashtextextended('gcol:' || p_guest_id::text, 0));

  SELECT * INTO v_existing FROM public.guest_columns c
    WHERE c.event_id = v_event AND c.guest_id = p_guest_id;

  IF v_existing.id IS NULL THEN
    RETURN QUERY
      INSERT INTO public.guest_columns
        (event_id, guest_id, title, body_text,
         status, moderation_state, moderation_labels, consent_captured_at,
         author_named_publicly)
      VALUES
        (v_event, p_guest_id, trim(p_title), trim(p_body),
         'pending', p_moderation_state, p_moderation_labels, NOW(),
         COALESCE(p_name_me, FALSE))
      RETURNING *;
  ELSE
    -- Edit path — EDIT-UNTIL-APPROVED: an approved column is out of the
    -- guest's hands (withdraw first, then this path revives it). Rejected
    -- ("declined — returned to the guest") and user_deleted rows revive
    -- through this same UPDATE — that IS the decline-returns-it loop.
    -- (Deviation from kwento:deleted-is-terminal: a column is the guest's
    -- single slot, so a withdrawn/declined slot must be reusable.)
    IF v_existing.status = 'approved' THEN RAISE EXCEPTION 'gcol:already_published'; END IF;
    IF v_existing.edit_count >= 5 THEN RAISE EXCEPTION 'gcol:edit_limit'; END IF;
    -- Burst guard: one row per guest, so the kwento 3-per-60s row count can't
    -- work here — throttle rapid successive edits on the same row instead.
    IF v_existing.updated_at > NOW() - INTERVAL '20 seconds' THEN
      RAISE EXCEPTION 'gcol:burst';
    END IF;
    RETURN QUERY
      UPDATE public.guest_columns c SET
        title = trim(p_title),
        body_text = trim(p_body),
        status = 'pending',
        moderation_state = p_moderation_state,
        moderation_labels = p_moderation_labels,
        author_named_publicly = COALESCE(p_name_me, FALSE),
        decline_note = NULL,
        edited_at = NOW(),
        edit_count = c.edit_count + 1,
        reviewed_at = NULL,
        reviewed_by_user_id = NULL,
        user_deleted_at = NULL,
        updated_at = NOW()
      WHERE c.id = v_existing.id
      RETURNING *;
  END IF;
END;
$function$;

COMMIT;

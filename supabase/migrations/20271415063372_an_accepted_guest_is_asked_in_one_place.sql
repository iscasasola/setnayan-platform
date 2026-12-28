-- Who is on the guest list is asked the same way in the database as in the app: a live guest who has been accepted
-- (`guests.entry_source` other than 'self_added_unlisted'; the app's `REQUEST_ENTRY_SOURCE`, lib/guests.ts).
--
-- Each function below is its newest definition with that one condition added, and nothing else changed:
--   incoming_requests_for_me   20271346481550   (answer_incoming_request reads through it, when it lists and when it writes)
--   current_user_guest_ids     20260513040000
--   papic_chapter_viewer_sees  20271344065097
--   papic_chapter_person_in    20271301555513
--   chat_group_person_kind     20271404008570
-- CREATE OR REPLACE keeps each function's owner and grants. No table, column, row or policy changes.
-- `finalize_guest_claim` is called by the server only: its grants say so by name.
-- Idempotent.

CREATE OR REPLACE FUNCTION public.incoming_requests_for_me()
 RETURNS TABLE(guest_id uuid, event_id uuid, event_name text, event_type text, event_date date, owner_user_id uuid, owner_name text, event_slug text, qr_token text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT g.guest_id, g.event_id, e.display_name::text, e.event_type::text, e.event_date,
         c.uid, u.display_name::text, e.slug::text, g.qr_token::text
  FROM auth.users me
  JOIN public.guests g
    ON lower(btrim(g.email)) = lower(me.email)
    OR g.person_id IN (SELECT p.person_id FROM public.people p WHERE p.claimed_by_user_id = me.id)
  JOIN public.events e ON e.event_id = g.event_id
  CROSS JOIN LATERAL (SELECT public.event_creator_user_id(g.event_id) AS uid) c
  LEFT JOIN public.users u ON u.user_id = c.uid
  WHERE me.id = auth.uid()
    -- 🔒 A CONFIRMED EMAIL, FOR BOTH ROADS. An account's own person is made from its email at sign-up, and a guest
    -- added by email is linked to that person — so without this, signing up with somebody else's (unconfirmed)
    -- address would hand you their invitation through the person road. (Caught by the replay test, 2026-11-14.)
    AND me.email IS NOT NULL
    AND me.email_confirmed_at IS NOT NULL
    AND g.deleted_at IS NULL
    AND g.entry_source <> 'self_added_unlisted'
    AND g.rsvp_status = 'pending'
    AND coalesce(e.archived, false) = false
    AND c.uid IS NOT NULL AND c.uid <> me.id
    AND NOT EXISTS (SELECT 1 FROM public.event_members em
                    WHERE em.event_id = g.event_id AND em.user_id = me.id)
    AND NOT EXISTS (SELECT 1 FROM public.event_members em2
                    WHERE em2.event_id = g.event_id AND em2.guest_id = g.guest_id)
    AND NOT EXISTS (SELECT 1 FROM public.invite_mutes m
                    WHERE m.user_id = me.id AND m.muted_user_id = c.uid)
    AND NOT EXISTS (SELECT 1 FROM public.blocked_users b
                    WHERE b.blocker_user_id = me.id AND b.blocked_user_id = c.uid)
  ORDER BY e.event_date NULLS LAST, g.guest_id;
$function$;

CREATE OR REPLACE FUNCTION public.current_user_guest_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT m.guest_id FROM public.event_members m
  WHERE m.user_id = auth.uid() AND m.guest_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.guests g
                    WHERE g.guest_id = m.guest_id AND g.entry_source = 'self_added_unlisted');
$function$;

CREATE OR REPLACE FUNCTION public.papic_chapter_viewer_sees(p_block_id uuid, p_user_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_event UUID;
  v_who   TEXT;
  v_when  TEXT;
  v_host  BOOLEAN;
  v_done  BOOLEAN;
  v_guest UUID;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT b.event_id, b.photo_who, b.photo_when INTO v_event, v_who, v_when
    FROM public.event_schedule_blocks b
   WHERE b.block_id = p_block_id AND b.parent_block_id IS NULL;
  IF v_event IS NULL THEN
    RETURN NULL;
  END IF;

  v_host := EXISTS (
    SELECT 1 FROM public.event_members em
     WHERE em.event_id = v_event AND em.user_id = p_user_id AND em.member_type = 'couple'
  );
  v_done := public.papic_event_is_done(v_event);

  -- Ruled 1 Nov: once the event is done, the hosts see every chapter.
  IF v_host AND v_done THEN
    RETURN 'all';
  END IF;
  -- 🎁 THE COUPLE'S SURPRISE (owner 2026-11-13, DECISION_LOG "POST EVENT = A STORY (ONE SCENE PER SCREEN) — SIX CALLS
  -- SETTLED" (6)): until Post Event opens, the couple sees NO chapter's photos — whatever its When and Who — unless
  -- they switched "Peek now" on (`events.chapters_peek`). Their own shots stay theirs (`papic_chapter_capture_visible`
  -- answers those first, per photo). Guests are untouched: nothing reaches them until the couple presses Share it.
  IF v_host AND NOT COALESCE((SELECT e.chapters_peek FROM public.events e WHERE e.event_id = v_event), FALSE) THEN
    RETURN NULL;
  END IF;
  -- When: "only once the event is done" holds for everybody — the hosts included (*"Bride and groom do not see until
  -- post event"*). 🎁 …except a host who reached this line: they switched "Peek now" on, which is exactly the choice
  -- to see the chapters early (owner 2026-11-13 (6)).
  IF v_when = 'after_event' AND NOT v_done AND NOT v_host THEN
    RETURN NULL;
  END IF;

  -- A guest of this event (live on its guest list).
  SELECT em.guest_id INTO v_guest
    FROM public.event_members em
    JOIN public.guests g ON g.guest_id = em.guest_id AND g.event_id = v_event AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted'
   WHERE em.event_id = v_event AND em.user_id = p_user_id
   LIMIT 1;

  IF v_who = 'everybody' THEN
    -- Ruled 1 Nov: Everybody = the whole guest list (and the hosts, and the chapter's own people).
    IF v_host OR v_guest IS NOT NULL OR public.papic_chapter_person_in(p_block_id, v_guest, p_user_id, FALSE) THEN
      RETURN 'all';
    END IF;
    RETURN NULL;
  END IF;
  IF v_who = 'tagged' THEN
    -- Only people tagged: each sees the photos they are in — nobody else's, whoever they are.
    IF v_host OR v_guest IS NOT NULL THEN
      RETURN 'tagged';
    END IF;
    RETURN NULL;
  END IF;
  -- People in this chapter. 🔒 A face tag never overrides it: it is not asked here at all.
  IF public.papic_chapter_person_in(p_block_id, v_guest, p_user_id, FALSE) THEN
    RETURN 'all';
  END IF;
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.papic_chapter_person_in(p_block_id uuid, p_guest_id uuid, p_user_id uuid, p_one_by_one boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_event   UUID;
  v_vendors UUID[];
  v_guest   UUID := p_guest_id;
  v_role    TEXT;
BEGIN
  SELECT b.event_id, b.responsible_vendor_ids INTO v_event, v_vendors
    FROM public.event_schedule_blocks b
   WHERE b.block_id = p_block_id AND b.parent_block_id IS NULL;
  IF v_event IS NULL THEN
    RETURN FALSE;
  END IF;

  -- A signed-in person who is a guest of this event speaks for that guest.
  IF v_guest IS NULL AND p_user_id IS NOT NULL THEN
    SELECT em.guest_id INTO v_guest
      FROM public.event_members em
     WHERE em.event_id = v_event AND em.user_id = p_user_id AND em.guest_id IS NOT NULL
     LIMIT 1;
  END IF;
  -- A guest of ANOTHER event (or removed from this one) is nobody here.
  IF v_guest IS NOT NULL THEN
    SELECT g.role INTO v_role FROM public.guests g
     WHERE g.guest_id = v_guest AND g.event_id = v_event AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted';
    IF NOT FOUND THEN
      v_guest := NULL;
    END IF;
  END IF;

  -- Named on a task of the chapter or of one of its moments.
  IF EXISTS (
    SELECT 1
      FROM public.event_schedule_tasks t
      JOIN public.event_schedule_blocks b ON b.block_id = t.block_id
     WHERE (b.block_id = p_block_id OR b.parent_block_id = p_block_id)
       AND (
         -- one by one: the person …
         (v_guest IS NOT NULL AND t.guest_id = v_guest)
         -- … or the booked supplier they work for
         OR (p_user_id IS NOT NULL AND t.vendor_id IN (
               SELECT ev.vendor_id FROM public.event_vendors ev
                WHERE ev.event_id = v_event
                  AND ev.marketplace_vendor_id IN (
                    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = p_user_id
                    UNION
                    SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = p_user_id
                  )))
         -- People in this chapter also counts a group they are in, and their role.
         OR (NOT p_one_by_one AND v_guest IS NOT NULL AND (
               t.group_id IN (SELECT m.group_id FROM public.guest_group_memberships m WHERE m.guest_id = v_guest)
               OR (t.role IS NOT NULL AND v_role IS NOT NULL AND lower(btrim(t.role)) = lower(btrim(v_role)))
             ))
       )
  ) THEN
    RETURN TRUE;
  END IF;

  -- The chapter's own supplier tags (responsible_vendor_ids) — a supplier on the chapter is one by one.
  IF p_user_id IS NOT NULL AND COALESCE(array_length(v_vendors, 1), 0) > 0 AND EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE ev.event_id = v_event AND ev.vendor_id = ANY (v_vendors)
       AND ev.marketplace_vendor_id IN (
         SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = p_user_id
         UNION
         SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = p_user_id
       )
  ) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_group_person_kind(p_event_id uuid, p_user_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN p_user_id IS NULL OR p_event_id IS NULL THEN NULL
    WHEN EXISTS (SELECT 1 FROM public.event_members em
                  WHERE em.event_id = p_event_id AND em.user_id = p_user_id
                    AND em.member_type = 'couple') THEN 'host'
    WHEN EXISTS (SELECT 1 FROM public.event_members em
                  WHERE em.event_id = p_event_id AND em.user_id = p_user_id
                    AND em.member_type = 'coordinator')
     -- Switched off as a whole: a coordinator who is also a booked shop, or a guest, is that and no more.
     AND NOT public.seat_is_switched_off(p_event_id, p_user_id)
      THEN CASE WHEN public.seat_is_a_suppliers(p_event_id, p_user_id) THEN 'supplier' ELSE 'coordinator' END
    WHEN EXISTS (SELECT 1 FROM public.chat_threads t
                   JOIN public.vendor_profiles vp ON vp.vendor_profile_id = t.vendor_profile_id
                  WHERE t.event_id = p_event_id AND t.kind = 'supplier'
                    AND vp.user_id = p_user_id)
      OR EXISTS (SELECT 1 FROM public.chat_threads t
                   JOIN public.vendor_team_members tm ON tm.vendor_profile_id = t.vendor_profile_id
                  WHERE t.event_id = p_event_id AND t.kind = 'supplier'
                    AND tm.user_id = p_user_id AND tm.deactivated_at IS NULL) THEN 'supplier'
    WHEN EXISTS (SELECT 1 FROM public.event_members em
                   JOIN public.guests g ON g.guest_id = em.guest_id
                  WHERE em.event_id = p_event_id AND em.user_id = p_user_id
                    AND em.member_type = 'guest'
                    AND g.event_id = p_event_id AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted') THEN 'guest'
    ELSE NULL
  END;
$function$;

REVOKE ALL ON FUNCTION public.finalize_guest_claim(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_guest_claim(uuid, uuid, uuid) TO service_role;

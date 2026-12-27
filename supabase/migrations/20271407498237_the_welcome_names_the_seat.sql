-- the_welcome_names_the_seat
-- The welcome says which seat it is: co-host, coordinator, helper, or a booked supplier's access. Only the words change.

-- `%s` stands for "Ana's Maria & Juan wedding".
CREATE OR REPLACE FUNCTION public.seat_welcome_words(p_role text, p_permissions jsonb, p_supplier boolean)
RETURNS TABLE(title text, body text)
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE
      WHEN public.seat_is_full_cohost(p_role) THEN 'You are now a co-host for %s event.'
      WHEN COALESCE(p_supplier, FALSE) THEN 'You can now open parts of %s event.'
      WHEN p_role = 'wedding_planner_external' THEN 'You are now a coordinator for %s event.'
      ELSE 'You are now a limited helper for %s event.'
    END,
    CASE
      WHEN public.seat_is_full_cohost(p_role)
        THEN 'You have access to the following: the guest list, seat plan, budget and payments, suppliers, schedule, the Event Hub, and adding or removing co-hosts — the same as the person who created it.'
      -- A helper who may look at the plan and change none of it.
      WHEN p_role IN ('viewer', 'family_helper') AND NOT COALESCE(p_supplier, FALSE)
           AND NOT EXISTS (SELECT 1 FROM jsonb_each_text(a.areas) x WHERE x.value = 'edit')
           AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['guest_list', 'seat_plan', 'budget', 'vendors', 'schedule']) part
                            WHERE a.areas ->> part IS DISTINCT FROM 'view')
        THEN 'You can follow the progress: the guest list, seat plan, budget, suppliers and schedule. You can view everything, but you can''t edit or change anything.'
      ELSE 'The hosts choose what you can see and change. To see it, open Event settings, then Your access.'
    END
  FROM (SELECT CASE WHEN jsonb_typeof(p_permissions -> 'areas') = 'object' THEN p_permissions -> 'areas' ELSE '{}'::jsonb END AS areas) a;
$function$;
REVOKE ALL ON FUNCTION public.seat_welcome_words(text, jsonb, boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.activate_guest_seats(p_guest_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event uuid;
  v_attending boolean;
  v_uid uuid;
  r record;
  v_owner text;
  v_event_name text;
  v_event_type text;
  v_words record;
  v_old record;
  v_again boolean;
BEGIN
  SELECT g.event_id, (g.rsvp_status = 'attending')
    INTO v_event, v_attending
  FROM public.guests g WHERE g.guest_id = p_guest_id;
  IF NOT FOUND OR NOT v_attending THEN
    RETURN;  -- "they must accept attending the event first"
  END IF;

  SELECT em.user_id INTO v_uid
  FROM public.event_members em
  WHERE em.event_id = v_event AND em.guest_id = p_guest_id AND em.user_id IS NOT NULL
  LIMIT 1;
  IF v_uid IS NULL THEN
    RETURN;  -- attending but no account linked yet: not joined
  END IF;

  FOR r IN
    SELECT m.moderator_id, m.event_id, m.role_subtype, m.invited_by_user_id,
           m.permissions_json, m.invitation_email, m.invitation_sent_at, m.display_label,
           GREATEST(m.created_at, m.hosts_changed_at) AS given_at
    FROM public.event_moderators m
    -- ⚠ "Waiting" = NO ACCOUNT ON THE SEAT YET, never "accepted_at IS NULL":
    -- event_moderators.accepted_at is DEFAULT now(), so a seat inserted
    -- without naming it is stamped accepted with nobody in it (measured on
    -- prod 2026-09-28 — the first dry run of this flow skipped every seat).
    WHERE m.guest_id = p_guest_id
      AND m.user_id IS NULL
      AND m.removed_at IS NULL
  LOOP
    -- One seat per person per event (UNIQUE event_id, user_id): a person who
    -- already holds one (the creator's own seat) keeps it; this stays pending.
    SELECT x.moderator_id, x.removed_at, x.role_subtype,
           COALESCE(x.invitation_sent_at, x.created_at) AS given_at INTO v_old
    FROM public.event_moderators x
    WHERE x.event_id = r.event_id AND x.user_id = v_uid
      AND x.moderator_id <> r.moderator_id
    FOR UPDATE;
    v_again := FOUND;
    -- A seat that was taken away opens again only when the hosts gave this one after that. A helper's seat that is live
    -- becomes the co-host seat the hosts gave after it. Any other live seat is kept, and this one stays pending.
    CONTINUE WHEN v_again AND CASE
      WHEN v_old.removed_at IS NOT NULL THEN v_old.removed_at >= r.given_at
      ELSE NOT (public.seat_is_full_cohost(r.role_subtype)
                AND v_old.role_subtype IN ('viewer', 'family_helper')
                AND v_old.given_at < r.given_at)
    END;

    IF v_again THEN
      -- The person's own row opens again with what this seat gives, and nothing from before.
      UPDATE public.event_moderators SET guest_id = NULL WHERE moderator_id = r.moderator_id;
      UPDATE public.event_moderators
      SET removed_at = now(), removal_reason = 'accepted_on_their_earlier_seat', invitation_token = NULL, updated_at = now()
      WHERE moderator_id = r.moderator_id;
      UPDATE public.event_moderators
      SET guest_id = p_guest_id, role_subtype = r.role_subtype, permissions_json = r.permissions_json,
          display_label = r.display_label, invited_by_user_id = r.invited_by_user_id,
          invitation_email = r.invitation_email, invitation_sent_at = r.invitation_sent_at,
          invitation_token = NULL, invitation_expires_at = NULL, opened_by_event_vendor_id = NULL,
          accepted_at = now(), removed_at = NULL, removal_reason = NULL, updated_at = now()
      WHERE moderator_id = v_old.moderator_id;
    ELSE
      UPDATE public.event_moderators
      SET user_id = v_uid,
          accepted_at = now(),
          invitation_token = NULL,
          updated_at = now()
      WHERE moderator_id = r.moderator_id;
    END IF;

    -- "You are now a co-host for {user name}'s {event name} {event type} event."
    -- {user name} = the event's creator; the inviter if the creator has no name.
    SELECT e.display_name, replace(e.event_type::text, '_', ' ')
      INTO v_event_name, v_event_type
    FROM public.events e WHERE e.event_id = r.event_id;
    SELECT u.display_name INTO v_owner
    FROM public.event_members em JOIN public.users u ON u.user_id = em.user_id
    WHERE em.event_id = r.event_id AND em.member_type = 'couple'
      AND em.joined_via = 'created_event'
    ORDER BY em.id LIMIT 1;
    IF v_owner IS NULL THEN
      SELECT u.display_name INTO v_owner FROM public.users u
      WHERE u.user_id = r.invited_by_user_id;
    END IF;
    SELECT w.title, w.body INTO v_words
    FROM public.seat_welcome_words(r.role_subtype, r.permissions_json, public.seat_is_a_suppliers(r.event_id, v_uid)) w;

    BEGIN
      INSERT INTO public.notifications (user_id, type, title, body, related_url, event_id)
      VALUES (
        v_uid,
        'cohost_added',
        left(format(v_words.title,
          CASE WHEN v_owner IS NULL THEN '' ELSE v_owner || '''s ' END ||
          trim(coalesce(v_event_name, 'this') || ' ' || coalesce(v_event_type, ''))), 160),
        v_words.body,
        '/dashboard/' || r.event_id::text || '?welcome=cohost',
        r.event_id
      );
    EXCEPTION WHEN OTHERS THEN
      -- The seat is the product; the notice is its announcement. Never let a
      -- failed notice undo a co-host.
      RAISE WARNING 'activate_guest_seats notice (%): %', r.moderator_id, SQLERRM;
    END;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.activate_guest_seats(uuid) FROM PUBLIC, anon, authenticated;

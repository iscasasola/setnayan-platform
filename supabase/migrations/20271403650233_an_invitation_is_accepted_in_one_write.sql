-- an_invitation_is_accepted_in_one_write
-- Accepting an invitation to help with an event is one write: the link must be unused, in date and sent to this
-- account, and the seat it opens gets what the invitation gives. One person has one seat per event, so a person who has
-- been here before gets that seat again. The hosts' latest word wins over an earlier invitation.

-- When the hosts last changed what this seat may do, or took it away. Nothing else writes it.
ALTER TABLE public.event_moderators ADD COLUMN IF NOT EXISTS hosts_changed_at timestamptz;

CREATE OR REPLACE FUNCTION public.event_moderators_stamp_hosts_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  -- A seat opened again for a person is an opening, not a change to it.
  IF OLD.removed_at IS NOT NULL AND NEW.removed_at IS NULL AND NEW.user_id IS NOT NULL THEN RETURN NEW; END IF;
  -- Somebody signed in who is not a host of this event (a coordinator answering a request for a part).
  IF v_uid IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.event_members em
     WHERE em.event_id = NEW.event_id AND em.user_id = v_uid AND em.member_type = 'couple') THEN
    RETURN NEW;
  END IF;
  -- The acceptance below, and a booking that was cancelled, are not the hosts changing the seat.
  IF current_setting('setnayan.accepting_invitation', true) = 'on' THEN RETURN NEW; END IF;
  IF NEW.removed_at IS NOT NULL AND NEW.removal_reason = 'booking_cancelled' THEN RETURN NEW; END IF;
  IF NEW.permissions_json IS DISTINCT FROM OLD.permissions_json
     OR NEW.role_subtype IS DISTINCT FROM OLD.role_subtype
     OR NEW.removed_at IS DISTINCT FROM OLD.removed_at THEN
    NEW.hosts_changed_at := now();
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.event_moderators_stamp_hosts_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS event_moderators_stamp_hosts_change ON public.event_moderators;
CREATE TRIGGER event_moderators_stamp_hosts_change
  BEFORE UPDATE OF permissions_json, role_subtype, removed_at ON public.event_moderators
  FOR EACH ROW EXECUTE FUNCTION public.event_moderators_stamp_hosts_change();

-- accepted · spent (used, declined, withdrawn or unknown) · expired · wrong_account · withdrawn (their seat was removed
-- after this was sent) · already (they hold a seat this does not raise; it is left as it is).
CREATE OR REPLACE FUNCTION public.accept_event_invitation(p_token text, p_user_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_inv  public.event_moderators%ROWTYPE;
  v_seat public.event_moderators%ROWTYPE;
  v_mail text;
BEGIN
  IF p_user_id IS NULL OR length(COALESCE(p_token, '')) < 32 THEN RETURN 'spent'; END IF;
  SELECT * INTO v_inv FROM public.event_moderators WHERE invitation_token = p_token FOR UPDATE;
  IF NOT FOUND OR v_inv.accepted_at IS NOT NULL OR v_inv.removed_at IS NOT NULL OR v_inv.user_id IS NOT NULL THEN
    RETURN 'spent';
  END IF;
  IF v_inv.invitation_expires_at IS NOT NULL AND v_inv.invitation_expires_at < now() THEN RETURN 'expired'; END IF;
  SELECT lower(btrim(u.email)) INTO v_mail FROM auth.users u WHERE u.id = p_user_id;
  IF COALESCE(v_mail, '') = '' OR v_mail IS DISTINCT FROM lower(btrim(v_inv.invitation_email)) THEN
    RETURN 'wrong_account';
  END IF;

  SELECT * INTO v_seat FROM public.event_moderators
   WHERE event_id = v_inv.event_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    UPDATE public.event_moderators
       SET user_id = p_user_id, accepted_at = now(), invitation_token = NULL, updated_at = now()
     WHERE moderator_id = v_inv.moderator_id;
    RETURN 'accepted';
  END IF;

  IF v_seat.removed_at IS NOT NULL THEN
    IF COALESCE(v_inv.invitation_sent_at, '-infinity') <= v_seat.removed_at THEN RETURN 'withdrawn'; END IF;
  ELSIF v_inv.role_subtype <> 'wedding_planner_external'
     OR NOT (v_seat.role_subtype = 'viewer' OR public.seat_is_a_suppliers(v_inv.event_id, p_user_id))
     OR COALESCE(v_inv.invitation_sent_at, '-infinity')
        <= GREATEST(v_seat.accepted_at, v_seat.hosts_changed_at, v_seat.created_at) THEN
    RETURN 'already';
  END IF;

  PERFORM set_config('setnayan.accepting_invitation', 'on', true);
  UPDATE public.event_moderators
     SET removed_at = now(), removal_reason = 'accepted_on_their_earlier_seat', invitation_token = NULL, updated_at = now()
   WHERE moderator_id = v_inv.moderator_id;
  UPDATE public.event_moderators
     SET role_subtype = v_inv.role_subtype, display_label = v_inv.display_label,
         permissions_json = v_inv.permissions_json, invited_by_user_id = v_inv.invited_by_user_id,
         invitation_email = v_inv.invitation_email, invitation_sent_at = v_inv.invitation_sent_at,
         invitation_expires_at = v_inv.invitation_expires_at,
         opened_by_event_vendor_id = v_inv.opened_by_event_vendor_id,
         accepted_at = now(), removed_at = NULL, removal_reason = NULL, updated_at = now()
   WHERE moderator_id = v_seat.moderator_id;
  PERFORM set_config('setnayan.accepting_invitation', '', true);
  -- The hosts' recorded consent follows the seat it was given for.
  UPDATE public.coordinator_access_consents SET moderator_id = v_seat.moderator_id
   WHERE event_id = v_inv.event_id AND moderator_id = v_inv.moderator_id;
  RETURN 'accepted';
END;
$$;
REVOKE ALL ON FUNCTION public.accept_event_invitation(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_event_invitation(text, uuid) TO service_role;

-- A person given a seat from the guest list, who held one here before that was taken away, gets that row again. A live
-- helper the hosts then pick as co-host becomes one.
-- The rest of the function is as it was (20271251336140).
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
  v_full boolean;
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
    v_full := public.seat_is_full_cohost(r.role_subtype);

    BEGIN
      INSERT INTO public.notifications (user_id, type, title, body, related_url, event_id)
      VALUES (
        v_uid,
        'cohost_added',
        left(format('You are now a %s for %s%s event.',
          CASE WHEN v_full THEN 'co-host' ELSE 'limited helper' END,
          CASE WHEN v_owner IS NULL THEN '' ELSE v_owner || '''s ' END,
          trim(coalesce(v_event_name, 'this') || ' ' || coalesce(v_event_type, ''))), 160),
        CASE WHEN v_full
          THEN 'You have access to the following: the guest list, seat plan, budget and payments, suppliers, schedule, the Event Hub, and adding or removing co-hosts — the same as the person who created it.'
          ELSE 'You can follow the progress: the guest list, seat plan, budget, suppliers and schedule. You can view everything, but you can''t edit or change anything.'
        END,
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

-- A waiting seat is looked at again when the hosts change it from helper to co-host.
DROP TRIGGER IF EXISTS activate_seats_on_seat ON public.event_moderators;
CREATE TRIGGER activate_seats_on_seat
  AFTER INSERT OR UPDATE OF guest_id, removed_at, role_subtype ON public.event_moderators
  FOR EACH ROW EXECUTE FUNCTION public.activate_seats_on_seat();

-- The Hub's draft follows the Hub, as its blocks do.
DROP POLICY IF EXISTS pt_read_event_site_drafts ON public.event_site_drafts;
CREATE POLICY pt_read_event_site_drafts ON public.event_site_drafts
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('invitations')));

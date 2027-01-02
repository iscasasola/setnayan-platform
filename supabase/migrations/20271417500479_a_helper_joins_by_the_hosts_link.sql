-- a_helper_joins_by_the_hosts_link
-- A guest the hosts picked as Limited helper joins by a link the hosts send themselves: one person, one use, until it runs
-- out. Nothing else about accepting an invitation changes. The link never changes what the seat may do, and it never
-- touches the guest's card or reply.

-- A waiting link ends when the hosts change the pick, take it away or move the seat to another guest.
CREATE OR REPLACE FUNCTION public.a_helper_link_ends_with_the_pick()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  NEW.invitation_token := NULL;
  NEW.invitation_expires_at := NULL;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.a_helper_link_ends_with_the_pick() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_helper_link_ends_with_the_pick ON public.event_moderators;
CREATE TRIGGER a_helper_link_ends_with_the_pick
  BEFORE UPDATE OF role_subtype, removed_at, guest_id ON public.event_moderators
  FOR EACH ROW
  WHEN (OLD.guest_id IS NOT NULL AND OLD.user_id IS NULL AND NEW.invitation_token IS NOT NULL
        AND (NEW.role_subtype IS DISTINCT FROM OLD.role_subtype
             OR NEW.removed_at IS DISTINCT FROM OLD.removed_at
             OR NEW.guest_id IS DISTINCT FROM OLD.guest_id))
  EXECUTE FUNCTION public.a_helper_link_ends_with_the_pick();

-- accepted · spent (used, declined, withdrawn or unknown) · expired · wrong_account · withdrawn (their seat was removed
-- after this was sent) · already (they are on this event) · someone_else (a helper's link, and this account is not that guest).
CREATE OR REPLACE FUNCTION public.accept_event_invitation(p_token text, p_user_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_inv    public.event_moderators%ROWTYPE;
  v_seat   public.event_moderators%ROWTYPE;
  v_mail   text;
  v_guest  uuid;
  v_kind   public.member_type;
  v_own    uuid;
  v_helper boolean;
BEGIN
  IF p_user_id IS NULL OR length(COALESCE(p_token, '')) < 32 THEN RETURN 'spent'; END IF;
  -- The guest first, then the seat: the order their own yes takes, so the two never open one seat for two accounts.
  SELECT guest_id INTO v_guest FROM public.event_moderators WHERE invitation_token = p_token;
  IF v_guest IS NOT NULL THEN
    PERFORM 1 FROM public.guests WHERE guest_id = v_guest AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RETURN 'spent'; END IF;
  END IF;
  SELECT * INTO v_inv FROM public.event_moderators WHERE invitation_token = p_token FOR UPDATE;
  IF NOT FOUND OR v_inv.accepted_at IS NOT NULL OR v_inv.removed_at IS NOT NULL OR v_inv.user_id IS NOT NULL THEN
    RETURN 'spent';
  END IF;
  IF v_inv.guest_id IS DISTINCT FROM v_guest THEN RETURN 'spent'; END IF;
  -- Decided from the seat as it stands now: a limited helper's, and a guest's.
  v_helper := v_inv.guest_id IS NOT NULL AND v_inv.role_subtype = 'viewer';
  IF v_inv.guest_id IS NOT NULL AND NOT v_helper THEN RETURN 'spent'; END IF;
  IF v_helper AND v_inv.invitation_expires_at IS NULL THEN RETURN 'expired'; END IF;
  IF v_inv.invitation_expires_at IS NOT NULL AND v_inv.invitation_expires_at < now() THEN RETURN 'expired'; END IF;
  SELECT lower(btrim(u.email)) INTO v_mail FROM auth.users u WHERE u.id = p_user_id;
  IF COALESCE(v_mail, '') = '' THEN RETURN 'wrong_account'; END IF;
  IF v_helper THEN
    -- The hosts read who took it, so it has to be an account with an email of its own.
    PERFORM 1 FROM auth.users u WHERE u.id = p_user_id AND u.email_confirmed_at IS NOT NULL AND v_mail NOT LIKE '%@anon.setnayan.local';
    IF NOT FOUND THEN RETURN 'wrong_account'; END IF;
    SELECT em.member_type, em.guest_id INTO v_kind, v_own
      FROM public.event_members em WHERE em.event_id = v_inv.event_id AND em.user_id = p_user_id;
    IF COALESCE(v_kind::text, 'guest') <> 'guest'
       OR EXISTS (SELECT 1
                    FROM (SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = p_user_id
                          UNION ALL
                          SELECT tm.vendor_profile_id FROM public.vendor_team_members tm
                           WHERE tm.user_id = p_user_id AND tm.deactivated_at IS NULL) mine
                   WHERE public.crew_shop_is_booked(mine.vendor_profile_id, v_inv.event_id)) THEN
      RETURN 'already';
    END IF;
    -- A guest who saved their invitation to an account: only that account. An account that is another guest: not this link.
    IF v_own IS DISTINCT FROM v_inv.guest_id
       AND (v_own IS NOT NULL
            OR EXISTS (SELECT 1 FROM public.event_members em
                        WHERE em.event_id = v_inv.event_id AND em.guest_id = v_inv.guest_id AND em.user_id <> p_user_id)) THEN
      RETURN 'someone_else';
    END IF;
  ELSIF v_mail IS DISTINCT FROM lower(btrim(v_inv.invitation_email)) THEN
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
  -- One live seat a guest: the waiting row lets go of the guest before the person's own row takes it.
  IF v_helper THEN
    UPDATE public.event_moderators SET guest_id = NULL WHERE moderator_id = v_inv.moderator_id;
  END IF;
  UPDATE public.event_moderators
     SET removed_at = now(), removal_reason = 'accepted_on_their_earlier_seat', invitation_token = NULL, updated_at = now()
   WHERE moderator_id = v_inv.moderator_id;
  UPDATE public.event_moderators
     SET role_subtype = v_inv.role_subtype, display_label = v_inv.display_label,
         permissions_json = v_inv.permissions_json, invited_by_user_id = v_inv.invited_by_user_id,
         invitation_email = v_inv.invitation_email, invitation_sent_at = v_inv.invitation_sent_at,
         invitation_expires_at = v_inv.invitation_expires_at,
         opened_by_event_vendor_id = v_inv.opened_by_event_vendor_id,
         guest_id = CASE WHEN v_helper THEN v_inv.guest_id ELSE guest_id END,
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

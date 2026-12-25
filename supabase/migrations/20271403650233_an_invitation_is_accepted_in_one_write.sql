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
  -- A seat opened again is an opening, not a change to it.
  IF OLD.removed_at IS NOT NULL AND NEW.removed_at IS NULL THEN RETURN NEW; END IF;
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

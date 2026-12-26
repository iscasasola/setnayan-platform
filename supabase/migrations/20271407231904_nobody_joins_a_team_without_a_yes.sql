-- NOBODY JOINS A SHOP'S TEAM WITHOUT THEIR OWN YES.
--
-- A shop asks by email. The person opens the invite, signed in with that email, and says yes or no. Until the yes there
-- is no seat, so a waiting invite sees nothing of the shop. People already on a team stay as they are.
--
--   * The invites have their OWN table. No browser reads or writes it; the server does, through the functions below.
--   * One waiting invite per shop and email. A second one updates it.
--   * An invite ends when it is answered, taken back or 14 days old, when the person is removed from the team, and when
--     whoever sent it may no longer give that role.
--   * A seat is no longer written from a browser, and a seat cannot be moved to another person or another shop.

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'shop_team_invite';

CREATE TABLE IF NOT EXISTS public.vendor_team_invites (
  invite_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_profile_id UUID NOT NULL REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  email             TEXT NOT NULL CHECK (email = lower(btrim(email)) AND char_length(email) BETWEEN 3 AND 254),
  duty              TEXT NOT NULL CHECK (duty IN ('shop_manager', 'branch_manager', 'account_manager', 'marketing', 'event_crew', 'helper')),
  -- A branch that is deleted takes its invites with it: a yes never lands at another location than the one shown.
  branch_id         UUID REFERENCES public.vendor_branches(branch_id) ON DELETE CASCADE,
  team_label        TEXT CHECK (char_length(team_label) <= 64),
  status            TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'accepted', 'declined', 'taken_back', 'ended')),
  invited_by        UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sent_at           TIMESTAMPTZ[] NOT NULL DEFAULT ARRAY[NOW()],
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at        TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '14 days',
  answered_at       TIMESTAMPTZ,
  answered_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS vendor_team_invites_one_waiting ON public.vendor_team_invites (vendor_profile_id, email) WHERE status = 'waiting';
CREATE INDEX IF NOT EXISTS vendor_team_invites_sender_idx ON public.vendor_team_invites (invited_by);

ALTER TABLE public.vendor_team_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vendor_team_invites FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.vendor_team_invites TO service_role;

COMMENT ON TABLE public.vendor_team_invites IS
  'A shop asks someone to join its team. Not a seat: nothing reads it as access. Server only, through vendor_team_invite_send, _answer and _take_back. A row is deleted 30 days after the invite ends, by the weekly retention sweep. Migration 20271407231904.';

-- Who may give this role at this place: a Shop Manager, or a Branch Manager for their own branch and the roles below theirs.
CREATE OR REPLACE FUNCTION public.vendor_team_may_give(p_shop UUID, p_user UUID, p_duty TEXT, p_branch_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.vendor_team_members m
     WHERE m.vendor_profile_id = p_shop AND m.user_id = p_user AND m.deactivated_at IS NULL
       AND (m.duty = 'shop_manager'
            OR (m.duty = 'branch_manager' AND p_duty IN ('account_manager', 'event_crew', 'helper')
                AND m.branch_id IS NOT DISTINCT FROM p_branch_id))
  );
$$;

-- One shop's invites and yeses run one after another, so two presses cannot pass the same limit or the same last seat.
CREATE OR REPLACE FUNCTION public.vendor_team_invite_lock(p_shop UUID)
RETURNS VOID
LANGUAGE sql
SET search_path = public
AS $$ SELECT pg_advisory_xact_lock(hashtextextended('vendor_team_invites:' || p_shop::text, 0)); $$;

-- SEND. The answer comes from this shop's own team and this shop's own invites only. Whether the email has an account is
-- never asked here, so the shop's answer cannot depend on it.
CREATE OR REPLACE FUNCTION public.vendor_team_invite_send(
  p_shop UUID, p_user UUID, p_email TEXT, p_duty TEXT, p_branch_id UUID, p_team_label TEXT
)
RETURNS TABLE (result TEXT, invite_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email  TEXT := lower(btrim(COALESCE(p_email, '')));
  v_branch UUID := CASE WHEN p_duty IN ('shop_manager', 'marketing') THEN NULL ELSE p_branch_id END;
  v_id     UUID;
  v_shop_sends  INT;
  v_email_sends INT;
BEGIN
  PERFORM public.vendor_team_invite_lock(p_shop);
  IF NOT public.vendor_team_may_give(p_shop, p_user, p_duty, v_branch) THEN
    RETURN QUERY SELECT 'not_allowed'::text, NULL::uuid; RETURN;
  END IF;
  IF v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' OR char_length(v_email) > 254 THEN
    RETURN QUERY SELECT 'bad_email'::text, NULL::uuid; RETURN;
  END IF;
  IF v_branch IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.vendor_branches b WHERE b.branch_id = v_branch AND b.parent_vendor_profile_id = p_shop
  ) THEN
    RETURN QUERY SELECT 'bad_branch'::text, NULL::uuid; RETURN;
  END IF;

  -- Housekeeping for this shop: an old waiting invite ends, and an ended one is forgotten after 30 days.
  UPDATE public.vendor_team_invites i SET status = 'ended', answered_at = i.expires_at
   WHERE i.vendor_profile_id = p_shop AND i.status = 'waiting' AND i.expires_at <= NOW();
  DELETE FROM public.vendor_team_invites i
   WHERE i.vendor_profile_id = p_shop AND i.status <> 'waiting' AND i.answered_at < NOW() - INTERVAL '30 days';

  IF EXISTS (
    SELECT 1 FROM public.vendor_team_members m JOIN public.users u ON u.user_id = m.user_id
     WHERE m.vendor_profile_id = p_shop AND lower(u.email) = v_email
  ) THEN
    RETURN QUERY SELECT 'already_on_team'::text, NULL::uuid; RETURN;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.vendor_team_invites i
     WHERE i.vendor_profile_id = p_shop AND i.email = v_email AND i.status = 'declined'
  ) THEN
    RETURN QUERY SELECT 'said_no'::text, NULL::uuid; RETURN;
  END IF;

  SELECT count(*), count(*) FILTER (WHERE i.email = v_email) INTO v_shop_sends, v_email_sends
    FROM public.vendor_team_invites i, unnest(i.sent_at) AS s(at)
   WHERE i.vendor_profile_id = p_shop AND s.at > NOW() - INTERVAL '24 hours';
  IF v_email_sends >= 3 THEN
    RETURN QUERY SELECT 'email_limit'::text, NULL::uuid; RETURN;
  END IF;
  IF v_shop_sends >= 20 THEN
    RETURN QUERY SELECT 'shop_limit'::text, NULL::uuid; RETURN;
  END IF;

  UPDATE public.vendor_team_invites i
     SET duty = p_duty, branch_id = v_branch, team_label = NULLIF(btrim(p_team_label), ''), invited_by = p_user,
         expires_at = NOW() + INTERVAL '14 days',
         sent_at = ARRAY(SELECT t FROM unnest(i.sent_at) t WHERE t > NOW() - INTERVAL '24 hours') || clock_timestamp()
   WHERE i.vendor_profile_id = p_shop AND i.email = v_email AND i.status = 'waiting'
   RETURNING i.invite_id INTO v_id;
  IF v_id IS NULL THEN
    INSERT INTO public.vendor_team_invites (vendor_profile_id, email, duty, branch_id, team_label, invited_by)
    VALUES (p_shop, v_email, p_duty, v_branch, NULLIF(btrim(p_team_label), ''), p_user)
    RETURNING vendor_team_invites.invite_id INTO v_id;
  END IF;
  RETURN QUERY SELECT 'sent'::text, v_id;
END;
$$;

-- FORGET. Thirty days after an invite was answered, taken back or ran out, the row goes, and the email address with it.
-- The weekly retention sweep runs it for every shop (lib/retention-sweep.ts); sending does the same for its own shop.
CREATE OR REPLACE FUNCTION public.vendor_team_invites_forget_old()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_gone INTEGER;
BEGIN
  DELETE FROM public.vendor_team_invites i WHERE COALESCE(i.answered_at, i.expires_at) < NOW() - INTERVAL '30 days';
  GET DIAGNOSTICS v_gone = ROW_COUNT;
  RETURN v_gone;
END;
$$;

-- TAKE BACK. The link stops working at once.
CREATE OR REPLACE FUNCTION public.vendor_team_invite_take_back(p_shop UUID, p_user UUID, p_invite_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_row public.vendor_team_invites%ROWTYPE;
BEGIN
  PERFORM public.vendor_team_invite_lock(p_shop);
  SELECT * INTO v_row FROM public.vendor_team_invites i WHERE i.invite_id = p_invite_id AND i.vendor_profile_id = p_shop FOR UPDATE;
  IF NOT FOUND OR NOT public.vendor_team_may_give(p_shop, p_user, v_row.duty, v_row.branch_id) THEN
    RETURN 'not_found';
  END IF;
  IF v_row.status <> 'waiting' THEN
    RETURN CASE v_row.status WHEN 'accepted' THEN 'joined' ELSE 'over' END;
  END IF;
  UPDATE public.vendor_team_invites i SET status = 'taken_back', answered_at = NOW() WHERE i.invite_id = p_invite_id;
  RETURN 'taken_back';
END;
$$;

-- ANSWER. Only the account that holds the invited email, confirmed, may answer. A yes gives exactly the role and the
-- place that were shown (p_seen_duty, p_seen_branch), and only while the sender may still give it. The seat rule lives in
-- the app; p_members_seen is the team size it counted, and a different size now means "count again".
CREATE OR REPLACE FUNCTION public.vendor_team_invite_answer(
  p_invite_id UUID, p_user UUID, p_yes BOOLEAN, p_seen_duty TEXT, p_seen_branch UUID, p_members_seen INT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row   public.vendor_team_invites%ROWTYPE;
  v_shop  UUID;
  v_email TEXT;
  v_confirmed TIMESTAMPTZ;
BEGIN
  SELECT i.vendor_profile_id INTO v_shop FROM public.vendor_team_invites i WHERE i.invite_id = p_invite_id;
  IF v_shop IS NULL THEN RETURN 'over'; END IF;
  PERFORM public.vendor_team_invite_lock(v_shop);
  SELECT * INTO v_row FROM public.vendor_team_invites i WHERE i.invite_id = p_invite_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 'over'; END IF;

  SELECT lower(u.email), u.email_confirmed_at INTO v_email, v_confirmed FROM auth.users u WHERE u.id = p_user;
  IF v_email IS DISTINCT FROM v_row.email THEN RETURN 'other_account'; END IF;
  IF v_confirmed IS NULL THEN RETURN 'unconfirmed'; END IF;

  IF v_row.status = 'accepted' AND v_row.answered_by = p_user THEN
    RETURN CASE WHEN EXISTS (
      SELECT 1 FROM public.vendor_team_members m WHERE m.vendor_profile_id = v_shop AND m.user_id = p_user
    ) THEN 'already_on_team' ELSE 'over' END;
  END IF;
  IF v_row.status <> 'waiting' OR v_row.expires_at <= NOW() THEN RETURN 'over'; END IF;

  IF NOT COALESCE(p_yes, FALSE) THEN
    UPDATE public.vendor_team_invites i SET status = 'declined', answered_at = NOW(), answered_by = p_user WHERE i.invite_id = p_invite_id;
    RETURN 'declined';
  END IF;

  IF NOT public.vendor_team_may_give(v_shop, v_row.invited_by, v_row.duty, v_row.branch_id) THEN
    UPDATE public.vendor_team_invites i SET status = 'taken_back', answered_at = NOW() WHERE i.invite_id = p_invite_id;
    RETURN 'over';
  END IF;
  IF p_seen_duty IS DISTINCT FROM v_row.duty OR p_seen_branch IS DISTINCT FROM v_row.branch_id THEN RETURN 'changed'; END IF;

  IF EXISTS (SELECT 1 FROM public.vendor_team_members m WHERE m.vendor_profile_id = v_shop AND m.user_id = p_user) THEN
    UPDATE public.vendor_team_invites i SET status = 'accepted', answered_at = NOW(), answered_by = p_user WHERE i.invite_id = p_invite_id;
    RETURN 'already_on_team';
  END IF;
  IF p_members_seen IS DISTINCT FROM (SELECT count(*)::int FROM public.vendor_team_members m WHERE m.vendor_profile_id = v_shop) THEN
    RETURN 'count_again';
  END IF;

  INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty, branch_id, team_label)
  VALUES (v_shop, p_user, public.vendor_duty_rank(v_row.duty), v_row.duty, v_row.branch_id, v_row.team_label);
  UPDATE public.vendor_team_invites i SET status = 'accepted', answered_at = NOW(), answered_by = p_user WHERE i.invite_id = p_invite_id;
  RETURN 'joined';
END;
$$;

REVOKE ALL ON FUNCTION public.vendor_team_may_give(UUID, UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vendor_team_invite_lock(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vendor_team_invite_send(UUID, UUID, TEXT, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vendor_team_invite_take_back(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vendor_team_invite_answer(UUID, UUID, BOOLEAN, TEXT, UUID, INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vendor_team_invites_forget_old() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vendor_team_invites_forget_old() TO service_role;
GRANT EXECUTE ON FUNCTION public.vendor_team_may_give(UUID, UUID, TEXT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.vendor_team_invite_send(UUID, UUID, TEXT, TEXT, UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.vendor_team_invite_take_back(UUID, UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.vendor_team_invite_answer(UUID, UUID, BOOLEAN, TEXT, UUID, INT) TO service_role;

-- A seat that ends or changes takes the invites that lean on it with it: those to that person, and those they sent for a
-- role they may no longer give.
CREATE OR REPLACE FUNCTION public.vendor_team_seat_change_ends_invites()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE public.vendor_team_invites i SET status = 'taken_back', answered_at = NOW()
     WHERE i.vendor_profile_id = OLD.vendor_profile_id AND i.status = 'waiting'
       AND i.email = (SELECT lower(u.email) FROM auth.users u WHERE u.id = OLD.user_id);
  END IF;
  UPDATE public.vendor_team_invites i SET status = 'taken_back', answered_at = NOW()
   WHERE i.vendor_profile_id = OLD.vendor_profile_id AND i.status = 'waiting'
     AND (i.invited_by = OLD.user_id OR i.invited_by IS NULL)
     AND NOT public.vendor_team_may_give(OLD.vendor_profile_id, i.invited_by, i.duty, i.branch_id);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.vendor_team_seat_change_ends_invites() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS vendor_team_seat_change_ends_invites_trg ON public.vendor_team_members;
CREATE TRIGGER vendor_team_seat_change_ends_invites_trg
  AFTER DELETE OR UPDATE OF role, duty, branch_id, deactivated_at ON public.vendor_team_members
  FOR EACH ROW EXECUTE FUNCTION public.vendor_team_seat_change_ends_invites();

-- THE DIRECT WAY IN IS CLOSED. A browser session adds no seat, and changes only what the Team page changes: the role, the
-- branch, the label, the whole-branch keys and the pause. Who may change them is still the row policies' and the triggers'
-- to say (the plan's own pause mark stays the server's: tg_vendor_team_members_plan_pause_is_the_servers).
REVOKE INSERT, UPDATE ON public.vendor_team_members FROM PUBLIC, anon, authenticated;
GRANT UPDATE (role, duty, branch_id, team_label, whole_branch_keys, deactivated_at, paused_by_plan_at, updated_at) ON public.vendor_team_members TO authenticated;

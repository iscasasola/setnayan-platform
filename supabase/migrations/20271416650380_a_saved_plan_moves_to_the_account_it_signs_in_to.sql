-- A SAVED PLAN MOVES TO THE ACCOUNT ITS MAKER SIGNS IN TO.
--
-- A plan can be made before there is an account: it hangs on an account without an email (auth.users.is_anonymous).
-- "Secure my plan" with an email keeps that same account. With Google, Apple or an account the person already has, the
-- sign-in opens a DIFFERENT account and the plan stayed behind, until the 30-day clean-up of unused plans took it.
--
-- One step, one transaction, service role only. The app calls it only for a sign-in started from the plan's own
-- "Secure my plan" page, with the server's own signed note of whose plan it is (lib/carry-my-plan.server.ts).
--
--   p_from  is a plan without an account AT THIS MOMENT: anonymous, no email, nothing proven, not on hold, not deleted,
--           no shop. Else 'plan_not_a_saved_plan'.
--   p_to    is a real account with a proven address, live, not on hold, not one of Setnayan's own.
--           Else 'plan_no_such_account'.
--   money   any order, payment, receipt or grant on either the plan's maker or the plan's events: nothing moves,
--           'plan_has_money'. Those stay with the person who made them.
--
-- WHAT MOVES: the host seat, the co-host seat that goes with it, the "made by" mark of the event, the to-dos put off,
-- the maker's side of the plan's chats (their lines, seats, read marks), notices about the plan, saved suppliers, shared
-- photos and change requests of the plan, the children / godparents / persons the maker added, and the mark that the
-- free Papic credits were given (so they are not given twice). WHAT IS LEFT belongs to the phone, not the plan (devices, notices closed, first-run steps…): the
-- list, column by column, is in tests/db/a-saved-plan-moves.db.test.ts, and a new column must be put on it.
--
-- AN EVENT THE ACCOUNT ALREADY HOSTS: the plan's own host row there is taken away, not left. The 30-day clean-up
-- deletes the events of the accounts it removes, so a row left behind would take the event with it.
CREATE OR REPLACE FUNCTION public.move_my_saved_plan(p_from UUID, p_to UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_events  UUID[];
  v_moved   UUID[];
  v_from_person UUID;
  v_to_person   UUID;
  v_to_deleted  BOOLEAN;
BEGIN
  IF p_from IS NULL OR p_to IS NULL OR p_from = p_to THEN
    RAISE EXCEPTION 'plan_not_a_saved_plan' USING ERRCODE = 'check_violation';
  END IF;

  -- Both rows, lowest id first, so two of these can never wait for each other.
  PERFORM 1 FROM public.users WHERE user_id IN (p_from, p_to) ORDER BY user_id FOR UPDATE;

  PERFORM 1
     FROM auth.users a JOIN public.users u ON u.user_id = a.id
    WHERE a.id = p_from
      AND a.is_anonymous
      AND coalesce(a.email, '') = '' AND coalesce(a.phone, '') = ''
      AND a.email_confirmed_at IS NULL
      AND a.deleted_at IS NULL AND a.banned_until IS NULL
      AND u.deleted_at IS NULL AND u.suspended_at IS NULL
      AND NOT coalesce(u.is_internal, FALSE) AND NOT coalesce(u.is_team_member, FALSE)
      AND NOT EXISTS (SELECT 1 FROM public.vendor_profiles v WHERE v.user_id = p_from)
      AND NOT EXISTS (SELECT 1 FROM public.vendor_team_members t WHERE t.user_id = p_from);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'plan_not_a_saved_plan' USING ERRCODE = 'check_violation';
  END IF;

  PERFORM 1
     FROM auth.users a JOIN public.users u ON u.user_id = a.id
    WHERE a.id = p_to
      AND NOT coalesce(a.is_anonymous, FALSE)
      AND a.email_confirmed_at IS NOT NULL
      AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until <= clock_timestamp())
      AND u.deleted_at IS NULL AND u.suspended_at IS NULL
      AND NOT coalesce(u.is_internal, FALSE) AND NOT coalesce(u.is_team_member, FALSE);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'plan_no_such_account' USING ERRCODE = 'check_violation';
  END IF;

  SELECT coalesce(array_agg(event_id), '{}') INTO v_events
    FROM public.event_members WHERE user_id = p_from AND member_type = 'couple';

  IF EXISTS (SELECT 1 FROM public.orders o WHERE o.user_id = p_from OR o.event_id = ANY (v_events))
     OR EXISTS (SELECT 1 FROM public.payments x WHERE x.user_id = p_from)
     OR EXISTS (SELECT 1 FROM public.receipts x WHERE x.user_id = p_from)
     OR EXISTS (SELECT 1 FROM public.maya_checkouts x WHERE x.user_id = p_from)
     OR EXISTS (SELECT 1 FROM public.app_store_purchases x WHERE x.user_id = p_from)
     OR EXISTS (SELECT 1 FROM public.comp_grants x WHERE x.user_id = p_from)
     OR EXISTS (SELECT 1 FROM public.discount_code_redemptions x WHERE x.couple_user_id = p_from)
     OR EXISTS (SELECT 1 FROM public.referral_redemptions x WHERE p_from IN (x.referred_user_id, x.referrer_user_id)) THEN
    RAISE EXCEPTION 'plan_has_money' USING ERRCODE = 'check_violation';
  END IF;

  -- The account is on one of these events as something other than a host (a guest, a helper): whose seat wins is not
  -- ours to say, and the row left behind would take the event with it at the clean-up. Nothing moves.
  IF EXISTS (SELECT 1 FROM public.event_members k
              WHERE k.user_id = p_to AND k.event_id = ANY (v_events) AND k.member_type <> 'couple') THEN
    RAISE EXCEPTION 'plan_seat_taken' USING ERRCODE = 'check_violation';
  END IF;

  -- 1 · The chats of the plan, BEFORE the host seat: taking a host's seat away closes their chat seats and giving one opens
  --     them again (event_members' own triggers), and a chat would then show that somebody left. With the chat seats
  --     moved first there is nothing to close or open, and nobody is told anything.
  --     A line is "mine" by its writer, so without this the account would read its own words as somebody else's, unread.
  --     A mark or vote the account already has there stays the account's; of two chat seats the open one stays.
  UPDATE public.chat_messages SET sender_user_id = p_to
   WHERE sender_user_id = p_from AND event_id = ANY (v_events);
  UPDATE public.chat_messages
     SET recipient_user_id = CASE WHEN recipient_user_id = p_from THEN p_to ELSE recipient_user_id END,
         recipient_user_ids = array_replace(recipient_user_ids, p_from, p_to)
   WHERE event_id = ANY (v_events) AND (recipient_user_id = p_from OR p_from = ANY (recipient_user_ids));
  UPDATE public.chat_threads SET created_by_user_id = p_to
   WHERE created_by_user_id = p_from AND event_id = ANY (v_events);
  DELETE FROM public.chat_thread_members k
   USING public.chat_threads c, public.chat_thread_members m
   WHERE k.user_id = p_to AND k.left_at IS NOT NULL
     AND c.thread_id = k.thread_id AND c.event_id = ANY (v_events)
     AND m.thread_id = k.thread_id AND m.user_id = p_from AND m.left_at IS NULL;
  DELETE FROM public.chat_thread_members m
   USING public.chat_threads c, public.chat_thread_members k
   WHERE m.user_id = p_from
     AND c.thread_id = m.thread_id AND c.event_id = ANY (v_events)
     AND k.thread_id = m.thread_id AND k.user_id = p_to;
  UPDATE public.chat_thread_members m SET user_id = p_to
    FROM public.chat_threads c
   WHERE m.user_id = p_from AND c.thread_id = m.thread_id AND c.event_id = ANY (v_events);
  UPDATE public.chat_thread_reads m SET user_id = p_to
    FROM public.chat_threads c
   WHERE m.user_id = p_from AND c.thread_id = m.thread_id AND c.event_id = ANY (v_events)
     AND NOT EXISTS (SELECT 1 FROM public.chat_thread_reads k WHERE k.thread_id = m.thread_id AND k.user_id = p_to);
  UPDATE public.chat_thread_mutes m SET user_id = p_to
    FROM public.chat_threads c
   WHERE m.user_id = p_from AND c.thread_id = m.thread_id AND c.event_id = ANY (v_events)
     AND NOT EXISTS (SELECT 1 FROM public.chat_thread_mutes k WHERE k.thread_id = m.thread_id AND k.user_id = p_to);
  -- (A heart never changes hands, by its own trigger: it is given again by the account, and the old one taken away.)
  INSERT INTO public.chat_message_hearts (message_id, user_id, thread_id, event_id, hearted)
    SELECT m.message_id, p_to, m.thread_id, m.event_id, m.hearted
      FROM public.chat_message_hearts m WHERE m.user_id = p_from AND m.event_id = ANY (v_events)
  ON CONFLICT (message_id, user_id) DO NOTHING;
  DELETE FROM public.chat_message_hearts WHERE user_id = p_from AND event_id = ANY (v_events);
  UPDATE public.chat_message_reminders m SET user_id = p_to
    FROM public.chat_threads c
   WHERE m.user_id = p_from AND c.thread_id = m.thread_id AND c.event_id = ANY (v_events)
     AND NOT EXISTS (SELECT 1 FROM public.chat_message_reminders k WHERE k.message_id = m.message_id AND k.user_id = p_to);
  UPDATE public.chat_file_removals m SET user_id = p_to
    FROM public.chat_threads c
   WHERE m.user_id = p_from AND c.thread_id = m.thread_id AND c.event_id = ANY (v_events)
     AND NOT EXISTS (SELECT 1 FROM public.chat_file_removals k WHERE k.message_id = m.message_id AND k.user_id = p_to);
  UPDATE public.chat_poll_votes m SET voter_user_id = p_to
    FROM public.chat_threads c
   WHERE m.voter_user_id = p_from AND c.thread_id = m.thread_id AND c.event_id = ANY (v_events)
     AND NOT EXISTS (SELECT 1 FROM public.chat_poll_votes k WHERE k.poll_id = m.poll_id AND k.voter_user_id = p_to);

  -- 2 · The host seat: moved, or (already a host there) taken away.
  DELETE FROM public.event_members d
   USING public.event_members k
   WHERE d.user_id = p_from AND d.member_type = 'couple'
     AND k.event_id = d.event_id AND k.user_id = p_to;
  WITH m AS (
    UPDATE public.event_members SET user_id = p_to
     WHERE user_id = p_from AND member_type = 'couple'
    RETURNING event_id
  )
  SELECT coalesce(array_agg(event_id), '{}') INTO v_moved FROM m;

  -- 3 · The co-host seat beside it (one row per event and person).
  DELETE FROM public.event_moderators d
   USING public.event_moderators k
   WHERE d.user_id = p_from AND d.event_id = ANY (v_events)
     AND k.event_id = d.event_id AND k.user_id = p_to;
  UPDATE public.event_moderators SET user_id = p_to, updated_at = clock_timestamp()
   WHERE user_id = p_from AND event_id = ANY (v_events);
  UPDATE public.event_moderators SET invited_by_user_id = p_to
   WHERE invited_by_user_id = p_from AND event_id = ANY (v_events);

  -- 4 · What goes with the plan.
  UPDATE public.events SET created_by_user_id = p_to
   WHERE created_by_user_id = p_from AND event_id = ANY (v_moved);
  UPDATE public.event_today_put_offs t SET user_id = p_to
   WHERE t.user_id = p_from AND t.event_id = ANY (v_events)
     AND NOT EXISTS (SELECT 1 FROM public.event_today_put_offs k
                      WHERE k.event_id = t.event_id AND k.user_id = p_to AND k.task_key = t.task_key);
  UPDATE public.dependents d SET owner_user_id = p_to
   WHERE d.owner_user_id = p_from
     AND NOT EXISTS (SELECT 1 FROM public.dependents k
                      WHERE k.owner_user_id = p_to AND k.vendor_profile_id = d.vendor_profile_id);
  UPDATE public.godparents SET owner_user_id = p_to WHERE owner_user_id = p_from;
  UPDATE public.person_stewardships SET steward_user_id = p_to WHERE steward_user_id = p_from;

  -- Rows that would go with the maker's old account at the clean-up, and are the plan's.
  UPDATE public.notifications SET user_id = p_to WHERE user_id = p_from AND event_id = ANY (v_events);
  UPDATE public.guest_saved_vendors s SET user_id = p_to
   WHERE s.user_id = p_from
     AND NOT EXISTS (SELECT 1 FROM public.guest_saved_vendors k
                      WHERE k.user_id = p_to AND k.vendor_profile_id = s.vendor_profile_id
                        AND k.vendor_service_id IS NOT DISTINCT FROM s.vendor_service_id);
  UPDATE public.vendor_follows s SET follower_user_id = p_to
   WHERE s.follower_user_id = p_from
     AND NOT EXISTS (SELECT 1 FROM public.vendor_follows k WHERE k.follower_user_id = p_to AND k.vendor_profile_id = s.vendor_profile_id);
  UPDATE public.vendor_date_waitlist s SET user_id = p_to
   WHERE s.user_id = p_from AND s.event_id = ANY (v_events)
     AND NOT EXISTS (SELECT 1 FROM public.vendor_date_waitlist k
                      WHERE k.user_id = p_to AND k.vendor_profile_id = s.vendor_profile_id
                        AND k.requested_date = s.requested_date AND k.status IN ('pending', 'notified'));
  UPDATE public.couple_photo_shares SET shared_by_user_id = p_to WHERE shared_by_user_id = p_from AND event_id = ANY (v_events);
  UPDATE public.marketing_share_consents SET customer_id = p_to WHERE customer_id = p_from AND event_id = ANY (v_events);
  UPDATE public.event_change_requests SET proposer_user_id = p_to WHERE proposer_user_id = p_from AND event_id = ANY (v_events);
  UPDATE public.event_deletion_requests SET user_id = p_to WHERE user_id = p_from AND event_id = ANY (v_events);

  -- 5 · The maker's own person card: given to the account that has none; else the guest rows of these events point at the
  --     card the account already has. An account whose own card was deleted keeps that (one card per account, deleted or
  --     not): then the guest rows stay on the maker's card, which goes on without an owner. Never onto a deleted card.
  SELECT person_id INTO v_from_person FROM public.people WHERE claimed_by_user_id = p_from AND deleted_at IS NULL;
  IF v_from_person IS NOT NULL THEN
    SELECT person_id, deleted_at IS NOT NULL INTO v_to_person, v_to_deleted FROM public.people WHERE claimed_by_user_id = p_to;
    IF v_to_person IS NULL THEN
      UPDATE public.people SET claimed_by_user_id = p_to WHERE person_id = v_from_person;
    ELSIF NOT v_to_deleted THEN
      UPDATE public.guests SET person_id = v_to_person
       WHERE person_id = v_from_person AND event_id = ANY (v_events);
    END IF;
  END IF;

  -- 6 · The free Papic credits were given once: the mark goes along, so they are not given again.
  INSERT INTO public.papic_free_grant_claims (user_id, event_id)
    SELECT p_to, c.event_id FROM public.papic_free_grant_claims c WHERE c.user_id = p_from
  ON CONFLICT (user_id) DO NOTHING;

  RETURN jsonb_build_object('moved', to_jsonb(v_moved), 'already_there', cardinality(v_events) - cardinality(v_moved));
END;
$$;

COMMENT ON FUNCTION public.move_my_saved_plan(UUID, UUID) IS
  'Moves a plan made without an account to the account its maker just signed in to. Service role only; refuses anything that is not such a plan, and anything with money on it. Not the admin merge (that one needs a second admin).';

REVOKE ALL ON FUNCTION public.move_my_saved_plan(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.move_my_saved_plan(UUID, UUID) TO service_role;

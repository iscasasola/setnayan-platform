-- ============================================================================
-- ADMIN "FIND AND HELP ANYONE" · the person record (owner 11 Dec 2026, specs DECISION_LOG
-- "ADMIN FIND AND HELP ANYONE", rulings 9 and 11; drawing PR #8983, board 2 `record-person.html`).
--
--   1 · approve_account_merge — "Merge a duplicate account" takes TWO admins. One admin files the
--       request on the person record; a DIFFERENT admin approves it on /admin/approvals, and only
--       then does the merge run. The CHECK is re-listed from the LAST migration that redefined it
--       (20271350705084_admin_team_areas_levels_and_owner_self_approval) plus the new value.
--
--   2 · public.admin_merge_duplicate_account(p_duplicate, p_keeper) — the merge itself, in ONE
--       transaction, service_role only. Bounded on purpose:
--         · the duplicate's HOST seats (event_members, member_type 'couple') move to the keeper,
--           except on an event the keeper is already a member of (UNIQUE (event_id, user_id));
--         · the duplicate's LIVE co-host seats (event_moderators, removed_at IS NULL) move to the
--           keeper, except on an event where the keeper already has a seat (UNIQUE (event_id, user_id));
--         · the duplicate is put on hold with the reason "Merged into <keeper public id>" (the same
--           columns, and the same shop hiding, as admin_suspend_account). The sign-in block
--           (auth.users.banned_until) is set by the caller through the GoTrue admin API, exactly as
--           the suspend flow does.
--       NOT moved, by design: money rows (orders, payments, receipts, refunds) stay with the person
--       who paid; guests, chats, photos and everything else stay where they are.
--
--   3 · public.users.email FOLLOWS auth.users.email. Before this migration nothing did: the only
--       trigger on auth.users was on_auth_user_created (AFTER INSERT), so a confirmed email change
--       (ruling 9, "Change email") moved the sign-in address while every admin screen, receipt and
--       notice kept reading the old one from public.users. The trigger is narrow: it only moves a
--       profile row whose email still equals the OLD sign-in address (in step before the change),
--       so the erasure path (which writes a tombstone to public.users first) and the anonymous
--       placeholder rows are never touched. It never blocks GoTrue: a refusal is a WARNING.
-- ============================================================================

BEGIN;

-- ── 1 · the vocabulary ──────────────────────────────────────────────────────
ALTER TABLE public.admin_approval_requests
  DROP CONSTRAINT IF EXISTS admin_approval_requests_action_type_check;

ALTER TABLE public.admin_approval_requests
  ADD CONSTRAINT admin_approval_requests_action_type_check
  CHECK (action_type IN (
    'grant_internal_account',
    'grant_team_pool',
    'promote_to_admin',
    'approve_vendor_partnership',
    'approve_fraud_wipe_ban',
    'approve_journal_spotlight',
    'approve_comp_grant',
    'approve_large_refund',
    'approve_payment_account_change',
    'approve_retail_price_change',
    'grant_team_member',
    'approve_plan_contents_change',
    'grant_admin_escalated',
    -- 2026-12-11 · merge a duplicate person account into the one kept (two admins).
    'approve_account_merge'
  ));

COMMENT ON CONSTRAINT admin_approval_requests_action_type_check
  ON public.admin_approval_requests IS
  'The actions that require a second admin (or the owner, typed + 24 h). '
  'Privilege actions (grant_internal_account, grant_team_pool [retired '
  '2026-11-05, kept so old rows stay readable], promote_to_admin, '
  'grant_team_member, grant_admin_escalated [2026-11-13], '
  'approve_vendor_partnership, approve_fraud_wipe_ban, '
  'approve_journal_spotlight), money actions (approve_comp_grant, '
  'approve_large_refund, approve_payment_account_change, '
  'approve_retail_price_change), plan contents (approve_plan_contents_change, '
  '2026-11-13) and approve_account_merge (2026-12-11). Re-list from '
  'pg_get_constraintdef on PRODUCTION when adding a value — the migration '
  'history is not the list.';

-- ── 2 · the merge ───────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_merge_duplicate_account(
  p_duplicate uuid,
  p_keeper    uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_now            TIMESTAMPTZ := clock_timestamp();
  v_at             TIMESTAMPTZ;
  v_reason         TEXT;
  v_dup_internal   BOOLEAN;
  v_dup_deleted    TIMESTAMPTZ;
  v_dup_suspended  TIMESTAMPTZ;
  v_keep_internal  BOOLEAN;
  v_keep_deleted   TIMESTAMPTZ;
  v_keep_suspended TIMESTAMPTZ;
  v_keep_public    TEXT;
  v_hosts_moved    INT;
  v_hosts_skipped  INT;
  v_seats_moved    INT;
  v_seats_skipped  INT;
  v_shops          UUID[];
BEGIN
  IF p_duplicate IS NULL OR p_keeper IS NULL OR p_duplicate = p_keeper THEN
    RAISE EXCEPTION 'merge_same_account' USING ERRCODE = 'check_violation';
  END IF;

  -- Lock both rows in a fixed order (lowest id first) so two merges cannot deadlock.
  PERFORM 1 FROM public.users
   WHERE user_id IN (p_duplicate, p_keeper)
   ORDER BY user_id
   FOR UPDATE;

  SELECT is_internal, deleted_at, suspended_at
    INTO v_dup_internal, v_dup_deleted, v_dup_suspended
    FROM public.users WHERE user_id = p_duplicate;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'merge_no_duplicate' USING ERRCODE = 'no_data_found';
  END IF;

  SELECT is_internal, deleted_at, suspended_at, public_id
    INTO v_keep_internal, v_keep_deleted, v_keep_suspended, v_keep_public
    FROM public.users WHERE user_id = p_keeper;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'merge_no_keeper' USING ERRCODE = 'no_data_found';
  END IF;

  -- § 10a — an internal account is never merged, either way.
  IF COALESCE(v_dup_internal, FALSE) OR COALESCE(v_keep_internal, FALSE) THEN
    RAISE EXCEPTION 'merge_internal_account' USING ERRCODE = 'check_violation';
  END IF;
  IF v_dup_deleted IS NOT NULL OR v_keep_deleted IS NOT NULL THEN
    RAISE EXCEPTION 'merge_deleted_account' USING ERRCODE = 'check_violation';
  END IF;
  -- Seats are never moved ONTO an account that cannot sign in.
  IF v_keep_suspended IS NOT NULL THEN
    RAISE EXCEPTION 'merge_keeper_suspended' USING ERRCODE = 'check_violation';
  END IF;
  IF v_keep_public IS NULL OR length(btrim(v_keep_public)) = 0 THEN
    RAISE EXCEPTION 'merge_keeper_has_no_id' USING ERRCODE = 'check_violation';
  END IF;

  -- Host seats: the keeper's own membership on an event wins; the duplicate's stays where it is.
  SELECT count(*) INTO v_hosts_skipped
    FROM public.event_members d
   WHERE d.user_id = p_duplicate
     AND d.member_type = 'couple'
     AND EXISTS (SELECT 1 FROM public.event_members k
                  WHERE k.event_id = d.event_id AND k.user_id = p_keeper);

  WITH moved AS (
    UPDATE public.event_members d
       SET user_id = p_keeper
     WHERE d.user_id = p_duplicate
       AND d.member_type = 'couple'
       AND NOT EXISTS (SELECT 1 FROM public.event_members k
                        WHERE k.event_id = d.event_id AND k.user_id = p_keeper)
    RETURNING 1
  )
  SELECT count(*) INTO v_hosts_moved FROM moved;

  -- Live co-host seats: the same rule, against the keeper's own seat on that event (live or not —
  -- the table holds one row per event and person).
  SELECT count(*) INTO v_seats_skipped
    FROM public.event_moderators m
   WHERE m.user_id = p_duplicate
     AND m.removed_at IS NULL
     AND EXISTS (SELECT 1 FROM public.event_moderators k
                  WHERE k.event_id = m.event_id AND k.user_id = p_keeper);

  WITH moved AS (
    UPDATE public.event_moderators m
       SET user_id = p_keeper,
           updated_at = v_now
     WHERE m.user_id = p_duplicate
       AND m.removed_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.event_moderators k
                        WHERE k.event_id = m.event_id AND k.user_id = p_keeper)
    RETURNING 1
  )
  SELECT count(*) INTO v_seats_moved FROM moved;

  -- The duplicate goes on hold, until lifted. A hold already running keeps its start (its shops carry
  -- that instant, and the lift matches on it); only the reason and the end change.
  v_at := COALESCE(v_dup_suspended, v_now);
  v_reason := 'Merged into ' || btrim(v_keep_public);
  UPDATE public.users
     SET suspended_at     = v_at,
         suspended_until  = NULL,
         suspended_reason = v_reason
   WHERE user_id = p_duplicate;

  -- Every shop the duplicate owns, hidden the way admin_suspend_account hides it.
  WITH s AS (
    UPDATE public.vendor_profiles
       SET fraud_suspended_at = v_at,
           public_visibility  = 'hidden'
     WHERE user_id = p_duplicate
       AND fraud_suspended_at IS NULL
       AND fraud_banned_at IS NULL
    RETURNING vendor_profile_id
  )
  SELECT COALESCE(array_agg(vendor_profile_id), '{}') INTO v_shops FROM s;

  RETURN jsonb_build_object(
    'merged_at', v_now,
    'reason', v_reason,
    'hosts_moved', v_hosts_moved,
    'hosts_skipped', v_hosts_skipped,
    'seats_moved', v_seats_moved,
    'seats_skipped', v_seats_skipped,
    'shops', to_jsonb(v_shops)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_merge_duplicate_account(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_merge_duplicate_account(uuid, uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_merge_duplicate_account(uuid, uuid) TO service_role;

COMMENT ON FUNCTION public.admin_merge_duplicate_account(uuid, uuid) IS
  'Owner 11 Dec 2026 (ADMIN FIND AND HELP ANYONE, ruling 11): merge a duplicate person account into the one kept, '
  'run ONLY after a second admin approves an approve_account_merge request. One transaction: the duplicate''s host '
  'seats (event_members couple) and live co-host seats (event_moderators) move to the keeper, skipping events the '
  'keeper already holds; the duplicate is put on hold "Merged into <keeper public id>" and its shops hidden. Money '
  'rows (orders, payments, receipts) are never moved. The sign-in block is set by the caller (GoTrue admin API). '
  'service_role only.';

-- ── 3 · public.users.email follows a confirmed sign-in address change ──────
CREATE OR REPLACE FUNCTION public.tg_auth_user_email_follows()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.email IS NULL OR OLD.email IS NULL OR lower(NEW.email) = lower(OLD.email) THEN
    RETURN NEW;
  END IF;
  BEGIN
    UPDATE public.users
       SET email = NEW.email,
           updated_at = now()
     WHERE user_id = NEW.id
       AND lower(email) = lower(OLD.email);
  EXCEPTION WHEN OTHERS THEN
    -- Never refuse the sign-in change itself; the profile copy is the one that may lag.
    RAISE WARNING 'tg_auth_user_email_follows: profile email not moved for %: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.tg_auth_user_email_follows() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.tg_auth_user_email_follows() IS
  'Keeps public.users.email in step with auth.users.email after a confirmed email change (admin "Change email", '
  'owner 11 Dec 2026 ruling 9). Moves only a profile row still holding the OLD sign-in address; never blocks GoTrue.';

DROP TRIGGER IF EXISTS on_auth_user_email_changed ON auth.users;
CREATE TRIGGER on_auth_user_email_changed
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  WHEN (OLD.email IS DISTINCT FROM NEW.email)
  EXECUTE FUNCTION public.tg_auth_user_email_follows();

COMMIT;

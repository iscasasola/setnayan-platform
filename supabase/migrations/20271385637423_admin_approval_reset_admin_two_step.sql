-- admin_approval_reset_admin_two_step
--
-- Two-step sign-in plan (#8879) PR 2b, § 4.1: resetting an ADMIN's two-step sign-in takes two admins.
-- Owner GO 12 Dec 2026 (relayed by the controller). One new value in the approval queue's action list:
--   reset_admin_two_step — target_user_id = the admin whose authenticator is removed; rationale = what was
--   checked (the ID check, plan Q6). The approvals dispatcher removes the factors and signs the person out.
--
-- Only the CHECK is rebuilt. No table, column, grant or policy changes; nothing widens access.
-- The list is the latest carrier's (20271350705084_admin_team_areas_levels_and_owner_self_approval) plus the
-- new value. tests/db/every-approval-type-the-code-writes-is-allowed.db.test.ts inserts every member of the
-- app's union against the replayed schema, so a dropped value fails CI.

SET LOCAL lock_timeout = '5s';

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
    -- 2026-12-11 · merge a duplicate person account (#9009's migration 20271384865798). Kept here because this
    -- migration replaces the whole list and runs after it; harmless if #9009 has not landed yet.
    'approve_account_merge',
    -- 2026-12-12 · resetting an admin's two-step sign-in (plan #8879 § 4.1).
    'reset_admin_two_step'
  ));

COMMENT ON CONSTRAINT admin_approval_requests_action_type_check
  ON public.admin_approval_requests IS
  'The actions that require a second admin (or the owner, typed + 24 h). '
  'Privilege actions (grant_internal_account, grant_team_pool [retired '
  '2026-11-05, kept so old rows stay readable], promote_to_admin, '
  'grant_team_member, grant_admin_escalated [2026-11-13], '
  'approve_vendor_partnership, approve_fraud_wipe_ban, '
  'approve_journal_spotlight) and money actions (approve_comp_grant, '
  'approve_large_refund, approve_payment_account_change, '
  'approve_retail_price_change) and plan contents (approve_plan_contents_change, '
  '2026-11-13), approve_account_merge (2026-12-11) and account safety (reset_admin_two_step, 2026-12-12). Re-list from pg_get_constraintdef on '
  'PRODUCTION when adding a value — the migration history is not the list.';

-- ============================================================================
-- 20271391662865_shop_and_account_guards_cover_the_moderation_columns.sql
--
-- Two BEFORE triggers already keep a browser session from writing columns that
-- are decided ABOUT it. This brings both up to date:
--
--   1. guard_vendor_profiles_entitlement — also covers the moderation and
--      standing columns (fraud_suspended_at, fraud_banned_at, fraud_tombstoned,
--      is_demo, is_founder, demotion_count).
--   2. guard_users_privilege_columns — privileged account columns are written
--      by the server only. The admin console already does that, after checking
--      the person's area and level (lib/admin/can.server.ts).
--
-- Both bodies are the latest definitions verbatim (20271316466285 and
-- 20271370485360) plus the lines marked 20271391662865. No table, column,
-- policy or grant changes. Idempotent.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.guard_vendor_profiles_entitlement()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  new_level TEXT := to_jsonb(NEW) ->> 'ai_addon_level';
  old_level TEXT := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ->> 'ai_addon_level' END;
BEGIN
  IF current_user IN ('authenticated', 'anon') AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.tier_state IS DISTINCT FROM 'free'::public.vendor_tier_state
         OR NEW.tier_expires_at IS NOT NULL
         OR NEW.extra_agent_seats IS DISTINCT FROM 0
         -- The four Ultra add-on counts, added 20271316466285. Bought, never self-granted.
         OR NEW.extra_parent_categories IS DISTINCT FROM 0
         OR NEW.extra_services_per_leaf IS DISTINCT FROM 0
         OR NEW.extra_waitlist_acceptances IS DISTINCT FROM 0
         OR NEW.extra_bookings_per_date IS DISTINCT FROM 0
         OR NEW.ai_addon_expires_at IS NOT NULL
         OR NEW.ai_addon_trial_used_at IS NOT NULL
         OR NEW.booth_addon_expires_at IS NOT NULL
         OR NEW.booth_addon_trial_used_at IS NOT NULL
         -- Papic Challenges, added 20271181420277. A shop cannot be born holding
         -- a 28-day window it never paid for.
         OR NEW.papic_challenge_expires_at IS NOT NULL
         OR (new_level IS NOT NULL AND new_level <> 'basic')
         -- Trust columns: a self-created profile may never arrive pre-verified
         -- or pre-visible. Both are admin-granted only. The literals below are
         -- the COLUMN DEFAULTS verbatim — 'unverified' (20260516050000:83-84)
         -- and 'hidden' (20271013500000 step 2; WAS 'coming_soon' from
         -- 20260515005000 until the owner retired that state on 2026-07-27) —
         -- and both are ENUMs, so they are cast explicitly. Getting either wrong
         -- would reject ordinary vendor registration.
         OR NEW.verification_state
              IS DISTINCT FROM 'unverified'::public.vendor_verification_state
         OR NEW.public_visibility
              IS DISTINCT FROM 'hidden'::public.vendor_public_visibility
         -- Trust columns, added 20271134103060. A shop cannot be BORN carrying
         -- the mark that says Setnayan checked it, any more than it can be born
         -- verified. All three are stamped only by /admin/verify (service-role).
         OR NEW.experience_verified_at IS NOT NULL
         OR NEW.experience_verified_by IS NOT NULL
         OR NEW.last_verified_at IS NOT NULL
         -- The Verified badge's deadline, added 20271221359289. It decides
         -- whether the badge shows; a shop cannot be born holding one.
         OR NEW.next_renewal_due_at IS NOT NULL
         -- A shop cannot be born holding money, or born with a plan queued up
         -- behind the one it is on. With the applier live, an unguarded
         -- `pending_tier` is a plan that switches itself on for free the moment
         -- the current term runs out.
         OR NEW.pending_tier IS NOT NULL
         OR NEW.pending_tier_purchase_id IS NOT NULL
         OR COALESCE(NEW.subscription_credit_php, 0) <> 0
         -- tier_source, added with the column in 20271209332066. A shop cannot
         -- be BORN claiming it paid its own way: the default is the only value a
         -- vendor may arrive with, and self-serve checkout writes as service_role.
         OR NEW.tier_source IS DISTINCT FROM 'admin_comp'
         -- Moderation and standing, added 20271391662865. Decided ABOUT the shop, never by it.
         OR NEW.fraud_suspended_at IS NOT NULL
         OR NEW.fraud_banned_at IS NOT NULL
         OR COALESCE(NEW.fraud_tombstoned, FALSE)
         OR COALESCE(NEW.is_demo, FALSE)
         OR COALESCE(NEW.is_founder, FALSE)
         OR COALESCE(NEW.demotion_count, 0) <> 0
      THEN
        RAISE EXCEPTION
          'vendor_profiles tier/seat/add-on/trust columns are not writable by the vendor (self-grant blocked)'
          USING ERRCODE = 'insufficient_privilege',
                HINT = 'Tier, paid seats, paid add-ons, scheduled plan changes, account credit, verification, public visibility and the experience check are granted by the admin console or the paid activation path (service_role).';
      END IF;
    ELSE  -- UPDATE
      -- Enforce the year-change auto-unverify that the app performs as a
      -- courtesy. Done BEFORE the refusal check so the forced NULLs are what
      -- the check below sees — and so a vendor who PATCHes the year directly,
      -- never naming the stamp columns, still loses the mark. The admin's
      -- check was against a specific number; change the number and the check
      -- no longer means anything.
      IF NEW.in_business_since_year IS DISTINCT FROM OLD.in_business_since_year THEN
        NEW.experience_verified_at := NULL;
        NEW.experience_verified_by := NULL;
      END IF;

      IF NEW.tier_state IS DISTINCT FROM OLD.tier_state
         OR NEW.tier_expires_at IS DISTINCT FROM OLD.tier_expires_at
         OR NEW.extra_agent_seats IS DISTINCT FROM OLD.extra_agent_seats
         -- The four Ultra add-on counts (20271316466285) — recomputed only by the paid activation path.
         OR NEW.extra_parent_categories IS DISTINCT FROM OLD.extra_parent_categories
         OR NEW.extra_services_per_leaf IS DISTINCT FROM OLD.extra_services_per_leaf
         OR NEW.extra_waitlist_acceptances IS DISTINCT FROM OLD.extra_waitlist_acceptances
         OR NEW.extra_bookings_per_date IS DISTINCT FROM OLD.extra_bookings_per_date
         OR NEW.ai_addon_expires_at IS DISTINCT FROM OLD.ai_addon_expires_at
         OR NEW.ai_addon_trial_used_at IS DISTINCT FROM OLD.ai_addon_trial_used_at
         OR NEW.booth_addon_expires_at IS DISTINCT FROM OLD.booth_addon_expires_at
         OR NEW.booth_addon_trial_used_at IS DISTINCT FROM OLD.booth_addon_trial_used_at
         -- Papic Challenges, added 20271181420277.
         OR NEW.papic_challenge_expires_at IS DISTINCT FROM OLD.papic_challenge_expires_at
         OR new_level IS DISTINCT FROM old_level
         -- Trust columns: self-verification, and reversing an admin visibility
         -- freeze on a suspended vendor.
         OR NEW.verification_state IS DISTINCT FROM OLD.verification_state
         OR NEW.public_visibility IS DISTINCT FROM OLD.public_visibility
         -- When the shop was last verified is the admin's record, never the
         -- vendor's — not even to clear it.
         OR NEW.last_verified_at IS DISTINCT FROM OLD.last_verified_at
         -- The Verified badge's deadline (20271221359289). Moving it LATER keeps
         -- a badge past its papers; clearing it makes the badge permanent. Both
         -- directions are the admin's alone.
         OR NEW.next_renewal_due_at IS DISTINCT FROM OLD.next_renewal_due_at
         -- The experience mark may be CLEARED by the vendor (that is the
         -- year-change unverify, and giving up your own badge harms nobody) but
         -- never SET or moved to another value. Written as "changed AND the new
         -- value is not null" so the allowed direction stays one-way.
         OR (NEW.experience_verified_at IS DISTINCT FROM OLD.experience_verified_at
             AND NEW.experience_verified_at IS NOT NULL)
         OR (NEW.experience_verified_by IS DISTINCT FROM OLD.experience_verified_by
             AND NEW.experience_verified_by IS NOT NULL)
         -- Every part of a scheduled plan change, and the money balance. All six
         -- are named: the applier reads the cycle, the period and the purchase
         -- id as well as the tier, so guarding only `pending_tier` would leave a
         -- shop able to stretch a 28-day plan into 3,650 days.
         OR NEW.pending_tier IS DISTINCT FROM OLD.pending_tier
         OR NEW.pending_tier_period_days IS DISTINCT FROM OLD.pending_tier_period_days
         OR NEW.pending_tier_purchase_id IS DISTINCT FROM OLD.pending_tier_purchase_id
         OR NEW.pending_tier_billing_cycle IS DISTINCT FROM OLD.pending_tier_billing_cycle
         OR NEW.pending_tier_sku_code IS DISTINCT FROM OLD.pending_tier_sku_code
         OR NEW.subscription_credit_php IS DISTINCT FROM OLD.subscription_credit_php
         -- tier_source is the record of WHO PAID, so it is exactly the kind of
         -- claim its subject must not be able to make about itself. Flipping it to
         -- 'self_serve' grants no tier — it makes a GIFT look purchased, which
         -- hides the vendor from fetchCompedVendors and from /admin/gifts.
         OR NEW.tier_source IS DISTINCT FROM OLD.tier_source
         -- Moderation and standing, added 20271391662865: neither set nor cleared by the shop.
         OR NEW.fraud_suspended_at IS DISTINCT FROM OLD.fraud_suspended_at
         OR NEW.fraud_banned_at IS DISTINCT FROM OLD.fraud_banned_at
         OR NEW.fraud_tombstoned IS DISTINCT FROM OLD.fraud_tombstoned
         OR NEW.is_demo IS DISTINCT FROM OLD.is_demo
         OR NEW.is_founder IS DISTINCT FROM OLD.is_founder
         OR NEW.demotion_count IS DISTINCT FROM OLD.demotion_count
      THEN
        RAISE EXCEPTION
          'vendor_profiles tier/seat/add-on/trust columns are not writable by the vendor (self-grant blocked)'
          USING ERRCODE = 'insufficient_privilege',
                HINT = 'Tier, paid seats, paid add-ons, scheduled plan changes, account credit, verification, public visibility and the experience check are granted by the admin console or the paid activation path (service_role).';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_users_privilege_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_role      TEXT := auth.role();  -- NULL under a direct/superuser connection
  privileged  BOOLEAN;
BEGIN
  privileged := (v_role IS NULL)                 -- migration / superuser / direct DB
             OR (v_role = 'service_role')        -- elevated admin client
             OR (current_user NOT IN ('authenticated', 'anon'));
  -- ⟵ 20271391662865: an admin's BROWSER session is no longer privileged here. The admin console checks the person's
  -- area and level, then writes as service_role; is_admin() alone knows neither.

  IF privileged THEN
    RETURN NEW;
  END IF;

  -- ⛔ DO NOT DROP THIS BRANCH WHEN YOU CREATE OR REPLACE THIS FUNCTION.
  -- The trigger is BEFORE INSERT OR UPDATE (migration 20271132891176), because
  -- DELETE-then-INSERT was a complete bypass of the UPDATE branch below and
  -- yielded is_admin() = true. On INSERT there is no OLD row, so the UPDATE
  -- branch's `NEW.x := OLD.x` writes NULL into a NOT NULL column and refuses
  -- EVERY insert. Both halves are load-bearing — one is a privilege
  -- escalation, the other is a crash. This migration lost both once.
  IF TG_OP = 'INSERT' THEN
    NEW.is_internal    := FALSE;
    NEW.is_team_member := FALSE;
    -- ⟵ 30 NOV (20271370485360): nor mark itself a test account, which bills no booking fee.
    NEW.is_test_account := FALSE;
    -- A self-inserted row may not arrive carrying its own consent record.
    -- Both NULL together satisfies users_terms_agreement_ck.
    NEW.terms_accepted_at := NULL;
    NEW.terms_version     := NULL;
    -- 2026-11-13: nor its own suspension (all three NULL satisfies users_suspension_shape_ck).
    NEW.suspended_at     := NULL;
    NEW.suspended_until  := NULL;
    NEW.suspended_reason := NULL;
    IF NEW.account_type = 'admin' THEN
      NEW.account_type := 'customer';
    END IF;
    RETURN NEW;
  END IF;

  -- Non-privileged caller: neutralize any attempt to change a privilege flag.
  NEW.is_internal    := OLD.is_internal;
  NEW.is_team_member := OLD.is_team_member;
  -- ⟵ 30 NOV (20271370485360): a test account bills no booking fee, so only an admin (or a migration) may set it.
  NEW.is_test_account := OLD.is_test_account;

  -- CTRL-B3 build 2, added 2026-09-22. The clickwrap record is evidence ABOUT
  -- the subject, so the subject must not be able to write it — forward (to
  -- manufacture an agreement) or backward (to erase one). `signUp` writes both
  -- on the service-role client, which is privileged above and passes through.
  NEW.terms_accepted_at := OLD.terms_accepted_at;
  NEW.terms_version     := OLD.terms_version;

  -- 2026-11-13 · ACCOUNT SUSPEND. An admin's decision ABOUT the subject: the
  -- subject may neither lift their own hold nor shorten it.
  NEW.suspended_at     := OLD.suspended_at;
  NEW.suspended_until  := OLD.suspended_until;
  NEW.suspended_reason := OLD.suspended_reason;

  -- account_type: customer <-> vendor are peer identities (open-shop / callback
  -- self-heal them and confer no privilege), so only block ESCALATION to
  -- 'admin' — is_admin() keys off account_type = 'admin'.
  IF NEW.account_type = 'admin' AND OLD.account_type IS DISTINCT FROM 'admin' THEN
    NEW.account_type := OLD.account_type;
  END IF;

  RETURN NEW;
END;
$$;

COMMIT;

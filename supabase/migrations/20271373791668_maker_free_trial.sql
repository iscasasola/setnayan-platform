-- maker_free_trial
-- Created via `pnpm migration:new` (scripts/new-migration.mjs). Idempotent: ADD COLUMN IF NOT EXISTS · DROP/CREATE
-- TRIGGER · CREATE UNIQUE INDEX IF NOT EXISTS · CREATE OR REPLACE FUNCTION · REVOKE/GRANT. No table, no policy, no
-- RLS change; no existing grant widens.
--
-- ============================================================================
-- 🆓 EVERY MAKER GETS A 7-DAY FREE TRIAL — ONE TAP, NOTHING ASKED, ONCE PER MAKER PER SHOP.
-- ============================================================================
-- ⚖ DECISION_LOG 2026-12-01, newest wins: 4f25fbd1 (7 days free, once per maker) · af68afbf (for everyone) · f22db349
--   (standard subscription practice) · 723109bc "NO CARD TO START THE TRIAL; CARD IS ASKED ONLY WHEN THE TRIAL ENDS".
--   Owner, verbatim: *"we only ask for card details after the trial expires"*. Approved drawing: specs
--   prototypes/maker_free_trial_card_on_file_2026-12-01 (rev 3, 3ec0ab50; owner "Approve, build it"). Scope: specs
--   MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md §2.1. This is PR A of three: the trial. The card path (Maya Vault,
--   auto-renew) and the renewal job come in their own PRs with their own tables.
--
--   1 · THE TRIAL IS AN ORDER, not a second source of truth. `orders.trial = TRUE`: the maker's MONTH SKU, a ₱0 grant
--       minted already settled by the server (`compOrderRowFor`, the existing free-grant door), with no payment row.
--       `vendor_store_tool_open`'s maker arm already opens it (paid, term covers now, Pro or Ultra) — unchanged here.
--   2 · ITS TERM: days 1–7 are whole Manila days; it ends at 00:00 Manila on day 8 (`orders_stamp_maker_term`, below).
--       Started 1 Dec 14:00 → open to 8 Dec 00:00. From then the maker is paused until the shop pays (a month or a year,
--       the shipped #8607 order); that paid term starts at the payment, as today.
--   3 · ONCE PER MAKER PER SHOP: a unique index over (shop, SKU) WHERE trial. A trial is always the month SKU, so month
--       and year share it. Nothing ever deletes a trial order, so a used trial never comes back.
--   4 · A TRIAL IS NEVER "RENEWED": `subscriptions_due_for_renewal_reminder` now skips it (it reads status 'paid', which
--       a comp grant carries — a 7-day term would otherwise get the 7-day "renew" email on day 1). The trial's own
--       emails (day 4 · the last day) come from `maker_trials_due_for_email`, below.
--
-- ── WHO IS AFFECTED ──────────────────────────────────────────────────────────
--   Measured on prod 1 Dec 2026 (SELECT only): 0 orders for any maker SKU. The new column defaults FALSE on every
--   existing order; nothing existing changes.
--
-- 🛑 NEVER APPLIED BY HAND. The pipeline (`supabase db push --include-all`) applies it after merge, on the owner's GO.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1 · The trial flag, and what a trial order may be.
-- ----------------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS trial BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.orders.trial IS
  'Owner 2026-12-01 (DECISION_LOG 4f25fbd1, 723109bc): TRUE = a maker''s 7-day free trial — a ₱0 order of the maker''s MONTH SKU for one shop, minted settled by the server (compOrderRowFor). Its term ends at 00:00 Manila on day 8 (orders_stamp_maker_term). Once per maker per shop (orders_one_trial_per_maker). Never renewed, never reminded as a renewal.';

-- A trial may only be a free month of a maker, for a shop. ⚠ A TRIGGER, NOT A CHECK: a CHECK is evaluated with the
-- caller's privileges, and `vendor_maker_sku_months` is not executable by `authenticated` — so a CHECK calling it made
-- EVERY user-session UPDATE of `orders` fail with "permission denied for function" (caught by
-- tests/db/orders-pax-snapshot-freeze.db.test.ts). This SECURITY DEFINER function runs as its owner and only on a trial.
CREATE OR REPLACE FUNCTION public.orders_trial_is_a_free_maker_month()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.trial
     AND NOT (
       NEW.vendor_profile_id IS NOT NULL
       AND COALESCE(NEW.requested_total_php, 0) = 0
       AND COALESCE(public.vendor_maker_sku_months(NEW.service_key), 0) = 1  -- NULL (not a maker) must refuse, not pass
     ) THEN
    RAISE EXCEPTION 'A free trial is only a free month of a maker, for a shop.' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.orders_trial_is_a_free_maker_month() IS
  'Owner 2026-12-01 (DECISION_LOG 4f25fbd1, 723109bc): refuses an orders row marked trial unless it is a ₱0 order of a maker''s MONTH SKU for a shop. A trigger (not a CHECK) so a user-session UPDATE of orders never needs EXECUTE on vendor_maker_sku_months. Internal.';

REVOKE ALL ON FUNCTION public.orders_trial_is_a_free_maker_month() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_trial_is_a_free_maker_month ON public.orders;
CREATE TRIGGER orders_trial_is_a_free_maker_month
  BEFORE INSERT OR UPDATE OF trial, service_key, requested_total_php, vendor_profile_id ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.orders_trial_is_a_free_maker_month();

CREATE UNIQUE INDEX IF NOT EXISTS orders_one_trial_per_maker
  ON public.orders (vendor_profile_id, service_key)
  WHERE trial;

-- ----------------------------------------------------------------------------
-- 2 · The term stamp learns the trial: 00:00 Manila on day 8. Everything else is the body of 20271372611358, unchanged.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.orders_stamp_maker_term()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_months INT := public.vendor_maker_sku_months(NEW.service_key);
  v_tool   TEXT;
  v_start  TIMESTAMPTZ := NOW();
  v_runs   TIMESTAMPTZ;
BEGIN
  IF v_months IS NULL
     OR NEW.vendor_profile_id IS NULL
     OR NEW.expires_at IS NOT NULL
     OR NEW.status::TEXT NOT IN ('paid', 'fulfilled')
     OR (TG_OP = 'UPDATE' AND OLD.status::TEXT IN ('paid', 'fulfilled')) THEN
    RETURN NEW;
  END IF;

  -- 🆓 A free trial (owner 2026-12-01, 4f25fbd1 / 723109bc): days 1–7 are whole Manila days; it ends at 00:00 Manila
  -- on day 8. Never stacked on another term: the server only mints one for a shop holding no term of that maker.
  IF NEW.trial THEN
    NEW.expires_at := (((v_start AT TIME ZONE 'Asia/Manila')::DATE + 7)::TIMESTAMP) AT TIME ZONE 'Asia/Manila';
    RETURN NEW;
  END IF;

  -- The maker's month SKU: the year SKU without its suffix.
  v_tool := regexp_replace(NEW.service_key, '_year$', '');

  -- A term of the same maker still running → this one starts where it ends (paid early or on the day).
  SELECT MAX(o.expires_at) INTO v_runs
    FROM public.orders o
   WHERE o.vendor_profile_id = NEW.vendor_profile_id
     AND o.service_key IN (v_tool, v_tool || '_year')
     AND o.status IN ('paid', 'fulfilled')
     AND o.order_id IS DISTINCT FROM NEW.order_id
     AND o.expires_at > NOW();
  IF v_runs IS NOT NULL THEN
    v_start := v_runs;
  END IF;

  NEW.expires_at := public.vendor_maker_term_end(v_start, v_months);
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.orders_stamp_maker_term() IS
  'Owner 2026-12-01 (DECISION_LOG e3d4af51; trial 4f25fbd1 / 723109bc): a maker is paid by the month or the year. When a maker order (vendor_maker_sku_months not NULL) becomes paid or fulfilled, writes orders.expires_at once. A free trial (orders.trial) ends at 00:00 Manila on day 8. Any other: from the end of a still-running term of the same maker, else from now; vendor_maker_term_end does the calendar.';

REVOKE ALL ON FUNCTION public.orders_stamp_maker_term() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3 · A trial is never reminded as a renewal. Body of 20270712400100, plus `AND NOT o.trial`. Same signature: the
--     service_role grant (and the 20271028837115 REVOKE) carry over.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.subscriptions_due_for_renewal_reminder(p_days INT DEFAULT 7)
RETURNS TABLE (
  order_id    UUID,
  service_key TEXT,
  expires_at  TIMESTAMPTZ,
  buyer_email TEXT,
  buyer_name  TEXT
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT o.order_id, o.service_key, o.expires_at, u.email, u.display_name
  FROM public.orders o
  JOIN public.users u ON u.user_id = o.user_id
  WHERE o.status = 'paid'
    AND NOT o.trial
    AND o.expires_at IS NOT NULL
    AND o.expires_at > now()
    AND o.expires_at <= now() + make_interval(days => GREATEST(p_days, 1))
    AND u.email IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.renewal_reminder_log l
      WHERE l.order_id = o.order_id
        AND l.reminder_window = (GREATEST(p_days, 1) || 'd')
    )
  ORDER BY o.expires_at ASC
  LIMIT 200;
$$;

REVOKE ALL ON FUNCTION public.subscriptions_due_for_renewal_reminder(INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.subscriptions_due_for_renewal_reminder(INT) TO service_role;

-- ----------------------------------------------------------------------------
-- 4 · The trial's two emails (owner 2026-12-01, 723109bc: a reminder on day 4 and on the last day, saying how to keep
--     it; drawing frame 3). One row per running trial due for `p_kind`, not yet sent:
--       'trial-3d'    — from day 4 (3 days before the end) until the last day
--       'trial-last'  — the last day (the 24 h before the end)
--     Skipped once the shop already paid or has a payment in review. The lock is the existing renewal_reminder_log
--     (order_id, reminder_window = p_kind) — the caller inserts it first.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.maker_trials_due_for_email(p_kind TEXT)
RETURNS TABLE (
  order_id          UUID,
  service_key       TEXT,
  vendor_profile_id UUID,
  expires_at        TIMESTAMPTZ,
  buyer_email       TEXT,
  buyer_name        TEXT
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT o.order_id, o.service_key, o.vendor_profile_id, o.expires_at, u.email, u.display_name
    FROM public.orders o
    JOIN public.users u ON u.user_id = o.user_id
   WHERE o.trial
     AND o.expires_at IS NOT NULL
     AND u.email IS NOT NULL
     AND p_kind IN ('trial-3d', 'trial-last')
     AND CASE p_kind
           WHEN 'trial-3d' THEN now() >= o.expires_at - INTERVAL '4 days' AND now() < o.expires_at - INTERVAL '1 day'
           ELSE now() >= o.expires_at - INTERVAL '1 day' AND now() < o.expires_at
         END
     -- Already kept (a paid term, or a payment in review) → no "how to keep it" note.
     AND NOT EXISTS (
       SELECT 1 FROM public.orders p
        WHERE p.vendor_profile_id = o.vendor_profile_id
          AND NOT p.trial
          AND p.service_key IN (o.service_key, o.service_key || '_year')
          AND (p.status IN ('submitted', 'awaiting_payment') OR (p.status IN ('paid', 'fulfilled') AND p.expires_at > now()))
     )
     AND NOT EXISTS (
       SELECT 1 FROM public.renewal_reminder_log l
        WHERE l.order_id = o.order_id
          AND l.reminder_window = p_kind
     )
   ORDER BY o.expires_at ASC
   LIMIT 200;
$$;

COMMENT ON FUNCTION public.maker_trials_due_for_email(TEXT) IS
  'Owner 2026-12-01 (DECISION_LOG 723109bc): the maker trial''s two emails — trial-3d (from day 4) and trial-last (the last day). Skips a shop that already paid or has a payment in review. Lock: renewal_reminder_log (order_id, reminder_window = p_kind). Caller: runMakerTrialEmails (apps/web/lib/maker-trial-emails.server.ts). service_role only.';

REVOKE ALL ON FUNCTION public.maker_trials_due_for_email(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.maker_trials_due_for_email(TEXT) TO service_role;

COMMIT;

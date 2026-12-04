-- maker_card_on_file_and_auto_renew
-- Created via `pnpm migration:new` (scripts/new-migration.mjs). Idempotent: CREATE TABLE IF NOT EXISTS · ADD COLUMN IF
-- NOT EXISTS · DROP/CREATE POLICY · CREATE OR REPLACE FUNCTION · DROP/CREATE TRIGGER · REVOKE/GRANT.
--
-- ============================================================================
-- 💳 A MAKER KEPT BY CARD RENEWS BY ITSELF — THE CARD IS SAVED THROUGH MAYA VAULT, SWITCHED OFF UNTIL MAYA SAYS YES.
-- ============================================================================
-- ⚖ DECISION_LOG 2026-12-01, newest wins: 4f25fbd1 · af68afbf · f22db349 "STANDARD SUBSCRIPTION PRACTICE" (grace with
--   retries · receipt for every charge · 30 days' notice on a price increase · one-tap cancel, access to the period
--   end, no prorated refund) · 723109bc "NO CARD TO START THE TRIAL; CARD IS ASKED ONLY WHEN THE TRIAL ENDS".
--   Scope: specs MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md rev 3 §2.2 · §2.3 · §2.5 · §2.6. Drawing: specs
--   prototypes/maker_free_trial_card_on_file_2026-12-01 frames 5, 7, 8, 11. PR B of three (A: the trial · C: the
--   renewal job, with its own migration: orders.renews_order_id, vendor_maker_charges, the grace OR in the gate).
--
--   1 · NO CARD NUMBER, EXPIRY OR CVC IS EVER STORED, LOGGED OR SENT TO OUR SERVER. The browser tokenises the card with
--       the Vault PUBLIC key straight at Maya; we keep Maya's customer id, its card token, the last four and the type.
--   2 · `vendor_payment_cards` — the shop's saved card. Its Maya ids are service-role only (a column grant, below).
--   3 · `vendor_maker_subscriptions` — written when a first card payment settles; only card auto-renew has a row.
--       "Runs to" and "next charge" are always the latest maker order's expires_at, never copied here.
--   4 · `vendor_maker_price_notices` — a maker SKU's price going UP in `vendor_billing_catalog` writes one notice with
--       its 30-day effective date (a trigger). Subscribers renewing inside the window keep `agreed_price_php`.
--   5 · The Vault keys (`platform_integration_secrets`, AES-256-GCM like every key) and the admin switch
--       `platform_settings.maya_vault_enabled` — DEFAULT FALSE, read fail-closed: off = the Card choice is hidden and
--       everyone pays by hand (the shipped #8607 order).
--   6 · A Vault payment is an ordinary `maya_checkouts` row (checkout_id = Maya's payment id) so the shipped settle path,
--       receipt and admin desk handle it; `maya_checkouts.vault_card_id` marks it and names the card.
--
-- ── WHO IS AFFECTED ──────────────────────────────────────────────────────────
--   Nobody until an admin turns `maya_vault_enabled` on (Maya's production Vault keys are not issued yet). Three empty
--   tables, three nullable columns, one switch defaulting OFF, one trigger that only writes on a maker price RISE.
--
-- 🛑 NEVER APPLIED BY HAND. The pipeline (`supabase db push --include-all`) applies it after merge, on the owner's GO.
-- ============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';

-- ----------------------------------------------------------------------------
-- 1 · The switch and the Vault keys.
-- ----------------------------------------------------------------------------
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS maya_vault_enabled BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.platform_settings.maya_vault_enabled IS
  'Admin switch "Suppliers can keep a maker by card" (owner 2026-12-01, DECISION_LOG 723109bc), on the Maya Vault card at /admin/integrations. TRUE + both Vault keys = the Keep-it sheet offers Card (saved through Maya Vault, renews by itself). FALSE, unreadable or a missing key = the Card choice is hidden; everyone pays by hand. Read fail-closed (lib/maya-vault.server.ts).';

ALTER TABLE public.platform_integration_secrets
  ADD COLUMN IF NOT EXISTS maya_vault_public_key_enc TEXT,
  ADD COLUMN IF NOT EXISTS maya_vault_secret_key_enc TEXT;

COMMENT ON COLUMN public.platform_integration_secrets.maya_vault_public_key_enc IS
  'Maya Vault PUBLIC key, AES-256-GCM (lib/integration-config.ts resolveMayaVaultConfig). Maya''s design: it tokenises the card in the browser, so the page receives it only while the Vault switch is on. Never shown back.';
COMMENT ON COLUMN public.platform_integration_secrets.maya_vault_secret_key_enc IS
  'Maya Vault SECRET key, AES-256-GCM. Server only: customers, card links, charges, payment reads. Never shown back.';

-- ----------------------------------------------------------------------------
-- 2 · The shop's saved card. Pattern C read on the safe columns only; Pattern F admin; writes service role only.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vendor_payment_cards (
  card_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_profile_id  UUID NOT NULL REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  maya_customer_id   TEXT NOT NULL CHECK (length(maya_customer_id) BETWEEN 1 AND 64),
  maya_card_token    TEXT NOT NULL CHECK (length(maya_card_token) BETWEEN 1 AND 128),
  masked_pan         TEXT CHECK (masked_pan IS NULL OR length(masked_pan) <= 32),
  card_type          TEXT CHECK (card_type IS NULL OR length(card_type) <= 32),
  state              TEXT NOT NULL DEFAULT 'verifying' CHECK (state IN ('verifying', 'verified', 'failed', 'removed')),
  -- The requestReferenceNumber of the card link (Maya's 3DS check); one link, one row.
  link_rrn           TEXT UNIQUE CHECK (link_rrn IS NULL OR length(link_rrn) BETWEEN 1 AND 36),
  -- The maker order the first payment pays (the shop is present: it saves the card and pays in one go).
  first_order_id     UUID REFERENCES public.orders(order_id) ON DELETE SET NULL,
  added_by           UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
  verified_at        TIMESTAMPTZ,
  removed_at         TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.vendor_payment_cards IS
  'Owner 2026-12-01 (DECISION_LOG 723109bc, f22db349): a shop''s card saved through Maya Vault for maker auto-renew. Never a card number, expiry or CVC — Maya''s customer id, its card token, the last four (masked_pan) and the type. One verified card per shop. Writer: lib/maya-vault.server.ts (service role). Readers: the Toolkit maker page (safe columns), the renewal job (PR C).';

CREATE UNIQUE INDEX IF NOT EXISTS vendor_payment_cards_one_verified
  ON public.vendor_payment_cards (vendor_profile_id)
  WHERE state = 'verified';

CREATE INDEX IF NOT EXISTS vendor_payment_cards_shop_idx
  ON public.vendor_payment_cards (vendor_profile_id, created_at DESC);

ALTER TABLE public.vendor_payment_cards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vendor_payment_cards_shop_read ON public.vendor_payment_cards;
CREATE POLICY vendor_payment_cards_shop_read
  ON public.vendor_payment_cards
  FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));

DROP POLICY IF EXISTS vendor_payment_cards_admin_read ON public.vendor_payment_cards;
CREATE POLICY vendor_payment_cards_admin_read
  ON public.vendor_payment_cards
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

REVOKE ALL ON TABLE public.vendor_payment_cards FROM PUBLIC, anon, authenticated;
-- 🔒 The Maya ids stay service-role only: a column grant on the safe columns.
GRANT SELECT (card_id, vendor_profile_id, masked_pan, card_type, state, verified_at, removed_at, created_at)
  ON public.vendor_payment_cards TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.vendor_payment_cards TO service_role;

-- ----------------------------------------------------------------------------
-- 3 · A maker kept by card: one row per shop per maker, written when the first card payment settles.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vendor_maker_subscriptions (
  sub_id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_profile_id  UUID NOT NULL REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  -- The maker's MONTH SKU (vendor_tool_<tool>); `period` says month or year.
  tool_sku           TEXT NOT NULL CHECK (COALESCE(public.vendor_maker_sku_months(tool_sku), 0) = 1),
  period             TEXT NOT NULL CHECK (period IN ('month', 'year')),
  card_id            UUID NOT NULL REFERENCES public.vendor_payment_cards(card_id) ON DELETE RESTRICT,
  auto_renew         BOOLEAN NOT NULL DEFAULT TRUE,
  -- The price the shop was charged last; a renewal inside a price notice's 30 days keeps it (f22db349).
  agreed_price_php   NUMERIC(12,2) NOT NULL CHECK (agreed_price_php > 0),
  -- Written by the renewal job only (PR C): open through a declined renewal's 3 days.
  grace_until        TIMESTAMPTZ,
  renewal_off_at     TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vendor_profile_id, tool_sku)
);

COMMENT ON TABLE public.vendor_maker_subscriptions IS
  'Owner 2026-12-01 (DECISION_LOG 723109bc, f22db349): a maker kept by card renews by itself each month or year. One row per shop per maker (the month SKU), card payers only — by-hand payers have none. Runs-to and next charge are the latest maker order''s expires_at, never copied here. Writers: lib/maya-vault.server.ts (first payment settles · Turn off / back on renewal), the renewal job (grace_until, PR C). Reader: the Toolkit maker page.';

CREATE INDEX IF NOT EXISTS vendor_maker_subscriptions_due_idx
  ON public.vendor_maker_subscriptions (tool_sku)
  WHERE auto_renew;

ALTER TABLE public.vendor_maker_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vendor_maker_subscriptions_shop_read ON public.vendor_maker_subscriptions;
CREATE POLICY vendor_maker_subscriptions_shop_read
  ON public.vendor_maker_subscriptions
  FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));

DROP POLICY IF EXISTS vendor_maker_subscriptions_admin_read ON public.vendor_maker_subscriptions;
CREATE POLICY vendor_maker_subscriptions_admin_read
  ON public.vendor_maker_subscriptions
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

REVOKE ALL ON TABLE public.vendor_maker_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.vendor_maker_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.vendor_maker_subscriptions TO service_role;

-- ----------------------------------------------------------------------------
-- 4 · 30 days' notice on a maker price rise (f22db349). Pattern H read (catalog facts); the trigger is the writer.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vendor_maker_price_notices (
  notice_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku_code       TEXT NOT NULL CHECK (public.vendor_maker_sku_months(sku_code) IS NOT NULL),
  old_price_php  NUMERIC(12,2) NOT NULL CHECK (old_price_php >= 0),
  new_price_php  NUMERIC(12,2) NOT NULL,
  noticed_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  effective_at   TIMESTAMPTZ NOT NULL,
  emailed_at     TIMESTAMPTZ,
  CHECK (new_price_php > old_price_php),
  CHECK (effective_at >= noticed_at + INTERVAL '30 days')
);

COMMENT ON TABLE public.vendor_maker_price_notices IS
  'Owner 2026-12-01 (DECISION_LOG f22db349): 30 days'' notice on a maker price increase. One row per rise of a maker SKU''s vendor_billing_catalog.price_php (trigger vendor_billing_catalog_maker_price_notice). Renewals before effective_at keep the subscriber''s agreed price. Readers: the Toolkit maker page (frame 11), the price-notice email (runMakerPriceNoticeEmails, which stamps emailed_at), the renewal job (PR C).';

CREATE INDEX IF NOT EXISTS vendor_maker_price_notices_sku_idx
  ON public.vendor_maker_price_notices (sku_code, effective_at DESC);

ALTER TABLE public.vendor_maker_price_notices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vendor_maker_price_notices_read ON public.vendor_maker_price_notices;
CREATE POLICY vendor_maker_price_notices_read
  ON public.vendor_maker_price_notices
  FOR SELECT TO authenticated
  USING (true);

REVOKE ALL ON TABLE public.vendor_maker_price_notices FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.vendor_maker_price_notices TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.vendor_maker_price_notices TO service_role;

CREATE OR REPLACE FUNCTION public.vendor_billing_catalog_maker_price_notice()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF public.vendor_maker_sku_months(NEW.sku_code) IS NOT NULL
     AND OLD.price_php IS NOT NULL
     AND NEW.price_php IS NOT NULL
     AND NEW.price_php > OLD.price_php THEN
    -- 30 days' notice (owner 2026-12-01, f22db349). TS twin: MAKER_PRICE_NOTICE_DAYS (lib/maker-subscription.ts).
    INSERT INTO public.vendor_maker_price_notices (sku_code, old_price_php, new_price_php, noticed_at, effective_at)
    VALUES (NEW.sku_code, OLD.price_php, NEW.price_php, now(), now() + INTERVAL '30 days');
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.vendor_billing_catalog_maker_price_notice() IS
  'Owner 2026-12-01 (DECISION_LOG f22db349): a maker SKU''s price going UP writes one vendor_maker_price_notices row, effective 30 days later. A decrease writes nothing (it applies at once: the renewal charges the lower price). Internal.';

REVOKE ALL ON FUNCTION public.vendor_billing_catalog_maker_price_notice() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS vendor_billing_catalog_maker_price_notice ON public.vendor_billing_catalog;
CREATE TRIGGER vendor_billing_catalog_maker_price_notice
  AFTER UPDATE OF price_php ON public.vendor_billing_catalog
  FOR EACH ROW
  EXECUTE FUNCTION public.vendor_billing_catalog_maker_price_notice();

-- ----------------------------------------------------------------------------
-- 5 · A Vault payment rides the shipped Maya settle path: mark which checkouts were a saved card.
-- ----------------------------------------------------------------------------
ALTER TABLE public.maya_checkouts
  ADD COLUMN IF NOT EXISTS vault_card_id UUID REFERENCES public.vendor_payment_cards(card_id) ON DELETE SET NULL;

COMMENT ON COLUMN public.maya_checkouts.vault_card_id IS
  'Owner 2026-12-01 (723109bc): set when this "checkout" is a charge of a card saved through Maya Vault (checkout_id = Maya''s payment id). Settled with the Vault keys (app/admin/payments/maya.ts settleMaya); a settled first payment starts the maker''s auto-renew (vendor_maker_subscriptions).';

COMMIT;

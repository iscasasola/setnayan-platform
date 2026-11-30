-- meta_ads_dormant
-- ============================================================================
-- SETNAYAN CREATES ITS OWN FACEBOOK ADS — and ships ON HOLD.
--
-- Owner rulings (specs DECISION_LOG, 2026-11-28 and 2026-11-30):
--   · "Max in a month for setnayan until i change it in admin" — ₱30,000 a month
--     boost cap, an admin setting, every ad refused once it would pass the cap.
--   · Split 50% supplier posts · 30% host posts · 20% 8 PM posts that did well.
--   · Boost mode = API (owner 30 Nov, with Meta's "Choose ad type" screen).
--   · Auto ads "Launch on their own" inside the cap, the split and the running limit.
--   · "we can plan this and install it and just be on hold until all our settings
--     are correct" — so this ships DORMANT: ads_enabled = FALSE and no ad account,
--     and nothing calls Meta's ad API until the owner sets both in admin.
--
-- WHAT IS NOT HERE, ON PURPOSE
--   · No token column. Ads use the SAME Meta System User token the Page already
--     posts with (platform_integration_secrets.meta_page_access_token_enc), once the
--     owner regenerates it with ads_management + ads_read added. One credential,
--     one place — a second token column would be a second source of truth.
--   · No guessed money. monthly_cap_php = 30000 and the 50/30/20 split are the
--     owner's numbers. vat_rate = 0.12 is the Philippine VAT on digital services
--     (RA 12023), so the cap counts what the card is charged. The auto ad's daily
--     amount and length have NO default: auto mode cannot launch until the owner
--     types them.
--   · No browser access. All three tables are service-role only (RLS on, no
--     policy, every grant to anon/authenticated revoked) — the admin reads them
--     through the admin client after requireAdmin(), so the exposure surface does
--     not widen.
--
-- Additive + idempotent → safe on the live pilot.
-- ============================================================================

BEGIN;

-- ── 1 · meta_ads_settings — single row, the ads switchboard ──────────────────
CREATE TABLE IF NOT EXISTS public.meta_ads_settings (
  id                    BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  -- THE HOLD SWITCH. FALSE = nothing is sent to Meta's ad API at all.
  ads_enabled           BOOLEAN NOT NULL DEFAULT FALSE,
  -- Auto ads launch on their own (owner 30 Nov) — only while this AND ads_enabled.
  auto_enabled          BOOLEAN NOT NULL DEFAULT FALSE,
  -- The owner's Meta ad account, e.g. act_1234567890 (non-secret id).
  ad_account_id         TEXT CHECK (ad_account_id IS NULL OR ad_account_id ~ '^act_[0-9]{5,25}$'),
  monthly_cap_php       NUMERIC(12,2) NOT NULL DEFAULT 30000 CHECK (monthly_cap_php > 0),
  vat_rate              NUMERIC(5,4)  NOT NULL DEFAULT 0.12  CHECK (vat_rate >= 0 AND vat_rate <= 0.5),
  split_supplier_pct    SMALLINT NOT NULL DEFAULT 50 CHECK (split_supplier_pct BETWEEN 0 AND 100),
  split_host_pct        SMALLINT NOT NULL DEFAULT 30 CHECK (split_host_pct BETWEEN 0 AND 100),
  split_did_well_pct    SMALLINT NOT NULL DEFAULT 20 CHECK (split_did_well_pct BETWEEN 0 AND 100),
  max_running           SMALLINT NOT NULL DEFAULT 3 CHECK (max_running BETWEEN 1 AND 10),
  test_days             SMALLINT NOT NULL DEFAULT 2 CHECK (test_days BETWEEN 0 AND 7),
  -- Auto ads: the owner types these. NULL = auto mode stays still.
  auto_daily_budget_php NUMERIC(12,2) CHECK (auto_daily_budget_php IS NULL OR auto_daily_budget_php > 0),
  auto_run_days         SMALLINT CHECK (auto_run_days IS NULL OR auto_run_days BETWEEN 1 AND 30),
  -- Which auto rules are on: {"supplier":true,"host":true,"did_well":true}
  auto_rules            JSONB NOT NULL DEFAULT '{"supplier":true,"host":true,"did_well":true}',
  -- The two audience presets (location keys, ages, interests) picked from Meta's own
  -- search in admin. Empty until the owner saves them; auto skips a bucket whose
  -- preset has no location.
  audience_presets      JSONB NOT NULL DEFAULT '{}',
  -- Cron-free throttle + claim for runAdsTick() (lib/social/meta-ads/tick.ts).
  last_tick_at          TIMESTAMPTZ,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT meta_ads_settings_split_is_whole
    CHECK (split_supplier_pct + split_host_pct + split_did_well_pct = 100)
);

COMMENT ON TABLE public.meta_ads_settings IS
  'Single-row Meta ads switchboard (owner 2026-11-28 cap + split; 2026-11-30 API boosting, auto ads launch on their own, ship on hold). ads_enabled ships FALSE: nothing reaches Meta''s ad API until the owner sets ad_account_id and flips it in /admin/studio?tab=facebook-ads. Service-role only.';
COMMENT ON COLUMN public.meta_ads_settings.monthly_cap_php IS
  'Owner 2026-11-28: "Max in a month for setnayan until i change it in admin". Counts gross (Meta spend × (1 + vat_rate)); an ad''s whole budget is reserved against its start month at creation.';
COMMENT ON COLUMN public.meta_ads_settings.vat_rate IS
  'Philippine VAT on digital services (RA 12023) added on top of Meta''s spend figure, so the cap is what the card is charged. Check against the first Meta invoice.';

ALTER TABLE public.meta_ads_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.meta_ads_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.meta_ads_settings TO service_role;

INSERT INTO public.meta_ads_settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;

-- ── 2 · meta_ads — every ad Setnayan creates on Meta ─────────────────────────
CREATE TABLE IF NOT EXISTS public.meta_ads (
  ad_id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Short tag carried on the ad's link as utm_campaign (our own counts, no pixel).
  code              TEXT NOT NULL UNIQUE CHECK (code ~ '^ad-[a-z0-9]{6,16}$'),
  origin            TEXT NOT NULL CHECK (origin IN ('manual', 'auto')),
  -- boost: a few days · always_on: one long ad, up to 30 days (owner 30 Nov).
  kind              TEXT NOT NULL DEFAULT 'boost' CHECK (kind IN ('boost', 'always_on')),
  bucket            TEXT NOT NULL CHECK (bucket IN ('supplier', 'host', 'did_well')),
  goal              TEXT NOT NULL CHECK (goal IN ('traffic', 'engagement', 'page_followers', 'awareness')),
  social_post_id    UUID REFERENCES public.social_posts(post_id) ON DELETE SET NULL,
  -- The Facebook post boosted as-is ("<page id>_<post id>"); NULL for a new ad.
  facebook_post_id  TEXT,
  -- {"message","image_url","b":{"message","image_url"}} — b only for an A/B test.
  creative          JSONB NOT NULL DEFAULT '{}',
  link_url          TEXT,
  audience          JSONB NOT NULL DEFAULT '{}',
  daily_budget_php  NUMERIC(12,2) NOT NULL CHECK (daily_budget_php > 0),
  test_days         SMALLINT NOT NULL DEFAULT 0 CHECK (test_days BETWEEN 0 AND 7),
  run_days          SMALLINT NOT NULL CHECK (run_days BETWEEN 1 AND 30),
  -- Gross (incl. VAT) amount held against month_key from creation.
  reserved_php      NUMERIC(12,2) NOT NULL CHECK (reserved_php > 0),
  month_key         TEXT NOT NULL CHECK (month_key ~ '^[0-9]{4}-[0-9]{2}$'),
  starts_at         TIMESTAMPTZ,
  ends_at           TIMESTAMPTZ,
  status            TEXT NOT NULL DEFAULT 'next_up'
                    CHECK (status IN ('next_up', 'test_running', 'running', 'paused',
                                      'ended', 'stopped', 'skipped', 'failed')),
  winner            TEXT CHECK (winner IS NULL OR winner IN ('a', 'b')),
  meta_campaign_id  TEXT,
  meta_test_adset_id TEXT,
  meta_adset_id     TEXT,
  meta_ad_ids       JSONB NOT NULL DEFAULT '{}',
  -- Net spend as Meta reports it, and Meta's own delivery counts.
  spend_php         NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (spend_php >= 0),
  link_clicks       INTEGER NOT NULL DEFAULT 0,
  engagements       INTEGER NOT NULL DEFAULT 0,
  reach             INTEGER NOT NULL DEFAULT 0,
  synced_at         TIMESTAMPTZ,
  last_error        TEXT,
  created_by        UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.meta_ads IS
  'Facebook ads Setnayan creates through the Marketing API (owner 2026-11-30). reserved_php (gross, incl. VAT) counts against month_key from creation until the ad ends; then spend × (1 + vat_rate) counts instead. Written only by lib/social/meta-ads/*. Service-role only.';

CREATE INDEX IF NOT EXISTS meta_ads_month_idx ON public.meta_ads (month_key);
CREATE INDEX IF NOT EXISTS meta_ads_status_idx ON public.meta_ads (status);
-- Auto never boosts the same post twice in a month.
CREATE UNIQUE INDEX IF NOT EXISTS meta_ads_one_auto_boost_per_post_month
  ON public.meta_ads (social_post_id, month_key)
  WHERE origin = 'auto' AND social_post_id IS NOT NULL AND status <> 'skipped';

ALTER TABLE public.meta_ads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.meta_ads FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.meta_ads TO service_role;

-- ── 3 · social_post_engagement — how a published post did, read from Facebook ─
-- The 20% "did well" bucket ranks 8 PM posts by comments + shares. Nothing stored
-- this before; the flush reads it with the Page token it already holds.
CREATE TABLE IF NOT EXISTS public.social_post_engagement (
  post_id    UUID PRIMARY KEY REFERENCES public.social_posts(post_id) ON DELETE CASCADE,
  reactions  INTEGER NOT NULL DEFAULT 0 CHECK (reactions >= 0),
  comments   INTEGER NOT NULL DEFAULT 0 CHECK (comments >= 0),
  shares     INTEGER NOT NULL DEFAULT 0 CHECK (shares >= 0),
  read_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.social_post_engagement IS
  'Facebook reactions / comments / shares of a published social_posts row, read with the Page token (pages_read_engagement) by the ads tick. Feeds the 20% "8 PM posts that did well" auto rule. Service-role only.';

ALTER TABLE public.social_post_engagement ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.social_post_engagement FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.social_post_engagement TO service_role;

-- ── PROVE IT ────────────────────────────────────────────────────────────────
DO $$
DECLARE t TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.meta_ads_settings WHERE id AND NOT ads_enabled AND NOT auto_enabled
                   AND ad_account_id IS NULL AND auto_daily_budget_php IS NULL) THEN
    RAISE EXCEPTION 'meta_ads_settings must ship on hold: ads off, auto off, no ad account, no auto budget';
  END IF;
  FOREACH t IN ARRAY ARRAY['meta_ads_settings', 'meta_ads', 'social_post_engagement'] LOOP
    IF has_table_privilege('anon', 'public.' || t, 'SELECT')
       OR has_table_privilege('authenticated', 'public.' || t, 'SELECT') THEN
      RAISE EXCEPTION 'a browser role can read public.% — these tables are service-role only', t;
    END IF;
  END LOOP;
END $$;

COMMIT;

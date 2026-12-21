-- shoe_maker_shop_designs_and_feet
-- Created via `pnpm migration:new`. Idempotent: CREATE TABLE IF NOT EXISTS (+ ENABLE ROW LEVEL SECURITY in this same
-- migration) · DROP/CREATE POLICY · CREATE OR REPLACE FUNCTION · DROP/CREATE TRIGGER · REVOKE/GRANT.
--
-- 👟 THE SHOE MAKER'S TABLES — owner, 21 Dec 2026, verbatim: *"make ring maker and other makers live"* (the owner's GO
-- for the Shoe Maker's remaining steps and this migration; specs SHOE_MAKER_PLAN_2026-12-12 S4: *"A migration for the
-- shop library, the designs and the client's feet; it follows the cake and gown tables"*). Additive only — no existing
-- row, policy or grant changes.
--
-- RULE 0 — what was checked before adding anything: the Cake Maker (20271356877338: vendor_cake_makers, cake_designs)
-- and the Gown Maker (20271365509280: vendor_gown_makers, gown_designs, gown_fittings) are copied in shape — one row per
-- shop for its options, the sent design keyed to its chat, RLS on at create, REVOKE ALL then GRANT SELECT, only the
-- server writes (service role, after lib/shoe-shop.ts / lib/shoe-config.ts sanitize*).
--
--   1. vendor_shoe_makers — the shop's library: the types, materials and embellishments it makes, its usual making
--      days, its house rules and its OWN prices (centavos the shop typed; none in code). The shop's own members read.
--   2. shoe_designs — a design a client sent from their chat with the shop: the sanitized config, its words, and the
--      feet it was sent with (personal data, stored only on Send). Readers: the chat's members (the event's hosts,
--      that shop, its Account Manager on their own clients — the cake_designs / gown_designs shape). Its shop is its
--      chat's shop (trigger).
--   3. shoe_fittings — the shoemaker's own fit for one design (the last, the measured numbers, the build notes): the
--      shop only, like gown_fittings.
--   4. shoe_client_feet — the client's feet kept on THEIR OWN Setnayan record (plan §4.3, owner 12 Dec: *"yes"*), so a
--      second pair or a second shop can start from them, only with their yes (they pick it in the designer). The
--      person alone reads it; a shop never does (a shop sees feet only inside a design that was sent to it).
--
-- ── WHO IS AFFECTED ──────────────────────────────────────────────────────────
--   Nobody yet: four new, empty tables. Nothing reads them until the Shoe Maker is on sale (S6).
--
-- 🛑 NEVER APPLIED BY HAND. The pipeline (`supabase db push --include-all`) applies it after merge.

BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1 ─ the shop's library, once per shop ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.vendor_shoe_makers (
  vendor_profile_id  UUID        PRIMARY KEY REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  options            JSONB       NOT NULL CHECK (jsonb_typeof(options) = 'object' AND pg_column_size(options) <= 16384),
  updated_by         UUID        NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.vendor_shoe_makers ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.vendor_shoe_makers IS
  'Shoe Maker (2026-12-21): one shop''s library, set once on Shop › Your widgets › Shoe Maker — the types, materials and embellishments it makes, its usual making days, its house rules and its own prices (centavos the shop typed; lib/shoe-shop.ts ShoeShopOptions, sanitized before every write). A row = the shop set it up. The shop''s own members read; only the server writes (service role, shoe_tool op save). A client never reads it: the server hands the designer the lists, never the prices.';

DROP POLICY IF EXISTS vendor_shoe_makers_own_read ON public.vendor_shoe_makers;
CREATE POLICY vendor_shoe_makers_own_read
  ON public.vendor_shoe_makers
  FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));

REVOKE ALL ON TABLE public.vendor_shoe_makers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.vendor_shoe_makers TO authenticated;

-- 2 ─ the sent design ───────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.shoe_designs (
  design_id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_profile_id  UUID        NOT NULL REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  thread_id          UUID        NOT NULL REFERENCES public.chat_threads(thread_id) ON DELETE CASCADE,
  config             JSONB       NOT NULL CHECK (jsonb_typeof(config) = 'object' AND pg_column_size(config) <= 8192),
  design             JSONB       NOT NULL CHECK (jsonb_typeof(design) = 'object' AND pg_column_size(design) <= 16384),
  -- The feet it was sent with (lib/shoe-fit.ts ShoeFeet) — personal data, stored only when the client presses Send.
  -- NULL = sent with a chart size or none: the shoemaker measures.
  feet               JSONB       NULL CHECK (feet IS NULL OR (jsonb_typeof(feet) = 'object' AND pg_column_size(feet) <= 4096)),
  created_by         UUID        NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.shoe_designs ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS shoe_designs_thread_idx ON public.shoe_designs (thread_id, created_at DESC);
CREATE INDEX IF NOT EXISTS shoe_designs_shop_idx ON public.shoe_designs (vendor_profile_id, created_at DESC);

COMMENT ON TABLE public.shoe_designs IS
  'Shoe Maker (2026-12-21): a pair a client sent from their chat with a shop — the sanitized config (lib/shoe-config.ts), its words as the client saw them (lib/shoe-maker.ts ShoeDesign, so a later change to the shop''s library never rewrites it) and the feet it was sent with (personal data, stored only on Send; NULL = the shoemaker measures). NO PRICE IS STORED HERE: the shop quotes. The chat message names its design_id ("Design ref:"). Readers: the chat''s members (the event''s hosts, that shop, its Account Manager on their own clients — the cake_designs / gown_designs shape) and the shop. Only the server writes (shoe_tool op send).';

-- A design's shop is its chat's shop: the shop arm of the read policy rests on this, so it is held here too.
CREATE OR REPLACE FUNCTION public.shoe_designs_shop_is_the_threads()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.chat_threads t
     WHERE t.thread_id = NEW.thread_id
       AND t.vendor_profile_id = NEW.vendor_profile_id
  ) THEN
    RAISE EXCEPTION 'shoe_designs: the design''s shop must be its chat''s shop'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS shoe_designs_shop_is_the_threads ON public.shoe_designs;
CREATE TRIGGER shoe_designs_shop_is_the_threads
  BEFORE INSERT OR UPDATE OF thread_id, vendor_profile_id ON public.shoe_designs
  FOR EACH ROW EXECUTE FUNCTION public.shoe_designs_shop_is_the_threads();

REVOKE ALL ON FUNCTION public.shoe_designs_shop_is_the_threads() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS shoe_designs_member_read ON public.shoe_designs;
CREATE POLICY shoe_designs_member_read
  ON public.shoe_designs
  FOR SELECT TO authenticated
  USING (
    vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    OR thread_id IN (
      SELECT t.thread_id FROM public.chat_threads t
      WHERE t.event_id IN (SELECT public.current_couple_event_ids())
         OR t.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
         -- An Account Manager (role agent) reads the designs in their OWN clients' chats — the clause the chat,
         -- cake_designs and gown_designs use.
         OR (
           t.vendor_profile_id IN (SELECT public.current_vendor_ids('viewer'))
           AND t.event_id IN (SELECT public.agent_customer_event_ids())
         )
    )
  );

REVOKE ALL ON TABLE public.shoe_designs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.shoe_designs TO authenticated;

-- 3 ─ the shoemaker's own fit ───────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.shoe_fittings (
  design_id   UUID        PRIMARY KEY REFERENCES public.shoe_designs(design_id) ON DELETE CASCADE,
  -- The shoemaker's numbers and notes for this pair (lib/shoe-fit.ts ShoeFit): the measured feet, the last, the
  -- build notes. A measured number outranks the client's, which outranks the chart.
  fit         JSONB       NOT NULL CHECK (jsonb_typeof(fit) = 'object' AND pg_column_size(fit) <= 4096),
  fit_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by  UUID        NULL REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.shoe_fittings ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.shoe_fittings IS
  'Shoe Maker (2026-12-21): the shoemaker''s own fit for one sent pair — the feet as measured, the last, the build notes (lib/shoe-fit.ts ShoeFit). The shop only: the client, the event''s other hosts and any other shop read nothing here. Only the server writes (shoe_tool op fit).';

DROP POLICY IF EXISTS shoe_fittings_shop_read ON public.shoe_fittings;
CREATE POLICY shoe_fittings_shop_read
  ON public.shoe_fittings
  FOR SELECT TO authenticated
  USING (
    design_id IN (
      SELECT d.design_id FROM public.shoe_designs d
      WHERE d.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    )
  );

REVOKE ALL ON TABLE public.shoe_fittings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.shoe_fittings TO authenticated;

-- 4 ─ the client's own feet, on their own record ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.shoe_client_feet (
  user_id     UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  feet        JSONB       NOT NULL CHECK (jsonb_typeof(feet) = 'object' AND pg_column_size(feet) <= 4096),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.shoe_client_feet ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.shoe_client_feet IS
  'Shoe Maker (2026-12-21; specs SHOE_MAKER_PLAN_2026-12-12 §4.3, owner 12 Dec "yes"): a person''s own feet (lib/shoe-fit.ts ShoeFeet), kept on their record when they tick "Keep my feet for my next pair" on Send. They start a later pair from them only by picking them. The person alone reads it; no shop reads it (a shop sees feet only inside a design sent to it). Only the server writes (shoe_tool op send / forget). Gone with the account.';

DROP POLICY IF EXISTS shoe_client_feet_own_read ON public.shoe_client_feet;
CREATE POLICY shoe_client_feet_own_read
  ON public.shoe_client_feet
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON TABLE public.shoe_client_feet FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.shoe_client_feet TO authenticated;

COMMIT;

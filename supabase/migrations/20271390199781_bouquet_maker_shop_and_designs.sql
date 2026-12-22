-- bouquet_maker_shop_and_designs
--
-- 💐 THE BOUQUET MAKER — specs BOUQUET_MAKER_PLAN_2026-12-22, phase B2 (shop designs, NOT on sale). Owner, 22 Dec 2026:
-- "keep building the next versions of the makers". Additive only — every existing row reads exactly as before. The Bag
-- and Ring makers' tables are the pattern (20271387468867_bag_maker_style_list_and_tables.sql,
-- 20271388261163_ring_maker_shop_and_designs.sql).
--
-- RULE 0 — what was checked before adding anything:
--   • The florist's library is set ONCE PER SHOP, as every maker's is (vendor_bag_makers, vendor_ring_makers): one jsonb
--     row per shop, written only by the server after lib/bouquet-maker.ts sanitizeBouquetShopOptions.
--   • The sent design follows bag_designs: thread members read it, only the server writes it. It stores NO estimate and
--     NO amount (the bride never sees a cost; the florist's quote is figured from its own list when it reads the card).
--   • The maker's gate needs nothing new: lib/makers.ts keeps the Bouquet Maker `tool: null` (not on sale), so no shop
--     opens it. Its two price rows (vendor_tool_bouquet_tool, vendor_tool_bouquet_tool_year) stay stored and OFF — this
--     migration touches no amount, fee, price row or trial.
--   What is added:
--   1. vendor_bouquet_makers — one florist's Bouquet Maker library and its own prices (lib/bouquet-maker.ts
--      BouquetShopOptions). The shop's own members read it; only the server writes.
--   2. bouquet_designs — a design a bride SENT in the chat: the sanitized config (lib/bouquet-config.ts BouquetConfig)
--      and the flower counts she saw (words only), named by the chat message's "Design ref:".

BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1 ─ the florist's library, once per shop
CREATE TABLE IF NOT EXISTS public.vendor_bouquet_makers (
  vendor_profile_id  UUID        PRIMARY KEY REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  options            JSONB       NOT NULL CHECK (jsonb_typeof(options) = 'object' AND pg_column_size(options) <= 16384),
  updated_by         UUID        NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.vendor_bouquet_makers ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.vendor_bouquet_makers IS
  'Bouquet Maker (BOUQUET_MAKER_PLAN_2026-12-22 B2): one florist''s library (lib/bouquet-maker.ts BouquetShopOptions) — the shapes, flowers and the colours it gets each in, accents, greens, wraps, pearl pins, its copies rules, and its own prices (none invented; an unpriced item is said, never guessed). A row = the library is set up. The shop''s own members read; only the server writes (service role, after sanitizeBouquetShopOptions). A bride''s Bouquet Maker reads it server-side, scoped to the shop of her own chat.';

DROP POLICY IF EXISTS vendor_bouquet_makers_own_read ON public.vendor_bouquet_makers;
CREATE POLICY vendor_bouquet_makers_own_read
  ON public.vendor_bouquet_makers
  FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));

REVOKE ALL ON TABLE public.vendor_bouquet_makers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.vendor_bouquet_makers TO authenticated;

-- 2 ─ the sent design
CREATE TABLE IF NOT EXISTS public.bouquet_designs (
  design_id   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id   UUID        NOT NULL REFERENCES public.chat_threads(thread_id) ON DELETE CASCADE,
  config      JSONB       NOT NULL CHECK (jsonb_typeof(config) = 'object' AND pg_column_size(config) <= 8192),
  counts      JSONB       NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(counts) = 'object' AND pg_column_size(counts) <= 1024),
  created_by  UUID        NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.bouquet_designs ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS bouquet_designs_thread_idx ON public.bouquet_designs (thread_id, created_at DESC);

COMMENT ON TABLE public.bouquet_designs IS
  'Bouquet Maker (BOUQUET_MAKER_PLAN_2026-12-22 B2): a design a bride sent from "Design a bouquet" in the chat — the sanitized config (lib/bouquet-config.ts BouquetConfig: shape, size, flowers and colours, accents, greens, wrap, the named copies for her entourage) and counts (the flower counts the 3D showed her, words only). No price is stored: the florist''s quote is built from vendor_bouquet_makers at read time. The chat message names its design_id ("Design ref:"). Thread members read; only the server writes (service role, after sanitizeBouquetConfig).';

DROP POLICY IF EXISTS bouquet_designs_member_read ON public.bouquet_designs;
CREATE POLICY bouquet_designs_member_read
  ON public.bouquet_designs
  FOR SELECT TO authenticated
  USING (
    thread_id IN (
      SELECT t.thread_id FROM public.chat_threads t
      WHERE t.event_id IN (SELECT public.current_couple_event_ids())
         OR t.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
         -- An Account Manager (role agent) reads the bouquet cards in their OWN clients' chats — the clause the chat,
         -- bag_designs and ring_designs use.
         OR (
           t.vendor_profile_id IN (SELECT public.current_vendor_ids('viewer'))
           AND t.event_id IN (SELECT public.agent_customer_event_ids())
         )
    )
  );

REVOKE ALL ON TABLE public.bouquet_designs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.bouquet_designs TO authenticated;

COMMIT;

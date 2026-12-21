-- bag_maker_style_list_and_tables
--
-- 👜 THE BAG MAKER (specs BAG_MAKER_PLAN_2026-12-12, steps B2 + B3). Owner GO, 21 Dec 2026, verbatim: "make ring maker
-- and other makers live". Additive only — every existing row reads exactly as before, except the one Style list below.
--
-- RULE 0 — what was checked before adding anything:
--   • The shop's library is set ONCE PER SHOP, as the Cake and Gown makers' are (vendor_cake_makers, vendor_gown_makers):
--     one jsonb row per shop, written only by the server after lib/bag-maker.ts sanitizeBagShopOptions.
--   • The sent design follows cake_designs / gown_designs: thread members read it, only the server writes it. Unlike
--     cake_designs it stores NO estimate and NO amount (the Gown Maker's rule: the bride never sees a cost; the shop's
--     quote is figured from its own list when the shop reads the card).
--   • The maker's gate needs nothing new: vendor_store_tool_open and vendor_maker_sku_months already know bag_tool, and
--     its two price rows (vendor_tool_bag_tool, vendor_tool_bag_tool_year) are stored and stay OFF here (B6 turns
--     them on). No amount, fee or price row is touched by this migration.
--   What is added / changed:
--   1. The live "Style" choice list of the bridal_bags_clutches starting What's included (Clutch · Pouch · Wristlet)
--      gains the maker's shapes (plan §11.6): Box, Frame purse, Half-moon, Top-handle, Bucket, Mini crossbody. The
--      options already there keep their place; a re-run adds nothing twice.
--   2. vendor_bag_makers — one shop's Bag Maker library and its own prices (lib/bag-maker.ts BagShopOptions).
--   3. bag_designs — a design a bride SENT in the chat (lib/bag-config.ts BagConfig, sanitized), named by the chat
--      message's "Design ref:".

BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1 ─ the Style list gains the maker's shapes (§11.6)
UPDATE public.service_included_templates t
   SET rows = (
         SELECT jsonb_agg(
                  CASE
                    WHEN e.r->>'name' = 'Style' AND e.r->>'kind' = 'choice' AND jsonb_typeof(e.r->'options') = 'array'
                    THEN jsonb_set(e.r, '{options}', (e.r->'options') || COALESCE((
                           SELECT jsonb_agg(to_jsonb(n.x) ORDER BY n.ord)
                             FROM unnest(ARRAY['Box', 'Frame purse', 'Half-moon', 'Top-handle', 'Bucket', 'Mini crossbody']) WITH ORDINALITY AS n(x, ord)
                            WHERE NOT ((e.r->'options') ? n.x)
                         ), '[]'::jsonb))
                    ELSE e.r
                  END
                  ORDER BY e.i)
           FROM jsonb_array_elements(t.rows) WITH ORDINALITY AS e(r, i)
       ),
       updated_at = now()
 WHERE t.canonical_service = 'bridal_bags_clutches'
   AND t.rows @> '[{"name": "Style", "kind": "choice"}]'::jsonb
   AND NOT (
     SELECT bool_and(((s.r)->'options') ?& ARRAY['Box', 'Frame purse', 'Half-moon', 'Top-handle', 'Bucket', 'Mini crossbody'])
       FROM jsonb_array_elements(t.rows) AS s(r)
      WHERE s.r->>'name' = 'Style' AND s.r->>'kind' = 'choice'
   );

-- 2 ─ the shop's library, once per shop
CREATE TABLE IF NOT EXISTS public.vendor_bag_makers (
  vendor_profile_id  UUID        PRIMARY KEY REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  options            JSONB       NOT NULL CHECK (jsonb_typeof(options) = 'object' AND pg_column_size(options) <= 16384),
  updated_by         UUID        NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.vendor_bag_makers ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.vendor_bag_makers IS
  'Bag Maker (2026-12-21, specs BAG_MAKER_PLAN_2026-12-12): one shop''s Bag Maker library and its own prices, set once on Shop › Your widgets › Bag Maker (lib/bag-maker.ts BagShopOptions; a price is the shop''s own, NULL = not priced). A row = the shop''s Bag Maker is set up. The shop''s own members read; only the server writes (service role, after sanitizeBagShopOptions). A bride''s designer reads only the shop''s offer (no prices), server-side, scoped to the shop of her own chat.';

DROP POLICY IF EXISTS vendor_bag_makers_own_read ON public.vendor_bag_makers;
CREATE POLICY vendor_bag_makers_own_read
  ON public.vendor_bag_makers
  FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));

REVOKE ALL ON TABLE public.vendor_bag_makers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.vendor_bag_makers TO authenticated;

-- 3 ─ the sent design
CREATE TABLE IF NOT EXISTS public.bag_designs (
  design_id   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id   UUID        NOT NULL REFERENCES public.chat_threads(thread_id) ON DELETE CASCADE,
  config      JSONB       NOT NULL CHECK (jsonb_typeof(config) = 'object' AND pg_column_size(config) <= 16384),
  created_by  UUID        NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.bag_designs ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS bag_designs_thread_idx ON public.bag_designs (thread_id, created_at DESC);

COMMENT ON TABLE public.bag_designs IS
  'Bag Maker (2026-12-21): a design a bride sent from "Design a bag" in the chat — the sanitized config only (lib/bag-config.ts BagConfig: shape, size, materials, closure, strap, details, initials, entourage copies). No price and no estimate, ever: the shop''s quote is figured from its own list when the shop reads the card. The chat message names its design_id ("Design ref:"). Thread members read; only the server writes (service role, after sanitizeBagConfig).';

DROP POLICY IF EXISTS bag_designs_member_read ON public.bag_designs;
CREATE POLICY bag_designs_member_read
  ON public.bag_designs
  FOR SELECT TO authenticated
  USING (
    thread_id IN (
      SELECT t.thread_id FROM public.chat_threads t
      WHERE t.event_id IN (SELECT public.current_couple_event_ids())
         OR t.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
         -- An Account Manager (role agent) reads the bag cards in their OWN clients' chats — the clause the chat uses.
         OR (
           t.vendor_profile_id IN (SELECT public.current_vendor_ids('viewer'))
           AND t.event_id IN (SELECT public.agent_customer_event_ids())
         )
    )
  );

REVOKE ALL ON TABLE public.bag_designs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.bag_designs TO authenticated;

-- ── post-conditions ─────────────────────────────────────────────────────────
DO $guard$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM public.service_included_templates t, jsonb_array_elements(t.rows) AS s(r)
     WHERE t.canonical_service = 'bridal_bags_clutches'
       AND s.r->>'name' = 'Style' AND s.r->>'kind' = 'choice'
       AND NOT ((s.r->'options') ?& ARRAY['Box', 'Frame purse', 'Half-moon', 'Top-handle', 'Bucket', 'Mini crossbody'])
  ) THEN
    RAISE EXCEPTION 'refusing to apply: the bridal bags Style list does not carry every Bag Maker shape';
  END IF;
END;
$guard$;

COMMIT;

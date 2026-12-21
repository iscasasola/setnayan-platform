-- ring_maker_shop_and_designs
--
-- 💍 THE RING (JEWELLERY) MAKER — RING_MAKER_PLAN_2026-12-12 step R3. Owner, 21 Dec 2026: "make ring maker and other
-- makers live". Additive only — every existing row reads exactly as before. The Cake Maker's tables are the pattern
-- (20271356877338_cake_maker_shop_and_designs.sql).
--
-- What is added:
--   1. vendor_ring_makers — one jeweller's Ring Maker library (lib/ring-maker.ts RingShopOptions, sanitized by
--      sanitizeRingShopOptions before every write): the metals with their own per-gram prices and the date each was
--      set, finishes, stones, settings, labour, engraving, resizing, their size scale and house rules. The shop's own
--      members read it; only the server writes.
--   2. ring_designs — the design a couple SENT in the chat, stored once as the sanitized config (lib/ring-config.ts
--      RingConfig) and its words (lib/ring-maker.ts RingDesign), so the card reads the design itself, never a re-parse
--      of the chat text. NO PRICE IS STORED: the couple never sees a cost (plan §3); the jeweller's quote is built from
--      their library at read time. Thread members read it; only the server writes it, after sanitizeRingConfig.

BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1 ─ the jeweller's library, once per shop
CREATE TABLE IF NOT EXISTS public.vendor_ring_makers (
  vendor_profile_id  UUID        PRIMARY KEY REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  options            JSONB       NOT NULL CHECK (jsonb_typeof(options) = 'object' AND pg_column_size(options) <= 16384),
  updated_by         UUID        NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.vendor_ring_makers ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.vendor_ring_makers IS
  'Ring Maker (RING_MAKER_PLAN_2026-12-12 R3): one jeweller''s Ring Maker library (lib/ring-maker.ts RingShopOptions) — what they make, their own prices (none invented; an unpriced item is said, never guessed), their size scale and house rules. A row = the library is set up. The shop''s own members read; only the server writes (service role, after sanitizeRingShopOptions). A couple''s Ring Maker reads it server-side, scoped to the shop of their own chat.';

DROP POLICY IF EXISTS vendor_ring_makers_own_read ON public.vendor_ring_makers;
CREATE POLICY vendor_ring_makers_own_read
  ON public.vendor_ring_makers
  FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));

REVOKE ALL ON TABLE public.vendor_ring_makers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.vendor_ring_makers TO authenticated;

-- 2 ─ the sent design
CREATE TABLE IF NOT EXISTS public.ring_designs (
  design_id   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id   UUID        NOT NULL REFERENCES public.chat_threads(thread_id) ON DELETE CASCADE,
  config      JSONB       NOT NULL CHECK (jsonb_typeof(config) = 'object' AND pg_column_size(config) <= 8192),
  design      JSONB       NOT NULL CHECK (jsonb_typeof(design) = 'object' AND pg_column_size(design) <= 16384),
  created_by  UUID        NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.ring_designs ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS ring_designs_thread_idx ON public.ring_designs (thread_id, created_at DESC);

COMMENT ON TABLE public.ring_designs IS
  'Ring Maker (RING_MAKER_PLAN_2026-12-12 R3): a design a couple sent from "Design a ring" in the chat — the sanitized config (lib/ring-config.ts RingConfig: the set, the stones, the metal, each wearer''s finger size in mm when they gave it) and its words as the couple saw them (design: lib/ring-maker.ts RingDesign). No price is stored: the jeweller''s quote is built from vendor_ring_makers at read time. The chat message names its design_id ("Design ref:"). Thread members read; only the server writes (service role, after sanitizeRingConfig).';

DROP POLICY IF EXISTS ring_designs_member_read ON public.ring_designs;
CREATE POLICY ring_designs_member_read
  ON public.ring_designs
  FOR SELECT TO authenticated
  USING (
    thread_id IN (
      SELECT t.thread_id FROM public.chat_threads t
      WHERE t.event_id IN (SELECT public.current_couple_event_ids())
         OR t.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
         -- An Account Manager (role agent) reads the ring cards in their OWN clients' chats — the clause the chat,
         -- cake_designs and gown_designs use.
         OR (
           t.vendor_profile_id IN (SELECT public.current_vendor_ids('viewer'))
           AND t.event_id IN (SELECT public.agent_customer_event_ids())
         )
    )
  );

REVOKE ALL ON TABLE public.ring_designs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ring_designs TO authenticated;

COMMIT;

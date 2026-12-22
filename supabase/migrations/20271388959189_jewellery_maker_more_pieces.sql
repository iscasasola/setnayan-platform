-- jewellery_maker_more_pieces
-- Created via `pnpm migration:new`. Idempotent: ADD COLUMN IF NOT EXISTS, and the check is dropped before it is added.
--
-- 💎 THE JEWELLERY MAKER V2 — more pieces under the same tool. Owner, 22 Dec 2026, verbatim: "keep building the next
-- versions of the makers". Specs RING_MAKER_PLAN_2026-12-12 §11.4: "Rings only in V1. Earrings and necklaces come
-- later, under the same tool"; the owner added the headpiece and tiara to the jewellery services ("include headpiece
-- and tiara too").
--
-- Additive only — every existing row reads exactly as before:
--   · ring_designs.piece_kind — which piece a sent design is: 'ring' (every row so far, and the default), 'earrings'
--     (this PR), 'necklace' and 'headpiece' (the next two V2 steps; allowed now so the check is written once). The
--     stored `config` says the same thing (a ring's config has no `kind`), so the app reads a row correctly whichever
--     is applied first.
--   · The shop's library needs no new column: what a shop makes (rings, earrings, …) and the earrings' own labour are
--     new OPTIONAL keys inside vendor_ring_makers.options (lib/ring-maker.ts RingShopOptions, sanitized before every
--     write). A library saved before V2 reads as rings only.
-- No price, no fee and no rule changes here.

BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.ring_designs ADD COLUMN IF NOT EXISTS piece_kind TEXT NOT NULL DEFAULT 'ring';

ALTER TABLE public.ring_designs DROP CONSTRAINT IF EXISTS ring_designs_piece_kind_check;
ALTER TABLE public.ring_designs
  ADD CONSTRAINT ring_designs_piece_kind_check CHECK (piece_kind IN ('ring', 'earrings', 'necklace', 'headpiece'));

COMMENT ON COLUMN public.ring_designs.piece_kind IS
  'Jewellery Maker V2: which piece this design is — ring (the default, every V1 row), earrings, necklace or headpiece. The stored config agrees (lib/jewel-config.ts kindOfDesign). Written by the server only.';

COMMIT;

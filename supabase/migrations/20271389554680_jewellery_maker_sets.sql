-- jewellery_maker_sets
-- Created via `pnpm migration:new`. Idempotent: ADD COLUMN IF NOT EXISTS, CREATE INDEX IF NOT EXISTS.
--
-- 💎 THE JEWELLERY MAKER V2 — a set sent together. Owner, 22 Dec 2026, verbatim: "keep building the next versions of
-- the makers". The couple can send their rings, earrings, necklace and headpiece as ONE "Jewellery set" message; the
-- jeweller quotes the set in one quote and prints one build sheet.
--
-- Additive only — every existing row reads exactly as before:
--   · ring_designs.set_id — the pieces sent together share one id (the message names it: "Set ref: …"). NULL for a
--     piece sent on its own (every row so far, and every single send after this). No foreign key: the set has no row
--     of its own; its pieces are the set. Written by the server only (service role), read under the table's existing
--     thread-member RLS — no new policy, no new grant.
-- No price, no fee and no rule changes here.

BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.ring_designs ADD COLUMN IF NOT EXISTS set_id UUID NULL;

CREATE INDEX IF NOT EXISTS ring_designs_set_idx ON public.ring_designs (thread_id, set_id) WHERE set_id IS NOT NULL;

COMMENT ON COLUMN public.ring_designs.set_id IS
  'Jewellery Maker V2: the pieces a couple sent together as one Jewellery set share this id (the chat message names it). NULL = a piece sent on its own. Written by the server only.';

COMMIT;

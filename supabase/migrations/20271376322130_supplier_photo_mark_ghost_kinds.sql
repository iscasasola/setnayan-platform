-- supplier photo mark ghost kinds
-- Created via `pnpm migration:new`. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied).
-- ═══════════════════════════════════════════════════════════════════════════
-- 🔏 THE SUPPLIER PHOTO MARK, NEW LOOK: "THE GHOST AND THE CREDIT" (owner 2026-12-03). The shop's own logo centred
-- and see-through, the Setnayan logo + SETNAYAN with setnayan.com/{slug} under it in the lower right, the QR (rules of
-- 15–16 Nov unchanged) in the lower left. Owner, verbatim, on the scope: "Every supplier photo + clip" — so existing
-- photos are RE-MARKED from their clean private copy through the same re-mark path (`lib/supplier-photo-remark.server.ts`).
--
-- WHAT THIS CHANGES — the allowed values only (a LOOSENING; no row is written):
--   supplier_photo_originals.mark_kind now also knows the new look's two kinds ('ghost' · 'ghost-verified'). Only those
--   are desired now, so every copy still carrying the 15 Nov bottom row (or the Seal and plate) reads as pending and is
--   re-marked, idempotently, by the same job.
--
-- 🛑 NOTHING IS RE-MARKED BY THIS FILE. Rewriting public bytes is the job's `--apply`, an owner decision (its own
-- header); a session runs its dry run only.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

ALTER TABLE public.supplier_photo_originals
  DROP CONSTRAINT IF EXISTS supplier_photo_originals_mark_kind_chk;
ALTER TABLE public.supplier_photo_originals
  ADD CONSTRAINT supplier_photo_originals_mark_kind_chk
  CHECK (mark_kind IN ('setnayan', 'verified', 'row', 'row-verified', 'ghost', 'ghost-verified'));

COMMENT ON COLUMN public.supplier_photo_originals.mark_kind IS
  'What the public copy carries: ''setnayan'' / ''verified'' = the Seal and plate (2026-11-04); ''row'' / ''row-verified'' = the bottom row (2026-11-15); ''ghost'' / ''ghost-verified'' = the ghost and the credit (2026-12-03: the shop logo centred and see-through when verified, the Setnayan credit lower right, the QR lower left). Only the ghost kinds are desired now, so the re-mark job re-stamps every older copy from its clean original.';

COMMIT;

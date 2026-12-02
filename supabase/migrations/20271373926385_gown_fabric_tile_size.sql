-- gown_fabric_tile_size
-- Migration approved by the owner 1 Dec 2026 (Gown Maker shop tile size).
--
-- A shop's patterned cloth keeps a square repeat tile (`tile_key`). To print it on the mannequin at its true size the
-- stage needs the length, in cm, that the tile's side covers on the real cloth. The swatch-book scan already measures
-- it (`gownSwatchCm`) and the hand upload now asks for it; this column is where it is kept.
--
-- One number, not a width/height pair: both writers cut a SQUARE tile (the scan's `gownSwatchTile`, the upload's
-- centre square), so the two sides are always equal.
--
-- NULL = no size on record. Old rows stay NULL (no backfill, never a guessed size) and the stage then shows no shop
-- tile for that cloth. Range: 0.5 cm (the smallest swatch the scan reports) to 300 cm (the largest custom size the
-- upload accepts). RLS is unchanged: the table already has it and this adds no policy.
-- Idempotent: ADD COLUMN IF NOT EXISTS · the CHECK is dropped and re-added by name.

ALTER TABLE public.vendor_gown_fabrics
  ADD COLUMN IF NOT EXISTS tile_cm NUMERIC(6, 2) NULL;

ALTER TABLE public.vendor_gown_fabrics
  DROP CONSTRAINT IF EXISTS vendor_gown_fabrics_tile_cm_range;
ALTER TABLE public.vendor_gown_fabrics
  ADD CONSTRAINT vendor_gown_fabrics_tile_cm_range CHECK (tile_cm IS NULL OR (tile_cm >= 0.5 AND tile_cm <= 300));

COMMENT ON COLUMN public.vendor_gown_fabrics.tile_cm IS
  'The true length (cm) the square repeat tile covers on the cloth. NULL = not on record: the tile is not printed on the mannequin.';

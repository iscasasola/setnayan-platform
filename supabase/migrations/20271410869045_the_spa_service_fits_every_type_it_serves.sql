-- ============================================================================
-- 20271410869045_the_spa_service_fits_every_type_it_serves.sql
--
-- Owner, 2026-12-27: "Rename the service". The category above it became
-- "Spa & Wellness" (20271410361071 — a debut and an anniversary reach it, not
-- only a wedding). The one service of it the marketplace shows, `bridal_spa`,
-- still read "Bridal spa" (T1, 20271349668764). It is now "Spa treatments".
--
-- Only the display name moves: the key `bridal_spa`, its tile, its schema and
-- every supplier who lists it stay where they are. The four hidden services
-- beside it (fitness, nutritionist, dental, dermatology) keep their names.
-- Admin › Categories can rename it again; this is the same write.
--
-- Idempotent: changed only while it still reads "Bridal spa".
-- ============================================================================

UPDATE public.canonical_service_schemas
   SET display_name_en = 'Spa treatments', updated_at = now()
 WHERE canonical_service = 'bridal_spa'
   AND display_name_en = 'Bridal spa';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.canonical_service_schemas WHERE canonical_service = 'bridal_spa' AND display_name_en = 'Bridal spa') THEN
    RAISE EXCEPTION 'bridal_spa still reads "Bridal spa"';
  END IF;
END $$;

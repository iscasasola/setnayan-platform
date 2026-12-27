-- ============================================================================
-- 20271410361071_a_spa_category_fits_every_type_it_serves.sql
--
-- Owner, 2026-12-27: "Rename Bridal Spa". The category `wellness_fitness` was
-- named "Bridal Spa" by T1 (20271349668764_taxonomy_ph_t1.sql), but its scope
-- reaches a debut and an anniversary as well as a wedding — so a debutante's
-- Find a supplier listed "Bridal Spa". It is now "Spa & Wellness", a name that
-- fits every type it serves.
--
-- Only the category's label moves: its id, scope, services and every supplier
-- filed under it stay exactly where they are. The five services under it keep
-- their own names (Admin › Categories edits those). Admin › Categories can
-- rename it again at any time; this is the same write that screen performs.
--
-- Idempotent: a label already changed (by this or by the owner) is left alone
-- unless it still reads "Bridal Spa".
-- ============================================================================

UPDATE public.service_categories
   SET label_en = 'Spa & Wellness', updated_at = now()
 WHERE id = 'wellness_fitness'
   AND tier = 2
   AND label_en = 'Bridal Spa';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.service_categories WHERE id = 'wellness_fitness' AND tier = 2 AND label_en = 'Bridal Spa') THEN
    RAISE EXCEPTION 'wellness_fitness still reads "Bridal Spa"';
  END IF;
END $$;

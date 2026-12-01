-- bridal_bags_and_clutches_service
-- Created via `pnpm migration:new`. Idempotent — safe to re-apply.
-- ============================================================================
-- BRIDAL BAGS & CLUTCHES — A NEW SUPPLIER SERVICE
-- ============================================================================
--
-- Owner, 2026-12-01, specs DECISION_LOG "WHICH SUPPLIER SERVICES EACH MAKER IS
-- FOR" (approved: "yes apply them accordingly"): the Bag Maker is for a NEW
-- service, "Bridal bags & clutches", because no bag service existed.
--
-- ── WHAT EXISTED (RULE 0) ───────────────────────────────────────────────────
-- No service for a bride's bag or clutch. The only "bag" key is `loot_bags`
-- (Gifts › Souvenirs & giveaways), which is a giveaway, not a bag a bride carries.
--
-- ── WHERE IT GOES, AND WHY ──────────────────────────────────────────────────
-- Look › `jewelleries_accessories` ("Jewellers & Accessories"). It is the
-- category of the bride's carried and worn accessories — veil, headpiece,
-- garter, corsage, jewellery — and a clutch is one of them. It already reaches
-- a wedding, has its coarse category ('rings', so its shops never land in
-- `misc`) and its Toolkit row ("Jewelleries & Accessories").
--
-- Every flag is copied from its closest sibling, `bridal_jewellery` (also an
-- item a bride buys from an accessories shop): phase V1.2, is_ph / is_setnayan /
-- is_rental / is_tradition / marketplace_hidden FALSE, faith and dietary NULL,
-- no secondary tiles, sort_order 0 like every sibling. applicable_event_types is
-- NULL, so it INHERITS the category's event types as its siblings do, and an
-- admin's later edit in Admin › Categories reaches it.
--
-- No price anywhere: a service is a taxonomy row. Prices are the shop's own.
-- The Bag Maker is NOT built; this only gives a bag shop a service to list
-- (lib/makers.ts PLANNED_MAKER_SERVICES records it for that maker).
--
-- The code fallback (lib/taxonomy.ts TAXONOMY_MAP) gets the same row in the
-- same PR, because getTaxonomy() serves it if the read fails.
--
-- It also gets its approved starting What's included list (service_included_templates), like every live service.
--
-- RLS / GRANTS: unchanged — rows in tables that already have RLS (public read,
-- admin write). No new table, function or view.
-- ============================================================================

BEGIN;

INSERT INTO public.canonical_service_taxonomy
  (canonical_service, folder_id, tile_id, phase, faith, is_ph, is_setnayan, is_rental, dietary,
   is_tradition, marketplace_hidden, secondary_tiles, sort_order)
VALUES
  ('bridal_bags_clutches', 'look', 'jewelleries_accessories', 'V1.2', NULL, FALSE, FALSE, FALSE, NULL, FALSE, FALSE, '{}'::TEXT[], 0)
ON CONFLICT (canonical_service) DO NOTHING;

-- display_name_en is NOT NULL; without a row the pickers fall back to a title-cased key.
INSERT INTO public.canonical_service_schemas (canonical_service, display_name_en)
VALUES ('bridal_bags_clutches', 'Bridal bags & clutches')
ON CONFLICT (canonical_service) DO NOTHING;

-- Its approved starting What's included list (owner 18 Nov: every live service opens with its basics), in the same
-- table and state as its siblings' (20271351904391: is_proposal FALSE, sort_order 0). Shaped like
-- `bridal_headpiece`'s: one style choice, then plain lines a bag or clutch shop includes. No amounts (the table's
-- CHECK refuses one); `basis` none on every row.
INSERT INTO public.service_included_templates (canonical_service, name, rows, source, is_proposal, sort_order)
VALUES
  ('bridal_bags_clutches', 'Bridal bag / clutch basics',
   '[{"name": "Style", "kind": "choice", "basis": "none", "options": ["Clutch", "Pouch", "Wristlet"]}, {"name": "Colour matching", "kind": "plain", "basis": "none"}, {"name": "Customisation", "kind": "plain", "basis": "none"}, {"name": "Strap or chain", "kind": "plain", "basis": "none"}, {"name": "Dust bag or gift box", "kind": "plain", "basis": "none"}]'::jsonb,
   'ph_norms', FALSE, 0)
ON CONFLICT DO NOTHING;

-- ── post-conditions ─────────────────────────────────────────────────────────
DO $guard$
BEGIN
  -- (1) a visible, named service in an active, visible category under Look, inheriting its scope.
  IF NOT EXISTS (
    SELECT 1
      FROM public.canonical_service_taxonomy c
      JOIN public.canonical_service_schemas s USING (canonical_service)
      JOIN public.service_categories t ON t.id = c.tile_id
     WHERE c.canonical_service = 'bridal_bags_clutches'
       AND c.tile_id = 'jewelleries_accessories' AND c.folder_id = 'look'
       AND c.marketplace_hidden IS FALSE AND c.merged_into IS NULL
       AND c.applicable_event_types IS NULL
       AND t.status = 'active' AND t.marketplace_hidden IS FALSE AND t.parent_id = 'look'
  ) THEN
    RAISE EXCEPTION 'refusing to apply: bridal_bags_clutches is not a visible, named Jewellers & Accessories service';
  END IF;

  -- (2) its category reaches a wedding (a NULL or empty list means every event type) and files its shops under a
  --     coarse category (else they land in misc).
  IF NOT EXISTS (
    SELECT 1 FROM public.service_categories
     WHERE id = 'jewelleries_accessories'
       AND (COALESCE(cardinality(applicable_event_types), 0) = 0 OR 'wedding' = ANY (applicable_event_types))
       AND coarse_category IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'refusing to apply: jewelleries_accessories does not reach a wedding or has no coarse category';
  END IF;

  -- (3) a supplier who starts a card for it opens with an approved What's included list.
  IF NOT EXISTS (
    SELECT 1 FROM public.service_included_templates
     WHERE canonical_service = 'bridal_bags_clutches' AND NOT is_proposal
  ) THEN
    RAISE EXCEPTION 'refusing to apply: bridal_bags_clutches has no approved starting What''s included list';
  END IF;
END;
$guard$;

COMMIT;

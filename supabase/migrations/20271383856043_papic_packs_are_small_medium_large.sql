-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- PAPIC PACKS ARE SMALL · MEDIUM · LARGE: NO NUMBER IN A PRODUCT NAME
-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- Owner, 9 Dec 2026: product names must stay true when a size, count or price changes, so no number goes in a name
-- ("Supplier Plus / Supplier Pro / Supplier Ultra", "Event Plus / Event Pro / Event Ultra"). Controller, same day, for
-- the Papic packs: Papic Small (was Papic 150) · Papic Medium (was Papic 1000) · Papic Large (was Papic 3000); their
-- BUY 10, GET 1 FREE bundles become "Papic Small · 10 + 1" etc.
--
-- TITLES ONLY. No price, no credits, no code, no is_active changes. The pack's size still shows beside its name,
-- read from its own credits (`papicPackName`, apps/web/lib/shop-gifts.ts), so the name never stands alone.
--
-- 🛡 Titles are admin-managed. Each UPDATE matches the service_code AND the title it had when this was written
-- (prod read 9 Dec 2026, SELECT only), so an admin who already renamed a row keeps their name. Re-running is a no-op.
BEGIN;

UPDATE public.platform_retail_catalog_v2 AS c
   SET title = n.new_title
  FROM (VALUES
    ('PAPIC_GUEST_150',        'Papic 150',        'Papic Small'),
    ('PAPIC_GUEST_1K',         'Papic 1000',       'Papic Medium'),
    ('PAPIC_GUEST',            'Papic 3000',       'Papic Large'),
    ('GIFT_BUNDLE_PAPIC_150',  '11 × Papic 150',   'Papic Small · 10 + 1'),
    ('GIFT_BUNDLE_PAPIC_1K',   '11 × Papic 1000',  'Papic Medium · 10 + 1'),
    ('GIFT_BUNDLE_PAPIC_3000', '11 × Papic 3000',  'Papic Large · 10 + 1')
  ) AS n(service_code, old_title, new_title)
 WHERE c.service_code = n.service_code
   AND c.title = n.old_title;

COMMIT;

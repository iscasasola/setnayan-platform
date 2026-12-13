-- papic_event_fullres_extra_keep_days
-- Created via `pnpm migration:new`. Idempotent: CREATE OR REPLACE FUNCTION only. No table, no data.
--
-- 📸 HOW LONG THIS EVENT'S ORIGINALS ARE KEPT, ASKED ONCE (Phase 8 · Host 2, owner question 30, 8 Dec 2026: "Memories
-- says “3 months after the event we keep the 720p copy”. The rule is 3, 6 or 12 months by plan. Read the months from the
-- plan?" — "Yes, read it from the event's plan." Controller GO for this migration, 13 Dec 2026.)
--
-- The extra hold an event's plan gives its full-size originals lived only inside `papic_events_past_fullres_clock`, as
-- one inline term over three sources (a paid order · a line of a paid bill · a supplier's gift; an admin comp keeps the
-- plain hold). The Memories ⚙ and Download all must SAY that hold, and a TypeScript copy would drift: the app's plan
-- reader counts an admin comp as the plan, the clock deliberately does not. So the term moves into ONE function, the
-- clock calls it (same signature, same result, same grants), and the app reads the same function. One rule, two readers.
BEGIN;

CREATE OR REPLACE FUNCTION public.papic_event_fullres_extra_keep_days(p_event_id UUID)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT GREATEST(
    -- 💎 a paid/fulfilled order of a plan that holds originals longer (Event Ultra, owner 2026-11-13);
    COALESCE((
      SELECT MAX(GREATEST(c.fullres_extra_keep_days, 0))
        FROM public.orders o
        JOIN public.platform_retail_catalog_v2 c ON c.service_code = o.service_key
       WHERE o.event_id = p_event_id
         AND o.status IN ('paid', 'fulfilled')
    ), 0),
    -- 🛒 …or the plan is a LINE of one paid bill (Event services, 2026-11-23; the sign-up basket too);
    COALESCE((
      SELECT MAX(GREATEST(c.fullres_extra_keep_days, 0))
        FROM public.orders o
        JOIN public.onboarding_order_items i ON i.order_id = o.order_id
        JOIN public.platform_retail_catalog_v2 c ON c.service_code = i.service_code
       WHERE o.event_id = p_event_id
         AND o.status IN ('paid', 'fulfilled')
    ), 0),
    -- 🎁 …or a SUPPLIER GAVE it (owner 2026-11-15: a gifted Event Ultra is FULL Ultra). An admin comp does NOT extend
    -- the hold (owner 2026-11-15: "keep them at 3 months"). The days are the catalogue row's.
    COALESCE((
      SELECT MAX(GREATEST(c.fullres_extra_keep_days, 0))
        FROM public.shop_gift_stock_entries g
        JOIN public.platform_retail_catalog_v2 c ON c.service_code = g.unlocks_sku
       WHERE g.event_id = p_event_id
         AND g.kind = 'given'
         AND g.unlocks_sku IS NOT NULL
    ), 0)
  )::INTEGER;
$$;

COMMENT ON FUNCTION public.papic_event_fullres_extra_keep_days(UUID) IS
  'Extra days (beyond the standard post-event hold) this event''s full-size originals are kept: the largest fullres_extra_keep_days of any product it holds in a paid/fulfilled order, as a line of a paid bill, or as a supplier gift. Admin comps add nothing. The ONE term papic_events_past_fullres_clock uses, and what Memories says.';

REVOKE ALL ON FUNCTION public.papic_event_fullres_extra_keep_days(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.papic_event_fullres_extra_keep_days(UUID) TO service_role;

-- The clock, unchanged in signature and result: its extra term is now the function above.
CREATE OR REPLACE FUNCTION public.papic_events_past_fullres_clock(
  p_retention_days  INTEGER,
  p_post_event_days INTEGER
) RETURNS TABLE (event_id UUID)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH first_use AS (
    SELECT e.event_id,
           LEAST(
             COALESCE((SELECT MIN(p.captured_at) FROM public.papic_photos p
                        WHERE p.event_id = e.event_id), 'infinity'::timestamptz),
             COALESCE((SELECT MIN(g.captured_at) FROM public.papic_guest_captures g
                        WHERE g.event_id = e.event_id), 'infinity'::timestamptz)
           ) AS started_at,
           GREATEST(COALESCE(e.event_end_date, e.event_date), e.event_date) AS event_last_day,
           public.papic_event_fullres_extra_keep_days(e.event_id) AS extra_keep_days
      FROM public.events e
  )
  SELECT f.event_id
    FROM first_use f
   WHERE f.started_at <> 'infinity'::timestamptz
     AND NOW() >= f.started_at + make_interval(days => GREATEST(p_retention_days, 0))
     AND (
       f.event_last_day IS NULL
       OR NOW() >= (f.event_last_day::timestamptz
                    + make_interval(days => GREATEST(p_post_event_days, 0) + f.extra_keep_days))
     );
$$;

COMMENT ON FUNCTION public.papic_events_past_fullres_clock(INTEGER, INTEGER) IS
  'Events whose full-res originals may be replaced by their compressed copy: never sooner than N days after the event''s LAST day (event_end_date when the celebration spans several days, else event_date), plus papic_event_fullres_extra_keep_days(event) — the largest fullres_extra_keep_days of any product the event holds in a paid/fulfilled order, as a LINE of a paid bill, or as a SUPPLIER GIFT (admin comps keep the plain hold, owner 2026-11-15). The extra term can only keep files longer.';

REVOKE ALL ON FUNCTION public.papic_events_past_fullres_clock(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.papic_events_past_fullres_clock(INTEGER, INTEGER) TO service_role;

COMMIT;

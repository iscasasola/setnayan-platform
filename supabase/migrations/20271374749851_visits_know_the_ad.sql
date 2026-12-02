-- ============================================================================
-- 20271374749851_visits_know_the_ad.sql
-- VISITS KNOW WHICH AD BROUGHT THEM (owner 2026-12-02: "collect the data for
-- analysis … so when we try to assess our progress, we can study how to
-- approach it").
--
-- The five Facebook ads drew ~265 visits on their first day and no sign-ups,
-- and the visit count could not say which ad sent a visitor or where they
-- stopped: utm_source is read off the CURRENT URL, so only the landing page
-- was tagged 'facebook' and every later page (/open-shop, /onboarding/…,
-- /signup) looked organic.
--
-- One new column on the daily aggregate: `ad` — the utm_campaign word of the
-- visit's first touch. Our own ad links carry utm_campaign = the ad's code
-- (lib/social/meta-ads/money.ts tagLink → `ad-xxxxxxxx`), and the middleware
-- already keeps that first touch for 7 days in the `sn_first_touch` cookie
-- (lib/signup-source.ts, owner 30 Nov). So each page view by someone who came
-- from an ad is counted under that ad, page by page: the funnel per ad.
--
-- 🔒 NOTHING PERSONAL IS ADDED. `ad` is our own campaign word (a-z 0-9 _ -,
-- ≤ 64), checked here; it names an ad, never a person. No new table, no new
-- identifier, no per-view row. The day salt / hash design is untouched.
--
-- The old 7-argument record_site_visit stays (an older deployment still calls
-- it while this ships) and now forwards to the 8-argument one with ad = ''.
-- ============================================================================

ALTER TABLE public.site_visit_days ADD COLUMN IF NOT EXISTS ad TEXT NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'site_visit_days_ad_chk' AND conrelid = 'public.site_visit_days'::regclass
  ) THEN
    ALTER TABLE public.site_visit_days
      ADD CONSTRAINT site_visit_days_ad_chk CHECK (ad ~ '^[a-z0-9_-]{0,64}$');
  END IF;
END $$;

-- The row key grows by one column: a day's views by ad are separate rows.
ALTER TABLE public.site_visit_days DROP CONSTRAINT IF EXISTS site_visit_days_pkey;
ALTER TABLE public.site_visit_days
  ADD CONSTRAINT site_visit_days_pkey PRIMARY KEY (day, path, source, utm_source, ad, device, country, signed_in);

COMMENT ON COLUMN public.site_visit_days.ad IS
  'utm_campaign of the visit''s first touch (our ad code, e.g. ad-su3ajax5), from the landing URL or the 7-day sn_first_touch cookie; '''' when the visit did not come from a tagged link. Names an ad, never a person.';

-- ── record_site_visit, 8 arguments — the ONE write path ─────────────────────
CREATE OR REPLACE FUNCTION public.record_site_visit(
  p_path       TEXT,
  p_source     TEXT,
  p_utm_source TEXT,
  p_device     TEXT,
  p_country    TEXT,
  p_signed_in  BOOLEAN,
  p_key        TEXT,
  p_ad         TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_day  DATE := (NOW() AT TIME ZONE 'Asia/Manila')::date;
  v_salt TEXT;
  v_new  INTEGER := 0;
BEGIN
  -- Retention first: yesterday's salt and every hash made with it go.
  DELETE FROM public.site_visit_salts WHERE day < v_day;
  DELETE FROM public.site_visit_seen
   WHERE (day, visitor) IN (
     SELECT day, visitor FROM public.site_visit_seen WHERE day < v_day LIMIT 5000
   );

  IF p_key IS NOT NULL AND p_key ~ '^[0-9a-f]{64}$' THEN
    INSERT INTO public.site_visit_salts (day, salt)
    VALUES (v_day, encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex'))
    ON CONFLICT (day) DO NOTHING;
    SELECT salt INTO v_salt FROM public.site_visit_salts WHERE day = v_day;

    INSERT INTO public.site_visit_seen (day, visitor)
    VALUES (v_day, encode(sha256(convert_to(v_salt || p_key, 'UTF8')), 'hex'))
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_new = ROW_COUNT;
  END IF;

  BEGIN
    INSERT INTO public.site_visit_days AS d
      (day, path, source, utm_source, ad, device, country, signed_in, views, visitors)
    VALUES (
      v_day,
      p_path,
      coalesce(p_source, ''),
      coalesce(p_utm_source, ''),
      coalesce(p_ad, ''),
      p_device,
      coalesce(p_country, ''),
      coalesce(p_signed_in, FALSE),
      1,
      CASE WHEN v_new = 1 THEN 1 ELSE 0 END
    )
    ON CONFLICT (day, path, source, utm_source, ad, device, country, signed_in)
    DO UPDATE SET views = d.views + 1, visitors = d.visitors + EXCLUDED.visitors;
  EXCEPTION
    WHEN check_violation OR not_null_violation THEN
      RETURN FALSE;
  END;
  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.record_site_visit(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_site_visit(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT) TO service_role;

-- ── the old 7-argument shape forwards (an older deployment may still call it) ──
CREATE OR REPLACE FUNCTION public.record_site_visit(
  p_path       TEXT,
  p_source     TEXT,
  p_utm_source TEXT,
  p_device     TEXT,
  p_country    TEXT,
  p_signed_in  BOOLEAN,
  p_key        TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.record_site_visit(p_path, p_source, p_utm_source, p_device, p_country, p_signed_in, p_key, '');
$$;

REVOKE ALL ON FUNCTION public.record_site_visit(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_site_visit(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT) TO service_role;

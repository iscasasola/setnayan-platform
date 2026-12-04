-- Which ad / link brought each NEW account (owner 30 Nov 2026: count sign-ups per Facebook ad before money goes out).
--
-- ONE row per account (user_id is the key), written once at account creation by the service role, for email AND
-- Google / Apple, couple AND supplier. Holds only the three utm words and whether a Facebook click id was present
-- (a boolean — the id itself is never kept). No IP, no user agent, no URL, no PII.
-- Distinct from signup_attributions (a QR-tagged SHOP piece; vendor_profile_id NOT NULL): that is "which shop's
-- card", this is "which ad".
--
-- RLS is on at CREATE; browser roles get nothing but a read of their OWN row (exported to them, RA 10173).
-- Writes and the admin count go through the service role only.
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.signup_sources (
  user_id        UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  utm_source     TEXT CHECK (utm_source IS NULL OR char_length(utm_source) <= 64),
  utm_medium     TEXT CHECK (utm_medium IS NULL OR char_length(utm_medium) <= 64),
  utm_campaign   TEXT CHECK (utm_campaign IS NULL OR char_length(utm_campaign) <= 64),
  fbclid_present BOOLEAN NOT NULL DEFAULT false,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (utm_source IS NOT NULL OR utm_medium IS NOT NULL OR utm_campaign IS NOT NULL OR fbclid_present)
);
ALTER TABLE public.signup_sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.signup_sources FROM anon, authenticated;
GRANT ALL ON TABLE public.signup_sources TO service_role;
GRANT SELECT ON TABLE public.signup_sources TO authenticated;
DROP POLICY IF EXISTS signup_sources_own_read ON public.signup_sources;
CREATE POLICY signup_sources_own_read ON public.signup_sources
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE INDEX IF NOT EXISTS signup_sources_created_idx ON public.signup_sources (created_at DESC);

COMMENT ON TABLE public.signup_sources IS
  'The first-touch ad source (utm_source / utm_medium / utm_campaign, fbclid present as a boolean only) of a just-made account. Written once per user by the service role (apps/web/lib/signup-source.server.ts) from the short-lived sn_first_touch cookie; read by the admin Sign-ups-by-source count (admin_signup_sources) and, for the subject, the personal-data export. Closed to anon; authenticated reads only its own row.';

-- The admin read-out: sign-ups by campaign x account type over the last N days. Service role only.
CREATE OR REPLACE FUNCTION public.admin_signup_sources(p_days INTEGER DEFAULT 30)
RETURNS TABLE (utm_source TEXT, utm_campaign TEXT, account_type TEXT, signups BIGINT)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $fn$
  SELECT s.utm_source, s.utm_campaign, u.account_type::text, count(*)::bigint
  FROM public.signup_sources s
  JOIN public.users u ON u.user_id = s.user_id
  WHERE s.created_at >= now() - make_interval(days => GREATEST(1, LEAST(COALESCE(p_days, 30), 365)))
  GROUP BY 1, 2, 3
  ORDER BY 4 DESC, 1, 2, 3;
$fn$;
REVOKE ALL ON FUNCTION public.admin_signup_sources(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_signup_sources(INTEGER) TO service_role;

DO $post$
BEGIN
  IF has_table_privilege('anon', 'public.signup_sources', 'SELECT')
     OR has_table_privilege('authenticated', 'public.signup_sources', 'INSERT')
     OR has_table_privilege('authenticated', 'public.signup_sources', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.signup_sources', 'DELETE') THEN
    RAISE EXCEPTION 'signup_sources must be closed to anon and read-only (own row) for authenticated';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.signup_sources'::regclass) THEN
    RAISE EXCEPTION 'signup_sources must have RLS enabled';
  END IF;
END
$post$;

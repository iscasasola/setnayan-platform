-- a coordinator reads the shop names of the chats they are in
--
-- A coordinator opens every supplier chat of their event (`current_thread_ids()`), but the one name reader answered only the
-- couple, so the chat's header and the list read "Couldn't load name". It now also answers for a supplier chat the caller
-- is in: the same rows, the same names, nothing for anybody else. Idempotent.

CREATE OR REPLACE FUNCTION public.couple_thread_supplier_names(p_event_id uuid)
RETURNS TABLE (
  thread_id         uuid,
  vendor_profile_id uuid,
  name_revealed     boolean,
  business_name     text,
  logo_url          text,
  screen_name       text,
  primary_service   text,
  location_city     text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
  WITH x AS (
    SELECT
      t.thread_id,
      t.vendor_profile_id,
      p.vendor_profile_id IS NOT NULL AS shop_exists,
      (
        COALESCE(p.services::text[] && ARRAY['religious_venue', 'venue']::text[], false)
        OR p.verification_state::text = 'verified'
        OR p.tier_state::text IN ('verified', 'solo', 'pro', 'enterprise', 'custom')
        OR p.name_revealed_at IS NOT NULL
      ) AS revealed,
      p.business_name::text   AS business_name,
      p.logo_url::text        AS logo_url,
      p.screen_name::text     AS screen_name,
      (p.services::text[])[1] AS primary_service,
      p.location_city::text   AS location_city
    FROM public.chat_threads t
    LEFT JOIN public.vendor_profiles p ON p.vendor_profile_id = t.vendor_profile_id
    WHERE t.event_id = p_event_id
      AND (
        t.event_id IN (SELECT public.current_couple_event_ids())
        OR (t.kind = 'supplier' AND t.thread_id IN (SELECT public.current_thread_ids()))
      )
  )
  SELECT
    x.thread_id,
    x.vendor_profile_id,
    x.shop_exists AND COALESCE(x.revealed, false),
    x.business_name,
    x.logo_url,
    x.screen_name,
    x.primary_service,
    x.location_city
  FROM x;
$fn$;

REVOKE EXECUTE ON FUNCTION public.couple_thread_supplier_names(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.couple_thread_supplier_names(uuid) TO authenticated;

COMMENT ON FUNCTION public.couple_thread_supplier_names(uuid) IS
  'The supplier names of one event''s chats: every thread for the couple, and for anybody else the supplier chats they are in (current_thread_ids).';

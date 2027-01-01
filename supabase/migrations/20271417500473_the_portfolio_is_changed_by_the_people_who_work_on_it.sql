-- THE PORTFOLIO IS CHANGED BY THE PEOPLE WHO WORK ON THE SHOP'S PAGE (the six roles, owner 19 Nov 2026: Marketing "Can:
-- edit the shop page, cards, photos, promos, ads"; a Shop Manager everything that isn't the owner's own).
--
-- Three functions, each from its newest text, with the one question "who" answered for more people than the owner:
--   1 · shop_portfolio_commit (20271403913278): the owner, a Shop Manager and Marketing. One new argument, p_seen = the
--       photos the page showed when it was opened; absent, the list works as before. A photo somebody else added
--       meanwhile stays, and one that somebody took away meanwhile isn't put back ('others', 'gone').
--       Marketing adds, moves and reorders and takes no photo away: what its list leaves out stays ('kept').
--   2 · shop_album_photos_remove (20271376087425): the owner and a Shop Manager.
--   3 · shop_portfolio_forget_views (20271376087425): the owner and a Shop Manager.
-- SECURITY DEFINER, search_path and grants as they were. Idempotent.

BEGIN;

-- The new argument makes a new signature; two of them would leave a three-argument call undecided.
DROP FUNCTION IF EXISTS public.shop_portfolio_commit(uuid, text[], text);

CREATE OR REPLACE FUNCTION public.shop_portfolio_commit(p_vendor_profile_id uuid, p_refs text[], p_spend_ref text, p_seen text[] DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_owner  UUID;
  v_held   TEXT[];
  v_new    TEXT[] := ARRAY[]::TEXT[];
  v_ref    TEXT;
  v_manages BOOLEAN;
  v_kept   INTEGER := 0;
  v_others INTEGER := 0;
  v_gone   TEXT[] := ARRAY[]::TEXT[];
  v_photos INTEGER := 0;
  v_clips  INTEGER := 0;
BEGIN
  IF p_vendor_profile_id IS NULL OR p_spend_ref IS NULL OR length(btrim(p_spend_ref)) = 0 THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  SELECT vp.user_id, vp.portfolio_r2_keys
    INTO v_owner, v_held
    FROM public.vendor_profiles vp
   WHERE vp.vendor_profile_id = p_vendor_profile_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  -- The owner, a Shop Manager or Marketing (an active seat), asked for auth.uid() here and never taken from the caller.
  v_manages := COALESCE(v_owner = auth.uid(), FALSE) OR COALESCE(public.is_admin(), FALSE)
    OR EXISTS (SELECT 1 FROM public.current_vendor_profile_ids() AS mine(id) WHERE mine.id = p_vendor_profile_id);
  IF NOT v_manages
     AND NOT EXISTS (SELECT 1 FROM public.current_vendor_duty_ids('marketing') AS mine(id) WHERE mine.id = p_vendor_profile_id) THEN
    RETURN jsonb_build_object('status', 'not_owner');
  END IF;

  -- The new list, de-duplicated in order; blanks dropped. A new one is a file of this shop.
  FOREACH v_ref IN ARRAY COALESCE(p_refs, ARRAY[]::TEXT[]) LOOP
    IF v_ref IS NOT NULL AND length(btrim(v_ref)) > 0 AND NOT (v_ref = ANY (v_new)) THEN
      -- The page showed it and it is off the list now: somebody took it away meanwhile. It isn't put back.
      IF COALESCE(v_ref = ANY (p_seen), FALSE) AND NOT COALESCE(v_ref = ANY (v_held), FALSE) THEN
        IF NOT (v_ref = ANY (v_gone)) THEN v_gone := v_gone || v_ref; END IF;
        CONTINUE;
      END IF;
      IF NOT public.is_shop_file(p_vendor_profile_id, v_ref) AND NOT COALESCE(v_ref = ANY (v_held), FALSE) THEN
        RETURN jsonb_build_object('status', 'invalid');
      END IF;
      v_new := v_new || v_ref;
    END IF;
  END LOOP;

  -- What the list leaves out. One that the page never showed (somebody else added it meanwhile) stays, whoever saves.
  -- One that it did show goes for the owner and a Shop Manager. Marketing takes none away: it stays, unless it is on one
  -- of the shop's cards now (a photo that was moved there).
  FOREACH v_ref IN ARRAY COALESCE(v_held, ARRAY[]::TEXT[]) LOOP
    CONTINUE WHEN v_ref IS NULL OR v_ref = ANY (v_new);
    IF p_seen IS NOT NULL AND NOT COALESCE(v_ref = ANY (p_seen), FALSE) THEN
      v_new := v_new || v_ref;
      v_others := v_others + 1;
    ELSIF NOT v_manages AND NOT EXISTS (
      SELECT 1 FROM public.vendor_services s
       WHERE s.vendor_profile_id = p_vendor_profile_id
         AND (s.primary_photo_r2_key = v_ref OR v_ref = ANY (COALESCE(s.showcase_photo_r2_keys, ARRAY[]::TEXT[])))
    ) THEN
      v_new := v_new || v_ref;
      v_kept := v_kept + 1;
    END IF;
  END LOOP;

  FOREACH v_ref IN ARRAY v_new LOOP
    IF public.shop_portfolio_ref_credits(v_ref) = 1 THEN
      v_photos := v_photos + 1;
    ELSE
      v_clips := v_clips + 1;
    END IF;
  END LOOP;

  UPDATE public.vendor_profiles
     SET portfolio_r2_keys = v_new,
         updated_at        = NOW()
   WHERE vendor_profile_id = p_vendor_profile_id;

  RETURN jsonb_build_object(
    'status', 'ok',
    'charged', 0,
    'balance', NULL,
    'photos', v_photos,
    'clips', v_clips,
    'kept', v_kept,
    'others', v_others,
    'gone', cardinality(v_gone)
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.shop_portfolio_commit(uuid, text[], text, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shop_portfolio_commit(uuid, text[], text, text[]) TO authenticated, service_role;
COMMENT ON FUNCTION public.shop_portfolio_commit(uuid, text[], text, text[]) IS
  'The Portfolio''s one save (no charge, owner 23 Nov 2026): the owner, a Shop Manager or Marketing. p_seen = the photos the page showed; one added meanwhile stays (others), one taken away meanwhile isn''t put back (gone). Marketing takes none away (kept).';

CREATE OR REPLACE FUNCTION public.shop_album_photos_remove(
  p_vendor_profile_id UUID,
  p_photo_ids         UUID[]
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_owner   UUID;
  v_removed jsonb;
BEGIN
  IF p_vendor_profile_id IS NULL OR p_photo_ids IS NULL OR cardinality(p_photo_ids) = 0 THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  SELECT vp.user_id INTO v_owner
    FROM public.vendor_profiles vp
   WHERE vp.vendor_profile_id = p_vendor_profile_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  -- The owner and a Shop Manager (an active seat), asked for auth.uid() here; Marketing deletes nothing.
  IF v_owner IS DISTINCT FROM auth.uid() AND NOT COALESCE(public.is_admin(), FALSE)
     AND NOT EXISTS (SELECT 1 FROM public.current_vendor_profile_ids() AS mine(id) WHERE mine.id = p_vendor_profile_id) THEN
    RETURN jsonb_build_object('status', 'not_owner');
  END IF;

  -- Hide, never delete: credits_spent is not touched, so the import credit stays spent. A photo filed into a client's
  -- event files stays — by the album key, and by its page copy's ref (hiding the row would pull that copy off the page).
  WITH gone AS (
    UPDATE public.vendor_papic_portfolio_photos p
       SET hidden_at  = NOW(),
           size_bytes = 0
     WHERE p.vendor_profile_id = p_vendor_profile_id
       AND p.photo_id = ANY (p_photo_ids)
       AND p.hidden_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.event_supplier_files f
                        WHERE f.vendor_profile_id = p_vendor_profile_id
                          AND f.grp = 'linked'
                          AND f.portfolio_ref IN (p.r2_object_key, p.video_r2_key))
       AND NOT EXISTS (SELECT 1
                         FROM public.supplier_page_photo_notices n
                         JOIN public.event_supplier_files f
                           ON f.vendor_profile_id = p_vendor_profile_id
                          AND f.grp = 'linked'
                          AND f.portfolio_ref = n.page_ref
                        WHERE n.photo_id = p.photo_id)
    RETURNING p.photo_id, p.event_id, p.r2_object_key, p.video_r2_key
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'photo_id', g.photo_id,
           'event_id', g.event_id,
           'key',      g.r2_object_key,
           'video',    g.video_r2_key,
           'page_ref', (SELECT n.page_ref FROM public.supplier_page_photo_notices n WHERE n.photo_id = g.photo_id)
         )), '[]'::jsonb)
    INTO v_removed FROM gone g;

  -- The keys come back so the server deletes the files through the pinned cleanup path (vendorPortfolioAlbumScope,
  -- and supplierPageAlbumCopyScope for a page copy), and forgets the page copy's view counts.
  RETURN jsonb_build_object('status', 'ok', 'removed', v_removed);
END;
$function$;
REVOKE ALL ON FUNCTION public.shop_album_photos_remove(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shop_album_photos_remove(UUID, UUID[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.shop_portfolio_forget_views(
  p_vendor_profile_id UUID,
  p_refs              TEXT[]
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_owner UUID;
  v_page  TEXT[];
  v_gone  TEXT[];
  v_n     INTEGER := 0;
BEGIN
  IF p_vendor_profile_id IS NULL OR p_refs IS NULL OR cardinality(p_refs) = 0 THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  SELECT vp.user_id, COALESCE(vp.portfolio_r2_keys, ARRAY[]::TEXT[])
    INTO v_owner, v_page
    FROM public.vendor_profiles vp
   WHERE vp.vendor_profile_id = p_vendor_profile_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  -- The owner and a Shop Manager (an active seat), asked for auth.uid() here; Marketing deletes nothing.
  IF v_owner IS DISTINCT FROM auth.uid() AND NOT COALESCE(public.is_admin(), FALSE)
     AND NOT EXISTS (SELECT 1 FROM public.current_vendor_profile_ids() AS mine(id) WHERE mine.id = p_vendor_profile_id) THEN
    RETURN jsonb_build_object('status', 'not_owner');
  END IF;

  -- Only a photo that is really gone: not on the page, not on any card, not filed.
  SELECT COALESCE(array_agg(r), ARRAY[]::TEXT[]) INTO v_gone
    FROM unnest(p_refs) AS r
   WHERE r IS NOT NULL
     AND NOT (r = ANY (v_page))
     AND NOT EXISTS (SELECT 1 FROM public.vendor_services s
                      WHERE s.vendor_profile_id = p_vendor_profile_id
                        AND (s.primary_photo_r2_key = r OR r = ANY (COALESCE(s.showcase_photo_r2_keys, ARRAY[]::TEXT[]))))
     AND NOT EXISTS (SELECT 1 FROM public.event_supplier_files f
                      WHERE f.vendor_profile_id = p_vendor_profile_id
                        AND f.grp = 'linked' AND f.portfolio_ref = r);

  DELETE FROM public.vendor_portfolio_photo_view_days
   WHERE vendor_profile_id = p_vendor_profile_id AND photo_key = ANY (v_gone);
  DELETE FROM public.vendor_portfolio_photo_views
   WHERE vendor_profile_id = p_vendor_profile_id AND photo_key = ANY (v_gone);
  GET DIAGNOSTICS v_n = ROW_COUNT;

  RETURN jsonb_build_object('status', 'ok', 'forgotten', v_n);
END;
$function$;
REVOKE ALL ON FUNCTION public.shop_portfolio_forget_views(UUID, TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shop_portfolio_forget_views(UUID, TEXT[]) TO authenticated, service_role;

COMMIT;

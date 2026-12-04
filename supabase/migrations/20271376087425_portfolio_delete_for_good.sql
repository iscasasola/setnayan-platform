-- portfolio delete for good
-- ============================================================================
-- Owner, 3 Dec 2026 (DECISION_LOG "PORTFOLIO DELETE IS FOR GOOD"): Delete on many
-- Portfolio photos (#8707) is PERMANENT, after one confirmation sheet ("Delete N
-- photos for good?"). Until now it took a photo off the page and its cards, but
-- three things stayed behind:
--   1. the stored file          -> code only: the pinned cleanup path
--                                   (lib/cleanup-delete.ts), which also gives
--                                   the room back on the storage meter
--   2. the photo's view counts   -> shop_portfolio_forget_views()   (below)
--   3. event-album photos        -> shop_album_photos_remove()      (below)
--
-- Both functions are owner-only, exactly like shop_portfolio_commit (the shop
-- row's user_id = auth.uid(), or an admin), and refuse any photo still on the
-- page, on a card, or filed into a client's event files (event_supplier_files
-- grp 'linked', portfolio_ref): a filed photo is never deleted.
--
-- An album photo is HIDDEN (hidden_at, the column its own migration names for
-- "the vendor's own removal"), never hard-deleted: its credits_spent stays, so
-- the import credit is not returned (owner 3 Dec). Hiding it fires the shipped
-- trigger a_hidden_album_photo_leaves_the_page, which closes its 7-day page
-- notice and pulls its page copy off the page in the same transaction.
-- Its size_bytes goes to 0: the meter (vendor_storage_files /
-- vendor_storage_used_bytes) sums that column, and the server deletes the file
-- right after — "Your storage has the room back". A delete that fails leaves an
-- orphan, never an error (the house contract of lib/cleanup-delete.ts).
--
-- No new table, no new column. KEEP IDEMPOTENT. Applied only by the pipeline.
-- ============================================================================

BEGIN;

-- ── 1 · forget the view counts of photos that are gone ───────────────────────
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
  -- Owner-only, exactly as shop_portfolio_commit.
  IF v_owner IS DISTINCT FROM auth.uid() AND NOT COALESCE(public.is_admin(), FALSE) THEN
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

COMMENT ON FUNCTION public.shop_portfolio_forget_views(UUID, TEXT[]) IS
  'Portfolio Delete for good (owner 3 Dec 2026): deletes the view counts (vendor_portfolio_photo_views + _view_days) of '
  'the shop''s photos that are really gone — not on the page, not on a card, not filed into a client''s event files. '
  'Owner-only, like shop_portfolio_commit. Called by lib/portfolio-select.server.ts after the page and card writes.';

REVOKE ALL ON FUNCTION public.shop_portfolio_forget_views(UUID, TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shop_portfolio_forget_views(UUID, TEXT[]) TO authenticated, service_role;

-- ── 2 · remove event-album photos (hide; the credit stays spent) ──────────────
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
  -- Owner-only, exactly as shop_portfolio_commit.
  IF v_owner IS DISTINCT FROM auth.uid() AND NOT COALESCE(public.is_admin(), FALSE) THEN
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

COMMENT ON FUNCTION public.shop_album_photos_remove(UUID, UUID[]) IS
  'Portfolio Delete for good (owner 3 Dec 2026): hides the shop''s own event-album photos (hidden_at; never a hard '
  'delete, credits_spent untouched — the import credit is not returned) and zeroes their size_bytes for the storage '
  'meter. Refuses a photo filed into a client''s event files (by its key or its page copy). Owner-only, like '
  'shop_portfolio_commit. Returns the keys the server then deletes through lib/cleanup-delete.ts.';

REVOKE ALL ON FUNCTION public.shop_album_photos_remove(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shop_album_photos_remove(UUID, UUID[]) TO authenticated, service_role;

COMMIT;

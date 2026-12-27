-- A shop's tagline and its About paragraph are saved by the server, the way its name already is.
--
-- `a_shop_writes_its_own_details` (20271403913278) as it stands, with those two added to the list of columns the server
-- writes. The three saves (`updatePublicLine`, `updateVendorWebsiteField`, `applyVendorPageDraft`) write as the server.
-- Admin, the claim functions and the seeds write as before: none of them runs
-- as the shop's own session. A row saved again with the words it already holds is not a change. Nothing stored is touched.

CREATE OR REPLACE FUNCTION public.a_shop_writes_its_own_details()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  -- Set by Setnayan, or by the server after its own check (a shop's name: `updateVendorProfileField`; its
  -- tagline and About: `lib/shop-words.server.ts`).
  v_kept CONSTANT TEXT[] := ARRAY['public_id', 'created_at', 'business_name', 'is_published', 'self_published_at',
    'is_supplier_vendor', 'created_by_admin_user_id', 'name_revealed_at', 'real_name_unlocked_at', 'screen_name',
    'screen_name_taxonomy', 'screen_name_id', 'screen_name_slug', 'social_featured_at', 'social_post_url', 'hq_country',
    'tagline', 'microsite_about'];
  v_new JSONB;
  v_old JSONB;
  c     TEXT;
  v_ref TEXT;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR COALESCE(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;
  v_new := to_jsonb(NEW);
  IF TG_OP = 'UPDATE' THEN
    v_old := to_jsonb(OLD);
    FOREACH c IN ARRAY v_kept || ARRAY['vendor_profile_id'] LOOP
      IF v_new -> c IS DISTINCT FROM v_old -> c THEN
        RAISE EXCEPTION 'vendor_profiles.% is not written from here', c USING ERRCODE = '42501';
      END IF;
    END LOOP;
  ELSE
    -- A shop is opened and named by the open-shop page. A bare row carries nothing yet.
    FOREACH c IN ARRAY v_kept LOOP
      IF c NOT IN ('public_id', 'created_at', 'screen_name', 'screen_name_taxonomy', 'screen_name_id', 'screen_name_slug')
         AND COALESCE(v_new ->> c, '') NOT IN ('', 'false') THEN
        RAISE EXCEPTION 'vendor_profiles.% is not written from here', c USING ERRCODE = '42501';
      END IF;
    END LOOP;
    v_old := '{}'::jsonb;
  END IF;

  -- The pages' own lengths (TAGLINE_MAX, WEBSITE_MAX, IDENTITY_FIELD_MAX).
  IF (v_new -> 'tagline' IS DISTINCT FROM v_old -> 'tagline' AND char_length(NEW.tagline) > 120)
     OR (v_new -> 'website' IS DISTINCT FROM v_old -> 'website' AND char_length(NEW.website) > 500)
     OR (v_new -> 'business_owner_name' IS DISTINCT FROM v_old -> 'business_owner_name' AND char_length(NEW.business_owner_name) > 256)
     OR (v_new -> 'registered_business_name' IS DISTINCT FROM v_old -> 'registered_business_name' AND char_length(NEW.registered_business_name) > 256)
     OR (v_new -> 'tin_number' IS DISTINCT FROM v_old -> 'tin_number' AND char_length(NEW.tin_number) > 64)
     OR (v_new -> 'registered_address' IS DISTINCT FROM v_old -> 'registered_address' AND char_length(NEW.registered_address) > 512)
     OR (v_new -> 'location_city' IS DISTINCT FROM v_old -> 'location_city' AND char_length(NEW.location_city) > 64) THEN
    RAISE EXCEPTION 'vendor_profiles: that text is too long' USING ERRCODE = '23514', CONSTRAINT = 'vendor_profiles_text_lengths';
  END IF;
  IF v_new -> 'website' IS DISTINCT FROM v_old -> 'website' AND NEW.website !~* '^https?://[^[:space:]]+$' THEN
    RAISE EXCEPTION 'vendor_profiles.website is a web address' USING ERRCODE = '23514', CONSTRAINT = 'vendor_profiles_website_is_an_address';
  END IF;
  IF (v_new -> 'microsite_featured_service_ids' IS DISTINCT FROM v_old -> 'microsite_featured_service_ids' AND cardinality(NEW.microsite_featured_service_ids) > 3)
     OR (v_new -> 'microsite_featured_editorial_ids' IS DISTINCT FROM v_old -> 'microsite_featured_editorial_ids' AND cardinality(NEW.microsite_featured_editorial_ids) > 3)
     OR (v_new -> 'microsite_video_ids' IS DISTINCT FROM v_old -> 'microsite_video_ids' AND cardinality(NEW.microsite_video_ids) > 30) THEN
    RAISE EXCEPTION 'vendor_profiles: too many picks' USING ERRCODE = '23514', CONSTRAINT = 'vendor_profiles_pick_counts';
  END IF;

  -- Files: the shop's own, or one already in its list.
  IF NEW.logo_url IS NOT NULL AND v_new -> 'logo_url' IS DISTINCT FROM v_old -> 'logo_url'
     AND NOT public.is_shop_file(NEW.vendor_profile_id, NEW.logo_url) THEN
    RAISE EXCEPTION 'vendor_profiles.logo_url is not a file of this shop' USING ERRCODE = '42501';
  END IF;
  IF v_new -> 'portfolio_r2_keys' IS DISTINCT FROM v_old -> 'portfolio_r2_keys' THEN
    FOREACH v_ref IN ARRAY COALESCE(NEW.portfolio_r2_keys, ARRAY[]::TEXT[]) LOOP
      IF NOT public.is_shop_file(NEW.vendor_profile_id, v_ref) AND NOT COALESCE((v_old -> 'portfolio_r2_keys') ? v_ref, false) THEN
        RAISE EXCEPTION 'vendor_profiles.portfolio_r2_keys holds a file that is not this shop''s' USING ERRCODE = '42501';
      END IF;
    END LOOP;
  END IF;
  IF NEW.microsite_hero_photo_key IS NOT NULL AND v_new -> 'microsite_hero_photo_key' IS DISTINCT FROM v_old -> 'microsite_hero_photo_key'
     AND NOT COALESCE(NEW.microsite_hero_photo_key = ANY (NEW.portfolio_r2_keys), false) THEN
    RAISE EXCEPTION 'vendor_profiles.microsite_hero_photo_key is picked from the shop''s photos' USING ERRCODE = '42501';
  END IF;
  -- The pinned review is one of this shop's own.
  IF NEW.microsite_pinned_review_id IS NOT NULL AND v_new -> 'microsite_pinned_review_id' IS DISTINCT FROM v_old -> 'microsite_pinned_review_id'
     AND NOT EXISTS (SELECT 1 FROM public.vendor_reviews r
                      WHERE r.review_id::text = NEW.microsite_pinned_review_id AND r.vendor_profile_id = NEW.vendor_profile_id) THEN
    RAISE EXCEPTION 'vendor_profiles.microsite_pinned_review_id is one of the shop''s own reviews' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

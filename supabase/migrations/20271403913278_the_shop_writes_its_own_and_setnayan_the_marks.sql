-- THE SHOP WRITES ITS OWN PART; SETNAYAN KEEPS THE MARKS.
--
-- A supplier's own rows: the shop, its cards, branches, offers, forms, papers and requests. The pages already send only
-- what is the shop's to say and have the server write the rest. This puts the same split in the database.
--
--   · columns the pages send stay writable by a signed-in session; a result, a count or a decision is the server's
--   · a picture or a clip is an address in the shop's own media folder, or one that row already holds
--   · the page's own lengths
--
-- Checks look at what CHANGES. A row saved again as it is keeps every value it has. No row changes here. The service
-- role, admins and the SECURITY DEFINER functions are not asked. Who may READ is as it was. Idempotent.

-- ── 1 · Columns a signed-in session writes ───────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  t    text;
  cols text;
BEGIN
  FOREACH t IN ARRAY ARRAY['vendor_branches', 'vendor_papic_portfolio_photos', 'vendor_ig_media', 'vendor_offers',
                           'vendor_service_attributes', 'taxonomy_category_requests', 'vendor_review_flags',
                           'vendor_verification_applications', 'vendor_change_orders', 'vendor_recommendation_feedback'] LOOP
    EXECUTE format('REVOKE INSERT, UPDATE ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum) INTO cols
      FROM pg_attribute a
     WHERE a.attrelid = format('public.%I', t)::regclass AND a.attnum > 0 AND NOT a.attisdropped;
    EXECUTE format('REVOKE INSERT (%s), UPDATE (%s) ON TABLE public.%I FROM PUBLIC, anon, authenticated', cols, cols, t);
  END LOOP;
END $$;

-- branches/actions.ts: a new branch (included in the plan, or waiting for its fee), its name, the permit's pin, and Cancel.
GRANT INSERT (parent_vendor_profile_id, branch_label, branch_city, branch_radius_km, branch_latitude, branch_longitude, branch_address, included_in_plan, branch_subscription_active)
  ON public.vendor_branches TO authenticated;
GRANT UPDATE (branch_label, branch_address, branch_city, branch_latitude, branch_longitude, cancelled_at, branch_subscription_active)
  ON public.vendor_branches TO authenticated;

-- offers/actions.ts: the offer as the shop writes it. How many were taken is counted by the bookings.
GRANT INSERT (vendor_profile_id, name, reaches_all, pct_off, php_off, first_payment, first_payment_unit, gift_mode, gifts, who, min_lead_months, first_n_cap, season_from, season_to, until_date, is_on, sort_order, updated_at)
  ON public.vendor_offers TO authenticated;
GRANT UPDATE (vendor_profile_id, name, reaches_all, pct_off, php_off, first_payment, first_payment_unit, gift_mode, gifts, who, min_lead_months, first_n_cap, season_from, season_to, until_date, is_on, sort_order, updated_at)
  ON public.vendor_offers TO authenticated;

-- What a shop asks or reports. The answer is written by the server.
GRANT INSERT (proposed_by_vendor_id, proposed_label, proposed_note, tile_id) ON public.taxonomy_category_requests TO authenticated;
GRANT INSERT (review_id, reported_by_vendor_profile_id, reason) ON public.vendor_review_flags TO authenticated;
GRANT INSERT (vendor_profile_id, tile_id, feedback_type, service_code, note) ON public.vendor_recommendation_feedback TO authenticated;

-- A change order starts as a proposal (both sides); accept_/decline_change_order() write the answer.
GRANT INSERT (event_vendor_id, event_id, vendor_profile_id, raised_by, title, description, delta_amount_php, proposed_due_date, status, proposed_by_user_id)
  ON public.vendor_change_orders TO authenticated;

-- An application: started, filled and sent by the shop (shop/inline-docs-actions.ts); § 9 fills in its marks.
GRANT INSERT (vendor_profile_id, application_type, fee_php_centavos, status, doc_uploads, docs_complete)
  ON public.vendor_verification_applications TO authenticated;
GRANT UPDATE (status, doc_uploads, docs_complete, submitted_at, sla_due_at, updated_at)
  ON public.vendor_verification_applications TO authenticated;

-- Written by the server only, so no session policy is needed.
DROP POLICY IF EXISTS vendor_ig_media_owner_update ON public.vendor_ig_media;
DROP POLICY IF EXISTS vendor_papic_portfolio_photos_vendor_insert ON public.vendor_papic_portfolio_photos;
DROP POLICY IF EXISTS moodboard_library_assets_vendor_insert ON public.moodboard_library_assets;
DROP POLICY IF EXISTS moodboard_library_assets_vendor_update_own ON public.moodboard_library_assets;
DROP POLICY IF EXISTS taxonomy_category_requests_admin_write ON public.taxonomy_category_requests;
DROP POLICY IF EXISTS event_prep_items_vendor_update ON public.event_preparation_items;

-- ── 2 · A shop's own file ────────────────────────────────────────────────────────────────────────────────────────────
-- The address /api/upload gives a shop: its own folder in the media bucket. A photo from an event album reaches the
-- page through the guests' notice only (`publish_supplier_page_photo`), so that folder is not one of them.
CREATE OR REPLACE FUNCTION public.is_shop_file(p_vendor_profile_id UUID, p_ref TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT COALESCE(
    p_vendor_profile_id IS NOT NULL
    AND char_length(p_ref) <= 1024
    AND starts_with(p_ref, 'r2://setnayan-media/vendors/' || p_vendor_profile_id::text || '/')
    AND p_ref !~ '[[:cntrl:]\\]'
    AND p_ref !~ '/\.{1,2}(/|$)'
    AND p_ref !~ '/$'
    AND p_ref !~ '^r2://[^/]+/vendors/[^/]+/portfolio/from-album/', false);
$function$;
REVOKE ALL ON FUNCTION public.is_shop_file(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_shop_file(UUID, TEXT) TO authenticated, service_role;

-- ── 3 · The shop ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- `a_` so it runs before the triggers that fill columns in: it reads what the session itself sent.
CREATE OR REPLACE FUNCTION public.a_shop_writes_its_own_details()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  -- Set by Setnayan, or by the server after its own check (a shop's name: `updateVendorProfileField`).
  v_kept CONSTANT TEXT[] := ARRAY['public_id', 'created_at', 'business_name', 'is_published', 'self_published_at',
    'is_supplier_vendor', 'created_by_admin_user_id', 'name_revealed_at', 'real_name_unlocked_at', 'screen_name',
    'screen_name_taxonomy', 'screen_name_id', 'screen_name_slug', 'social_featured_at', 'social_post_url', 'hq_country'];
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
DROP TRIGGER IF EXISTS a_shop_writes_its_own_details ON public.vendor_profiles;
CREATE TRIGGER a_shop_writes_its_own_details
  BEFORE INSERT OR UPDATE ON public.vendor_profiles
  FOR EACH ROW EXECUTE FUNCTION public.a_shop_writes_its_own_details();

-- The gallery's own save: the same question about each photo it is given. Everything else is as it was.
CREATE OR REPLACE FUNCTION public.shop_portfolio_commit(p_vendor_profile_id uuid, p_refs text[], p_spend_ref text)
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
  -- Owner-only, exactly as the vendor_profiles write policy (vendor_profiles_owner).
  IF v_owner IS DISTINCT FROM auth.uid() AND NOT COALESCE(public.is_admin(), FALSE) THEN
    RETURN jsonb_build_object('status', 'not_owner');
  END IF;

  -- The new list, de-duplicated in order; blanks dropped. A new one is a file of this shop.
  FOREACH v_ref IN ARRAY COALESCE(p_refs, ARRAY[]::TEXT[]) LOOP
    IF v_ref IS NOT NULL AND length(btrim(v_ref)) > 0 AND NOT (v_ref = ANY (v_new)) THEN
      IF NOT public.is_shop_file(p_vendor_profile_id, v_ref) AND NOT COALESCE(v_ref = ANY (v_held), FALSE) THEN
        RETURN jsonb_build_object('status', 'invalid');
      END IF;
      v_new := v_new || v_ref;
      IF public.shop_portfolio_ref_credits(v_ref) = 1 THEN
        v_photos := v_photos + 1;
      ELSE
        v_clips := v_clips + 1;
      END IF;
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
    'clips', v_clips
  );
END;
$function$;

-- ── 4 · A service card ───────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.a_card_shows_its_own_shops_files()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_held TEXT[] := ARRAY[]::TEXT[];
  v_ref  TEXT;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR COALESCE(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF COALESCE(NEW.is_demo, false) OR NEW.demo_batch_id IS NOT NULL THEN
      RAISE EXCEPTION 'vendor_services: a sample card is made by Setnayan' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF NEW.is_demo IS DISTINCT FROM OLD.is_demo OR NEW.demo_batch_id IS DISTINCT FROM OLD.demo_batch_id THEN
      RAISE EXCEPTION 'vendor_services: a sample card is made by Setnayan' USING ERRCODE = '42501';
    END IF;
    v_held := COALESCE(OLD.showcase_photo_r2_keys, ARRAY[]::TEXT[]) || OLD.primary_photo_r2_key || OLD.showcase_video_r2_key;
  END IF;

  FOREACH v_ref IN ARRAY COALESCE(NEW.showcase_photo_r2_keys, ARRAY[]::TEXT[]) || NEW.primary_photo_r2_key || NEW.showcase_video_r2_key LOOP
    CONTINUE WHEN v_ref IS NULL OR v_ref = ANY (v_held) OR public.is_shop_file(NEW.vendor_profile_id, v_ref);
    -- A photo moved here from another card or from the page (lib/portfolio-select.server.ts), saved before folders were asked.
    IF v_ref ~ '^r2://[^/]+/vendors/[^/]+/portfolio/from-album/' OR NOT (
         EXISTS (SELECT 1 FROM public.vendor_services s
                  WHERE s.vendor_profile_id = NEW.vendor_profile_id
                    AND (s.primary_photo_r2_key = v_ref OR v_ref = ANY (s.showcase_photo_r2_keys)))
         OR EXISTS (SELECT 1 FROM public.vendor_profiles p
                     WHERE p.vendor_profile_id = NEW.vendor_profile_id AND v_ref = ANY (p.portfolio_r2_keys))) THEN
      RAISE EXCEPTION 'vendor_services: a photo or clip that is not a file of this shop' USING ERRCODE = '42501';
    END IF;
  END LOOP;

  IF char_length(NEW.title) > 80 AND (TG_OP = 'INSERT' OR NEW.title IS DISTINCT FROM OLD.title) THEN
    RAISE EXCEPTION 'vendor_services.title is at most 80 letters' USING ERRCODE = '23514', CONSTRAINT = 'vendor_services_title_length';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS a_card_shows_its_own_shops_files ON public.vendor_services;
CREATE TRIGGER a_card_shows_its_own_shops_files
  BEFORE INSERT OR UPDATE ON public.vendor_services
  FOR EACH ROW EXECUTE FUNCTION public.a_card_shows_its_own_shops_files();

-- ── 5 · A branch ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- It is switched on by its accepted papers or its approved fee, on the server. The shop switches it off (Cancel), once.
-- Its place comes from its permit while the request is still the shop's to change.
CREATE OR REPLACE FUNCTION public.a_branch_is_switched_on_by_setnayan()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR COALESCE(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;
  IF COALESCE(NEW.branch_subscription_active, false) AND (TG_OP = 'INSERT' OR NOT COALESCE(OLD.branch_subscription_active, false)) THEN
    RAISE EXCEPTION 'vendor_branches: a branch is switched on by Setnayan' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.cancelled_at IS NOT NULL AND NEW.cancelled_at IS DISTINCT FROM OLD.cancelled_at THEN
      RAISE EXCEPTION 'vendor_branches: a cancelled branch stays cancelled' USING ERRCODE = '42501';
    END IF;
    IF OLD.review_state IN ('waiting', 'accepted')
       AND (NEW.branch_address, NEW.branch_city, NEW.branch_latitude, NEW.branch_longitude)
           IS DISTINCT FROM (OLD.branch_address, OLD.branch_city, OLD.branch_latitude, OLD.branch_longitude) THEN
      RAISE EXCEPTION 'vendor_branches: the place is set before the request is sent' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF char_length(NEW.branch_address) > 300 AND (TG_OP = 'INSERT' OR NEW.branch_address IS DISTINCT FROM OLD.branch_address) THEN
    RAISE EXCEPTION 'vendor_branches.branch_address is at most 300 letters' USING ERRCODE = '23514', CONSTRAINT = 'vendor_branches_address_length';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS a_branch_is_switched_on_by_setnayan ON public.vendor_branches;
CREATE TRIGGER a_branch_is_switched_on_by_setnayan
  BEFORE INSERT OR UPDATE ON public.vendor_branches
  FOR EACH ROW EXECUTE FUNCTION public.a_branch_is_switched_on_by_setnayan();

-- ── 6 · A form's pictures ────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.a_form_shows_its_own_shops_files()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ref TEXT;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR COALESCE(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;
  FOREACH v_ref IN ARRAY COALESCE(NEW.media_keys, ARRAY[]::TEXT[]) LOOP
    CONTINUE WHEN TG_OP = 'UPDATE' AND v_ref = ANY (OLD.media_keys);
    IF NOT public.is_shop_file(NEW.vendor_profile_id, v_ref)
       OR NOT starts_with(v_ref, 'r2://setnayan-media/vendors/' || NEW.vendor_profile_id::text || '/forms/') THEN
      RAISE EXCEPTION 'vendor_questions: a file that is not in this shop''s forms folder' USING ERRCODE = '42501';
    END IF;
  END LOOP;
  IF (TG_OP = 'INSERT' OR NEW.options IS DISTINCT FROM OLD.options)
     AND EXISTS (SELECT 1 FROM unnest(NEW.options) o WHERE char_length(o) > 120) THEN
    RAISE EXCEPTION 'vendor_questions: an option is at most 120 letters' USING ERRCODE = '23514', CONSTRAINT = 'vendor_questions_option_length';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS a_form_shows_its_own_shops_files ON public.vendor_questions;
CREATE TRIGGER a_form_shows_its_own_shops_files
  BEFORE INSERT OR UPDATE ON public.vendor_questions
  FOR EACH ROW EXECUTE FUNCTION public.a_form_shows_its_own_shops_files();

-- ── 7 · What the forms ask of a new row ──────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.a_request_fits_its_form()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v JSONB := to_jsonb(NEW);
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR COALESCE(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;
  IF char_length(v ->> 'proposed_note') > 400
     OR (TG_TABLE_NAME = 'vendor_recommendation_feedback' AND char_length(v ->> 'note') > 1000)
     OR (TG_TABLE_NAME = 'vendor_change_orders' AND (char_length(v ->> 'title') > 120 OR char_length(v ->> 'description') > 2000)) THEN
    RAISE EXCEPTION '%: that text is too long', TG_TABLE_NAME USING ERRCODE = '23514', CONSTRAINT = 'a_request_fits_its_form';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS a_request_fits_its_form ON public.taxonomy_category_requests;
CREATE TRIGGER a_request_fits_its_form BEFORE INSERT ON public.taxonomy_category_requests
  FOR EACH ROW EXECUTE FUNCTION public.a_request_fits_its_form();
DROP TRIGGER IF EXISTS a_request_fits_its_form ON public.vendor_recommendation_feedback;
CREATE TRIGGER a_request_fits_its_form BEFORE INSERT ON public.vendor_recommendation_feedback
  FOR EACH ROW EXECUTE FUNCTION public.a_request_fits_its_form();
DROP TRIGGER IF EXISTS a_request_fits_its_form ON public.vendor_change_orders;
CREATE TRIGGER a_request_fits_its_form BEFORE INSERT ON public.vendor_change_orders
  FOR EACH ROW EXECUTE FUNCTION public.a_request_fits_its_form();

-- ── 8 · A supplier's item on a client's preparation list ─────────────────────────────────────────────────────────────
-- bookings/actions.ts adds it as the shop's own, by the person who adds it, not done yet.
DROP POLICY IF EXISTS event_prep_items_vendor_insert ON public.event_preparation_items;
CREATE POLICY event_prep_items_vendor_insert ON public.event_preparation_items
  FOR INSERT TO authenticated
  WITH CHECK (
    vendor_profile_id IN (SELECT public.current_vendor_ids())
    AND event_id IN (
      SELECT chat_threads.event_id
        FROM public.chat_threads
       WHERE chat_threads.vendor_profile_id IN (SELECT public.current_vendor_ids())
         AND chat_threads.inquiry_status = 'accepted'::public.chat_inquiry_status)
    AND source_tag = 'vendor_prep'
    AND created_by = (SELECT auth.uid())
    AND completed_at IS NULL
  );

-- ── 9 · A shop's papers ──────────────────────────────────────────────────────────────────────────────────────────────
-- The marks beside the papers are worked out here when a session writes: the fee (0 until the server says), whether the
-- four papers are in (`requiredDocsComplete`), when it was sent, and the five working days Setnayan has
-- (`addBusinessDays`, UTC days). Whose files they may name is the row's own policies, as before.
CREATE OR REPLACE FUNCTION public.a_shops_papers_are_marked_here()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  k     TEXT;
  v     JSONB;
  v_all BOOLEAN := TRUE;
  v_day TIMESTAMPTZ;
  v_n   INTEGER := 0;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR COALESCE(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;
  FOREACH k IN ARRAY ARRAY['dti_certificate', 'bir_2303', 'mayors_permit', 'government_id'] LOOP
    v := NEW.doc_uploads -> k;
    v_all := v_all AND COALESCE(
      CASE jsonb_typeof(v)
        WHEN 'object' THEN jsonb_typeof(v -> 'r2_key') = 'string'
        WHEN 'array' THEN jsonb_array_length(v) > 0
          AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v) e WHERE jsonb_typeof(e -> 'r2_key') IS DISTINCT FROM 'string')
      END, false);
  END LOOP;
  NEW.docs_complete := v_all;
  IF TG_OP = 'INSERT' THEN
    NEW.fee_php_centavos := 0;
    NEW.submitted_at := NULL;
    NEW.sla_due_at := NULL;
    RETURN NEW;
  END IF;
  NEW.submitted_at := OLD.submitted_at;
  NEW.sla_due_at := OLD.sla_due_at;
  IF NEW.status = 'pending_review' AND OLD.status IS DISTINCT FROM 'pending_review' THEN
    v_day := now();
    WHILE v_n < 5 LOOP
      v_day := v_day + interval '1 day';
      IF extract(isodow FROM v_day AT TIME ZONE 'UTC') < 6 THEN
        v_n := v_n + 1;
      END IF;
    END LOOP;
    NEW.submitted_at := now();
    NEW.sla_due_at := v_day;
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS a_shops_papers_are_marked_here ON public.vendor_verification_applications;
CREATE TRIGGER a_shops_papers_are_marked_here
  BEFORE INSERT OR UPDATE ON public.vendor_verification_applications
  FOR EACH ROW EXECUTE FUNCTION public.a_shops_papers_are_marked_here();

-- Trigger functions are run by their tables, never called.
REVOKE ALL ON FUNCTION public.a_shop_writes_its_own_details(), public.a_card_shows_its_own_shops_files(),
  public.a_branch_is_switched_on_by_setnayan(), public.a_form_shows_its_own_shops_files(),
  public.a_request_fits_its_form(), public.a_shops_papers_are_marked_here() FROM PUBLIC, anon, authenticated;

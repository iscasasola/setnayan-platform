-- 📸 A SHOT HOLDS ITS PHOTOS (Photobooth / Photoman plan P2, specs 0012_papic/Photobooth_Photoman_Plan_2026-12-11.md
-- §3; drawings approved by the owner 27 Dec 2026).
--
-- A supplier's shot (`supplier_scan_sessions`: one number, its scanned guests) may hold photos. They are ordinary
-- `papic_photos` from ONE supplier camera seat per person of the shop per event, recorded through the seat lane.
--   · paid from the SHOP WALLET (`shop_papic_wallet_spend`), in the same transaction as the row — never the couple's
--     pool, never a guest's credits;
--   · given to every guest scanned into the shot as a `photo_tags` row (individual_qr), whichever comes first;
--   · `supplier_shot_cameras` says which seats are a supplier's. The couple may write `paparazzi_seats`, so the seat's
--     own sku_code is never the proof: only this table is, and only the functions below write it.
-- The Photobooth tool's two price rows arrive INACTIVE: nothing is on sale, and no shop holds it.

BEGIN;

-- ─── Whose camera a supplier seat is ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.supplier_shot_cameras (
  seat_id            UUID PRIMARY KEY REFERENCES public.paparazzi_seats (seat_id) ON DELETE CASCADE,
  event_id           UUID NOT NULL REFERENCES public.events (event_id) ON DELETE CASCADE,
  vendor_profile_id  UUID NOT NULL REFERENCES public.vendor_profiles (vendor_profile_id) ON DELETE CASCADE,
  user_id            UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, vendor_profile_id, user_id)
);
CREATE INDEX IF NOT EXISTS supplier_shot_cameras_vendor_idx ON public.supplier_shot_cameras (vendor_profile_id);
CREATE INDEX IF NOT EXISTS supplier_shot_cameras_user_idx ON public.supplier_shot_cameras (user_id);

ALTER TABLE public.supplier_shot_cameras ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.supplier_shot_cameras FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.supplier_shot_cameras FROM authenticated;
DROP POLICY IF EXISTS supplier_shot_cameras_own_read ON public.supplier_shot_cameras;
CREATE POLICY supplier_shot_cameras_own_read ON public.supplier_shot_cameras
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()) OR user_id = (SELECT auth.uid()));

COMMENT ON TABLE public.supplier_shot_cameras IS
  'A supplier''s own camera at one event, one per person of the shop (2026-12-27). Written only by supplier_shot_camera(). The proof a seat may spend a shop''s wallet; never the couple''s camera.';

-- ─── Which shot a photo belongs to ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.supplier_shot_photos (
  photo_id           UUID PRIMARY KEY REFERENCES public.papic_photos (photo_id) ON DELETE CASCADE,
  event_id           UUID NOT NULL REFERENCES public.events (event_id) ON DELETE CASCADE,
  session_id         UUID NOT NULL REFERENCES public.supplier_scan_sessions (session_id) ON DELETE CASCADE,
  vendor_profile_id  UUID NOT NULL REFERENCES public.vendor_profiles (vendor_profile_id) ON DELETE CASCADE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS supplier_shot_photos_event_idx ON public.supplier_shot_photos (event_id);
CREATE INDEX IF NOT EXISTS supplier_shot_photos_session_idx ON public.supplier_shot_photos (session_id);
CREATE INDEX IF NOT EXISTS supplier_shot_photos_vendor_idx ON public.supplier_shot_photos (vendor_profile_id);

ALTER TABLE public.supplier_shot_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.supplier_shot_photos FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.supplier_shot_photos FROM authenticated;
DROP POLICY IF EXISTS supplier_shot_photos_member_read ON public.supplier_shot_photos;
CREATE POLICY supplier_shot_photos_member_read ON public.supplier_shot_photos
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin())
    OR EXISTS (
      SELECT 1 FROM public.event_members em
       WHERE em.event_id = supplier_shot_photos.event_id
         AND em.user_id = (SELECT auth.uid())
         AND em.member_type IN ('couple', 'coordinator')
    )
  );

-- A seat reads it only where the couple's photos are open to that seat (20271403505218 · 20271407312786).
DROP POLICY IF EXISTS supplier_shot_photos_seat_part ON public.supplier_shot_photos;
CREATE POLICY supplier_shot_photos_seat_part ON public.supplier_shot_photos AS RESTRICTIVE
  FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('photos')));
DROP POLICY IF EXISTS supplier_shot_photos_helper_part ON public.supplier_shot_photos;
CREATE POLICY supplier_shot_photos_helper_part ON public.supplier_shot_photos AS RESTRICTIVE
  FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.helper_off_event_ids('photos')));

COMMENT ON TABLE public.supplier_shot_photos IS
  'A Papic photo taken for a supplier''s shot (2026-12-27): the photo and its supplier_scan_sessions row. Written only by supplier_shot_record(), in the transaction that spends the shop wallet and inserts the photo.';

-- ─── The guest opened it ─────────────────────────────────────────────────────
ALTER TABLE public.photo_tags ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ;
COMMENT ON COLUMN public.photo_tags.seen_at IS
  'When this guest first opened this photo in Memories of you. NULL = not opened (or opened before 2026-12-27).';

-- ─── This person's supplier camera at this event ─────────────────────────────
CREATE OR REPLACE FUNCTION public.supplier_shot_camera(p_event_id UUID, p_coverage_id BIGINT)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user   UUID := auth.uid();
  v_vendor UUID;
  v_seat   UUID;
  v_token  TEXT;
BEGIN
  v_vendor := public.supplier_scan_shop_for(p_event_id, p_coverage_id);
  IF v_user IS NULL OR v_vendor IS NULL THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('supplier_shot_camera:' || p_event_id::text, 0));
  SELECT s.seat_id, s.claim_qr_token INTO v_seat, v_token
    FROM public.supplier_shot_cameras c
    JOIN public.paparazzi_seats s ON s.seat_id = c.seat_id
   WHERE c.event_id = p_event_id AND c.vendor_profile_id = v_vendor AND c.user_id = v_user;

  IF v_seat IS NULL THEN
    v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    -- Below zero: every one of the couple's camera blocks counts up from 0, so none can meet it.
    INSERT INTO public.paparazzi_seats (event_id, seat_index, sku_code, claim_qr_token, claimer_user_id, claimed_at)
    VALUES (
      p_event_id,
      (SELECT LEAST(COALESCE(MIN(x.seat_index), 0), 0) - 1 FROM public.paparazzi_seats x WHERE x.event_id = p_event_id),
      'SUPPLIER_SHOT_CAMERA', v_token, v_user, NOW()
    )
    RETURNING seat_id INTO v_seat;
    INSERT INTO public.supplier_shot_cameras (seat_id, event_id, vendor_profile_id, user_id)
    VALUES (v_seat, p_event_id, v_vendor, v_user);
  END IF;

  RETURN jsonb_build_object('seat_id', v_seat, 'token', v_token, 'vendor_profile_id', v_vendor);
END;
$$;
REVOKE ALL ON FUNCTION public.supplier_shot_camera(UUID, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.supplier_shot_camera(UUID, BIGINT) TO authenticated;

-- ─── ONE door: spend the shop wallet, write the photo, link it, tag its guests — or none of it ───────────────
CREATE OR REPLACE FUNCTION public.supplier_shot_record(
  p_seat_id       UUID,
  p_event_id      UUID,
  p_user_id       UUID,
  p_coverage_id   BIGINT,
  p_scan_number   INTEGER,
  p_r2_object_key TEXT,
  p_cost          INTEGER,
  p_captured_at   TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key     TEXT := NULLIF(btrim(COALESCE(p_r2_object_key, '')), '');
  v_vendor  UUID;
  v_claimer UUID;
  v_revoked TIMESTAMPTZ;
  v_session UUID;
  v_photo   UUID;
  v_answer  JSONB;
BEGIN
  IF p_seat_id IS NULL OR p_event_id IS NULL OR p_user_id IS NULL OR p_coverage_id IS NULL
     OR p_scan_number IS NULL OR v_key IS NULL OR COALESCE(p_cost, 0) <= 0 THEN
    RETURN jsonb_build_object('status', 'missing_input');
  END IF;

  -- The camera, held for the transaction: two sends of one shot meet here.
  SELECT c.vendor_profile_id INTO v_vendor FROM public.supplier_shot_cameras c
   WHERE c.seat_id = p_seat_id AND c.event_id = p_event_id AND c.user_id = p_user_id
   FOR UPDATE;
  IF v_vendor IS NULL THEN
    RETURN jsonb_build_object('status', 'not_your_seat');
  END IF;
  SELECT s.claimer_user_id, s.revoked_at INTO v_claimer, v_revoked
    FROM public.paparazzi_seats s WHERE s.seat_id = p_seat_id;
  IF v_claimer IS DISTINCT FROM p_user_id THEN
    RETURN jsonb_build_object('status', 'not_your_seat');
  END IF;
  IF v_revoked IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'revoked');
  END IF;

  -- The same file, sent again (a lost first answer): the photo it already made, no second spend.
  SELECT p.photo_id INTO v_photo FROM public.papic_photos p
   WHERE p.paparazzi_seat_id = p_seat_id AND p.r2_object_key = v_key LIMIT 1;
  IF v_photo IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'ok', 'photo_id', v_photo, 'already', TRUE);
  END IF;

  -- Still of this shop: someone who has left it cannot spend its wallet.
  IF NOT (
    EXISTS (SELECT 1 FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = v_vendor AND vp.user_id = p_user_id)
    OR EXISTS (SELECT 1 FROM public.vendor_team_members tm
                WHERE tm.vendor_profile_id = v_vendor AND tm.user_id = p_user_id AND tm.deactivated_at IS NULL)
    OR EXISTS (SELECT 1 FROM public.vendor_event_access_grants g
                WHERE g.vendor_profile_id = v_vendor AND g.event_id = p_event_id
                  AND g.grantee_user_id = p_user_id AND g.revoked_at IS NULL)
  ) THEN
    RETURN jsonb_build_object('status', 'not_your_seat');
  END IF;

  -- The shot, THIS shop's, open or already closed (an offline photo lands late). FOR UPDATE: a guest being scanned
  -- into it right now is either seen below or sees this photo (supplier_shot_tags_a_late_guest).
  SELECT ss.session_id INTO v_session FROM public.supplier_scan_sessions ss
   WHERE ss.event_id = p_event_id AND ss.coverage_id = p_coverage_id
     AND ss.scan_number = p_scan_number AND ss.vendor_profile_id = v_vendor
   FOR UPDATE;
  IF v_session IS NULL THEN
    RETURN jsonb_build_object('status', 'no_shot');
  END IF;

  v_answer := public.shop_papic_wallet_spend(
    v_vendor, p_cost, 'event_spend', 'shot:' || p_seat_id::text || ':' || v_key, p_event_id, 1, 0, NULL, p_user_id);
  IF v_answer->>'status' = 'insufficient' THEN
    RETURN jsonb_build_object('status', 'insufficient');
  END IF;
  -- 'duplicate' = this very file was paid for once already (its photo is gone): never charged twice.
  IF v_answer->>'status' NOT IN ('ok', 'duplicate') THEN
    RAISE EXCEPTION 'supplier_shot_record: wallet said %', v_answer->>'status';
  END IF;

  -- Cost 0: the couple's pool and every camera's own credits are never asked. A refusal here raises, so the spend
  -- above goes with it.
  v_answer := public.papic_record_seat_capture(
    p_seat_id => p_seat_id, p_event_id => p_event_id, p_claimer_user_id => p_user_id,
    p_r2_object_key => v_key, p_photo_type => 'photo', p_cost => 0, p_captured_at => p_captured_at);
  v_photo := (v_answer->>'photo_id')::UUID;
  IF v_answer->>'status' IS DISTINCT FROM 'ok' OR v_photo IS NULL THEN
    RAISE EXCEPTION 'supplier_shot_record: the photo was refused (%)', v_answer->>'status';
  END IF;

  INSERT INTO public.supplier_shot_photos (photo_id, event_id, session_id, vendor_profile_id)
  VALUES (v_photo, p_event_id, v_session, v_vendor);

  INSERT INTO public.photo_tags (event_id, source_table, source_id, guest_id, source)
  SELECT DISTINCT p_event_id, 'papic_photos', v_photo, c.guest_id, 'individual_qr'
    FROM public.supplier_scan_claims c
   WHERE c.session_id = v_session
  ON CONFLICT (source_table, source_id, guest_id) DO NOTHING;

  RETURN jsonb_build_object('status', 'ok', 'photo_id', v_photo);
END;
$$;
REVOKE ALL ON FUNCTION public.supplier_shot_record(UUID, UUID, UUID, BIGINT, INTEGER, TEXT, INTEGER, TIMESTAMPTZ)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.supplier_shot_record(UUID, UUID, UUID, BIGINT, INTEGER, TEXT, INTEGER, TIMESTAMPTZ)
  TO service_role;

-- ─── A guest scanned after the photo gets it too ─────────────────────────────
CREATE OR REPLACE FUNCTION public.supplier_shot_tags_a_late_guest()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Waits for a photo being recorded into this shot right now, then sees it.
  PERFORM 1 FROM public.supplier_scan_sessions ss WHERE ss.session_id = NEW.session_id FOR KEY SHARE;
  INSERT INTO public.photo_tags (event_id, source_table, source_id, guest_id, source)
  SELECT NEW.event_id, 'papic_photos', sp.photo_id, NEW.guest_id, 'individual_qr'
    FROM public.supplier_shot_photos sp
   WHERE sp.session_id = NEW.session_id
  ON CONFLICT (source_table, source_id, guest_id) DO NOTHING;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.supplier_shot_tags_a_late_guest() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS supplier_shot_tags_a_late_guest ON public.supplier_scan_claims;
CREATE TRIGGER supplier_shot_tags_a_late_guest
  AFTER INSERT ON public.supplier_scan_claims
  FOR EACH ROW WHEN (NEW.session_id IS NOT NULL)
  EXECUTE FUNCTION public.supplier_shot_tags_a_late_guest();

-- ─── One shot's photos, for the shop that took them — counts only, no guest ──
CREATE OR REPLACE FUNCTION public.supplier_shot_photo_list(p_event_id UUID, p_coverage_id BIGINT, p_number INTEGER)
RETURNS TABLE (photo_id UUID, image_ref TEXT, sent INTEGER, seen INTEGER)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.supplier_scan_shop_for(p_event_id, p_coverage_id) IS NULL THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT p.photo_id,
         CASE WHEN p.moderation_state = 'clean' THEN COALESCE(p.thumb_r2_key, p.display_r2_key) END,
         CASE WHEN p.moderation_state = 'clean' THEN COUNT(t.guest_id)::INTEGER ELSE 0 END,
         CASE WHEN p.moderation_state = 'clean' THEN (COUNT(t.guest_id) FILTER (WHERE t.seen_at IS NOT NULL))::INTEGER ELSE 0 END
    FROM public.supplier_scan_sessions ss
    JOIN public.supplier_shot_photos sp ON sp.session_id = ss.session_id
    JOIN public.papic_photos p ON p.photo_id = sp.photo_id AND p.hidden_at IS NULL
    LEFT JOIN public.photo_tags t
      ON t.source_table = 'papic_photos' AND t.source_id = p.photo_id AND t.removed_at IS NULL
   WHERE ss.event_id = p_event_id AND ss.coverage_id = p_coverage_id AND ss.scan_number = p_number
   GROUP BY p.photo_id, p.moderation_state, p.thumb_r2_key, p.display_r2_key, p.captured_at
   ORDER BY p.captured_at, p.photo_id;
END;
$$;
REVOKE ALL ON FUNCTION public.supplier_shot_photo_list(UUID, BIGINT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.supplier_shot_photo_list(UUID, BIGINT, INTEGER) TO authenticated;

-- ─── The count, with the photos (20271321530399's body + sent · seen) ────────
CREATE OR REPLACE FUNCTION public.supplier_scan_tally(p_event_id UUID, p_coverage_id BIGINT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_vendor    UUID;
  v_canonical TEXT;
  v_setting   public.supplier_scan_settings%ROWTYPE;
  v_souvenir  BOOLEAN;
  v_claimed   INTEGER;
  v_ordered   INTEGER := 0;
  v_ready     INTEGER := 0;
  v_served    INTEGER := 0;
  v_unique    INTEGER := 0;
  v_sessions  INTEGER := 0;
  v_open      public.supplier_scan_sessions%ROWTYPE;
  v_open_of   INTEGER;
  v_last      INTEGER;
  v_sent      INTEGER := 0;
  v_seen      INTEGER := 0;
BEGIN
  v_vendor := public.supplier_scan_shop_for(p_event_id, p_coverage_id);
  IF v_vendor IS NULL THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;
  SELECT vc.canonical_service INTO v_canonical FROM public.vendor_coverages vc WHERE vc.id = p_coverage_id;
  SELECT * INTO v_setting FROM public.supplier_scan_settings s WHERE s.coverage_id = p_coverage_id;
  v_souvenir := public.supplier_scan_is_souvenir(v_canonical) AND COALESCE(v_setting.mode, 'once') = 'once';

  IF v_souvenir THEN
    SELECT COUNT(*)::INTEGER INTO v_claimed FROM public.guest_souvenir_claims c WHERE c.event_id = p_event_id;
  ELSIF COALESCE(v_setting.mode, 'once') IN ('group_session', 'roaming') THEN
    -- Per CLAIM (a guest in three shots holds three): the prints people pick up.
    SELECT (COUNT(*) FILTER (WHERE c.state = 'received'))::INTEGER,
           (COUNT(*) FILTER (WHERE c.state = 'ordered'))::INTEGER,
           (COUNT(*) FILTER (WHERE c.state = 'ready'))::INTEGER,
           COUNT(DISTINCT c.guest_id)::INTEGER
      INTO v_claimed, v_ordered, v_ready, v_unique
      FROM public.supplier_scan_claims c
     WHERE c.event_id = p_event_id AND c.coverage_id = p_coverage_id AND c.session_id IS NOT NULL;
    SELECT COUNT(*)::INTEGER INTO v_sessions FROM public.supplier_scan_sessions ss
     WHERE ss.event_id = p_event_id AND ss.coverage_id = p_coverage_id;
    -- 📸 The shots' photos: sent = one guest given one photo in Memories; seen = that guest opened it. The same rows
    -- Memories shows (clean, not taken down, "Not me" left out).
    SELECT COUNT(*)::INTEGER, (COUNT(*) FILTER (WHERE t.seen_at IS NOT NULL))::INTEGER INTO v_sent, v_seen
      FROM public.supplier_shot_photos sp
      JOIN public.supplier_scan_sessions ss ON ss.session_id = sp.session_id
      JOIN public.papic_photos p ON p.photo_id = sp.photo_id AND p.moderation_state = 'clean' AND p.hidden_at IS NULL
      JOIN public.photo_tags t ON t.source_table = 'papic_photos' AND t.source_id = sp.photo_id AND t.removed_at IS NULL
     WHERE ss.event_id = p_event_id AND ss.coverage_id = p_coverage_id;
  ELSIF COALESCE(v_setting.mode, 'once') = 'unlimited' THEN
    SELECT COUNT(*)::INTEGER, COUNT(DISTINCT c.guest_id)::INTEGER INTO v_served, v_unique
      FROM public.supplier_scan_claims c
     WHERE c.event_id = p_event_id AND c.coverage_id = p_coverage_id AND c.mode = 'unlimited';
    v_claimed := v_unique;
  ELSE
    SELECT (COUNT(DISTINCT c.guest_id) FILTER (WHERE c.state = 'received'))::INTEGER,
           (COUNT(DISTINCT c.guest_id) FILTER (WHERE c.state = 'ordered'))::INTEGER,
           (COUNT(DISTINCT c.guest_id) FILTER (WHERE c.state = 'ready'))::INTEGER
      INTO v_claimed, v_ordered, v_ready
      FROM public.supplier_scan_claims c
     WHERE c.event_id = p_event_id AND c.coverage_id = p_coverage_id AND c.mode IN ('once', 'ordered_received');
  END IF;

  SELECT * INTO v_open FROM public.supplier_scan_sessions ss
   WHERE ss.event_id = p_event_id AND ss.coverage_id = p_coverage_id AND ss.state = 'open';
  IF FOUND THEN
    SELECT COUNT(*)::INTEGER INTO v_open_of FROM public.supplier_scan_claims c WHERE c.session_id = v_open.session_id;
  END IF;
  SELECT k.last_number INTO v_last
    FROM public.supplier_scan_counters k
   WHERE k.event_id = p_event_id AND k.coverage_id = p_coverage_id;

  RETURN jsonb_build_object(
    'enabled', COALESCE(v_setting.enabled, FALSE),
    'mode', COALESCE(v_setting.mode, 'once'),
    'souvenir', v_souvenir,
    'claimed', COALESCE(v_claimed, 0),
    'ordered', COALESCE(v_ordered, 0),
    'ready', COALESCE(v_ready, 0),
    'served', COALESCE(v_served, 0),
    'unique', COALESCE(v_unique, 0),
    'sessions', COALESCE(v_sessions, 0),
    'open_number', CASE WHEN v_open.session_id IS NULL THEN NULL ELSE v_open.scan_number END,
    'open_guests', CASE WHEN v_open.session_id IS NULL THEN NULL ELSE COALESCE(v_open_of, 0) END,
    'total', public.supplier_scan_total(p_event_id),
    'last_number', COALESCE(v_last, 0),
    'sent', COALESCE(v_sent, 0),
    'seen', COALESCE(v_seen, 0),
    'vendor_profile_id', v_vendor
  );
END;
$$;
REVOKE ALL ON FUNCTION public.supplier_scan_tally(UUID, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.supplier_scan_tally(UUID, BIGINT) TO authenticated;

-- ─── Done: a shot with a photo is never cancelled (20271321530399's body + p_photos) ─────────────────────────
DROP FUNCTION IF EXISTS public.supplier_scan_session_done(UUID, BIGINT, INTEGER);
CREATE OR REPLACE FUNCTION public.supplier_scan_session_done(p_event_id UUID, p_coverage_id BIGINT, p_prints INTEGER, p_photos INTEGER DEFAULT 0)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_vendor  UUID;
  v_session public.supplier_scan_sessions%ROWTYPE;
  v_of      INTEGER;
  v_prints  INTEGER;
BEGIN
  v_vendor := public.supplier_scan_shop_for(p_event_id, p_coverage_id);
  IF v_vendor IS NULL THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.supplier_scan_counters k
    WHERE k.event_id = p_event_id AND k.coverage_id = p_coverage_id
    FOR UPDATE;
  SELECT * INTO v_session FROM public.supplier_scan_sessions ss
   WHERE ss.event_id = p_event_id AND ss.coverage_id = p_coverage_id AND ss.state = 'open'
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('outcome', 'none_open');
  END IF;
  SELECT COUNT(*)::INTEGER INTO v_of FROM public.supplier_scan_claims c WHERE c.session_id = v_session.session_id;
  -- 📸 A shot with a photo is kept even when nobody was scanned: its number must never pass to the next group, or a
  -- photo still waiting on a phone would reach strangers. p_photos = photos this phone took for the shot.
  IF v_of = 0 AND COALESCE(p_photos, 0) <= 0
     AND NOT EXISTS (SELECT 1 FROM public.supplier_shot_photos sp WHERE sp.session_id = v_session.session_id) THEN
    DELETE FROM public.supplier_scan_sessions WHERE session_id = v_session.session_id;
    UPDATE public.supplier_scan_counters k
       SET last_number = k.last_number - 1
     WHERE k.event_id = p_event_id AND k.coverage_id = p_coverage_id AND k.last_number = v_session.scan_number;
    RETURN jsonb_build_object('outcome', 'cancelled', 'number', v_session.scan_number);
  END IF;
  v_prints := COALESCE(p_prints, NULLIF(v_of, 0));
  IF v_prints < 1 OR v_prints > 99 THEN
    RAISE EXCEPTION 'bad_prints' USING ERRCODE = '22023';
  END IF;
  UPDATE public.supplier_scan_sessions
     SET state = 'done', prints = v_prints, closed_at = NOW()
   WHERE session_id = v_session.session_id;
  RETURN jsonb_build_object('outcome', 'done', 'number', v_session.scan_number, 'guests', v_of, 'prints', v_prints);
END;
$$;
REVOKE ALL ON FUNCTION public.supplier_scan_session_done(UUID, BIGINT, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.supplier_scan_session_done(UUID, BIGINT, INTEGER, INTEGER) TO authenticated;

-- ─── The Photobooth tool's prices, NOT on sale ───────────────────────────────
-- Amounts: owner 13 Dec 2026 ("Yes, follow them", the photobooth price plan). is_active stays as it is on a re-run.
INSERT INTO public.vendor_billing_catalog (sku_code, title, price_php, offering_type, is_active, display_order, description)
VALUES
  ('vendor_tool_booth_tool',      'Photobooth',          999,  'custom_addon', FALSE, 107, 'Paid by the month (or the year). Not on sale until the Photobooth is built.'),
  ('vendor_tool_booth_tool_year', 'Photobooth (yearly)', 9990, 'custom_addon', FALSE, 108, 'Paid by the year. Not on sale until the Photobooth is built.')
ON CONFLICT (sku_code) DO UPDATE SET price_php = EXCLUDED.price_php;

CREATE OR REPLACE FUNCTION public.vendor_maker_sku_months(p_sku TEXT)
RETURNS INT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
           WHEN p_sku IN ('vendor_tool_cake_tool', 'vendor_tool_attire_tool', 'vendor_tool_shoe_tool',
                          'vendor_tool_bag_tool', 'vendor_tool_styling_tool', 'vendor_tool_bouquet_tool',
                          'vendor_tool_jewelry_tool', 'vendor_tool_booth_tool') THEN 1
           WHEN p_sku IN ('vendor_tool_cake_tool_year', 'vendor_tool_attire_tool_year', 'vendor_tool_shoe_tool_year',
                          'vendor_tool_bag_tool_year', 'vendor_tool_styling_tool_year', 'vendor_tool_bouquet_tool_year',
                          'vendor_tool_jewelry_tool_year', 'vendor_tool_booth_tool_year') THEN 12
           ELSE NULL
         END;
$$;
REVOKE ALL ON FUNCTION public.vendor_maker_sku_months(TEXT) FROM PUBLIC, anon, authenticated;

COMMIT;

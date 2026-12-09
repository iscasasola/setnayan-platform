-- 🔎 THE SUPPLIER SCANNER'S "FIND BY NAME" (fault B2, owner 9 Dec 2026: "Yes, add it"; name rule "First name + last
-- initial"; short code "No, name search only").
--
-- A guest whose QR will not read (a cracked screen, a dead phone, no pass) is found by name on the supplier's Scanner
-- and claimed through the SAME claim as a scan — the same number, the same answers and refusals, the same claim row.
--
--   1 · supplier_scan_find(event, coverage, query) — SECURITY DEFINER. The claim's own checks first (the shop, or its
--       day-of grantee, booked for this service at this event: supplier_scan_shop_for; the service's scanner ON), then
--       this event's guests only, the SAME guest rules as a scan (not deleted, not self-added unlisted). Returns
--       guest_id + first name + last INITIAL — never the last name, the QR token or any contact detail. At least 2
--       characters; at most 10 rows. One word matches a first name; "Ana R" matches first name "Ana…" and a last name
--       starting "R…" — a last name alone is never searched, so a plain supplier cannot probe surnames. A coordinator
--       the hosts approved still sees the full name: the action reads those rows under the caller's own RLS
--       (guests_moderator_read), exactly as the scan's name line does.
--   2 · supplier_scan_claim gains p_method 'supplier_manual': p_token then carries the picked guest_id. Every check,
--       refusal and answer below the guest lookup is the scan's own, unchanged (body copied from 20271321530399).
--   3 · the two method CHECKs widen to admit 'supplier_manual'.
--
-- Grants mirror supplier_scan_claim exactly: REVOKE FROM PUBLIC, anon; EXECUTE TO authenticated. No new table, no new
-- column, no new policy.

BEGIN;

-- ─── 3 · the method CHECKs ────────────────────────────────────────────────────
ALTER TABLE public.supplier_scan_claims DROP CONSTRAINT IF EXISTS supplier_scan_claims_method_check;
ALTER TABLE public.supplier_scan_claims
  ADD CONSTRAINT supplier_scan_claims_method_check
  CHECK (method IN ('supplier_qr', 'supplier_nfc', 'supplier_manual'));

ALTER TABLE public.guest_souvenir_claims DROP CONSTRAINT IF EXISTS guest_souvenir_claims_method_check;
ALTER TABLE public.guest_souvenir_claims
  ADD CONSTRAINT guest_souvenir_claims_method_check
  CHECK (method IN ('qr_scan', 'manual_search', 'supplier_qr', 'supplier_nfc', 'supplier_manual'));

-- ─── 1 · supplier_scan_find ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.supplier_scan_find(p_event_id UUID, p_coverage_id BIGINT, p_query TEXT)
RETURNS TABLE (found_guest_id UUID, found_first_name TEXT, found_last_initial TEXT)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_q     TEXT;
  v_first TEXT;
  v_last  TEXT;
BEGIN
  IF public.supplier_scan_shop_for(p_event_id, p_coverage_id) IS NULL THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.supplier_scan_settings s WHERE s.coverage_id = p_coverage_id AND s.enabled
  ) THEN
    RAISE EXCEPTION 'scanner_off' USING ERRCODE = '42501';
  END IF;

  v_q := btrim(regexp_replace(COALESCE(p_query, ''), '\s+', ' ', 'g'));
  IF char_length(v_q) < 2 THEN
    RAISE EXCEPTION 'short_query' USING ERRCODE = '22023';
  END IF;
  -- The typed words are matched as text, never as a pattern.
  v_q := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');
  IF position(' ' IN v_q) > 0 THEN
    v_first := split_part(v_q, ' ', 1);
    v_last := substr(v_q, char_length(v_first) + 2);
  ELSE
    v_first := v_q;
  END IF;

  RETURN QUERY
  SELECT g.guest_id,
         NULLIF(btrim(g.first_name), ''),
         CASE WHEN left(btrim(COALESCE(g.last_name, '')), 1) ~ '^[[:alpha:]]$'
              THEN upper(left(btrim(g.last_name), 1)) END
    FROM public.guests g
   WHERE g.event_id = p_event_id
     AND g.deleted_at IS NULL
     AND g.entry_source <> 'self_added_unlisted'
     AND (
       (v_last IS NULL AND g.first_name ILIKE '%' || v_first || '%' ESCAPE '\')
       OR (v_last IS NOT NULL
           AND g.first_name ILIKE v_first || '%' ESCAPE '\'
           AND g.last_name ILIKE v_last || '%' ESCAPE '\')
     )
   ORDER BY lower(g.first_name), lower(g.last_name), g.guest_id
   LIMIT 10;
END;
$$;
REVOKE ALL ON FUNCTION public.supplier_scan_find(UUID, BIGINT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.supplier_scan_find(UUID, BIGINT, TEXT) TO authenticated;

COMMENT ON FUNCTION public.supplier_scan_find(UUID, BIGINT, TEXT) IS
  'The supplier claim scanner''s Find by name (owner 2026-12-09): for the shop that may scan this service at this event, with its scanner on — up to 10 of THIS event''s guests whose first name matches (or first + last-name start, "Ana R"), as guest_id + first name + last INITIAL. Never the last name, the QR token or contact data. At least 2 characters. The pick is claimed by supplier_scan_claim(..., p_method => ''supplier_manual'').';

-- ─── 2 · supplier_scan_claim — the scan's own body, plus the picked-guest lookup ─
CREATE OR REPLACE FUNCTION public.supplier_scan_claim(
  p_event_id UUID,
  p_coverage_id BIGINT,
  p_token TEXT,
  p_method TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_vendor    UUID;
  v_canonical TEXT;
  v_souvenir  BOOLEAN;
  v_setting   public.supplier_scan_settings%ROWTYPE;
  v_guest     UUID;
  v_existing  public.supplier_scan_claims%ROWTYPE;
  v_session   public.supplier_scan_sessions%ROWTYPE;
  v_sv_number INTEGER;
  v_sv_found  BOOLEAN := FALSE;
  v_number    INTEGER;
  v_claimed   INTEGER;
  v_of        INTEGER;
BEGIN
  IF p_method NOT IN ('supplier_qr', 'supplier_nfc', 'supplier_manual') THEN
    RAISE EXCEPTION 'bad_method' USING ERRCODE = '22023';
  END IF;

  v_vendor := public.supplier_scan_shop_for(p_event_id, p_coverage_id);
  IF v_vendor IS NULL THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_setting FROM public.supplier_scan_settings s WHERE s.coverage_id = p_coverage_id;
  IF NOT FOUND OR NOT v_setting.enabled THEN
    RAISE EXCEPTION 'scanner_off' USING ERRCODE = '42501';
  END IF;

  SELECT vc.canonical_service INTO v_canonical FROM public.vendor_coverages vc WHERE vc.id = p_coverage_id;
  v_souvenir := public.supplier_scan_is_souvenir(v_canonical) AND v_setting.mode = 'once';

  IF p_method = 'supplier_manual' THEN
    -- 🔎 FIND BY NAME (B2, 9 Dec 2026): the guest the supplier picked from supplier_scan_find. p_token carries that
    -- guest's id — never a QR token, which no supplier ever holds. The SAME guest rules as a scan: this event only, not
    -- deleted, not a self-added unlisted row. Anything else (another event's guest, a made-up id) is 'not_guest'.
    IF btrim(COALESCE(p_token, '')) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      SELECT g.guest_id INTO v_guest
        FROM public.guests g
       WHERE g.event_id = p_event_id
         AND g.guest_id = btrim(p_token)::UUID
         AND g.deleted_at IS NULL
         AND g.entry_source <> 'self_added_unlisted';
    END IF;
  ELSE
    SELECT g.guest_id INTO v_guest
      FROM public.guests g
     WHERE g.event_id = p_event_id
       AND g.qr_token = lower(btrim(COALESCE(p_token, '')))
       AND g.deleted_at IS NULL
       AND g.entry_source <> 'self_added_unlisted';
  END IF;
  IF v_guest IS NULL THEN
    RETURN jsonb_build_object('outcome', 'not_guest');
  END IF;

  -- 🔒 The number's lock — every scan, session open and Done of this service at this event queues here.
  INSERT INTO public.supplier_scan_counters (event_id, coverage_id)
  VALUES (p_event_id, p_coverage_id)
  ON CONFLICT (event_id, coverage_id) DO NOTHING;
  PERFORM 1 FROM public.supplier_scan_counters k
    WHERE k.event_id = p_event_id AND k.coverage_id = p_coverage_id
    FOR UPDATE;

  -- ── GROUP SESSION (and, from slice 4, ROAMING — the same shape, no station) ──
  IF v_setting.mode IN ('group_session', 'roaming') THEN
    SELECT * INTO v_session FROM public.supplier_scan_sessions ss
     WHERE ss.event_id = p_event_id AND ss.coverage_id = p_coverage_id AND ss.state = 'open';
    IF FOUND THEN
      IF EXISTS (SELECT 1 FROM public.supplier_scan_claims c WHERE c.session_id = v_session.session_id AND c.guest_id = v_guest) THEN
        SELECT COUNT(*)::INTEGER INTO v_of FROM public.supplier_scan_claims c WHERE c.session_id = v_session.session_id;
        RETURN jsonb_build_object('outcome', 'in_session', 'number', v_session.scan_number, 'guests', v_of);
      END IF;
      INSERT INTO public.supplier_scan_claims
        (event_id, guest_id, coverage_id, vendor_profile_id, scan_number, mode, state, method, scanned_by_user_id, session_id)
      VALUES (p_event_id, v_guest, p_coverage_id, v_vendor, v_session.scan_number, v_session.mode, 'ordered', p_method, auth.uid(), v_session.session_id);
      SELECT COUNT(*)::INTEGER INTO v_of FROM public.supplier_scan_claims c WHERE c.session_id = v_session.session_id;
      RETURN jsonb_build_object('outcome', 'added', 'number', v_session.scan_number, 'guests', v_of);
    END IF;

    -- No session open: this is a PICKUP. The guest's oldest READY claim is handed over.
    SELECT * INTO v_existing FROM public.supplier_scan_claims c
     WHERE c.event_id = p_event_id AND c.coverage_id = p_coverage_id AND c.guest_id = v_guest AND c.state = 'ready'
     ORDER BY c.scan_number ASC LIMIT 1;
    IF FOUND THEN
      UPDATE public.supplier_scan_claims SET state = 'received', received_at = NOW() WHERE claim_id = v_existing.claim_id;
      SELECT (COUNT(*) FILTER (WHERE c.state = 'received'))::INTEGER, COUNT(*)::INTEGER INTO v_claimed, v_of
        FROM public.supplier_scan_claims c WHERE c.session_id = v_existing.session_id;
      RETURN jsonb_build_object('outcome', 'picked_up', 'number', v_existing.scan_number, 'claimed', v_claimed, 'of', v_of);
    END IF;
    SELECT * INTO v_existing FROM public.supplier_scan_claims c
     WHERE c.event_id = p_event_id AND c.coverage_id = p_coverage_id AND c.guest_id = v_guest AND c.state = 'ordered'
     ORDER BY c.scan_number ASC LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object('outcome', 'not_ready', 'number', v_existing.scan_number);
    END IF;
    SELECT * INTO v_existing FROM public.supplier_scan_claims c
     WHERE c.event_id = p_event_id AND c.coverage_id = p_coverage_id AND c.guest_id = v_guest
     ORDER BY c.scan_number DESC LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object('outcome', 'already', 'number', v_existing.scan_number, 'claimed', NULL, 'total', NULL);
    END IF;
    RETURN jsonb_build_object('outcome', 'no_session');
  END IF;

  -- ── UNLIMITED: every scan counts, a new number each time ──
  IF v_setting.mode = 'unlimited' THEN
    UPDATE public.supplier_scan_counters k
       SET last_number = k.last_number + 1
     WHERE k.event_id = p_event_id AND k.coverage_id = p_coverage_id
    RETURNING k.last_number INTO v_number;
    INSERT INTO public.supplier_scan_claims
      (event_id, guest_id, coverage_id, vendor_profile_id, scan_number, mode, state, method, scanned_by_user_id, received_at)
    VALUES (p_event_id, v_guest, p_coverage_id, v_vendor, v_number, 'unlimited', 'received', p_method, auth.uid(), NOW());
    SELECT COUNT(*)::INTEGER, COUNT(DISTINCT c.guest_id)::INTEGER INTO v_claimed, v_of
      FROM public.supplier_scan_claims c
     WHERE c.event_id = p_event_id AND c.coverage_id = p_coverage_id AND c.mode = 'unlimited';
    RETURN jsonb_build_object('outcome', 'served', 'number', v_number, 'served', v_claimed, 'unique', v_of);
  END IF;

  -- ── ONCE · ORDERED → RECEIVED (slices 1–2, unchanged) ──
  IF v_souvenir THEN
    SELECT c.scan_number, TRUE INTO v_sv_number, v_sv_found
      FROM public.guest_souvenir_claims c WHERE c.guest_id = v_guest;
    IF COALESCE(v_sv_found, FALSE) THEN
      RETURN jsonb_build_object('outcome', 'already', 'number', v_sv_number, 'claimed', NULL, 'total', NULL);
    END IF;
  ELSE
    SELECT * INTO v_existing
      FROM public.supplier_scan_claims c
     WHERE c.event_id = p_event_id AND c.coverage_id = p_coverage_id
       AND c.guest_id = v_guest AND c.mode IN ('once', 'ordered_received')
     LIMIT 1;
    IF FOUND THEN
      IF v_existing.state = 'received' THEN
        RETURN jsonb_build_object('outcome', 'already', 'number', v_existing.scan_number, 'claimed', NULL, 'total', NULL);
      ELSIF v_existing.state = 'ordered' THEN
        RETURN jsonb_build_object('outcome', 'not_ready', 'number', v_existing.scan_number);
      END IF;
      UPDATE public.supplier_scan_claims
         SET state = 'received', received_at = NOW()
       WHERE claim_id = v_existing.claim_id;
      SELECT COUNT(DISTINCT c.guest_id)::INTEGER INTO v_claimed
        FROM public.supplier_scan_claims c
       WHERE c.event_id = p_event_id AND c.coverage_id = p_coverage_id AND c.state = 'received';
      RETURN jsonb_build_object(
        'outcome', 'received',
        'number', v_existing.scan_number,
        'claimed', v_claimed,
        'total', public.supplier_scan_total(p_event_id)
      );
    END IF;
  END IF;

  UPDATE public.supplier_scan_counters k
     SET last_number = k.last_number + 1
   WHERE k.event_id = p_event_id AND k.coverage_id = p_coverage_id
  RETURNING k.last_number INTO v_number;

  IF v_souvenir THEN
    INSERT INTO public.guest_souvenir_claims
      (event_id, guest_id, claimed_by_user_id, method, vendor_profile_id, coverage_id, scan_number)
    VALUES (p_event_id, v_guest, auth.uid(), p_method, v_vendor, p_coverage_id, v_number);
    SELECT COUNT(*)::INTEGER INTO v_claimed FROM public.guest_souvenir_claims c WHERE c.event_id = p_event_id;
    RETURN jsonb_build_object('outcome', 'claimed', 'number', v_number, 'claimed', v_claimed, 'total', public.supplier_scan_total(p_event_id));
  END IF;

  IF v_setting.mode = 'ordered_received' THEN
    INSERT INTO public.supplier_scan_claims
      (event_id, guest_id, coverage_id, vendor_profile_id, scan_number, mode, state, method, scanned_by_user_id)
    VALUES (p_event_id, v_guest, p_coverage_id, v_vendor, v_number, 'ordered_received', 'ordered', p_method, auth.uid());
    RETURN jsonb_build_object('outcome', 'ordered', 'number', v_number);
  END IF;

  INSERT INTO public.supplier_scan_claims
    (event_id, guest_id, coverage_id, vendor_profile_id, scan_number, mode, state, method, scanned_by_user_id, received_at)
  VALUES (p_event_id, v_guest, p_coverage_id, v_vendor, v_number, 'once', 'received', p_method, auth.uid(), NOW());
  SELECT COUNT(DISTINCT c.guest_id)::INTEGER INTO v_claimed
    FROM public.supplier_scan_claims c
   WHERE c.event_id = p_event_id AND c.coverage_id = p_coverage_id AND c.state = 'received';
  RETURN jsonb_build_object('outcome', 'claimed', 'number', v_number, 'claimed', v_claimed, 'total', public.supplier_scan_total(p_event_id));
END;
$$;

REVOKE ALL ON FUNCTION public.supplier_scan_claim(UUID, BIGINT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.supplier_scan_claim(UUID, BIGINT, TEXT, TEXT) TO authenticated;

COMMIT;

-- a_guest_sees_the_stubs_they_can_claim
-- Created via `pnpm migration:new`. Idempotent: CREATE OR REPLACE FUNCTION (and one DROP FUNCTION IF EXISTS, so a
-- database that holds an earlier shape of the guests' list takes the new one), and ONE nullable column with its CHECK
-- (ADD COLUMN IF NOT EXISTS · DROP CONSTRAINT IF EXISTS). No table, no policy.
--
-- 🎟 THE GUEST'S CLAIM STUBS (owner 2026-12-07, "OK all" on the drawing
-- `qr_ticket_and_event_day_2026-12-07_fable.html`): "whichever scanner they choose, [each guest] gets virtual claim
-- stubs". A stub the guest has already used is read from their own claims (`readGuestScanNumbers`). A stub they have
-- NOT used yet ("To claim · Show your QR at the booth") needs the event's booked services with the scanner on — the
-- list only the supplier could read until now (`supplier_scan_services`, which asks auth.uid() to be the shop).
--
-- The booked-service rule is written ONCE. It lived inline in `supplier_scan_shop_for` (20271320327933), after the
-- "is the caller this shop" check a guest can never pass. It moves, unchanged, into `supplier_scan_service_booked`;
-- `supplier_scan_shop_for` keeps its caller check and then asks it, so every claim RPC answers exactly as before; and
-- the guests' list asks the same function. The status list is the named one (`booked_event_vendor_statuses()`, the
-- same four the old body typed out: contracted · deposit_paid · delivered · complete).
--
-- ⚠ Never applied by hand: the pipeline applies it (`supabase db push --include-all`).

-- ─── 0 · the supplier's one line on the stub ─────────────────────────────────────────────────────────────────────
-- ✍ Owner 2026-12-08: "add the supplier's one line under the service name". One short line per SERVICE, written by
-- the supplier, shown under the service name on each guest's stub. No column held it: vendor_coverages has no text,
-- and vendor_services.description is up to 1,000 characters per CARD. The scanner's own setting is one row per service
-- — the stub's own grain — so the line lives beside it.
-- The cap, 23, is what fits on ONE line of the slim stub at 320 px (measured; lib/supplier-scan.ts STUB_LINE_MAX, the
-- same number). NULL = no line, and the stub draws nothing in its place.
-- WHO may write it: the scanner's own rules, unchanged (20271320327933) — RLS `supplier_scan_settings_vendor_all`
-- (FOR ALL, USING and WITH CHECK `vendor_profile_id IN current_vendor_profile_ids()`: the shop's owner and its admin
-- team members) admits an UPDATE of this column only on the shop's own services, and the trigger
-- `supplier_scan_settings_owner()` (BEFORE INSERT OR UPDATE) re-derives vendor_profile_id from the coverage on every
-- write, so a row can never be pointed at another shop. No column-level grant exists on the table, so the new column
-- rides the table's existing grant to authenticated.
ALTER TABLE public.supplier_scan_settings ADD COLUMN IF NOT EXISTS stub_line TEXT NULL;
ALTER TABLE public.supplier_scan_settings DROP CONSTRAINT IF EXISTS supplier_scan_settings_stub_line_check;
ALTER TABLE public.supplier_scan_settings
  ADD CONSTRAINT supplier_scan_settings_stub_line_check
  CHECK (stub_line IS NULL OR char_length(btrim(stub_line)) BETWEEN 1 AND 23);

COMMENT ON COLUMN public.supplier_scan_settings.stub_line IS
  'The supplier''s own one line under the service name on each guest''s claim stub (owner 2026-12-08). NULL = none, '
  'and the stub shows nothing. At most 23 characters: what fits on one line of the stub at 320 px (measured; '
  'lib/supplier-scan.ts STUB_LINE_MAX). Written by the shop (owner + admin team members) through its own RLS '
  '(supplier-scan-actions set_stub_line); read by event_claim_stub_services. 20271381536499.';

-- ─── 1 · the booked-service rule, once ───────────────────────────────────────────────────────────────────────────
-- The coverage's shop when that shop is booked at this event AND this service is one it was booked for. A booking
-- that names its services (requested_service_ids → vendor_services.coverage_id) admits only those; a booking that
-- names none (older bookings) admits every service of the shop — the console's fallback. NULL otherwise.
-- Internal only: no grant. Reached from inside SECURITY DEFINER functions.
CREATE OR REPLACE FUNCTION public.supplier_scan_service_booked(p_event_id UUID, p_coverage_id BIGINT)
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_vendor UUID;
BEGIN
  SELECT vc.vendor_profile_id INTO v_vendor FROM public.vendor_coverages vc WHERE vc.id = p_coverage_id;
  IF v_vendor IS NULL THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE ev.event_id = p_event_id
       AND ev.marketplace_vendor_id = v_vendor
       AND ev.status::TEXT = ANY (public.booked_event_vendor_statuses())
  ) THEN
    RETURN NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.event_vendors ev
      JOIN public.vendor_services vs
        ON vs.vendor_service_id = ANY (ev.requested_service_ids) AND vs.vendor_profile_id = v_vendor
     WHERE ev.event_id = p_event_id
       AND ev.marketplace_vendor_id = v_vendor
       AND ev.status::TEXT = ANY (public.booked_event_vendor_statuses())
       AND vs.coverage_id IS NOT NULL
  ) AND NOT EXISTS (
    SELECT 1 FROM public.event_vendors ev
      JOIN public.vendor_services vs
        ON vs.vendor_service_id = ANY (ev.requested_service_ids) AND vs.vendor_profile_id = v_vendor
     WHERE ev.event_id = p_event_id
       AND ev.marketplace_vendor_id = v_vendor
       AND ev.status::TEXT = ANY (public.booked_event_vendor_statuses())
       AND vs.coverage_id = p_coverage_id
  ) THEN
    RETURN NULL;
  END IF;
  RETURN v_vendor;
END;
$$;
REVOKE ALL ON FUNCTION public.supplier_scan_service_booked(UUID, BIGINT) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.supplier_scan_service_booked(UUID, BIGINT) IS
  'The booked-service rule of the supplier claim scanner, written once: the coverage''s shop when it is booked at the '
  'event and the service is one it was booked for (a booking naming no services admits all). Asked by '
  'supplier_scan_shop_for (after its caller check) and by event_claim_stub_services (the guests'' stubs). Internal. '
  '20271381536499.';

-- ─── 2 · the supplier's scanner: same answers, the rule asked, not copied ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.supplier_scan_shop_for(p_event_id UUID, p_coverage_id BIGINT)
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_vendor UUID;
BEGIN
  SELECT vc.vendor_profile_id INTO v_vendor FROM public.vendor_coverages vc WHERE vc.id = p_coverage_id;
  IF v_vendor IS NULL THEN
    RETURN NULL;
  END IF;
  IF NOT (
    EXISTS (SELECT 1 FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = v_vendor AND vp.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.vendor_team_members tm WHERE tm.vendor_profile_id = v_vendor AND tm.user_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.vendor_event_access_grants g
       WHERE g.vendor_profile_id = v_vendor AND g.event_id = p_event_id
         AND g.grantee_user_id = auth.uid() AND g.revoked_at IS NULL
    )
  ) THEN
    RETURN NULL;
  END IF;
  RETURN public.supplier_scan_service_booked(p_event_id, p_coverage_id);
END;
$$;
REVOKE ALL ON FUNCTION public.supplier_scan_shop_for(UUID, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.supplier_scan_shop_for(UUID, BIGINT) TO authenticated;

-- ─── 3 · the guests' stubs: every booked service with its scanner on ─────────────────────────────────────────────
-- For the guest's own Event Hub, read by the server (service role) AFTER the page has resolved the guest from their
-- pass — never by a browser role. The booking's row id rides along so the stub can find the supplier's moment in the
-- couple's schedule (event_schedule_tasks.vendor_id) for "Open until 9:00 PM"; the time itself is read through the
-- guests' one schedule fence in the app (`fetchPublicScheduleBlocks`), never here.
--
-- 🎫 THE STUB IS A TICKET (owner 2026-12-08, tickets drawing `claim_stub_tickets_2026-12-08_fable.html`: "visual stubs
-- with the supplier's logo"): the shop's own logo and its saved crop ride along (vendor_profiles.logo_url, logo_focal_x,
-- logo_focal_y, logo_zoom), so the stub needs no second read. The shop's logo only — a supplier does not pick another
-- picture for the stub (owner answer 6). No logo: NULL, and the app draws the service's own icon (answer 5).
--
-- ✍ The supplier's one line for the service rides along too (`stub_line`, section 0; owner 2026-12-08).
--
-- A function's return shape cannot change under CREATE OR REPLACE, so the old shape is dropped first. Nothing else
-- calls this function (the app's one reader is lib/guest-claim-stubs.server.ts), so nothing depends on it.
DROP FUNCTION IF EXISTS public.event_claim_stub_services(UUID);
CREATE OR REPLACE FUNCTION public.event_claim_stub_services(p_event_id UUID)
RETURNS TABLE (
  coverage_id BIGINT,
  canonical_service TEXT,
  mode TEXT,
  vendor_profile_id UUID,
  shop_name TEXT,
  event_vendor_id UUID,
  logo_url TEXT,
  logo_focal_x SMALLINT,
  logo_focal_y SMALLINT,
  logo_zoom SMALLINT,
  stub_line TEXT
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  -- Starts from THIS event's bookings (never every scanner on the platform); one row per service, with the shop's
  -- first booking when it has more than one.
  SELECT x.coverage_id, x.canonical_service, x.mode, x.vendor_profile_id, x.shop_name, x.event_vendor_id,
         x.logo_url, x.logo_focal_x, x.logo_focal_y, x.logo_zoom, x.stub_line
    FROM (
      SELECT DISTINCT ON (vc.id)
             vc.id AS coverage_id,
             vc.canonical_service,
             s.mode,
             vc.vendor_profile_id,
             vp.business_name AS shop_name,
             ev.vendor_id AS event_vendor_id,
             vp.logo_url,
             vp.logo_focal_x,
             vp.logo_focal_y,
             vp.logo_zoom,
             s.stub_line,
             vc.created_at AS coverage_created_at
        FROM public.event_vendors ev
        JOIN public.vendor_coverages vc ON vc.vendor_profile_id = ev.marketplace_vendor_id
        JOIN public.supplier_scan_settings s ON s.coverage_id = vc.id AND s.enabled
        JOIN public.vendor_profiles vp ON vp.vendor_profile_id = vc.vendor_profile_id
       WHERE ev.event_id = p_event_id
         AND ev.status::TEXT = ANY (public.booked_event_vendor_statuses())
         AND public.supplier_scan_service_booked(p_event_id, vc.id) IS NOT NULL
       ORDER BY vc.id, ev.created_at, ev.vendor_id
    ) x
   ORDER BY x.coverage_created_at, x.coverage_id;
$$;
REVOKE ALL ON FUNCTION public.event_claim_stub_services(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.event_claim_stub_services(UUID) TO service_role;

COMMENT ON FUNCTION public.event_claim_stub_services(UUID) IS
  'The guest''s claim stubs before a claim (owner 2026-12-07): the event''s booked services with the scanner on, with '
  'their mode, shop (its name, and its logo with the saved crop — the stub is a ticket, owner 2026-12-08), booking, and '
  'the supplier''s one line for the service (stub_line, owner 2026-12-08). '
  'Server only (service_role), after the guest is resolved from their pass; read by '
  'lib/guest-claim-stubs.server.ts. 20271381536499.';

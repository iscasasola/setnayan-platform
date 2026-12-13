-- a_paid_hand_added_supplier_scans_and_a_paused_seat_does_not
-- Created via `pnpm migration:new`. Idempotent: CREATE OR REPLACE FUNCTION, DROP TRIGGER IF EXISTS + CREATE TRIGGER.
-- No table, no column, no policy, no data written at apply time.
--
-- 🍩 THE DONUT TRUCK ON THE DAY (owner 2026-12-13, for the first real event on 18 Dec: "suppliers must be able to use
-- the guest-QR scanner to claim stubs … each guest gets exactly one donut"). Two gaps, both proven open by
-- apps/web/tests/db/a-donut-truck-scans-every-guest-once.db.test.ts before this file and closed by it.
--
-- ─── GAP 1 · APPROVE FIRST, PAY AFTER: the couple saw Booked, the scanner saw "not booked" ─────────────────────────
-- Owner 2026-10-20 (DECISION_LOG "A CLAIMED SUPPLIER ARRIVES BOOKED IF PAID…"): "if the manual input has payment
-- already, it is technically booked already." The couple's screens derive it at load (`lib/booked-by-payment.ts`,
-- `isBookedSupplier`: a hand-added row with a payment the supplier has not refused). The server's reads — the day-of
-- room (arm 4's candidate filter), the claim scanner (`supplier_scan_service_booked`) and the guests' stubs
-- (`event_claim_stub_services`) — read the STORED status. The one write that lets the stored status catch up ran
-- only inside the couple's Approve (`answer_claim_access_request`, step a). So a couple who approved the truck and
-- THEN logged the payment saw "Booked" while the truck's scanner said "You aren't booked for this service at this
-- event", the day-of room stayed shut, and the guests had no stub.
--
-- The fix is the SAME catch-up, at the other moment it can happen: AFTER the Approve. When a payment the supplier has
-- not refused lands on a row the Approve already bonded to the claimed shop (`marketplace_vendor_id` set) that still
-- carries the couple's own contact card (`manual_vendor_id` — the TS rule's `isHandAdded`), and whose stored status
-- is 'considering' or 'shortlisted' (exactly the approval's two), the status becomes 'contracted'
-- (`BOOKED_BY_PAYMENT_STATUS`, the first booked rung). Nothing else moves:
--   · BEFORE the Approve (no shop on the row) nothing rewrites the couple's row (`a-claimed-supplier-asks-for-access`
--     step 1 holds it): the server reads that need a stored status all ask for the bond first, and the Approve's own
--     catch-up reads the payment when it bonds;
--   · a shop the couple found on Setnayan (no `manual_vendor_id`) is NEVER booked by a payment — only the handshake;
--   · a status already booked, declined or cancelled is left alone;
--   · the payment itself is never refused because of this: the status write is its own sub-block, as in the approval.
-- Who can fire it: whoever can insert a payment — the couple, by `event_vendor_payments_couple_write` (unchanged), or
-- the service role. A supplier has no write on that table, so a supplier can never book itself this way.
-- A payment the supplier LATER refuses does not un-book the stored status (the approval's catch-up has the same
-- property); the couple's own screens still read the refusal.
--
-- ─── GAP 2 · A PAUSED SEAT STILL SCANNED ─────────────────────────────────────────────────────────────────────────
-- `vendor_team_members.deactivated_at` (a smaller plan, owner 21 Nov) means "not in the shop until it returns"
-- (`current_vendor_ids`). The scanner's caller check asked only `tm.user_id = auth.uid()`, so a paused seat kept
-- scanning guests and reading the services list. Both now ask `tm.deactivated_at IS NULL`, the house rule.
-- Every other scanner RPC (claim, tally, find, ready, session open/done, numbers) asks `supplier_scan_shop_for`, so
-- this one change reaches them all.
--
-- ⚠ Never applied by hand: the pipeline applies it (`supabase db push --include-all`).

-- ─── 1 · a paid hand-added supplier is booked, whenever the payment lands ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.event_vendor_booked_by_payment_catch_up()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.payment_refused_at IS NOT NULL THEN
    RETURN NEW;
  END IF;
  BEGIN
    UPDATE public.event_vendors ev
       SET status = 'contracted'
     WHERE ev.vendor_id = NEW.vendor_id
       AND ev.status::TEXT IN ('considering', 'shortlisted')
       AND ev.marketplace_vendor_id IS NOT NULL
       AND ev.manual_vendor_id IS NOT NULL
       -- The bond came from the shop's own claim (controller review): a claim ask on THIS row — `kind` and
       -- `event_vendor_id` are not browser-writable — answered with access granted. A row a couple created already
       -- pointing at a shop is never booked by a payment.
       AND EXISTS (
         SELECT 1 FROM public.event_access_requests r
          WHERE r.event_vendor_id = ev.vendor_id
            AND r.kind = 'claim'
            AND r.status = 'answered'
            AND r.decisions ->> 'access' = 'granted'
       );
  EXCEPTION WHEN OTHERS THEN
    -- A guard that refuses the status leaves the payment standing (the couple's screens read Booked from it anyway).
    RAISE NOTICE 'event_vendor_booked_by_payment_catch_up: status stayed for % (%)', NEW.vendor_id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;
-- A trigger function, never an RPC.
REVOKE ALL ON FUNCTION public.event_vendor_booked_by_payment_catch_up() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.event_vendor_booked_by_payment_catch_up() IS
  'A hand-added supplier with a payment the supplier has not refused is booked (owner 2026-10-20; lib/booked-by-payment.ts). '
  'When such a payment lands on a hand-added row the couple''s Approve already bonded to the claimed shop (shop set, the '
  'couple''s own card kept), its stored status moves from considering/shortlisted to contracted, so the day-of room, the claim scanner and the guests'' stubs read what the '
  'couple reads. Never a Setnayan-found shop; never refuses the payment. 20271386057593.';

DROP TRIGGER IF EXISTS event_vendor_booked_by_payment_catch_up ON public.event_vendor_payments;
CREATE TRIGGER event_vendor_booked_by_payment_catch_up
  AFTER INSERT OR UPDATE OF payment_refused_at ON public.event_vendor_payments
  FOR EACH ROW EXECUTE FUNCTION public.event_vendor_booked_by_payment_catch_up();

-- ─── 2 · the scanner's caller check: a paused seat is not in the shop ─────────────────────────────────────────────
-- Same body as 20271381536499 but for `AND tm.deactivated_at IS NULL`.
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
    OR EXISTS (
      SELECT 1 FROM public.vendor_team_members tm
       WHERE tm.vendor_profile_id = v_vendor AND tm.user_id = auth.uid() AND tm.deactivated_at IS NULL
    )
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

-- Same body as 20271320327933 but for `AND tm.deactivated_at IS NULL` (the list a paused seat sees is empty too).
CREATE OR REPLACE FUNCTION public.supplier_scan_services(p_event_id UUID)
RETURNS TABLE (coverage_id BIGINT, canonical_service TEXT, mode TEXT)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT vc.id, vc.canonical_service, s.mode
    FROM public.vendor_coverages vc
    JOIN public.supplier_scan_settings s ON s.coverage_id = vc.id AND s.enabled
   WHERE vc.vendor_profile_id IN (
           SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
           UNION
           SELECT tm.vendor_profile_id FROM public.vendor_team_members tm
            WHERE tm.user_id = auth.uid() AND tm.deactivated_at IS NULL
           UNION
           SELECT g.vendor_profile_id FROM public.vendor_event_access_grants g
            WHERE g.event_id = p_event_id AND g.grantee_user_id = auth.uid() AND g.revoked_at IS NULL
         )
     AND public.supplier_scan_shop_for(p_event_id, vc.id) IS NOT NULL
   ORDER BY vc.created_at, vc.id;
$$;
REVOKE ALL ON FUNCTION public.supplier_scan_services(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.supplier_scan_services(UUID) TO authenticated;

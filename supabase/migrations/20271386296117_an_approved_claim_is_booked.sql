-- an_approved_claim_is_booked
-- Created via `pnpm migration:new`. Idempotent: CREATE OR REPLACE FUNCTION only. No table, no column, no data change.
--
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- A SUPPLIER THE COUPLE ADDED BY HAND IS BOOKED WHEN THE COUPLE APPROVES THEIR CLAIM (controller, 13 Dec 2026, for the
-- owner's 16 and 18 Dec events: "The owner will Approve first, so the day must not depend on a payment … move its state
-- at approval").
--
-- Until now the approval booked a hand-added record only if it carried a payment (DECISION_LOG 2026-10-20 "booked if
-- paid"). Approved first and paid later, the record stayed 'considering' for good: nothing re-runs the approval, the
-- couple's screens showed Booked once a payment landed (lib/booked-by-payment.ts, derived), but every server read of a
-- booking — the day-of room (fetchVendorRoomEvents arm 4), the scanner (supplier_scan_service_booked), the guest's stub
-- (event_claim_stub_services), the brief, and the booking fee minted at the claim_approved door — refused the supplier.
--
-- ── FIND IT FIRST (RULE 0) ─────────────────────────────────────────────────────────────────────────────────────────
--   exists  · answer_claim_access_request's arm "a" (20271313372071, verbatim below) already moves a hand-added record to
--             'contracted' at Approve, in its own sub-block, BEFORE the bond — the only point where that write is safe
--             (no marketplace_vendor_id yet, so no supplier-side guard or date hold fires on a couple's own row).
--           · The app's Approve (answerClaimAccess) already mints the fee when the answer says booked (door
--             claim_approved) — so the fee follows the SHIPPED fee rules untouched (waived_import, For-you, per-event
--             waivers). This migration does not touch a fee rule.
--   missing · nothing.
--   delta   · ONE condition removed: the payment EXISTS in arm "a". Everything else is the 20271313372071 body.
--
-- Not booked by this: a record already bonded to a shop (marketplace_vendor_id set — a supplier found on Setnayan books
-- only through its own yes), a record already past 'shortlisted', and every Decline.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

CREATE OR REPLACE FUNCTION public.answer_claim_access_request(
  p_request_id UUID,
  p_decided_by UUID,
  p_approve BOOLEAN,
  p_coordinator_permissions JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req         RECORD;
  v_rec         RECORD;
  v_booking     UUID;
  v_booked      BOOLEAN := FALSE;
  v_coordinator BOOLEAN := FALSE;
  v_found       JSONB   := jsonb_build_object('found', FALSE);
BEGIN
  SELECT request_id, event_id, requester_user_id, vendor_profile_id, event_vendor_id, kind, status
    INTO v_req
    FROM public.event_access_requests
   WHERE request_id = p_request_id
   FOR UPDATE;
  IF NOT FOUND OR v_req.kind <> 'claim' THEN
    RAISE EXCEPTION 'answer_claim_access_request: no such ask' USING ERRCODE = 'P0002';
  END IF;
  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'answer_claim_access_request: already answered' USING ERRCODE = '55000';
  END IF;
  -- The couple answers — not a helper, not a coordinator (who could let
  -- themselves in), not the supplier.
  IF NOT EXISTS (
    SELECT 1 FROM public.event_members m
     WHERE m.event_id = v_req.event_id AND m.user_id = p_decided_by AND m.member_type = 'couple'
  ) THEN
    RAISE EXCEPTION 'answer_claim_access_request: only the couple answers' USING ERRCODE = '42501';
  END IF;
  -- The ask must be backed by a real claim of THIS record by THIS person and
  -- shop. The couple may UPDATE ask rows under RLS, so the row alone is not
  -- proof of anything.
  IF NOT EXISTS (
    SELECT 1 FROM public.vendor_invites i
     WHERE i.vendor_id = v_req.event_vendor_id
       AND i.status = 'claimed'
       AND i.claimed_vendor_profile_id = v_req.vendor_profile_id
       AND i.claimed_by_user_id = v_req.requester_user_id
  ) THEN
    RAISE EXCEPTION 'answer_claim_access_request: no claim stands behind this ask' USING ERRCODE = '42501';
  END IF;

  IF NOT p_approve THEN
    UPDATE public.event_access_requests
       SET status = 'answered',
           decisions = jsonb_build_object('access', 'declined'),
           decided_by_user_id = p_decided_by
     WHERE request_id = p_request_id;
    RETURN jsonb_build_object('granted', FALSE);
  END IF;

  SELECT vendor_id, event_id, category::TEXT AS category, status::TEXT AS status,
         marketplace_vendor_id, manual_vendor_id
    INTO v_rec
    FROM public.event_vendors
   WHERE vendor_id = v_req.event_vendor_id
   FOR UPDATE;

  -- a · ⟵ 13 DEC: BOOKED AT APPROVE. Hand-added (no shop yet) and not booked → the couple's Approve books it, paid or
  -- not (was: only with a payment the supplier had not refused). The owner approves first and pays later; the day —
  -- the day-of room, the scanner, the guest's stub — must not wait on a payment. Its own sub-block, unchanged: a guard
  -- that refuses the status leaves the approval standing.
  IF v_rec.marketplace_vendor_id IS NULL
     AND v_rec.status IN ('considering', 'shortlisted')
  THEN
    BEGIN
      UPDATE public.event_vendors SET status = 'contracted' WHERE vendor_id = v_rec.vendor_id;
      v_booked := TRUE;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'answer_claim_access_request: status stayed % (%)', v_rec.status, SQLERRM;
    END;
  ELSIF v_rec.status IN ('contracted', 'deposit_paid', 'delivered', 'complete') THEN
    v_booked := TRUE;
  END IF;

  -- b · the bond (or the merge onto the shop's existing row).
  v_booking := public.claim_link_record_to_shop(v_rec.vendor_id, v_req.vendor_profile_id);

  -- c · the shipped sibling pass: the couple's other categories for the same
  -- hand-added supplier. Best-effort, as it always was; never after a merge.
  IF v_booking = v_rec.vendor_id AND v_rec.manual_vendor_id IS NOT NULL THEN
    BEGIN
      UPDATE public.event_vendors
         SET marketplace_vendor_id = v_req.vendor_profile_id
       WHERE manual_vendor_id = v_rec.manual_vendor_id
         AND event_id = v_rec.event_id
         AND vendor_id <> v_rec.vendor_id
         AND (marketplace_vendor_id IS NULL OR marketplace_vendor_id = v_req.vendor_profile_id);
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'answer_claim_access_request: siblings stayed unlinked (%)', SQLERRM;
    END;
  END IF;

  -- 🕵️ FOUND-YOU — THE ONE ADDITION (migration 20271313372071; DECISION_LOG 2026-07-27 "CLAIM-SYNC is the
  -- authoritative checkpoint"). The bond above just made identity exact, so this is where the found-check runs:
  -- a shop with an account the couple had already seen here before they typed the record is FOUND; a shop with
  -- no account before the record claims FREE, always. Its own savepoint: a failure here answers "not found"
  -- and can NEVER undo or refuse the couple's Approve — the Saturday supplier invite rides this function.
  BEGIN
    v_found := public.found_you_check_at_claim(v_rec.vendor_id, v_req.vendor_profile_id);
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'answer_claim_access_request: found-check skipped (%)', SQLERRM;
    v_found := jsonb_build_object('found', FALSE);
  END;

  -- d · a coordinator gets the host-level seat (DECISION_LOG 2026-10-07:
  -- "Coordinator Access is Same as User Host… Always auto YES"). A live seat
  -- the couple already shaped keeps its areas.
  IF public.services_make_a_coordinator(ARRAY[v_rec.category]) THEN
    v_coordinator := TRUE;
    INSERT INTO public.event_moderators
      (event_id, user_id, role_subtype, permissions_json, invited_by_user_id, accepted_at)
    VALUES
      (v_rec.event_id, v_req.requester_user_id, 'wedding_planner_external',
       COALESCE(p_coordinator_permissions, '{}'::jsonb), p_decided_by, now())
    ON CONFLICT (event_id, user_id) DO UPDATE
      SET permissions_json = CASE
                               WHEN public.event_moderators.removed_at IS NOT NULL
                                 THEN EXCLUDED.permissions_json
                               ELSE public.event_moderators.permissions_json
                             END,
          role_subtype     = CASE
                               WHEN public.event_moderators.removed_at IS NOT NULL
                                 THEN EXCLUDED.role_subtype
                               ELSE public.event_moderators.role_subtype
                             END,
          accepted_at      = COALESCE(public.event_moderators.accepted_at, now()),
          removed_at       = NULL;
  END IF;

  -- e · the record of what was asked and what was said.
  UPDATE public.event_access_requests
     SET status = 'answered',
         decisions = jsonb_build_object('access', 'granted'),
         decided_by_user_id = p_decided_by,
         event_vendor_id = v_booking
   WHERE request_id = p_request_id;

  RETURN jsonb_build_object(
    'granted', TRUE,
    'booking_vendor_id', v_booking,
    'merged', v_booking <> v_rec.vendor_id,
    'booked', v_booked,
    'coordinator', v_coordinator,
    'found_you', v_found
  );
END;
$$;


COMMENT ON FUNCTION public.answer_claim_access_request(UUID, UUID, BOOLEAN, JSONB) IS
  'The couple''s Approve / Decline on a supplier who joined from their link (owner 2026-10-20). Approve = a hand-added '
  'record is booked at Approve, paid or not (13 Dec 2026), the bond/merge (claim_link_record_to_shop), the sibling pass, '
  'the FOUND-YOU check (found_you_check_at_claim, returned as found_you; 2026-11-05), a host-level seat for a '
  'coordinator. Decline writes only the answer. Nothing is granted before this runs. Service role only — the server '
  'action proves the caller is the couple first, and this re-checks it.';

REVOKE ALL ON FUNCTION public.answer_claim_access_request(UUID, UUID, BOOLEAN, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.answer_claim_access_request(UUID, UUID, BOOLEAN, JSONB) TO service_role;

COMMIT;

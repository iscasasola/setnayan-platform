-- ═══════════════════════════════════════════════════════════════════════════
-- AN APPROVED CLAIM BOOKS THE ROW IT MERGED ONTO
--
-- Hosts who saved a shop from search and also typed it in by hand approve the shop's link: the typed record merges onto
-- the saved row. The booking was made on the typed record, which the merge archives, so the shop was told it was in while
-- the hosts' list still showed it as not booked. Approve now books the row that stays.
--
-- `answer_claim_access_request` is the shipped body with that one step added (b2). The fee rules are not touched: the
-- row that stays keeps its own source, and the ordinary rules decide what it is charged. No grant changes.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.answer_claim_access_request(p_request_id uuid, p_decided_by uuid, p_approve boolean, p_coordinator_permissions jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_req         RECORD;
  v_rec         RECORD;
  v_booking     UUID;
  v_booked      BOOLEAN := FALSE;
  v_coordinator BOOLEAN := FALSE;
  v_found       JSONB   := jsonb_build_object('found', FALSE);
  v_live        RECORD;
  v_try         TEXT;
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

  -- b2 · THE BOOKING FOLLOWS A MERGE (25 Dec 2026). When the shop was already on the couple's list, the record above is
  -- archived onto that row, and the row keeps its own status — so Approve booked the archived record and left the live
  -- row unbooked. The live row is booked here instead, through every ordinary booking guard. A row already booked stays
  -- as it is. A live request to book is still the supplier's to answer, so it is left alone. A guard that refuses leaves
  -- the approval standing, and `booked` says so: the answer never claims a booking that is not there.
  IF v_booking <> v_rec.vendor_id THEN
    SELECT status::TEXT AS status, lock_request_state INTO v_live
      FROM public.event_vendors WHERE vendor_id = v_booking FOR UPDATE;
    IF v_live.status IN ('contracted', 'deposit_paid', 'delivered', 'complete') THEN
      v_booked := TRUE;
    ELSIF v_booked AND v_live.lock_request_state IS DISTINCT FROM 'pending' THEN
      v_booked := FALSE;
      -- The couple's own record may already be further on (a paid one): that state first, then plainly booked.
      FOREACH v_try IN ARRAY ARRAY[
        CASE WHEN v_rec.status IN ('considering', 'shortlisted') THEN 'contracted' ELSE v_rec.status END, 'contracted']
      LOOP
        EXIT WHEN v_booked;
        BEGIN
          UPDATE public.event_vendors SET status = v_try::public.vendor_status WHERE vendor_id = v_booking;
          v_booked := TRUE;
        EXCEPTION WHEN OTHERS THEN
          RAISE NOTICE 'answer_claim_access_request: the live row stayed % (%)', v_live.status, SQLERRM;
        END;
      END LOOP;
    ELSE
      v_booked := FALSE;
    END IF;
  END IF;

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
$function$;

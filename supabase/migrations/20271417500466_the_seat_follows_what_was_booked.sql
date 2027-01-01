-- the_seat_follows_what_was_booked
-- KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied).
-- ============================================================================
-- 🧭 THE COORDINATOR'S SEAT FOLLOWS WHAT THE HOSTS BOOKED (owner 30 Nov 2026: "Yes, seat follows card").
--
-- `booking_is_a_coordinators(event_vendor_id)` stays THE one fact; what it asks is now, for one `event_vendors` row:
--   1 · the booked card is coordination; or
--   2 · what the hosts booked says so: a service they asked for on it, a line of its package, or the line's own category
--       (for a shop that offers coordination, or a supplier the hosts added by hand);
--   3 · the hosts have said so already for a shop that offers coordination: a live yes on record, or an open
--       coordinator's seat. A seat that began as an answer to "may I see this part" is a supplier's seat and is not one;
--   4 · the shop does nothing but coordination, and the booking names no other service.
-- A shop with several services, on the event for another of them, is that other supplier here.
--
-- Every check that asks the fact follows it, unchanged: current_coordinator_booked_event_ids · my_coordinated_day_event_ids
-- · is_booked_coordinator_for · supplier_proposes_only_for · seat_is_a_suppliers · day_message_coordinator_ids (nobody
-- left: a guest's message goes to the hosts) · the seat-by-QR doors · crew_schedule_door · chat_coordinator_agree_needed.
-- Rebuilt here beside the fact:
--   · host_agree_coordinator_access (from 20271370082367): an Agree is for the coordinator's booking;
--   · supplier_seats (from 20271403505218): `coordination` = not booked here yet, so a booked shop is a supplier.
--
-- No seat is opened or closed, no row is written. Function bodies only.
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.booking_is_a_coordinators(p_event_vendor_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT
      -- 1 · the booked card is coordination (only a card of that shop counts)
      EXISTS (
        SELECT 1 FROM public.vendor_services vs
         WHERE vs.vendor_profile_id = ev.marketplace_vendor_id
           -- 2 · … or a service the hosts asked for on this line
           AND (vs.vendor_service_id = ev.service_id OR vs.vendor_service_id = ANY (ev.requested_service_ids))
           AND public.services_make_a_coordinator(ARRAY[vs.category::text]))
      -- 2 · the line's own category: the hosts' word for a shop that offers coordination, or for a supplier they added
      --     by hand (`manual_vendor_id`, written by the event's side only, and it stays when a shop claims the line)
      OR (public.services_make_a_coordinator(ARRAY[ev.category::text, ev.category_key]) AND offers.word_counts)
      -- 2 · a line of the package it belongs to
      OR (ev.event_vendor_package_id IS NOT NULL AND EXISTS (
        SELECT 1
          FROM public.event_vendors line
          LEFT JOIN public.vendor_package_items item ON item.item_id = line.package_item_id
         WHERE line.event_id = ev.event_id
           AND line.event_vendor_package_id = ev.event_vendor_package_id
           AND line.archived_at IS NULL
           AND (public.services_make_a_coordinator(ARRAY[item.canonical_service])
                OR (public.services_make_a_coordinator(ARRAY[line.category::text, line.category_key]) AND offers.word_counts))))
      -- 4 · the shop does nothing but coordination, and the booking names no other service
      OR (cardinality(vp.services) > 0
          AND NOT EXISTS (SELECT 1 FROM unnest(vp.services) s
                           WHERE NOT public.services_make_a_coordinator(ARRAY[s]))
          AND (ev.category::text = 'misc' OR public.services_make_a_coordinator(ARRAY[ev.category::text]))
          AND (ev.category_key IS NULL OR ev.category_key = 'everything_else' OR public.services_make_a_coordinator(ARRAY[ev.category_key]))
          AND NOT EXISTS (
            SELECT 1 FROM public.vendor_services named
             WHERE (named.vendor_service_id = ev.service_id OR named.vendor_service_id = ANY (ev.requested_service_ids))
               AND NOT public.services_make_a_coordinator(ARRAY[named.category::text]))
          AND (ev.event_vendor_package_id IS NULL OR NOT EXISTS (
            SELECT 1
              FROM public.event_vendors line
              LEFT JOIN public.vendor_package_items item ON item.item_id = line.package_item_id
             WHERE line.event_id = ev.event_id
               AND line.event_vendor_package_id = ev.event_vendor_package_id
               AND line.archived_at IS NULL
               AND ((line.category::text <> 'misc' AND NOT public.services_make_a_coordinator(ARRAY[line.category::text]))
                    OR (item.canonical_service IS NOT NULL AND NOT public.services_make_a_coordinator(ARRAY[item.canonical_service]))))))
      -- 3 · the hosts have said so already, for a shop that offers coordination: a live yes on record, or an open seat
      OR (public.services_make_a_coordinator(vp.services)
          AND (
            EXISTS (
              SELECT 1 FROM public.coordinator_access_consents c
               WHERE c.event_id = ev.event_id
                 AND c.vendor_profile_id = ev.marketplace_vendor_id
                 AND c.revoked_at IS NULL
                 -- A seat the hosts took away since then takes that yes with it.
                 AND NOT EXISTS (
                   SELECT 1 FROM public.event_moderators gone
                    WHERE gone.event_id = c.event_id AND gone.user_id = vp.user_id
                      AND gone.removed_at > c.granted_at
                      AND gone.removal_reason IS DISTINCT FROM 'booking_cancelled'))
            OR EXISTS (
              SELECT 1 FROM public.event_moderators m
               WHERE m.event_id = ev.event_id
                 AND m.role_subtype = 'wedding_planner_external'
                 AND m.accepted_at IS NOT NULL
                 AND m.removed_at IS NULL
                 AND (vp.user_id = m.user_id
                      OR EXISTS (SELECT 1 FROM public.vendor_team_members tm
                                  WHERE tm.vendor_profile_id = vp.vendor_profile_id
                                    AND tm.user_id = m.user_id
                                    AND tm.deactivated_at IS NULL))
                 -- A seat that began as an answer to "may I see this part" is a supplier's seat, not a coordinator's.
                 -- A seat a booking opened counts for the shop of that booking only.
                 AND CASE
                       WHEN m.opened_by_event_vendor_id IS NOT NULL THEN EXISTS (
                         SELECT 1 FROM public.event_vendors opener
                          WHERE opener.vendor_id = m.opened_by_event_vendor_id
                            AND opener.marketplace_vendor_id = ev.marketplace_vendor_id)
                       ELSE m.invitation_sent_at IS NOT NULL
                         OR NOT EXISTS (
                           SELECT 1 FROM public.event_access_requests r
                            WHERE r.event_id = m.event_id
                              AND r.requester_user_id = m.user_id
                              AND r.kind = 'areas'
                              AND r.status = 'answered'
                              AND r.created_at < m.accepted_at
                              AND EXISTS (SELECT 1 FROM jsonb_each_text(r.decisions) d WHERE d.value = 'granted'))
                     END)))
      FROM public.event_vendors ev
      LEFT JOIN public.vendor_profiles vp ON vp.vendor_profile_id = ev.marketplace_vendor_id
     CROSS JOIN LATERAL (
       SELECT ev.marketplace_vendor_id IS NULL
           OR ev.manual_vendor_id IS NOT NULL
           -- Not on a line made after the event from the hosts naming the shop: its category is read off the shop's cards.
           OR (COALESCE(public.services_make_a_coordinator(vp.services), FALSE)
               AND NOT EXISTS (SELECT 1 FROM public.event_work_credit_bookings made
                                WHERE made.credit_id = ev.work_credit_id AND made.booked_at <= ev.created_at)) AS word_counts) offers
     WHERE ev.vendor_id = p_event_vendor_id
  ), FALSE);
$$;

COMMENT ON FUNCTION public.booking_is_a_coordinators(UUID) IS
  'THE one fact: is this booking (one event_vendors row) a coordinator''s? The booked card, the line''s own category, a service asked for on it or a line of its package is coordination; or the hosts already said so for a shop that offers it (a live consent, or an open coordinator''s seat that did not begin as a part-ask); or the shop does nothing but coordination and the booking names no other service. Read by RPC from lib/coordinator-trade.ts.';
REVOKE ALL ON FUNCTION public.booking_is_a_coordinators(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_is_a_coordinators(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.host_agree_coordinator_access(p_event_id UUID, p_vendor_profile_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN 'unauthenticated';
  END IF;
  IF p_event_id NOT IN (SELECT public.current_couple_event_ids()) THEN
    RETURN 'not_a_host';
  END IF;
  SELECT business_name INTO v_name
    FROM public.vendor_profiles WHERE vendor_profile_id = p_vendor_profile_id;
  -- Only for a booking that IS the coordinator's (the one fact, booking_is_a_coordinators). A shop that also
  -- coordinates, on the event for something else, has nothing to agree to; not on the event at all, it says so below.
  IF v_name IS NULL OR (
       NOT EXISTS (
         SELECT 1 FROM public.event_vendors ev
          WHERE ev.event_id = p_event_id AND ev.marketplace_vendor_id = p_vendor_profile_id
            AND public.booking_is_a_coordinators(ev.vendor_id))
       AND (EXISTS (SELECT 1 FROM public.event_vendors ev
                     WHERE ev.event_id = p_event_id AND ev.marketplace_vendor_id = p_vendor_profile_id)
            OR NOT public.services_make_a_coordinator((SELECT vp.services FROM public.vendor_profiles vp
                                                        WHERE vp.vendor_profile_id = p_vendor_profile_id)))) THEN
    RETURN 'not_a_coordinator';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.event_vendors
                  WHERE event_id = p_event_id AND marketplace_vendor_id = p_vendor_profile_id) THEN
    RETURN 'not_booked';
  END IF;
  IF EXISTS (SELECT 1 FROM public.coordinator_access_consents
              WHERE event_id = p_event_id AND vendor_profile_id = p_vendor_profile_id AND revoked_at IS NULL) THEN
    RETURN 'already';
  END IF;
  INSERT INTO public.coordinator_access_consents
    (event_id, vendor_profile_id, consented_by_user_id, coordinator_label, scope_version)
  VALUES (p_event_id, p_vendor_profile_id, auth.uid(), left(v_name, 120), 'supplier-proof-v1');
  PERFORM public.chat_record_post_line(p_event_id, p_vendor_profile_id,
    'Access agreed · ' || left(v_name, 80) || ' can now help build the whole event',
    'Access agreed · they can now help build the whole event');
  RETURN 'ok';
END;
$$;
REVOKE ALL ON FUNCTION public.host_agree_coordinator_access(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.host_agree_coordinator_access(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.supplier_seats(p_event_id uuid)
RETURNS TABLE(user_id uuid, vendor_profile_id uuid, shop_name text, coordination boolean)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT DISTINCT ON (m.user_id)
         m.user_id, vp.vendor_profile_id, vp.business_name, (public.services_make_a_coordinator(vp.services) AND NOT hired.yes)
    FROM public.event_moderators m
   CROSS JOIN LATERAL (
         SELECT own.vendor_profile_id FROM public.vendor_profiles own WHERE own.user_id = m.user_id
         UNION
         SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = m.user_id AND tm.deactivated_at IS NULL) mine
    JOIN public.vendor_profiles vp ON vp.vendor_profile_id = mine.vendor_profile_id
    -- Booked here already, and not as the coordinator (such a seat is not in this list): a supplier's seat, plainly.
   CROSS JOIN LATERAL (
         SELECT EXISTS (SELECT 1 FROM public.event_vendors ev
                         WHERE ev.event_id = p_event_id AND ev.marketplace_vendor_id = vp.vendor_profile_id
                           AND ev.status::text = ANY (public.booked_event_vendor_statuses())) AS yes) hired
   WHERE m.event_id = p_event_id
     AND public.seat_is_a_suppliers(m.event_id, m.user_id)
     AND (EXISTS (SELECT 1 FROM public.event_vendors ev
                   WHERE ev.event_id = p_event_id AND ev.marketplace_vendor_id = vp.vendor_profile_id)
          OR EXISTS (SELECT 1 FROM public.chat_threads t
                      WHERE t.event_id = p_event_id AND t.kind = 'supplier' AND t.vendor_profile_id = vp.vendor_profile_id))
   ORDER BY m.user_id, (public.services_make_a_coordinator(vp.services) AND NOT hired.yes) DESC, vp.vendor_profile_id;
$function$;
COMMENT ON FUNCTION public.supplier_seats(uuid) IS
  'The supplier seats of an event (`seat_is_a_suppliers`): the shop, and whether it does coordination and is not booked here yet.';
REVOKE ALL ON FUNCTION public.supplier_seats(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.supplier_seats(uuid) TO service_role;

COMMIT;

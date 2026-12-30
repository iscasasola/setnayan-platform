-- The people who work their own clients (Account Manager, Branch Manager: the rank 'agent') read and write what their role
-- line says, for the clients given to them and no others: quotes, changes, payments asked for and logged, meetings, notes,
-- the yes to a booking. Added policies beside the ones that stand; the shop's owner, its managers and the hosts are as
-- they were. Function bodies as they were, only the question of who may. Safe to run twice.
-- Stands on may_change_client (20271416650390).

-- The clients given to me, shop by shop. Asked once for a whole read.
CREATE OR REPLACE FUNCTION public.my_given_clients()
 RETURNS TABLE(vendor_profile_id uuid, event_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT tm.vendor_profile_id, g.event_id
    FROM public.vendor_team_members tm
   CROSS JOIN LATERAL unnest(public.clients_given_to_me(tm.vendor_profile_id)) AS g(event_id)
   WHERE tm.user_id = auth.uid()
     AND tm.role = 'agent'
     AND tm.deactivated_at IS NULL;
$function$;
REVOKE ALL ON FUNCTION public.my_given_clients() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_given_clients() TO authenticated, service_role;

-- Whether the shop has a way to be paid: yes or no, to somebody of that shop. Never which, never a number.
CREATE OR REPLACE FUNCTION public.my_shop_has_a_way_to_be_paid(p_vendor_profile_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
      OR p_vendor_profile_id IN (SELECT public.current_vendor_ids('agent'))
    THEN EXISTS (SELECT 1 FROM public.vendor_payment_methods m WHERE m.vendor_profile_id = p_vendor_profile_id)
  END;
$function$;
REVOKE ALL ON FUNCTION public.my_shop_has_a_way_to_be_paid(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_shop_has_a_way_to_be_paid(uuid) TO authenticated, service_role;

-- How the fee of one client stands, without an amount: whether one is open, its state, its due day, and whether a gift is on
-- the booking. The bill itself is the owner's and a manager's to read.
CREATE OR REPLACE FUNCTION public.my_client_fee_state(p_vendor_profile_id uuid, p_event_id uuid)
 RETURNS TABLE(fee_open boolean, fee_state text, due_on date, has_gift boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH mine AS (
    SELECT public.may_change_client(p_vendor_profile_id, p_event_id) AS ok
  ), charges AS (
    -- A voided bill, a top-up taken back and a bill left behind by an ended booking decide nothing.
    SELECT c.status, c.expires_at,
           -- Paid in full by what was sent and is still being checked: nobody is to ask for it again.
           COALESCE((SELECT SUM(p.amount_php) FILTER (WHERE p.status = 'matched'
                              OR (p.status IN ('pending', 'resubmit_requested')
                                  AND (NULLIF(btrim(p.reference_number), '') IS NOT NULL OR NULLIF(btrim(p.screenshot_url), '') IS NOT NULL)))
                            >= COALESCE(o.confirmed_total_php, o.requested_total_php)
                       FROM public.orders o JOIN public.payments p ON p.order_id = o.order_id
                      WHERE o.service_key = 'vendor_booking_fee__' || c.charge_id::text
                      GROUP BY o.order_id, o.confirmed_total_php, o.requested_total_php
                      ORDER BY 1 DESC NULLS LAST LIMIT 1), false) AS sent
      FROM public.booking_fee_charges c, mine
     WHERE mine.ok
       AND c.vendor_profile_id = p_vendor_profile_id
       AND c.event_id = p_event_id
       AND c.status <> 'cancelled_unbilled'
       AND NOT (c.kind = 'amendment_delta' AND c.status = 'expired')
       AND NOT (c.status = 'pending' AND c.booking_ended_at IS NOT NULL)
  ), sums AS (
    SELECT count(*) AS n,
           count(*) FILTER (WHERE status IN ('pending', 'failed', 'expired')) AS n_open,
           count(*) FILTER (WHERE status IN ('pending', 'failed', 'expired') AND NOT sent) AS n_unsent,
           count(*) FILTER (WHERE status IN ('paid', 'carried_over')) AS n_paid,
           min(expires_at) FILTER (WHERE status IN ('pending', 'failed', 'expired')) AS due_at,
           public.booking_fee_event_is_waived(p_event_id) AS waived
      FROM charges
  )
  SELECT n_open > 0 AND NOT waived,
         CASE WHEN waived THEN 'waived' WHEN n_unsent > 0 THEN 'open' WHEN n_open > 0 THEN 'sent' WHEN n_paid > 0 THEN 'paid' WHEN n > 0 THEN 'waived' ELSE 'none' END,
         CASE WHEN n_open > 0 AND NOT waived THEN (due_at AT TIME ZONE 'Asia/Manila')::date END,
         EXISTS (SELECT 1 FROM public.booking_gift_lines l
                  WHERE l.vendor_profile_id = p_vendor_profile_id AND l.event_id = p_event_id AND l.cleared_at IS NULL)
    FROM sums, mine
   WHERE mine.ok;
$function$;
REVOKE ALL ON FUNCTION public.my_client_fee_state(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_client_fee_state(uuid, uuid) TO authenticated, service_role;

-- 1 · Quotes: made, sent, changed and thrown away as a draft. A sent one closes only through its own flow.
DROP POLICY IF EXISTS vendor_proposals_given_read ON public.vendor_proposals;
CREATE POLICY vendor_proposals_given_read ON public.vendor_proposals FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS vendor_proposals_given_insert ON public.vendor_proposals;
CREATE POLICY vendor_proposals_given_insert ON public.vendor_proposals FOR INSERT TO authenticated
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND status = 'draft'
    AND (event_id IN (SELECT public.current_vendor_booked_event_ids())
         OR EXISTS (SELECT 1 FROM public.chat_threads ct
                     WHERE ct.event_id = vendor_proposals.event_id
                       AND ct.vendor_profile_id = vendor_proposals.vendor_profile_id
                       AND ct.inquiry_status = 'accepted'::public.chat_inquiry_status)));
DROP POLICY IF EXISTS vendor_proposals_given_update_draft ON public.vendor_proposals;
CREATE POLICY vendor_proposals_given_update_draft ON public.vendor_proposals FOR UPDATE TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g) AND status = 'draft')
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS vendor_proposals_given_delete_draft ON public.vendor_proposals;
CREATE POLICY vendor_proposals_given_delete_draft ON public.vendor_proposals FOR DELETE TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g) AND status = 'draft');
-- The shop's saved wordings, to use. They carry no lowest price and no cost.
DROP POLICY IF EXISTS vendor_proposal_templates_given_read ON public.vendor_proposal_templates;
CREATE POLICY vendor_proposal_templates_given_read ON public.vendor_proposal_templates FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_ids('agent')));

-- 2 · Changes to a booking.
DROP POLICY IF EXISTS vendor_change_orders_given_read ON public.vendor_change_orders;
CREATE POLICY vendor_change_orders_given_read ON public.vendor_change_orders FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS vendor_change_orders_given_insert ON public.vendor_change_orders;
CREATE POLICY vendor_change_orders_given_insert ON public.vendor_change_orders FOR INSERT TO authenticated
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids())
    AND raised_by = 'vendor' AND status = 'proposed' AND proposed_by_user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS proposal_amendments_given_read ON public.proposal_amendments;
CREATE POLICY proposal_amendments_given_read ON public.proposal_amendments FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids()));
DROP POLICY IF EXISTS proposal_amendments_given_insert ON public.proposal_amendments;
CREATE POLICY proposal_amendments_given_insert ON public.proposal_amendments FOR INSERT TO authenticated
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids())
    AND proposed_by_user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS proposal_amendments_given_update ON public.proposal_amendments;
CREATE POLICY proposal_amendments_given_update ON public.proposal_amendments FOR UPDATE TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids()))
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids()));
DROP POLICY IF EXISTS proposal_amendment_items_given_read ON public.proposal_amendment_items;
CREATE POLICY proposal_amendment_items_given_read ON public.proposal_amendment_items FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids()));
DROP POLICY IF EXISTS proposal_amendment_items_given_insert ON public.proposal_amendment_items;
CREATE POLICY proposal_amendment_items_given_insert ON public.proposal_amendment_items FOR INSERT TO authenticated
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids()));
DROP POLICY IF EXISTS proposal_amendment_items_given_update ON public.proposal_amendment_items;
CREATE POLICY proposal_amendment_items_given_update ON public.proposal_amendment_items FOR UPDATE TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids()))
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids()));

-- 3 · Payments asked for; what was logged, planned and kept, to read.
DROP POLICY IF EXISTS vendor_payment_asks_given_read ON public.vendor_payment_asks;
CREATE POLICY vendor_payment_asks_given_read ON public.vendor_payment_asks FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS vendor_payment_asks_given_insert ON public.vendor_payment_asks;
CREATE POLICY vendor_payment_asks_given_insert ON public.vendor_payment_asks FOR INSERT TO authenticated
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids())
    AND status = 'open' AND withdrawn_at IS NULL AND asked_by_user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS booking_gift_lines_given_read ON public.booking_gift_lines;
CREATE POLICY booking_gift_lines_given_read ON public.booking_gift_lines FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS event_vendor_refunds_given_read ON public.event_vendor_refunds;
CREATE POLICY event_vendor_refunds_given_read ON public.event_vendor_refunds FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS booking_changes_given_read ON public.booking_changes;
CREATE POLICY booking_changes_given_read ON public.booking_changes FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS vendor_contracts_given_read ON public.vendor_contracts;
CREATE POLICY vendor_contracts_given_read ON public.vendor_contracts FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));

-- 4 · Meetings.
DROP POLICY IF EXISTS event_appointments_given_read ON public.event_appointments;
CREATE POLICY event_appointments_given_read ON public.event_appointments FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS event_appointments_given_insert ON public.event_appointments;
CREATE POLICY event_appointments_given_insert ON public.event_appointments FOR INSERT TO authenticated
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids()));
DROP POLICY IF EXISTS event_appointments_given_update ON public.event_appointments;
CREATE POLICY event_appointments_given_update ON public.event_appointments FOR UPDATE TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids()))
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND event_id IN (SELECT public.current_vendor_booked_event_ids()));

-- 5 · The shop's private notes on the client: read and add, and only his own changed or removed.
DROP POLICY IF EXISTS vendor_client_notes_given_read ON public.vendor_client_notes;
CREATE POLICY vendor_client_notes_given_read ON public.vendor_client_notes FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS vendor_client_notes_given_insert ON public.vendor_client_notes;
CREATE POLICY vendor_client_notes_given_insert ON public.vendor_client_notes FOR INSERT TO authenticated
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND author_user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS vendor_client_notes_given_update ON public.vendor_client_notes;
CREATE POLICY vendor_client_notes_given_update ON public.vendor_client_notes FOR UPDATE TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND author_user_id = (SELECT auth.uid()))
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND author_user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS vendor_client_notes_given_delete ON public.vendor_client_notes;
CREATE POLICY vendor_client_notes_given_delete ON public.vendor_client_notes FOR DELETE TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    AND author_user_id = (SELECT auth.uid()));

-- 6 · The side a change or a meeting is written from: the shop's side is whoever may change this client.
CREATE OR REPLACE FUNCTION public.tg_proposal_amendments_each_side()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_supplier BOOLEAN;
  v_hosts    BOOLEAN;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  v_supplier := COALESCE(public.may_change_client(NEW.vendor_profile_id, NEW.event_id), false);
  v_hosts := NEW.event_id IN (SELECT public.current_couple_event_ids())
    OR (NEW.event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
        AND NOT COALESCE(NEW.vendor_profile_id IN (SELECT public.current_vendor_ids()), false)
        AND NOT v_supplier);

  IF TG_OP = 'INSERT' THEN
    -- Stamped with the side that is writing; only somebody on both sides says which.
    IF v_supplier AND NOT v_hosts THEN
      NEW.raised_by := 'vendor';
    ELSIF v_hosts AND NOT v_supplier THEN
      NEW.raised_by := 'couple';
    ELSIF NOT v_hosts THEN
      RAISE EXCEPTION 'proposal_amendments: only the hosts or the supplier of this booking raise a change'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.status IS DISTINCT FROM 'proposed' THEN
      RAISE EXCEPTION 'proposal_amendments: a change starts as proposed' USING ERRCODE = '42501';
    END IF;
    -- The quotation it changes and the booking it is about are this event's and this supplier's.
    IF (NEW.base_proposal_id IS NOT NULL OR NEW.event_vendor_id IS NOT NULL)
       AND NOT COALESCE(public.booking_row_is_with(NEW.event_id, NEW.vendor_profile_id, NEW.event_vendor_id, NEW.base_proposal_id), false) THEN
      RAISE EXCEPTION 'proposal_amendments: the quotation and the booking are this event''s and this supplier''s'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- The hosts lock an accepted change, once.
  IF OLD.locked_at IS NULL AND NEW.locked_at IS NOT NULL THEN
    IF NOT v_hosts OR OLD.status <> 'accepted' OR NEW.status <> 'accepted'
       OR NEW.decline_reason IS DISTINCT FROM OLD.decline_reason THEN
      RAISE EXCEPTION 'proposal_amendments: the hosts lock an accepted change' USING ERRCODE = '42501';
    END IF;
    NEW.locked_at := now();
    RETURN NEW;
  END IF;
  -- The other side answers a proposed one, once.
  IF NEW.locked_at IS DISTINCT FROM OLD.locked_at
     OR OLD.status <> 'proposed'
     OR NEW.status NOT IN ('accepted', 'declined')
     OR (NEW.status = 'accepted' AND NEW.decline_reason IS NOT NULL)
     OR NOT ((OLD.raised_by = 'vendor' AND v_hosts) OR (OLD.raised_by = 'couple' AND v_supplier)) THEN
    RAISE EXCEPTION 'proposal_amendments: the other side answers a proposed change' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.booking_row_is_with(p_event_id uuid, p_vendor_profile_id uuid, p_event_vendor_id uuid, p_proposal_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT (public.may_change_client(p_vendor_profile_id, p_event_id)
          OR p_event_id IN (SELECT public.current_couple_or_coordinator_event_ids()))
     AND (p_event_vendor_id IS NULL OR EXISTS (
       SELECT 1 FROM public.event_vendors ev
        WHERE ev.vendor_id = p_event_vendor_id
          AND ev.event_id = p_event_id
          AND ev.marketplace_vendor_id = p_vendor_profile_id))
     AND (p_proposal_id IS NULL OR EXISTS (
       SELECT 1 FROM public.vendor_proposals p
        WHERE p.proposal_id = p_proposal_id
          AND p.event_id = p_event_id
          AND p.vendor_profile_id = p_vendor_profile_id));
$function$;
CREATE OR REPLACE FUNCTION public.tg_event_appointments_each_side()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_supplier BOOLEAN;
  v_hosts    BOOLEAN;
  v_answers  BOOLEAN;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  v_supplier := COALESCE(public.may_change_client(NEW.vendor_profile_id, NEW.event_id), false);
  v_hosts := NEW.event_id IN (SELECT public.current_couple_event_ids())
    OR (NEW.event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
        AND NOT COALESCE(NEW.vendor_profile_id IN (SELECT public.current_vendor_ids()), false)
        AND NOT v_supplier);

  -- A meeting being proposed, or proposed again at another time, carries the side and the person proposing it.
  IF TG_OP = 'INSERT' OR NEW.scheduled_at IS DISTINCT FROM OLD.scheduled_at
     OR NEW.initiated_by IS DISTINCT FROM OLD.initiated_by
     OR NEW.proposed_by_user_id IS DISTINCT FROM OLD.proposed_by_user_id THEN
    IF v_supplier AND NOT v_hosts THEN
      NEW.initiated_by := 'vendor';
    ELSIF v_hosts AND NOT v_supplier THEN
      NEW.initiated_by := 'couple';
    ELSIF NOT v_hosts THEN
      RAISE EXCEPTION 'event_appointments: only the hosts or the supplier of this meeting propose it' USING ERRCODE = '42501';
    END IF;
    NEW.proposed_by_user_id := (SELECT auth.uid());
    IF NEW.status IS DISTINCT FROM 'proposed' THEN
      RAISE EXCEPTION 'event_appointments: a meeting starts as proposed' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.previous_scheduled_at := NULL;
    RETURN NEW;
  END IF;

  -- Was it the other side who proposed what is being answered?
  v_answers := OLD.initiated_by IS NULL
    OR (OLD.initiated_by = 'vendor' AND v_hosts) OR (OLD.initiated_by = 'couple' AND v_supplier);

  IF OLD.status NOT IN ('proposed', 'confirmed') THEN
    RAISE EXCEPTION 'event_appointments: a meeting that is over stays as it is' USING ERRCODE = '42501';
  ELSIF NEW.status = 'cancelled' THEN
    NULL; -- either side
  ELSIF OLD.status = 'proposed' AND NEW.status IN ('proposed', 'confirmed') AND v_answers THEN
    NULL; -- the other side confirms it, or proposes another time
  ELSIF OLD.status = 'confirmed' AND NEW.status = 'confirmed' THEN
    NULL; -- its room (below)
  ELSE
    RAISE EXCEPTION 'event_appointments: the other side answers a proposed meeting' USING ERRCODE = '42501';
  END IF;

  -- Another time is a new proposal, and the time it moved from is kept. Nothing else moves the time.
  IF NEW.scheduled_at IS DISTINCT FROM OLD.scheduled_at THEN
    NEW.previous_scheduled_at := OLD.scheduled_at;
  ELSE
    NEW.previous_scheduled_at := OLD.previous_scheduled_at;
    IF NEW.duration_min IS DISTINCT FROM OLD.duration_min AND NEW.initiated_by IS NOT DISTINCT FROM OLD.initiated_by THEN
      RAISE EXCEPTION 'event_appointments: the length changes with a new proposal' USING ERRCODE = '42501';
    END IF;
  END IF;
  -- The place moves only when a confirmed online meeting gets its room. A room that is there stays (who made it and when
  -- are `event_appointments_room_set_once`'s own rule), and so does its link.
  IF OLD.room_created_at IS NOT NULL THEN
    NEW.location := OLD.location;
  ELSIF (NEW.location IS DISTINCT FROM OLD.location OR NEW.room_created_at IS NOT NULL OR NEW.room_created_by IS NOT NULL)
        AND NOT (OLD.status = 'confirmed' AND NEW.status = 'confirmed' AND OLD.kind IN ('video', 'voice')
                 AND NEW.room_created_at IS NOT NULL) THEN
    RAISE EXCEPTION 'event_appointments: the place moves only when the meeting''s room is made' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.tg_proposal_amendment_items_each_side()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  a public.proposal_amendments;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  SELECT * INTO a FROM public.proposal_amendments WHERE amendment_id = NEW.amendment_id;
  IF TG_OP = 'INSERT' THEN
    IF a.amendment_id IS NULL
       OR a.status <> 'proposed'
       OR a.proposed_by_user_id IS DISTINCT FROM (SELECT auth.uid())
       OR a.event_id IS DISTINCT FROM NEW.event_id
       OR a.vendor_profile_id IS DISTINCT FROM NEW.vendor_profile_id THEN
      RAISE EXCEPTION 'proposal_amendment_items: a line goes in with the change its writer raised' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
  IF a.amendment_id IS NULL
     OR a.status <> 'accepted'
     OR OLD.item_kind <> 'request'
     OR OLD.delivered_at IS NOT NULL
     OR NOT COALESCE(public.may_change_client(a.vendor_profile_id, a.event_id), false) THEN
    RAISE EXCEPTION 'proposal_amendment_items: the supplier marks an accepted request delivered' USING ERRCODE = '42501';
  END IF;
  NEW.delivered_at := now();
  RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.tg_a_change_asks_above_the_floor()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  m RECORD;
BEGIN
  IF NEW.status <> 'proposed' OR NEW.delta_amount_php >= 0 THEN
    RETURN NEW;
  END IF;
  -- This runs before the row rules. Somebody outside the booking gets their answer from those, and learns nothing here.
  IF auth.uid() IS NOT NULL
     AND NOT COALESCE(public.is_admin(), FALSE)
     AND NOT EXISTS (
       SELECT 1 FROM public.event_vendors ev
        WHERE ev.vendor_id = NEW.event_vendor_id
          AND (ev.event_id IN (SELECT public.current_couple_event_ids())
               OR public.may_change_client(ev.marketplace_vendor_id, ev.event_id))) THEN
    RETURN NEW;
  END IF;
  SELECT * INTO m FROM public.change_floor_of(NEW.event_vendor_id);
  IF FOUND AND m.agreed_centavos + round(NEW.delta_amount_php * 100)::BIGINT < m.lowest_centavos THEN
    IF m.is_paid THEN
      RAISE EXCEPTION 'vendor_change_orders: CHANGE_BELOW_PAID_FLOOR' USING ERRCODE = '23514';
    END IF;
    RAISE EXCEPTION 'vendor_change_orders: CHANGE_BELOW_ZERO' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$function$;

-- 7 · A new quote takes the place of the earlier one, and a payment asked for is taken back, by the same people.
CREATE OR REPLACE FUNCTION public.vendor_may_requote(p_event_id uuid, p_vendor_profile_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.may_change_client(p_vendor_profile_id, p_event_id) then
    raise exception 'not_your_vendor_profile' using errcode = '42501';
  end if;
  return public.vendor_requote_blocker(p_event_id, p_vendor_profile_id);
end $function$;
CREATE OR REPLACE FUNCTION public.supersede_prior_vendor_proposals(p_event_id uuid, p_vendor_profile_id uuid, p_keep_proposal_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_rows integer;
  v_accepted_retired integer;
  v_blocker text;
  v_new_total bigint;
begin
  if not public.may_change_client(p_vendor_profile_id, p_event_id) then
    raise exception 'not_your_vendor_profile' using errcode = '42501';
  end if;

  -- Is there an ACCEPTED quote to retire? Only then does the booking state
  -- matter — a supplier replacing their own unanswered quote is never blocked.
  select count(*) into v_accepted_retired
    from public.vendor_proposals
   where event_id = p_event_id
     and vendor_profile_id = p_vendor_profile_id
     and proposal_id <> p_keep_proposal_id
     and status = 'accepted';

  if v_accepted_retired > 0 then
    v_blocker := public.vendor_requote_blocker(p_event_id, p_vendor_profile_id);
    if v_blocker is not null then
      -- 'deal_locked' | 'lock_requested' — the caller pre-checked; this is the
      -- backstop for a race or a caller that did not.
      raise exception '%', v_blocker using errcode = '22023';
    end if;
  end if;

  update public.vendor_proposals
     set status = 'superseded', updated_at = now()
   where event_id = p_event_id
     and vendor_profile_id = p_vendor_profile_id
     and proposal_id <> p_keep_proposal_id
     and status in ('sent','viewed','accepted');
  get diagnostics v_rows = row_count;

  if v_accepted_retired > 0 then
    -- The acceptance is no longer standing: the shortlist the accept wrote goes
    -- back to 'considering', and the bench price becomes what is NOW on offer.
    -- Never touches a confirmed row (the blocker above refused), never a row
    -- the couple merely marked 'considering' themselves.
    select total_centavos into v_new_total
      from public.vendor_proposals where proposal_id = p_keep_proposal_id;

    update public.event_vendors
       set status = 'considering'::public.vendor_status,
           total_cost_php = case
             when v_new_total is not null then v_new_total::numeric / 100.0
             else total_cost_php
           end,
           updated_at = now()
     where event_id = p_event_id
       and marketplace_vendor_id = p_vendor_profile_id
       and status = 'shortlisted'::public.vendor_status
       and archived_at is null;
  end if;

  return v_rows;
end $function$;
CREATE OR REPLACE FUNCTION public.withdraw_vendor_payment_ask(p_ask_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_status            TEXT;
  v_vendor_profile_id UUID;
  v_event_id          UUID;
  v_owns              BOOLEAN;
  v_rows              INT;
BEGIN
  IF p_ask_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  SELECT a.status, a.vendor_profile_id, a.event_id
    INTO v_status, v_vendor_profile_id, v_event_id
  FROM public.vendor_payment_asks a
  WHERE a.ask_id = p_ask_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  -- The shop that raised it: the same people the insert policies let ask, so whoever could create an ask takes it back.
  v_owns := public.may_change_client(v_vendor_profile_id, v_event_id);

  IF NOT v_owns THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_yours');
  END IF;

  -- Idempotent: withdrawing an already-withdrawn ask is a no-op that reports
  -- the state, never an error a person has to interpret.
  IF v_status = 'withdrawn' THEN
    RETURN jsonb_build_object('ok', true, 'status', 'withdrawn', 'already', true);
  END IF;

  UPDATE public.vendor_payment_asks
     SET status = 'withdrawn',
         withdrawn_at = NOW(),
         updated_at = NOW()
   WHERE ask_id = p_ask_id
     AND status = 'open';
  GET DIAGNOSTICS v_rows = ROW_COUNT;

  IF v_rows = 0 THEN
    -- Somebody else won the race between the SELECT and here.
    RETURN jsonb_build_object('ok', true, 'status', 'withdrawn', 'already', true);
  END IF;

  RETURN jsonb_build_object('ok', true, 'status', 'withdrawn', 'already', false);
END;
$function$;

-- 8 · "It arrived": the owner, a manager, and whoever has the client. The plan is cleared by the owner or a manager.
CREATE OR REPLACE FUNCTION public.confirm_vendor_payment(p_payment_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_vendor_id  UUID;
  v_already          TIMESTAMPTZ;
  v_is_deposit       BOOLEAN;
  v_marketplace_id   UUID;
  v_event_id         UUID;
  v_owns             BOOLEAN;
  v_rows             INTEGER;
BEGIN
  SELECT vendor_id, vendor_confirmed_at, is_deposit_record
    INTO v_event_vendor_id, v_already, v_is_deposit
  FROM public.event_vendor_payments
  WHERE payment_id = p_payment_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'payment_not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT marketplace_vendor_id, event_id
    INTO v_marketplace_id, v_event_id
  FROM public.event_vendors
  WHERE vendor_id = v_event_vendor_id;
  IF NOT FOUND OR v_marketplace_id IS NULL THEN
    RAISE EXCEPTION 'not_a_marketplace_booking' USING ERRCODE = '42501';
  END IF;

  v_owns := public.may_change_client(v_marketplace_id, v_event_id);
  IF NOT v_owns THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;

  -- H4 · confirming the deposit's row IS acknowledging the deposit. The
  -- acknowledgement fires § 6, which confirms this row in the same transaction.
  IF v_is_deposit THEN
    PERFORM public.acknowledge_vendor_deposit(v_event_vendor_id);
  END IF;

  IF v_already IS NOT NULL THEN
    RETURN;
  END IF;

  UPDATE public.event_vendor_payments
  SET vendor_confirmed_at = NOW(),
      vendor_confirmed_by = auth.uid(),
      -- H4 · the money turned up: an earlier "it never reached me" and any
      -- settlement of it are retired, as acknowledge_vendor_deposit does.
      payment_refused_at                 = NULL,
      payment_refusal_reason             = NULL,
      payment_refused_by_user_id         = NULL,
      payment_dispute_settled_at         = NULL,
      payment_dispute_outcome            = NULL,
      payment_dispute_note               = NULL,
      payment_dispute_settled_by_user_id = NULL
  WHERE payment_id = p_payment_id
    AND vendor_confirmed_at IS NULL;  -- precondition: single-winner even sans lock
  GET DIAGNOSTICS v_rows = ROW_COUNT;
END;
$function$;
CREATE OR REPLACE FUNCTION public.clear_vendor_payment_plan(p_event_vendor_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id        UUID;
  v_marketplace_id  UUID;
  v_owns            BOOLEAN;
  v_already         TIMESTAMPTZ;
  v_unconfirmed     INTEGER;
BEGIN
  -- (a) Resolve the booking → its event + marketplace vendor.
  SELECT event_id, marketplace_vendor_id
    INTO v_event_id, v_marketplace_id
  FROM public.event_vendors
  WHERE vendor_id = p_event_vendor_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_marketplace_id IS NULL THEN
    -- No marketplace vendor on this booking (off-platform / manual vendor):
    -- there is no vendor account that could clear it.
    RAISE EXCEPTION 'not_a_marketplace_booking' USING ERRCODE = '42501';
  END IF;

  -- (b) The shop's owner or a manager of it.
  v_owns := v_marketplace_id IN (SELECT public.current_vendor_profile_ids());
  IF NOT v_owns THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;

  -- (a, cont.) Lock the plan row so a concurrent clear / unconfirmed check is a
  -- single-winner. The host-RLS read elsewhere is unaffected (definer write).
  SELECT cleared_at
    INTO v_already
  FROM public.event_vendor_payment_plan
  WHERE event_id = v_event_id
    AND event_vendor_id = p_event_vendor_id
  FOR UPDATE;
  IF NOT FOUND THEN
    -- No frozen plan at all (pre-PR-B booking / never locked). Nothing to clear.
    RAISE EXCEPTION 'no_payment_plan' USING ERRCODE = 'P0002';
  END IF;

  -- (d, early) Idempotent: a second clear (or a concurrent one waiting on the
  -- lock) no-ops once the first has stamped cleared_at.
  IF v_already IS NOT NULL THEN
    RETURN;
  END IF;

  -- (c) GATE: every instalment must be PAID by confirmed payments (public.plan_settlement), whether or not a payment
  -- names it. An empty plan yields no rows, so a no-schedule / direct-pay booking may be cleared at the shop's word.
  SELECT COUNT(*)
    INTO v_unconfirmed
  FROM public.plan_settlement(p_event_vendor_id) s
  WHERE s.state <> 'paid';
  IF v_unconfirmed > 0 THEN
    RAISE EXCEPTION
      'Cannot mark cleared — % installment(s) still need a confirmed payment.',
      v_unconfirmed
      USING ERRCODE = 'P0001';
  END IF;

  -- (d) Stamp the plan cleared. Precondition (cleared_at IS NULL) keeps this a
  -- single-winner even without the lock.
  UPDATE public.event_vendor_payment_plan
  SET cleared_at = NOW(),
      cleared_by = auth.uid(),
      updated_at = NOW()
  WHERE event_id = v_event_id
    AND event_vendor_id = p_event_vendor_id
    AND cleared_at IS NULL;
END;
$function$;

-- 9 · A new date: whoever has the client may keep the booking. Letting it go stays with the owner and a manager.
CREATE OR REPLACE FUNCTION public.answer_event_date_change(p_event_vendor_id uuid, p_answer text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_vp      UUID;
  v_request UUID;
  v_event   UUID;
  v_n       INTEGER := 0;
  v_flag    UUID;
  v_flags   UUID[] := '{}';
  r         RECORD;
BEGIN
  IF p_answer IS NULL OR p_answer NOT IN ('moved', 'unlocked') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'bad_answer');
  END IF;

  -- 🔑 Ownership on the supplier stamped AT ASK TIME, matched to the caller's
  -- own profiles — never on a column the couple can write today.
  SELECT a.vendor_profile_id, a.request_id, a.event_id
    INTO v_vp, v_request, v_event
    FROM public.event_date_change_answers a
    JOIN public.event_date_change_requests q ON q.request_id = a.request_id
   WHERE a.event_vendor_id = p_event_vendor_id
     AND q.state = 'open'
   ORDER BY q.asked_at DESC
   LIMIT 1;

  IF v_vp IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_pending_request');
  END IF;
  IF p_answer = 'unlocked' AND v_vp NOT IN (SELECT public.current_vendor_profile_ids()) AND NOT public.is_admin()
     AND public.may_change_client(v_vp, v_event) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'owner_or_manager_only');
  END IF;
  IF NOT public.may_change_client(v_vp, v_event) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;

  -- Every row of THIS supplier in the request answers together (a package's
  -- anchor + cascade rows are one supplier). Only a still-'asked' row moves:
  -- a stale screen cannot overwrite an answer, or the couple's drop.
  FOR r IN
    SELECT event_vendor_id FROM public.event_date_change_answers
     WHERE request_id = v_request AND vendor_profile_id = v_vp AND answer = 'asked'
     FOR UPDATE
  LOOP
    UPDATE public.event_date_change_answers
       SET answer = p_answer, answered_at = now(), answered_by_user_id = auth.uid()
     WHERE request_id = v_request AND event_vendor_id = r.event_vendor_id;
    v_n := v_n + 1;
    IF p_answer = 'unlocked' THEN
      v_flag := public.date_change_release_booking(v_request, r.event_vendor_id, false);
      IF v_flag IS NOT NULL THEN
        UPDATE public.event_date_change_answers SET money_flag_id = v_flag
         WHERE request_id = v_request AND event_vendor_id = r.event_vendor_id;
        v_flags := v_flags || v_flag;
      END IF;
    END IF;
  END LOOP;

  -- Already answered (or dropped by the couple): nothing moved, nobody is told twice.
  IF v_n = 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_pending_request');
  END IF;

  UPDATE public.event_date_change_requests SET updated_at = now() WHERE request_id = v_request;

  RETURN jsonb_build_object(
    'ok', true,
    'answer', p_answer,
    'request_id', v_request,
    'event_id', v_event,
    'ready', NOT EXISTS (SELECT 1 FROM public.event_date_change_answers WHERE request_id = v_request AND answer = 'asked'),
    'money_flag_ids', to_jsonb(v_flags)
  );
END $function$;

-- 10 · An inquiry is answered by the owner, a manager, and whoever has the card or was given the chat.
CREATE OR REPLACE FUNCTION public.tg_chat_threads_guard_sides()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_couple   BOOLEAN;
  v_supplier BOOLEAN;
  v_what     TEXT;
BEGIN
  -- Privileged: the service role, a SECURITY DEFINER body (runs as its owner),
  -- a migration / direct connection, or an admin's own session.
  IF current_user NOT IN ('authenticated', 'anon') OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- ── INSERT: a new conversation opens as a plain inquiry ───────────────────
  IF TG_OP = 'INSERT' THEN
    -- 0 · …and it is opened by the event's own side (N5, 2026-09-11). A
    -- supplier's own shop arm is NOT an opener: no browser path of a supplier's
    -- opens a thread (every supplier-initiated thread — the claimed invite, the
    -- admin's demo inquiries — is written by the service role), and on its own
    -- that arm let any supplier follow their own shop and drop a conversation
    -- into ANY couple's inbox. The couple arm and the agent arm (a shop's agent
    -- on a customer event they were given) stay exactly as the insert policy
    -- has them.
    IF NOT (
         NEW.event_id IN (SELECT public.current_couple_event_ids())
         OR (NEW.vendor_profile_id IN (SELECT public.current_vendor_ids('viewer'))
             AND NEW.event_id IN (SELECT public.agent_customer_event_ids()))
       ) THEN
      RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: a conversation is opened from the event''s side — a supplier cannot start one on an event they are not part of'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.inquiry_status IS DISTINCT FROM 'pending'::public.chat_inquiry_status
       OR NEW.accepted_at IS NOT NULL
       OR NEW.declined_at IS NOT NULL
       OR NEW.decline_reason IS NOT NULL
       OR NEW.displaced_from_status IS NOT NULL
       OR NEW.locked_at IS NOT NULL
       OR NEW.agreed_price_centavos IS NOT NULL
       OR NEW.locked_by_user_id IS NOT NULL
       OR NEW.archived_at IS NOT NULL
       OR NEW.vendor_first_reply_at IS NOT NULL THEN
      RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: a new conversation opens as a pending inquiry — its answer and its lock are not the opener''s to write'
        USING ERRCODE = '42501';
    END IF;
    -- 0b · Where it came from, how well it fits and when it was announced are written by Setnayan afterwards.
    IF NEW.inquiry_source IS NOT NULL
       OR NEW.referring_chapter_id IS NOT NULL
       OR NEW.is_returning IS TRUE
       OR NEW.inquiry_via IS NOT NULL
       OR NEW.inquiry_utm IS NOT NULL
       OR NEW.compat_score_at_inquiry IS NOT NULL
       OR NEW.compat_reasons IS NOT NULL
       OR NEW.last_push_notified_at IS NOT NULL THEN
      RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: where an inquiry came from and how well it fits are recorded by Setnayan, not written from a browser'
        USING ERRCODE = '42501';
    END IF;
    IF (NEW.pax_current IS NOT NULL OR NEW.pax_at_inquiry IS NOT NULL)
       AND NEW.event_id NOT IN (SELECT public.current_couple_event_ids()) THEN
      RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: the guest count of an inquiry is the hosts'' to give'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- ── UPDATE ────────────────────────────────────────────────────────────────
  -- 1 · WHO the conversation is between never changes.
  IF NEW.thread_id IS DISTINCT FROM OLD.thread_id
     OR NEW.public_id IS DISTINCT FROM OLD.public_id
     OR NEW.event_id IS DISTINCT FROM OLD.event_id
     OR NEW.vendor_profile_id IS DISTINCT FROM OLD.vendor_profile_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: a conversation cannot be moved to another supplier or event'
      USING ERRCODE = '42501';
  END IF;

  -- 2 · The LOCK is stamped only by the server, after its own checks.
  IF NEW.locked_at IS DISTINCT FROM OLD.locked_at
     OR NEW.agreed_price_centavos IS DISTINCT FROM OLD.agreed_price_centavos
     OR NEW.locked_by_user_id IS DISTINCT FROM OLD.locked_by_user_id THEN
    RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: the lock and the agreed price are recorded by Setnayan, not written from a browser'
      USING ERRCODE = '42501';
  END IF;

  -- 2b · The first reply is stamped by Setnayan when the supplier's first message lands.
  IF NEW.vendor_first_reply_at IS DISTINCT FROM OLD.vendor_first_reply_at THEN
    RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: the time of the first reply is recorded by Setnayan, not written from a browser'
      USING ERRCODE = '42501';
  END IF;

  -- 2c · Where it came from, how well it fits and when it was announced are written by Setnayan. (The source, the
  --      chapter and "returning" are kept by guard_thread_provenance_columns.)
  IF NEW.inquiry_via IS DISTINCT FROM OLD.inquiry_via
     OR NEW.inquiry_utm IS DISTINCT FROM OLD.inquiry_utm
     OR NEW.compat_score_at_inquiry IS DISTINCT FROM OLD.compat_score_at_inquiry
     OR NEW.compat_reasons IS DISTINCT FROM OLD.compat_reasons
     OR NEW.last_push_notified_at IS DISTINCT FROM OLD.last_push_notified_at THEN
    RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: where an inquiry came from and how well it fits are recorded by Setnayan, not written from a browser'
      USING ERRCODE = '42501';
  END IF;

  -- Which side is asking — the same people chat_threads_member_update lets in.
  v_couple := NEW.event_id IN (SELECT public.current_couple_event_ids());
  v_supplier := COALESCE(public.may_change_client(NEW.vendor_profile_id, NEW.event_id), false);

  -- 3 · The supplier's ANSWER is the supplier's.
  IF (NEW.accepted_at IS DISTINCT FROM OLD.accepted_at
      OR NEW.declined_at IS DISTINCT FROM OLD.declined_at
      OR NEW.decline_reason IS DISTINCT FROM OLD.decline_reason)
     AND NOT v_supplier THEN
    RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: only the supplier answers an inquiry'
      USING ERRCODE = '42501';
  END IF;

  -- 3a · The guest count of an inquiry is the hosts'.
  IF (NEW.pax_current IS DISTINCT FROM OLD.pax_current OR NEW.pax_at_inquiry IS DISTINCT FROM OLD.pax_at_inquiry)
     AND NOT v_couple THEN
    RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: the guest count of an inquiry is the hosts'' to give'
      USING ERRCODE = '42501';
  END IF;

  -- 3b · The hosts withdraw an inquiry and bring it back. The first time stays while it is withdrawn, and a time that
  --      is not about now is the clock's own (the app stamps one removal with one time, so it is kept when it is).
  IF NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
    IF NOT v_couple THEN
      RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: only the hosts withdraw an inquiry or bring it back'
        USING ERRCODE = '42501';
    END IF;
    IF OLD.archived_at IS NOT NULL AND NEW.archived_at IS NOT NULL THEN
      NEW.archived_at := OLD.archived_at;
    ELSIF NEW.archived_at NOT BETWEEN now() - interval '5 minutes' AND now() + interval '5 minutes' THEN
      NEW.archived_at := now();
    END IF;
  END IF;

  -- 4 · The status moves only along the paths each side really has.
  IF NEW.inquiry_status IS DISTINCT FROM OLD.inquiry_status
     OR NEW.displaced_from_status IS DISTINCT FROM OLD.displaced_from_status THEN
    v_what := CASE
      -- supplier: answer a pending inquiry
      WHEN v_supplier
       AND OLD.inquiry_status = 'pending'
       AND NEW.inquiry_status IN ('accepted', 'declined')
       AND NEW.displaced_from_status IS NOT DISTINCT FROM OLD.displaced_from_status
        THEN 'answer'
      -- couple: set a rival aside when they lock someone else, remembering where it was
      WHEN v_couple
       AND OLD.inquiry_status IN ('pending', 'accepted')
       AND NEW.inquiry_status = 'displaced'
       AND NEW.displaced_from_status IS NOT DISTINCT FROM OLD.inquiry_status
        THEN 'displace'
      -- couple: bring it back to EXACTLY where it was, and clear the marker
      WHEN v_couple
       AND OLD.inquiry_status = 'displaced'
       AND OLD.displaced_from_status IS NOT NULL
       AND NEW.inquiry_status = OLD.displaced_from_status
       AND NEW.displaced_from_status IS NULL
        THEN 'revive'
      ELSE NULL
    END;
    IF v_what IS NULL THEN
      RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: % → % is not a change this side of the conversation can make',
        OLD.inquiry_status, NEW.inquiry_status
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
DROP POLICY IF EXISTS chat_threads_member_update ON public.chat_threads;
CREATE POLICY chat_threads_member_update ON public.chat_threads FOR UPDATE TO authenticated
  USING (event_id IN (SELECT public.current_couple_event_ids())
    OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    OR (vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g))
  WITH CHECK (event_id IN (SELECT public.current_couple_event_ids())
    OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    OR (vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
CREATE OR REPLACE FUNCTION public.unlock_vendor_event_free(p_vendor_profile_id uuid, p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_region     TEXT;
  v_tokens     INT;
  v_band       SMALLINT;
  v_tier       TEXT;
  v_already    BOOLEAN;
  v_rowcount   INT;
  v_paid       BOOLEAN;
  v_actor      UUID := auth.uid();
  v_founder    UUID;
  v_seat_comp  BOOLEAN;
BEGIN
  -- (a) Whoever may change this client.
  IF NOT public.may_change_client(p_vendor_profile_id, p_event_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: caller is not an answering member of this vendor';
  END IF;

  SELECT user_id INTO v_founder FROM public.vendor_profiles
    WHERE vendor_profile_id = p_vendor_profile_id;

  SELECT EXISTS (
    SELECT 1 FROM public.vendor_event_unlocks
    WHERE vendor_profile_id = p_vendor_profile_id AND event_id = p_event_id
  ) INTO v_already;
  IF v_already THEN
    RETURN jsonb_build_object('charged', false, 'already', true, 'tokens', 0);
  END IF;

  SELECT tier_state INTO v_tier FROM public.vendor_profiles
    WHERE vendor_profile_id = p_vendor_profile_id;

  -- ↓↓↓ REMOVED vs unlock_vendor_event: the TIER_FREE_NO_INAPP raise. A free
  -- vendor is allowed to answer here (that is the whole point of this variant).

  -- Founder-seat comp — UNCHANGED.
  v_seat_comp := public.event_host_holds_founder_seat(p_event_id);

  -- ↓↓↓ REMOVED vs unlock_vendor_event: the VERIFIED_WEEKLY_LIMIT block. No
  -- 10/rolling-week cap on the free-answer path ("free unlimited inquiries").

  v_paid := (v_tier IN ('verified', 'solo', 'pro', 'enterprise'));

  SELECT region INTO v_region FROM public.events WHERE event_id = p_event_id;
  IF v_paid THEN
    SELECT r.burn_band
      INTO v_band
      FROM public.regions r
     WHERE lower(COALESCE(NULLIF(v_region, ''), '')) = lower(r.slug)
        OR lower(COALESCE(NULLIF(v_region, ''), '')) = lower(r.psgc_code)
        OR r.aliases @> ARRAY[lower(COALESCE(NULLIF(v_region, ''), ''))]
     LIMIT 1;
    IF v_band IS NULL THEN
      v_band := 1;
    END IF;
    v_tokens := v_band;
  ELSE
    v_tokens := 0;
    v_band := NULL;
  END IF;

  IF v_seat_comp THEN
    v_tokens := 0;
  END IF;

  -- Answering is FREE (packs retired) — force the burn to zero for every tier,
  -- exactly as unlock_vendor_event does.
  v_tokens := 0;

  INSERT INTO public.vendor_event_unlocks
    (vendor_profile_id, event_id, tokens_burned, region_slug, band, comp_reason)
  VALUES
    (p_vendor_profile_id, p_event_id, v_tokens, v_region, v_band,
     CASE WHEN v_seat_comp THEN 'founder' END)
  ON CONFLICT (vendor_profile_id, event_id) DO NOTHING;

  GET DIAGNOSTICS v_rowcount = ROW_COUNT;
  IF v_rowcount = 0 THEN
    RETURN jsonb_build_object('charged', false, 'already', true, 'tokens', 0);
  END IF;

  -- Burn path retained but unreachable (v_tokens is always 0) — kept identical to
  -- unlock_vendor_event so the two stay in lock-step.
  IF v_paid AND v_tokens > 0 THEN
    IF v_actor = v_founder THEN
      PERFORM public.consume_vendor_assets_per_voucher(
        p_vendor_profile_id, v_tokens, 'INQUIRY_UNLOCK', p_event_id,
        jsonb_build_object('region', v_region, 'band', v_band, 'tier', v_tier)
      );
    ELSE
      PERFORM public.consume_member_purchased_tokens(
        p_vendor_profile_id, v_actor, v_tokens, 'INQUIRY_UNLOCK', p_event_id,
        jsonb_build_object('region', v_region, 'band', v_band, 'tier', v_tier)
      );
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.chat_threads t
       WHERE t.vendor_profile_id = p_vendor_profile_id
         AND t.event_id = p_event_id
         AND t.referring_chapter_id IS NOT NULL
    ) THEN
      UPDATE public.token_redemptions_log
         SET spend_source = 'lead_unlock'
       WHERE vendor_id = p_vendor_profile_id
         AND service_code = 'INQUIRY_UNLOCK'
         AND related_event_id = p_event_id
         AND spend_source IS NULL;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'charged', (v_paid AND v_tokens > 0), 'already', false, 'tokens', v_tokens,
    'region', v_region, 'band', v_band, 'tier', v_tier,
    'founder_comp', v_seat_comp);
END;
$function$;

-- 11 · The shop's words against a dispute: the people who can read it, the owner and a manager.
DROP POLICY IF EXISTS vendor_disputes_vendor_contest ON public.vendor_disputes;
CREATE POLICY vendor_disputes_vendor_contest ON public.vendor_disputes FOR UPDATE TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()))
  WITH CHECK (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));

-- 12 · A form is locked, and a guest's review answered, by the owner, a manager, and whoever has the client.
CREATE OR REPLACE FUNCTION public.vendor_set_form_lock(p_kind text, p_event_id uuid, p_ref uuid, p_locked boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_shop UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN 'unauthenticated';
  END IF;
  IF p_kind NOT IN ('form', 'questions') OR p_locked IS NULL OR p_event_id IS NULL
     OR (p_kind = 'form' AND p_ref IS NULL) THEN
    RETURN 'unknown_kind';
  END IF;
  IF p_kind = 'form' THEN
    SELECT vendor_profile_id INTO v_shop FROM public.event_form_sends
     WHERE event_id = p_event_id AND form_id = p_ref FOR UPDATE;
  ELSE
    -- The caller's own shop's set on this event (a shop holds one per event).
    SELECT vendor_profile_id INTO v_shop FROM public.event_question_requests
     WHERE event_id = p_event_id
       AND public.may_change_client(vendor_profile_id, event_id)
     LIMIT 1 FOR UPDATE;
  END IF;
  IF v_shop IS NULL THEN
    RETURN 'not_found';
  END IF;
  IF NOT public.may_change_client(v_shop, p_event_id) THEN
    RETURN 'not_allowed';
  END IF;
  IF p_kind = 'form' THEN
    UPDATE public.event_form_sends SET locked = p_locked
     WHERE event_id = p_event_id AND form_id = p_ref AND locked IS DISTINCT FROM p_locked;
  ELSE
    UPDATE public.event_question_requests SET locked = p_locked
     WHERE event_id = p_event_id AND vendor_profile_id = v_shop AND locked IS DISTINCT FROM p_locked;
  END IF;
  RETURN 'ok';
END;
$function$;
CREATE OR REPLACE FUNCTION public.tg_supplier_locks_are_the_suppliers()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_changed BOOLEAN;
  v_allowed BOOLEAN;
BEGIN
  IF TG_TABLE_NAME = 'vendor_proposals' THEN
    v_changed := NEW.changes_locked IS DISTINCT FROM OLD.changes_locked
              OR NEW.plan_locked    IS DISTINCT FROM OLD.plan_locked;
  ELSE
    v_changed := NEW.locked IS DISTINCT FROM OLD.locked;
  END IF;
  IF NOT v_changed OR auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'vendor_proposals' THEN
    v_allowed := OLD.vendor_profile_id IN (SELECT public.current_vendor_profile_ids());
  ELSE
    v_allowed := public.may_change_client(OLD.vendor_profile_id, OLD.event_id);
  END IF;
  IF NOT v_allowed THEN
    RAISE EXCEPTION 'supplier_lock: ONLY_THE_SUPPLIER — only the supplier locks or unlocks this'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.vendor_guest_review_reply(p_review_id uuid, p_reply text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_reply TEXT := NULLIF(btrim(COALESCE(p_reply, '')), '');
BEGIN
  IF v_reply IS NULL OR char_length(v_reply) > 500 THEN
    RAISE EXCEPTION 'bad_reply' USING ERRCODE = '22023';
  END IF;
  UPDATE public.vendor_guest_reviews r
     SET vendor_reply = v_reply, vendor_reply_at = NOW()
   WHERE r.review_id = p_review_id
     AND r.vendor_reply IS NULL
     AND public.may_change_client(r.vendor_profile_id, r.event_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'reply_refused' USING ERRCODE = '42501';
  END IF;
END;
$function$;

-- 13 · The chat of a client given to somebody without the card: they read it, write in it from the shop's side, and are
-- counted with the shop's team. Somebody with the card reads and writes as before.
DROP POLICY IF EXISTS chat_threads_given_read ON public.chat_threads;
CREATE POLICY chat_threads_given_read ON public.chat_threads FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS chat_messages_given_read ON public.chat_messages;
CREATE POLICY chat_messages_given_read ON public.chat_messages FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS chat_messages_given_insert ON public.chat_messages;
CREATE POLICY chat_messages_given_insert ON public.chat_messages FOR INSERT TO authenticated
  WITH CHECK ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS chat_message_hearts_given_read ON public.chat_message_hearts;
CREATE POLICY chat_message_hearts_given_read ON public.chat_message_hearts FOR SELECT TO authenticated
  USING ((vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g));
DROP POLICY IF EXISTS cake_designs_given_read ON public.cake_designs;
CREATE POLICY cake_designs_given_read ON public.cake_designs FOR SELECT TO authenticated
  USING (thread_id IN (SELECT t.thread_id FROM public.chat_threads t WHERE (t.vendor_profile_id, t.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)));
DROP POLICY IF EXISTS gown_designs_given_read ON public.gown_designs;
CREATE POLICY gown_designs_given_read ON public.gown_designs FOR SELECT TO authenticated
  USING (thread_id IN (SELECT t.thread_id FROM public.chat_threads t WHERE (t.vendor_profile_id, t.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)));
DROP POLICY IF EXISTS bag_designs_given_read ON public.bag_designs;
CREATE POLICY bag_designs_given_read ON public.bag_designs FOR SELECT TO authenticated
  USING (thread_id IN (SELECT t.thread_id FROM public.chat_threads t WHERE (t.vendor_profile_id, t.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)));
DROP POLICY IF EXISTS shoe_designs_given_read ON public.shoe_designs;
CREATE POLICY shoe_designs_given_read ON public.shoe_designs FOR SELECT TO authenticated
  USING (thread_id IN (SELECT t.thread_id FROM public.chat_threads t WHERE (t.vendor_profile_id, t.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)));
DROP POLICY IF EXISTS ring_designs_given_read ON public.ring_designs;
CREATE POLICY ring_designs_given_read ON public.ring_designs FOR SELECT TO authenticated
  USING (thread_id IN (SELECT t.thread_id FROM public.chat_threads t WHERE (t.vendor_profile_id, t.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)));
DROP POLICY IF EXISTS bouquet_designs_given_read ON public.bouquet_designs;
CREATE POLICY bouquet_designs_given_read ON public.bouquet_designs FOR SELECT TO authenticated
  USING (thread_id IN (SELECT t.thread_id FROM public.chat_threads t WHERE (t.vendor_profile_id, t.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)));
CREATE OR REPLACE FUNCTION public.chat_message_caller_is_in_chat(p_thread_id uuid, p_vendor_profile_id uuid, p_event_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- COALESCE IS LOAD-BEARING: a GROUP chat's messages carry no vendor_profile_id, and `NULL IN (…)` is NULL — so for
  -- a person in none of the branches the OR chain is NULL, and `IF NOT NULL` in the callers would NOT refuse.
  -- Unknown is "no".
  SELECT COALESCE(
    auth.uid() IS NOT NULL AND (
         p_thread_id IN (SELECT public.current_thread_ids())
      OR public.may_change_client(p_vendor_profile_id, p_event_id)
      OR (
        p_vendor_profile_id IN (SELECT public.current_vendor_ids('viewer'))
        AND p_event_id IN (SELECT public.agent_customer_event_ids())
      )
    ),
    FALSE
  );
$function$;
CREATE OR REPLACE FUNCTION public.tg_chat_messages_derive_sender()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid    uuid;
  v_role   public.chat_sender_role;
  v_couple boolean;
  v_vendor boolean;
  v_kind   text;
BEGIN
  -- Service role, the table owner and migrations author 'system' rows, bot
  -- replies and demo seeds with an explicit sender. They are the server; there
  -- is nothing to derive them from and nothing to protect them against.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION
      'chat_messages: no signed-in identity to attribute this message to'
      USING ERRCODE = '42501';
  END IF;

  -- 🆕 A GROUP (20271340374819): a member writes as who they are on the event.
  v_kind := public.chat_thread_kind(NEW.thread_id);
  IF v_kind = 'group' THEN
    IF NEW.sent_as IS NOT NULL THEN
      RAISE EXCEPTION 'chat_messages: a group line is written as yourself'
        USING ERRCODE = '42501';
    END IF;
    IF NOT public.chat_group_i_am_in(NEW.thread_id) THEN
      RAISE EXCEPTION
        'chat_messages: sender is not a party to this conversation'
        USING ERRCODE = '42501';
    END IF;
    v_role := CASE public.chat_group_my_kind(NEW.event_id)
                WHEN 'host'        THEN 'couple'::public.chat_sender_role
                WHEN 'coordinator' THEN 'coordinator'::public.chat_sender_role
                WHEN 'supplier'    THEN 'vendor'::public.chat_sender_role
                WHEN 'guest'       THEN 'guest'::public.chat_sender_role
                ELSE NULL
              END;
    IF v_role IS NULL THEN
      RAISE EXCEPTION
        'chat_messages: sender is not a party to this conversation'
        USING ERRCODE = '42501';
    END IF;
    NEW.sender_role    := v_role;
    NEW.sender_user_id := v_uid;
    RETURN NEW;
  END IF;

  -- A couple member of the event.
  v_couple := NEW.event_id IN (SELECT public.current_couple_event_ids());
  -- The vendor profile's owner, or an owner/admin team member; or vendor-side
  -- staff below admin, on an event their assigned service serves or a client given to them.
  v_vendor := public.may_change_client(NEW.vendor_profile_id, NEW.event_id)
           OR (NEW.vendor_profile_id IN (SELECT public.current_vendor_ids('viewer'))
               AND NEW.event_id IN (SELECT public.agent_customer_event_ids()));

  -- 🆕 THE SCREEN ASKED FOR A SIDE (owner 2026-11-11). Honoured only when held.
  IF NEW.sent_as = 'vendor' THEN
    IF NOT coalesce(v_vendor, false) THEN
      RAISE EXCEPTION
        'chat_messages: sender does not stand on the shop side of this conversation'
        USING ERRCODE = '42501';
    END IF;
    v_role := 'vendor';
  ELSIF NEW.sent_as = 'couple' THEN
    IF NOT coalesce(v_couple, false) THEN
      RAISE EXCEPTION
        'chat_messages: sender is not a host of this event'
        USING ERRCODE = '42501';
    END IF;
    v_role := 'couple';
  ELSIF NEW.sent_as IS NOT NULL THEN
    -- The CHECK constraint refuses this too; said here so the reason is legible.
    RAISE EXCEPTION
      'chat_messages: sent_as must be couple or vendor'
      USING ERRCODE = '42501';
  ELSE
    -- No side asked: the derivation as it was (couple first, matching lib/chat-send.ts).
    SELECT CASE
      WHEN coalesce(v_couple, false) THEN 'couple'::public.chat_sender_role
      WHEN coalesce(v_vendor, false) THEN 'vendor'::public.chat_sender_role
      -- A coordinator / planner of THIS event, in THIS thread (20271333348826).
      WHEN NEW.thread_id IN (SELECT public.current_thread_ids())
       AND EXISTS (SELECT 1 FROM public.event_members em
                    WHERE em.event_id = NEW.event_id
                      AND em.user_id = v_uid
                      AND em.member_type = 'coordinator')
        THEN 'coordinator'::public.chat_sender_role
      ELSE NULL
    END INTO v_role;
  END IF;

  IF v_role IS NULL THEN
    RAISE EXCEPTION
      'chat_messages: sender is not a party to this conversation'
      USING ERRCODE = '42501';
  END IF;

  NEW.sender_role    := v_role;
  NEW.sender_user_id := v_uid;
  RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.chat_shop_team_user_ids(p_vendor_profile_id uuid, p_event_id uuid)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- The shop's owner.
  SELECT vp.user_id
    FROM public.vendor_profiles vp
   WHERE vp.vendor_profile_id = p_vendor_profile_id
     AND vp.user_id IS NOT NULL
  UNION
  -- A live team member: owner/admin always; below admin only while one of their
  -- assigned services is booked by THIS event (agent_customer_event_ids' rule), or this client was given to them.
  SELECT tm.user_id
    FROM public.vendor_team_members tm
   WHERE tm.vendor_profile_id = p_vendor_profile_id
     AND tm.user_id IS NOT NULL
     AND tm.deactivated_at IS NULL
     AND (
       tm.role IN ('owner', 'admin')
       OR EXISTS (SELECT 1
                    FROM public.vendor_service_agents vsa
                    JOIN public.event_vendors ev ON ev.service_id = vsa.vendor_service_id
                   WHERE vsa.vendor_team_member_id = tm.vendor_team_member_id
                     AND ev.event_id = p_event_id)
       OR (tm.role = 'agent' AND (
             EXISTS (SELECT 1 FROM public.chat_threads t
                      WHERE COALESCE(t.covering_member_id, t.handled_by_member_id) = tm.vendor_team_member_id
                        AND t.vendor_profile_id = p_vendor_profile_id
                        AND t.event_id = p_event_id
                        AND t.kind = 'supplier')
             OR EXISTS (SELECT 1 FROM public.vendor_event_access_grants g
                         WHERE g.grantee_user_id = tm.user_id
                           AND g.vendor_profile_id = p_vendor_profile_id
                           AND g.event_id = p_event_id
                           AND g.revoked_at IS NULL)))
     );
$function$;

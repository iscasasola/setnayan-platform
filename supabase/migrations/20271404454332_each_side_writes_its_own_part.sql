-- EACH SIDE WRITES ITS OWN PART.
--
-- Four records two people make together: a price change on a quotation (`proposal_amendments` and its lines), a meeting
-- (`event_appointments`), a handover (`booking_handovers`) and a contract file (`vendor_contracts`). One side proposes
-- or hands over; the other answers. The pages already work that way (negotiation-actions.ts, appointments-actions.ts,
-- clients/[eventId]/actions.ts, contracts/actions.ts); this puts the same steps in the database.
--
--   · a price change   raised as `proposed`, stamped with the side that raised it. Accepted or declined by the other
--                      side only. The hosts lock an accepted one; a locked one stays as it is. Its lines go in once,
--                      with it, and are not edited: the supplier only marks an accepted request delivered.
--   · a meeting        proposed, stamped with the side that proposed it. Confirmed, declined or answered with another
--                      time by the other side only; cancelled by either. A cancelled or finished one stays.
--   · a handover       the supplier adds one, waiting. `acknowledge_handover()` records the hosts' receipt.
--   · a contract       read by both sides as before. The page's own save is the one way in.
--
-- WHO IS WHICH SIDE: the supplier is the shop's owner and managers (`current_vendor_profile_ids()`), the hosts are the
-- event's hosts and coordinators. A coordinator who works for the shop on the row speaks for the shop; a host who also
-- owns the shop is on both sides, as the pages have it.
--
-- The service role, the SECURITY DEFINER functions and foreign-key clean-ups are not asked (`current_user`). Who may
-- READ is as it was. No row changes. Idempotent.

-- ── 1 · What a signed-in session can write at all: the columns the pages send ─────────────────────────────────────────
DO $$
DECLARE
  t    text;
  cols text;
BEGIN
  FOREACH t IN ARRAY ARRAY['proposal_amendments', 'proposal_amendment_items', 'event_appointments', 'booking_handovers', 'vendor_contracts'] LOOP
    EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum) INTO cols
      FROM pg_attribute a
     WHERE a.attrelid = format('public.%I', t)::regclass AND a.attnum > 0 AND NOT a.attisdropped;
    EXECUTE format('REVOKE INSERT (%s), UPDATE (%s) ON TABLE public.%I FROM PUBLIC, anon, authenticated', cols, cols, t);
  END LOOP;
END $$;

GRANT INSERT (event_id, event_vendor_id, vendor_profile_id, thread_id, base_proposal_id, raised_by, proposed_by_user_id, note, status)
  ON public.proposal_amendments TO authenticated;
GRANT UPDATE (status, decline_reason, updated_at, locked_at) ON public.proposal_amendments TO authenticated;

GRANT INSERT (amendment_id, event_id, vendor_profile_id, item_kind, label, amount_php, sort_order)
  ON public.proposal_amendment_items TO authenticated;
GRANT UPDATE (delivered_at) ON public.proposal_amendment_items TO authenticated;

GRANT INSERT (event_id, vendor_profile_id, thread_id, kind, type, custom_label, location, scheduled_at, duration_min, status, initiated_by, proposed_by_user_id, note)
  ON public.event_appointments TO authenticated;
GRANT UPDATE (status, scheduled_at, previous_scheduled_at, duration_min, initiated_by, proposed_by_user_id, location, room_created_at, room_created_by, updated_at)
  ON public.event_appointments TO authenticated;

GRANT INSERT (event_vendor_id, event_id, vendor_profile_id, kind, label, payload, status) ON public.booking_handovers TO authenticated;

-- Are this booking row and this quotation this event's, with this supplier (a NULL one is not asked about)? A supplier's
-- own session reads no `event_vendors` row, so the question is answered here — for the hosts and the supplier of the
-- booking asked about, and nobody else.
CREATE OR REPLACE FUNCTION public.booking_row_is_with(
  p_event_id UUID, p_vendor_profile_id UUID, p_event_vendor_id UUID, p_proposal_id UUID DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT (p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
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
REVOKE ALL ON FUNCTION public.booking_row_is_with(UUID, UUID, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_row_is_with(UUID, UUID, UUID, UUID) TO authenticated, service_role;

-- ── 2 · A price change ───────────────────────────────────────────────────────────────────────────────────────────────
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
  v_supplier := COALESCE(NEW.vendor_profile_id IN (SELECT public.current_vendor_profile_ids()), false);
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

DROP TRIGGER IF EXISTS proposal_amendments_each_side ON public.proposal_amendments;
CREATE TRIGGER proposal_amendments_each_side
  BEFORE INSERT OR UPDATE ON public.proposal_amendments
  FOR EACH ROW EXECUTE FUNCTION public.tg_proposal_amendments_each_side();

-- ── 3 · Its lines ────────────────────────────────────────────────────────────────────────────────────────────────────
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
     OR NOT COALESCE(a.vendor_profile_id IN (SELECT public.current_vendor_profile_ids()), false) THEN
    RAISE EXCEPTION 'proposal_amendment_items: the supplier marks an accepted request delivered' USING ERRCODE = '42501';
  END IF;
  NEW.delivered_at := now();
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS proposal_amendment_items_each_side ON public.proposal_amendment_items;
CREATE TRIGGER proposal_amendment_items_each_side
  BEFORE INSERT OR UPDATE ON public.proposal_amendment_items
  FOR EACH ROW EXECUTE FUNCTION public.tg_proposal_amendment_items_each_side();

-- The lines go in together: what the other side reads is what they answer.
CREATE OR REPLACE FUNCTION public.tg_proposal_amendment_items_go_in_once()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.proposal_amendment_items i
     WHERE i.amendment_id IN (SELECT n.amendment_id FROM new_items n)
       AND i.item_id NOT IN (SELECT n.item_id FROM new_items n)
  ) THEN
    RAISE EXCEPTION 'proposal_amendment_items: a change''s lines go in once, together' USING ERRCODE = '42501';
  END IF;
  RETURN NULL;
END;
$function$;

DROP TRIGGER IF EXISTS proposal_amendment_items_go_in_once ON public.proposal_amendment_items;
CREATE TRIGGER proposal_amendment_items_go_in_once
  AFTER INSERT ON public.proposal_amendment_items
  REFERENCING NEW TABLE AS new_items
  FOR EACH STATEMENT EXECUTE FUNCTION public.tg_proposal_amendment_items_go_in_once();

-- ── 4 · A meeting ────────────────────────────────────────────────────────────────────────────────────────────────────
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
  v_supplier := COALESCE(NEW.vendor_profile_id IN (SELECT public.current_vendor_profile_ids()), false);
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

-- A helper's refusal to remove a meeting (20271401975584) has nothing left to refuse: no signed-in session removes one.
DROP POLICY IF EXISTS lh_ro_del_event_appointments ON public.event_appointments;

-- BEFORE triggers run in name order: `…_each_side` runs before `…_room_set_once`, which then writes who and when.
DROP TRIGGER IF EXISTS event_appointments_each_side ON public.event_appointments;
CREATE TRIGGER event_appointments_each_side
  BEFORE INSERT OR UPDATE ON public.event_appointments
  FOR EACH ROW EXECUTE FUNCTION public.tg_event_appointments_each_side();

-- ── 5 · A handover: on the supplier's own booking of that event ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.current_vendor_booking_rows()
RETURNS TABLE (event_vendor_id UUID, event_id UUID, vendor_profile_id UUID)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT ev.vendor_id, ev.event_id, ev.marketplace_vendor_id
    FROM public.event_vendors ev
   WHERE ev.marketplace_vendor_id IN (SELECT public.current_vendor_profile_ids());
$function$;
REVOKE ALL ON FUNCTION public.current_vendor_booking_rows() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_vendor_booking_rows() TO authenticated, service_role;

DROP POLICY IF EXISTS booking_handovers_vendor_insert ON public.booking_handovers;
CREATE POLICY booking_handovers_vendor_insert ON public.booking_handovers
  FOR INSERT TO authenticated
  WITH CHECK (
    event_id IN (SELECT public.current_vendor_booked_event_ids())
    AND vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    AND status = 'delivered'
    AND (event_vendor_id, event_id, vendor_profile_id) IN (SELECT o.event_vendor_id, o.event_id, o.vendor_profile_id FROM public.current_vendor_booking_rows() o)
  );

-- ── 6 · A contract: read as before, written by the page's own save ────────────────────────────────────────────────────
DROP POLICY IF EXISTS vendor_contracts_vendor_rw ON public.vendor_contracts;
DROP POLICY IF EXISTS vendor_contracts_team_admin ON public.vendor_contracts;
DROP POLICY IF EXISTS vendor_contracts_shop_read ON public.vendor_contracts;
-- `current_vendor_profile_ids()` is the owner and the managers — the two policies above, in one.
CREATE POLICY vendor_contracts_shop_read ON public.vendor_contracts
  FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));

-- ── 7 · Say it back ──────────────────────────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated') AND privilege_type <> 'SELECT'
     AND table_name IN ('proposal_amendments', 'proposal_amendment_items', 'event_appointments', 'booking_handovers', 'vendor_contracts');
  IF n <> 0 THEN
    RAISE EXCEPTION 'each side writes its own part: % table-wide write grant(s) are still open', n;
  END IF;
  SELECT count(*) INTO n FROM information_schema.column_privileges
   WHERE table_schema = 'public' AND privilege_type IN ('INSERT', 'UPDATE')
     AND table_name IN ('proposal_amendments', 'proposal_amendment_items', 'event_appointments', 'booking_handovers', 'vendor_contracts')
     AND (grantee = 'anon' OR (grantee = 'authenticated' AND (table_name = 'vendor_contracts'
          OR column_name IN ('couple_acknowledged_at', 'fully_signed_at'))));
  IF n <> 0 THEN
    RAISE EXCEPTION 'each side writes its own part: % column(s) are still open', n;
  END IF;
END $$;

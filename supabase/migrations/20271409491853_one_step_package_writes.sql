-- ============================================================================
-- A package is saved in one step, a line is taken out and a booking released in one step, and the hosts write only their own part of a
-- package booking.
--
-- 1 · save_vendor_package        the shop's save: name, price, lines and choices together, or nothing.
-- 2 · take_package_line_out      a removal: the change beside the agreed total, the booking and the line's own row
--                                together, or nothing. Server only; the person is checked here too.
-- 3 · release_package           a release: the supplier rows, the booking and the place it held together, or nothing.
--                                Server only; the person and the payments are asked about here too.
-- 4 · event_vendor_packages      a session may delete a booking that holds no line, point it at its own main line, and
--                                release it. The agreed figures and the copy are written by the server's functions.
--
-- No price, fee rule or figure changes. No row is changed.
-- ============================================================================

-- ── 1a · HOW MANY BOOKINGS A PACKAGE MUST STAY UNCHANGED FOR ────────────────
-- The bookings admit no shop's session: it reads zero rows there, with no error. So the count is made as the owner of
-- the tables, for the shop whose package it is. Anyone else gets NULL, which is "not counted", never zero.
-- The same question as `countActiveBookings(…, 'agreed')` in lib/package-draft-loader.ts.
CREATE OR REPLACE FUNCTION public.package_bookings_to_keep(p_package_id UUID)
RETURNS INTEGER
LANGUAGE sql
VOLATILE   -- counted after the row lock its caller took, not as of the caller's own start
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT (
    SELECT count(*)::INTEGER
      FROM public.event_vendor_packages b
      LEFT JOIN public.event_vendors ev
        ON ev.event_vendor_package_id = b.booking_id AND ev.package_role = 'anchor'
     WHERE b.package_id = vp.package_id
       AND b.status <> 'released'
       AND CASE
             WHEN ev.vendor_id IS NULL THEN b.status = 'locked'   -- nothing says it ended
             ELSE ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
               OR (b.status = 'considering' AND ev.lock_request_state = 'pending'
                   AND (ev.lock_request_expires_at IS NULL OR ev.lock_request_expires_at > now()))
           END
  )
    FROM public.vendor_packages vp
   WHERE vp.package_id = p_package_id
     AND (vp.vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR (SELECT public.is_admin()));
$$;
REVOKE ALL ON FUNCTION public.package_bookings_to_keep(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.package_bookings_to_keep(UUID) TO authenticated, service_role;

-- ── 1b · THE SAVE ───────────────────────────────────────────────────────────
-- Runs as the CALLER: the shop's own rules on the three tables decide every write, and their triggers keep refusing
-- another shop's card and a follow-up that loops, runs too deep or is included by itself.
--
-- p_package_id NULL  = a new package (unlisted). Otherwise the package's row is held for the whole save, and a booking
--                      made at the same moment waits: its foreign key asks for the same row.
-- p_items      NULL  = the name only; the lines stay. An array replaces them all, parents before their follow-ups.
CREATE OR REPLACE FUNCTION public.save_vendor_package(
  p_vendor_profile_id UUID,
  p_package_id        UUID,
  p_package           JSONB,
  p_items             JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_row     public.vendor_packages%ROWTYPE;
  v_new     public.vendor_packages%ROWTYPE;
  v_id      UUID := p_package_id;
  v_kept    INTEGER;
  v_rows    INTEGER;
  v_item    JSONB;
  v_option  JSONB;
  v_item_id UUID;
  v_opt_id  UUID;
  v_parent  UUID;
  v_options JSONB := '{}'::jsonb;   -- the draft's name for a choice → the id written for it
  v_order   INTEGER;
BEGIN
  IF auth.uid() IS NULL
     OR NOT (p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR (SELECT public.is_admin())) THEN
    RAISE EXCEPTION 'save_vendor_package: NOT_YOUR_SHOP' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_package) IS DISTINCT FROM 'object'
     OR (p_items IS NULL AND p_package_id IS NULL)
     OR (p_items IS NOT NULL AND (jsonb_typeof(p_items) <> 'array' OR p_items = '[]'::jsonb)) THEN   -- never an empty package
    RAISE EXCEPTION 'save_vendor_package: BAD_INPUT' USING ERRCODE = '22023';
  END IF;

  IF p_package_id IS NOT NULL THEN
    SELECT * INTO v_row
      FROM public.vendor_packages
     WHERE package_id = p_package_id AND vendor_profile_id = p_vendor_profile_id
       FOR UPDATE;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('status', 'not_found');
    END IF;
  END IF;

  -- Only the named columns; anything else in the object is not read.
  v_new := v_row;
  v_new.package_name               := p_package ->> 'package_name';
  v_new.total_price_centavos       := (p_package ->> 'total_price_centavos')::BIGINT;
  v_new.consumable_budget_centavos := (p_package ->> 'consumable_budget_centavos')::BIGINT;
  v_new.is_consumable_flexible     := (p_package ->> 'is_consumable_flexible')::BOOLEAN;
  v_new.includes_setnayan_gift     := (p_package ->> 'includes_setnayan_gift')::BOOLEAN;
  v_new.gift_pack_code             := p_package ->> 'gift_pack_code';
  -- The two bundle columns are named only for a bundle.
  v_new.extra_discount_centavos := CASE WHEN p_package ? 'extra_discount_centavos'
    THEN (p_package ->> 'extra_discount_centavos')::BIGINT ELSE COALESCE(v_row.extra_discount_centavos, 0) END;
  v_new.payment_schedule_json := CASE WHEN p_package ? 'payment_schedule_json'
    THEN NULLIF(p_package -> 'payment_schedule_json', 'null'::jsonb) ELSE v_row.payment_schedule_json END;

  IF p_package_id IS NULL THEN
    INSERT INTO public.vendor_packages
      (vendor_profile_id, package_name, total_price_centavos, consumable_budget_centavos, is_consumable_flexible,
       includes_setnayan_gift, gift_pack_code, extra_discount_centavos, payment_schedule_json,
       primary_canonical_service, vendor_service_id, is_active)
    VALUES
      (p_vendor_profile_id, v_new.package_name, v_new.total_price_centavos, v_new.consumable_budget_centavos, v_new.is_consumable_flexible,
       v_new.includes_setnayan_gift, v_new.gift_pack_code, v_new.extra_discount_centavos, v_new.payment_schedule_json,
       p_package ->> 'primary_canonical_service', (p_package ->> 'vendor_service_id')::UUID, FALSE)
    RETURNING package_id INTO v_id;
  ELSE
    v_kept := public.package_bookings_to_keep(p_package_id);
    IF v_kept IS NULL THEN
      RAISE EXCEPTION 'save_vendor_package: BOOKINGS_NOT_COUNTED' USING ERRCODE = '42501';
    END IF;
    -- What a couple booked stays: a booked package takes a new name (and a bundle's own plan) and nothing else.
    IF v_kept > 0 AND (
         p_items IS NOT NULL
      OR (v_new.total_price_centavos, v_new.consumable_budget_centavos, v_new.is_consumable_flexible,
          v_new.includes_setnayan_gift, v_new.gift_pack_code, v_new.extra_discount_centavos)
         IS DISTINCT FROM
         (v_row.total_price_centavos, v_row.consumable_budget_centavos, v_row.is_consumable_flexible,
          v_row.includes_setnayan_gift, v_row.gift_pack_code, v_row.extra_discount_centavos)) THEN
      RETURN jsonb_build_object('status', 'booked');
    END IF;
    UPDATE public.vendor_packages
       SET package_name = v_new.package_name, total_price_centavos = v_new.total_price_centavos,
           consumable_budget_centavos = v_new.consumable_budget_centavos, is_consumable_flexible = v_new.is_consumable_flexible,
           includes_setnayan_gift = v_new.includes_setnayan_gift, gift_pack_code = v_new.gift_pack_code,
           extra_discount_centavos = v_new.extra_discount_centavos, payment_schedule_json = v_new.payment_schedule_json
     WHERE package_id = p_package_id AND vendor_profile_id = p_vendor_profile_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows <> 1 THEN
      RAISE EXCEPTION 'save_vendor_package: NOT_SAVED' USING ERRCODE = '42501';
    END IF;
    IF p_items IS NOT NULL THEN
      DELETE FROM public.vendor_package_items WHERE package_id = p_package_id;   -- their choices go with them
    END IF;
  END IF;

  -- One statement per line: the follow-up rules must see the lines written before.
  FOR v_item IN SELECT e FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) WITH ORDINALITY AS t(e, o) ORDER BY o LOOP
    v_parent := NULL;
    IF v_item ->> 'parent_option_ref' IS NOT NULL THEN
      v_parent := (v_options ->> (v_item ->> 'parent_option_ref'))::UUID;
      IF v_parent IS NULL THEN   -- never written as a line of its own, which every couple would see
        RAISE EXCEPTION 'save_vendor_package: PARENT_CHOICE_MISSING' USING ERRCODE = '22023';
      END IF;
    END IF;
    INSERT INTO public.vendor_package_items
      (package_id, canonical_service, service_description, is_default_included, is_required, replacement_value_centavos,
       display_order, parent_option_id, pick_min, pick_max, max_extra_hours, vendor_service_id)
    VALUES
      (v_id, v_item ->> 'canonical_service', v_item ->> 'service_description', (v_item ->> 'is_default_included')::BOOLEAN,
       (v_item ->> 'is_required')::BOOLEAN, (v_item ->> 'replacement_value_centavos')::BIGINT,
       (v_item ->> 'display_order')::INTEGER, v_parent, (v_item ->> 'pick_min')::INTEGER, (v_item ->> 'pick_max')::INTEGER,
       (v_item ->> 'max_extra_hours')::INTEGER, (v_item ->> 'vendor_service_id')::UUID)
    RETURNING item_id INTO v_item_id;

    FOR v_option, v_order IN
      SELECT e, (o - 1)::INTEGER FROM jsonb_array_elements(COALESCE(v_item -> 'options', '[]'::jsonb)) WITH ORDINALITY AS t(e, o) ORDER BY o
    LOOP
      INSERT INTO public.vendor_package_item_options
        (item_id, option_label, price_delta_centavos, is_default, is_available, display_order)
      VALUES
        (v_item_id, v_option ->> 'option_label', (v_option ->> 'price_delta_centavos')::BIGINT,
         (v_option ->> 'is_default')::BOOLEAN, (v_option ->> 'is_available')::BOOLEAN, v_order)
      RETURNING option_id INTO v_opt_id;
      v_options := v_options || jsonb_build_object(v_option ->> 'ref', v_opt_id);
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object('status', 'ok', 'package_id', v_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.save_vendor_package(UUID, UUID, JSONB, JSONB) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.save_vendor_package(UUID, UUID, JSONB, JSONB) TO authenticated;

-- ── 2 · A LINE TAKEN OUT OF A BOOKED PACKAGE ────────────────────────────────
-- The new total is priced by the app from the booking's own copy, so only the server may call this; a session with a
-- figure of its own choosing may not. The person who asked is checked here as well (p_actor: one of the couple).
--
-- The change is measured against the agreed total AS IT STANDS under the lock, so a deal agreed in the chat in the same
-- second is kept. The supplier's row is taken first and the booking second, the order every other writer uses.
CREATE OR REPLACE FUNCTION public.take_package_line_out(
  p_actor                UUID,
  p_event_id             UUID,
  p_booking_id           UUID,
  p_item_id              UUID,
  p_item_name            TEXT,
  p_read_at              TIMESTAMPTZ,   -- the booking's updated_at the new figures were worked out from
  p_customizations       JSONB,
  p_remaining_centavos   BIGINT,
  p_total_centavos       BIGINT,
  p_category             public.vendor_category   -- for a booking whose lines carry no item (made before they did)
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_anchor  RECORD;
  v_booking public.event_vendor_packages%ROWTYPE;
  v_off     BIGINT;
  v_head    BIGINT;
  v_agreed  BIGINT;
  v_floor   BIGINT;
  v_gone    INTEGER;
BEGIN
  IF p_actor IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.event_members m
        WHERE m.event_id = p_event_id AND m.user_id = p_actor AND m.member_type = 'couple') THEN
    RAISE EXCEPTION 'take_package_line_out: NOT_THE_COUPLE' USING ERRCODE = '42501';
  END IF;

  SELECT ev.vendor_id, ev.total_cost_php, ev.marketplace_vendor_id INTO v_anchor
    FROM public.event_vendors ev
   WHERE ev.event_id = p_event_id AND ev.event_vendor_package_id = p_booking_id
     AND ev.package_role = 'anchor' AND ev.archived_at IS NULL
     FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'not_found');
  END IF;
  SELECT * INTO v_booking FROM public.event_vendor_packages
   WHERE booking_id = p_booking_id AND event_id = p_event_id
     FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'not_found');
  END IF;
  IF COALESCE(v_booking.customizations_json -> 'removed_item_ids', '[]'::jsonb) ? p_item_id::TEXT THEN
    RETURN jsonb_build_object('status', 'already');
  END IF;
  IF v_booking.status <> 'locked' THEN
    RETURN jsonb_build_object('status', 'not_booked');
  END IF;
  IF v_booking.updated_at IS DISTINCT FROM p_read_at THEN
    RETURN jsonb_build_object('status', 'moved');
  END IF;

  -- One line more on the list, the same copy, and never a higher total.
  v_off := v_booking.total_locked_centavos - p_total_centavos;
  IF v_off IS NULL OR v_off < 0 OR p_total_centavos < 0
     OR (p_customizations -> 'removed_item_ids') IS DISTINCT FROM
        COALESCE(v_booking.customizations_json -> 'removed_item_ids', '[]'::jsonb) || to_jsonb(p_item_id::TEXT)
     OR (p_customizations -> 'agreed_package') IS DISTINCT FROM (v_booking.customizations_json -> 'agreed_package') THEN
    RAISE EXCEPTION 'take_package_line_out: BAD_INPUT' USING ERRCODE = '22023';
  END IF;

  -- An extra that was in the price takes nothing off, so there is no change to record.
  IF v_off > 0 THEN
    v_head := round(COALESCE(v_anchor.total_cost_php, 0) * 100)::BIGINT;
    IF v_head <= 0 THEN
      RETURN jsonb_build_object('status', 'no_agreed_total');
    END IF;
    SELECT v_head + round(COALESCE(SUM(li.amount_php), 0) * 100)::BIGINT INTO v_agreed
      FROM public.event_vendor_line_items li
     WHERE li.vendor_id = v_anchor.vendor_id AND li.is_change_delta;
    IF v_agreed - v_off < 0 THEN
      RAISE EXCEPTION 'take_package_line_out: BELOW_ZERO' USING ERRCODE = '22023';
    END IF;

    -- Once a payment is confirmed, the paid quotation is the minimum. Without a quotation it is the agreed total as it
    -- stands, and never under the first one (the rule of change_lines_keep_the_paid_floor, which stays).
    IF EXISTS (SELECT 1 FROM public.event_vendor_payments p
                WHERE p.vendor_id = v_anchor.vendor_id AND p.vendor_confirmed_at IS NOT NULL AND p.payment_refused_at IS NULL) THEN
      v_floor := LEAST(v_agreed, GREATEST(v_head, COALESCE(public.quote_floor_of(p_event_id, v_anchor.marketplace_vendor_id), v_agreed)));
      IF v_agreed - v_off < v_floor THEN
        RETURN jsonb_build_object('status', 'below_floor', 'floor_centavos', v_floor);
      END IF;
    END IF;

    -- The booking fee and the unpaid payments follow by the triggers on this table.
    INSERT INTO public.event_vendor_line_items (event_id, vendor_id, label, amount_php, is_change_delta)
    VALUES (p_event_id, v_anchor.vendor_id, left('Taken out: ' || COALESCE(p_item_name, ''), 64), -v_off / 100.0, TRUE);
    UPDATE public.event_vendors SET updated_at = now() WHERE vendor_id = v_anchor.vendor_id;
  END IF;

  UPDATE public.event_vendor_packages
     SET customizations_json = p_customizations,
         remaining_consumable_centavos = p_remaining_centavos,
         total_locked_centavos = p_total_centavos
   WHERE booking_id = p_booking_id;

  -- Covered rows only. The main line sits on the supplier's own row, with the agreed total and the payments: that stays.
  DELETE FROM public.event_vendors
   WHERE event_id = p_event_id AND event_vendor_package_id = p_booking_id
     AND package_item_id = p_item_id AND package_role = 'covered';
  GET DIAGNOSTICS v_gone = ROW_COUNT;
  IF v_gone = 0 AND p_category IS NOT NULL THEN
    DELETE FROM public.event_vendors
     WHERE event_id = p_event_id AND event_vendor_package_id = p_booking_id
       AND category = p_category AND package_item_id IS NULL AND package_role IS NULL;
  END IF;

  RETURN jsonb_build_object('status', 'removed', 'taken_off_centavos', v_off, 'vendor_profile_id', v_anchor.marketplace_vendor_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.take_package_line_out(UUID, UUID, UUID, UUID, TEXT, TIMESTAMPTZ, JSONB, BIGINT, BIGINT, public.vendor_category)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_package_line_out(UUID, UUID, UUID, UUID, TEXT, TIMESTAMPTZ, JSONB, BIGINT, BIGINT, public.vendor_category)
  TO service_role;

-- ── 3 · A PACKAGE BOOKING RELEASED ───────────────────────────────────────────
-- Its supplier rows, the booking and the place it held go together or not at all. The app has already asked whether a
-- host may release it with a button (lib/booking-cancel-refusal.ts); the same question is asked here again while the
-- rows are held, because a payment can be logged or confirmed in between. A payment being logged waits for the rows.
-- Rows first (the main line, then the rest), the booking second: the order take_package_line_out uses.
CREATE OR REPLACE FUNCTION public.release_package(p_actor UUID, p_event_id UUID, p_booking_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_rows   UUID[];
  v_shop   UUID;
  v_status TEXT;
  v_is_shop   BOOLEAN;
  v_settled   BOOLEAN;
  v_marked    BOOLEAN;
  v_confirmed BOOLEAN;
  v_logged    BOOLEAN;
BEGIN
  IF p_actor IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.event_members m
        WHERE m.event_id = p_event_id AND m.user_id = p_actor AND m.member_type = 'couple') THEN
    RAISE EXCEPTION 'release_package: NOT_THE_COUPLE' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(held.vendor_id), (array_agg(held.marketplace_vendor_id) FILTER (WHERE held.marketplace_vendor_id IS NOT NULL))[1]
    INTO v_rows, v_shop
    FROM (SELECT ev.vendor_id, ev.marketplace_vendor_id
            FROM public.event_vendors ev
           WHERE ev.event_id = p_event_id AND ev.event_vendor_package_id = p_booking_id
           ORDER BY (ev.package_role IS DISTINCT FROM 'anchor'), ev.vendor_id
             FOR UPDATE) held;
  SELECT status INTO v_status FROM public.event_vendor_packages
   WHERE booking_id = p_booking_id AND event_id = p_event_id
     FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'not_found');
  ELSIF v_status = 'released' THEN
    RETURN jsonb_build_object('status', 'already');
  ELSIF v_status <> 'locked' THEN
    RETURN jsonb_build_object('status', 'not_booked');
  END IF;

  -- The rule of lib/booking-cancel-refusal.ts. A payment the supplier confirmed, or a booking that is finished: the way
  -- on is a report. A first payment the host marked: the supplier answers it first. A payment "Not received" holds
  -- nothing. A supplier with no shop here can neither answer nor be reported to, so only a logged payment counts there.
  SELECT bool_or(ev.marketplace_vendor_id IS NOT NULL),
         bool_or(ev.deposit_acknowledged_at IS NOT NULL OR ev.status IN ('delivered', 'complete')),
         bool_or((ev.deposit_declined_at IS NULL OR ev.deposit_acknowledged_at IS NOT NULL)
                 AND (ev.status = 'deposit_paid' OR COALESCE(ev.deposit_paid_php, 0) > 0 OR ev.deposit_recorded_at IS NOT NULL))
    INTO v_is_shop, v_settled, v_marked
    FROM public.event_vendors ev
   WHERE ev.vendor_id = ANY (v_rows);
  SELECT COALESCE(bool_or(p.vendor_confirmed_at IS NOT NULL), FALSE), count(*) > 0
    INTO v_confirmed, v_logged
    FROM public.event_vendor_payments p
    JOIN public.event_vendors ev ON ev.vendor_id = p.vendor_id
   WHERE p.vendor_id = ANY (v_rows)
     AND p.payment_refused_at IS NULL
     AND NOT (p.is_deposit_record AND ev.deposit_declined_at IS NOT NULL AND ev.deposit_acknowledged_at IS NULL);
  IF v_confirmed OR (v_is_shop AND v_settled) THEN
    RETURN jsonb_build_object('status', 'money_moved');
  ELSIF v_is_shop AND v_marked THEN
    RETURN jsonb_build_object('status', 'waits_for_answer');
  ELSIF v_logged THEN
    RETURN jsonb_build_object('status', 'payment_logged');
  END IF;

  -- The supplier's yes is taken back with the booking, as a single supplier's Undo does. Its accepted quote is retired by
  -- the app right after: a quote that stands a moment longer than its booking books nothing, the other way round would
  -- leave a booking without its price.
  UPDATE public.event_vendors
     SET status = 'considering',
         lock_request_state = CASE WHEN lock_request_state = 'agreed' THEN 'cancelled' ELSE lock_request_state END,
         lock_request_cancelled_at = CASE WHEN lock_request_state = 'agreed' THEN now() ELSE lock_request_cancelled_at END,
         updated_at = now()
   WHERE vendor_id = ANY (v_rows);
  UPDATE public.event_vendor_packages
     SET status = 'released', released_at = now()
   WHERE booking_id = p_booking_id;
  -- Only the places this booking held.
  UPDATE public.vendor_schedule_pool_bookings
     SET released_at = now(), release_reason = 'host_cancelled'
   WHERE event_vendor_id = ANY (v_rows) AND released_at IS NULL;

  RETURN jsonb_build_object('status', 'released', 'vendor_profile_id', v_shop);
END;
$function$;
REVOKE ALL ON FUNCTION public.release_package(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_package(UUID, UUID, UUID) TO service_role;

-- ── 4 · WHAT A HOST WRITES ON A PACKAGE BOOKING ─────────────────────────────
-- The app's own session writes, all in app/dashboard/[eventId]/vendors/packages/actions.ts: the main line's id after a
-- lock and the delete of a booking whose lines could not be written. The release is release_package now; the right to
-- write "released" stays for the app that is live while this lands, and can go in a later one.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.event_vendor_packages FROM anon, authenticated;
GRANT UPDATE (status, released_at, primary_event_vendor_id) ON public.event_vendor_packages TO authenticated;
GRANT DELETE ON public.event_vendor_packages TO authenticated;

DROP POLICY IF EXISTS event_vendor_packages_couple_write ON public.event_vendor_packages;
DROP POLICY IF EXISTS event_vendor_packages_couple_update ON public.event_vendor_packages;
CREATE POLICY event_vendor_packages_couple_update ON public.event_vendor_packages
  FOR UPDATE TO authenticated
  USING (event_id IN (SELECT public.current_couple_event_ids()))
  WITH CHECK (event_id IN (SELECT public.current_couple_event_ids()));
-- A booking that holds a supplier is released, never deleted.
DROP POLICY IF EXISTS event_vendor_packages_couple_delete ON public.event_vendor_packages;
CREATE POLICY event_vendor_packages_couple_delete ON public.event_vendor_packages
  FOR DELETE TO authenticated
  USING (event_id IN (SELECT public.current_couple_event_ids())
         AND NOT EXISTS (SELECT 1 FROM public.event_vendors ev WHERE ev.event_vendor_package_id = event_vendor_packages.booking_id));

CREATE OR REPLACE FUNCTION public.guard_event_vendor_package_host_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- The server's functions and the service key are not a session (`vendor_agree_to_lock` books the row this way).
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND (NEW.status <> 'released' OR NEW.released_at IS NULL) THEN
    RAISE EXCEPTION 'package_booking_is_only_released' USING ERRCODE = '42501',
      HINT = 'A booking is made by the lock and the supplier''s yes. A host releases it.';
  END IF;
  IF NEW.released_at IS DISTINCT FROM OLD.released_at AND (NEW.status <> 'released' OR OLD.status = 'released') THEN
    RAISE EXCEPTION 'package_booking_release_date_is_written_once' USING ERRCODE = '42501';
  END IF;
  IF NEW.primary_event_vendor_id IS DISTINCT FROM OLD.primary_event_vendor_id AND NOT EXISTS (
       SELECT 1 FROM public.event_vendors ev
        WHERE ev.vendor_id = NEW.primary_event_vendor_id AND ev.event_id = NEW.event_id
          AND ev.event_vendor_package_id = NEW.booking_id AND ev.package_role = 'anchor') THEN
    RAISE EXCEPTION 'package_booking_main_line_is_its_own' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_event_vendor_package_host_write() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS event_vendor_packages_host_write ON public.event_vendor_packages;
CREATE TRIGGER event_vendor_packages_host_write
  BEFORE UPDATE ON public.event_vendor_packages
  FOR EACH ROW EXECUTE FUNCTION public.guard_event_vendor_package_host_write();
